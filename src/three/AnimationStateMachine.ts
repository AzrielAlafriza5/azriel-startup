import * as THREE from 'three';
import type { AgentId, AgentProfile, CharacterAnimState, TaskStatus } from '../types/company';
import type { ArticulatedCharacter } from './CharacterRig';

interface PoseTarget {
  hipsY: number;
  hipsRotX: number;
  torsoRotX: number;
  headRotX: number;
  headRotY: number;
  lArmX: number;
  rArmX: number;
  lArmZ: number;
  rArmZ: number;
  lForearmX: number;
  rForearmX: number;
  lLegX: number;
  rLegX: number;
}

interface AgentActorState {
  rig: ArticulatedCharacter;
  animState: CharacterAnimState;
  waypoints: THREE.Vector3[];
  deskSeat: THREE.Vector3;
  deskFacingYaw: number;
  handoverPoint: THREE.Vector3;
  hasFolder: boolean;
  pose: PoseTarget;
  lastBackendStatus: AgentProfile['status'];
  idleBreakTimer: number;
  inBreakLounge: boolean;
}

interface NpcActorState {
  id: 'npc_coffee' | 'npc_sleeper' | 'npc_smoker';
  rig: ArticulatedCharacter;
  phase: 'primary' | 'walk_out' | 'walk_in';
  timer: number;
  waypoints: THREE.Vector3[];
  homePos: THREE.Vector3;
  homeYaw: number;
  pose: PoseTarget;
}

const _dirVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

function defaultPose(): PoseTarget {
  return {
    hipsY: 0.85,
    hipsRotX: 0,
    torsoRotX: 0,
    headRotX: 0,
    headRotY: 0,
    lArmX: 0,
    rArmX: 0,
    lArmZ: 0.06,
    rArmZ: -0.06,
    lForearmX: 0,
    rForearmX: 0,
    lLegX: 0,
    rLegX: 0,
  };
}

// Desk seats (slightly in front of each desk facing -Z toward monitors)
const DESK_SEATS: Record<AgentId, { seat: THREE.Vector3; handover: THREE.Vector3; yaw: number }> = {
  azril_al: {
    seat: new THREE.Vector3(-10, 0.28, 5.12),
    handover: new THREE.Vector3(-8.4, 0.28, 5.4),
    yaw: Math.PI,
  },
  mansuer: {
    seat: new THREE.Vector3(0, 0.28, 5.12),
    handover: new THREE.Vector3(-1.8, 0.28, 5.4),
    yaw: Math.PI,
  },
  andik: {
    seat: new THREE.Vector3(10, 0.28, 5.12),
    handover: new THREE.Vector3(8.2, 0.28, 5.4),
    yaw: Math.PI,
  },
  azril_muz: {
    seat: new THREE.Vector3(-10, 4.65, -2.88),
    handover: new THREE.Vector3(-7.6, 4.65, -2.6),
    yaw: Math.PI,
  },
};

const STAIR_BOTTOM = new THREE.Vector3(-5.1, 0.28, 1.4);
const STAIR_TOP = new THREE.Vector3(-5.1, 4.65, -2.9);
const BREAK_LOUNGE_WAIT = new THREE.Vector3(8.5, 4.67, -2.2);

function buildPathBetween(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const fromUpper = from.y > 2.5;
  const toUpper = to.y > 2.5;
  const pts: THREE.Vector3[] = [];

  if (fromUpper === toUpper) {
    // Same floor: walk via central aisle (z=6.2 on ground floor, z=-1.8 on upper)
    const aisleZ = fromUpper ? -1.8 : 6.4;
    const floorY = fromUpper ? 4.65 : 0.28;
    pts.push(new THREE.Vector3(from.x, floorY, aisleZ));
    pts.push(new THREE.Vector3(to.x, floorY, aisleZ));
    pts.push(to.clone());
  } else if (!fromUpper && toUpper) {
    // Ground -> Upper via staircase
    pts.push(new THREE.Vector3(from.x, 0.28, 6.4));
    pts.push(new THREE.Vector3(STAIR_BOTTOM.x, 0.28, 6.4));
    pts.push(STAIR_BOTTOM.clone());
    pts.push(STAIR_TOP.clone());
    pts.push(new THREE.Vector3(to.x, 4.65, -2.6));
    pts.push(to.clone());
  } else {
    // Upper -> Ground via staircase
    pts.push(new THREE.Vector3(from.x, 4.65, -2.6));
    pts.push(STAIR_TOP.clone());
    pts.push(STAIR_BOTTOM.clone());
    pts.push(new THREE.Vector3(STAIR_BOTTOM.x, 0.28, 6.4));
    pts.push(new THREE.Vector3(to.x, 0.28, 6.4));
    pts.push(to.clone());
  }
  return pts;
}

export class OfficeAnimationController {
  private agents = new Map<AgentId, AgentActorState>();
  private npcs: NpcActorState[] = [];
  private smokeParticles: THREE.Points;
  private smokePositions: Float32Array;
  private smokeVelocities: Float32Array;
  private smokeCount = 26;
  private currentTaskStatus: TaskStatus | null = null;
  private previousTaskStatus: TaskStatus | null = null;

  constructor(
    scene: THREE.Scene,
    agentRigs: Record<AgentId, ArticulatedCharacter>,
    npcRigs: {
      npc_coffee: ArticulatedCharacter;
      npc_sleeper: ArticulatedCharacter;
      npc_smoker: ArticulatedCharacter;
    },
  ) {
    (Object.keys(agentRigs) as AgentId[]).forEach((id) => {
      const cfg = DESK_SEATS[id];
      const rig = agentRigs[id];
      rig.root.position.copy(cfg.seat);
      rig.root.rotation.y = cfg.yaw;
      scene.add(rig.root);

      this.agents.set(id, {
        rig,
        animState: 'Sit',
        waypoints: [],
        deskSeat: cfg.seat.clone(),
        deskFacingYaw: cfg.yaw,
        handoverPoint: cfg.handover.clone(),
        hasFolder: false,
        pose: defaultPose(),
        lastBackendStatus: 'idle',
        idleBreakTimer: 10 + Math.random() * 14,
        inBreakLounge: false,
      });
    });

    // Setup 3 Break Room NPCs
    const coffeePos = new THREE.Vector3(7.2, 4.67, -3.6);
    npcRigs.npc_coffee.root.position.copy(coffeePos);
    npcRigs.npc_coffee.root.rotation.y = Math.PI / 4;
    npcRigs.npc_coffee.coffeeCupProp.visible = true;
    scene.add(npcRigs.npc_coffee.root);

    const sleeperPos = new THREE.Vector3(9.4, 4.82, -5.75);
    npcRigs.npc_sleeper.root.position.copy(sleeperPos);
    npcRigs.npc_sleeper.root.rotation.y = Math.PI / 2;
    scene.add(npcRigs.npc_sleeper.root);

    const smokerPos = new THREE.Vector3(12.4, 4.67, -3.4);
    npcRigs.npc_smoker.root.position.copy(smokerPos);
    npcRigs.npc_smoker.root.rotation.y = -Math.PI / 3;
    npcRigs.npc_smoker.cigaretteProp.visible = true;
    scene.add(npcRigs.npc_smoker.root);

    this.npcs = [
      {
        id: 'npc_coffee',
        rig: npcRigs.npc_coffee,
        phase: 'primary',
        timer: 14,
        waypoints: [],
        homePos: coffeePos,
        homeYaw: Math.PI / 4,
        pose: defaultPose(),
      },
      {
        id: 'npc_sleeper',
        rig: npcRigs.npc_sleeper,
        phase: 'primary',
        timer: 20,
        waypoints: [],
        homePos: sleeperPos,
        homeYaw: Math.PI / 2,
        pose: defaultPose(),
      },
      {
        id: 'npc_smoker',
        rig: npcRigs.npc_smoker,
        phase: 'primary',
        timer: 16,
        waypoints: [],
        homePos: smokerPos,
        homeYaw: -Math.PI / 3,
        pose: defaultPose(),
      },
    ];

    // Thin rising cigarette smoke particle system
    this.smokePositions = new Float32Array(this.smokeCount * 3);
    this.smokeVelocities = new Float32Array(this.smokeCount * 3);
    for (let i = 0; i < this.smokeCount; i++) {
      this.resetSmokeParticle(i, smokerPos);
      this.smokePositions[i * 3 + 1] += Math.random() * 1.4;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.14,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.smokeParticles = new THREE.Points(smokeGeo, smokeMat);
    this.smokeParticles.frustumCulled = false;
    scene.add(this.smokeParticles);
  }

  private resetSmokeParticle(i: number, origin: THREE.Vector3): void {
    this.smokePositions[i * 3] = origin.x + (Math.random() - 0.5) * 0.12;
    this.smokePositions[i * 3 + 1] = origin.y + 1.15;
    this.smokePositions[i * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.12;
    this.smokeVelocities[i * 3] = (Math.random() - 0.5) * 0.12;
    this.smokeVelocities[i * 3 + 1] = 0.38 + Math.random() * 0.25;
    this.smokeVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
  }

  public syncFromBackend(agentProfiles: AgentProfile[], activeTaskStatus: TaskStatus | null): void {
    this.previousTaskStatus = this.currentTaskStatus;
    this.currentTaskStatus = activeTaskStatus;

    const anyJobActive = agentProfiles.some((a) => a.status !== 'idle');

    for (const profile of agentProfiles) {
      const actor = this.agents.get(profile.agent_id);
      if (!actor) continue;

      if (anyJobActive && actor.inBreakLounge) {
        actor.inBreakLounge = false;
        actor.waypoints = buildPathBetween(actor.rig.root.position, actor.deskSeat);
        actor.animState = 'Walk';
      }

      const prev = actor.lastBackendStatus;
      actor.lastBackendStatus = profile.status;

      if (profile.status === 'working') {
        actor.hasFolder = false;
        if (actor.rig.root.position.distanceTo(actor.deskSeat) > 0.6) {
          actor.waypoints = buildPathBetween(actor.rig.root.position, actor.deskSeat);
          actor.animState = 'Walk';
        } else {
          actor.animState =
            profile.agent_id === 'azril_al'
              ? 'Read'
              : profile.agent_id === 'mansuer'
                ? 'Think'
                : 'Type';
        }
      } else if (profile.status === 'revising') {
        actor.hasFolder = false;
        actor.animState = 'Type';
      } else if (profile.status === 'handover') {
        actor.hasFolder = true;
        // Walk toward the next agent's handover point!
        let nextTarget: THREE.Vector3 | null = null;
        if (profile.agent_id === 'azril_al') nextTarget = DESK_SEATS.mansuer.handover;
        else if (profile.agent_id === 'mansuer') nextTarget = DESK_SEATS.andik.handover;
        else if (profile.agent_id === 'andik') nextTarget = DESK_SEATS.azril_muz.handover;
        else if (profile.agent_id === 'azril_muz') nextTarget = DESK_SEATS.andik.handover;

        if (nextTarget && prev !== 'handover') {
          actor.waypoints = buildPathBetween(actor.rig.root.position, nextTarget);
          actor.animState = 'Carry';
        }
      } else if (profile.status === 'celebrating') {
        // Only runs when backend confirms completion!
        actor.hasFolder = false;
        actor.animState = 'Celebrate';
      } else if (profile.status === 'idle') {
        actor.hasFolder = false;
        if (prev !== 'idle' && actor.rig.root.position.distanceTo(actor.deskSeat) > 0.6 && !actor.inBreakLounge) {
          actor.waypoints = buildPathBetween(actor.rig.root.position, actor.deskSeat);
          actor.animState = 'Walk';
        } else if (actor.waypoints.length === 0 && !actor.inBreakLounge) {
          actor.animState = 'Sit';
        }
      }
    }

    // Trigger Receive animation briefly on handover transitions
    if (this.previousTaskStatus !== this.currentTaskStatus) {
      if (this.currentTaskStatus === 'researching') {
        const m = this.agents.get('mansuer');
        if (m) m.animState = 'Receive';
      } else if (this.currentTaskStatus === 'document_creation') {
        const a = this.agents.get('andik');
        if (a) a.animState = 'Receive';
      } else if (this.currentTaskStatus === 'quality_check') {
        const q = this.agents.get('azril_muz');
        if (q) q.animState = 'Receive';
      }
    }
  }

  public update(delta: number, elapsed: number, reducedQuality: boolean): void {
    const dt = Math.min(delta, 0.05);
    const anyWorking = Array.from(this.agents.values()).some((a) => a.lastBackendStatus !== 'idle');

    // Update 4 Main Agents
    for (const [id, actor] of this.agents.entries()) {
      actor.rig.folderProp.visible = actor.hasFolder;

      // Occasional break room visit when company is completely idle
      if (!anyWorking && actor.waypoints.length === 0) {
        actor.idleBreakTimer -= dt;
        if (actor.idleBreakTimer <= 0) {
          if (!actor.inBreakLounge && id === 'mansuer') {
            actor.inBreakLounge = true;
            actor.waypoints = buildPathBetween(actor.rig.root.position, BREAK_LOUNGE_WAIT);
            actor.animState = 'Walk';
            actor.idleBreakTimer = 18;
          } else if (actor.inBreakLounge) {
            actor.inBreakLounge = false;
            actor.waypoints = buildPathBetween(actor.rig.root.position, actor.deskSeat);
            actor.animState = 'Walk';
            actor.idleBreakTimer = 26;
          } else {
            actor.idleBreakTimer = 20;
          }
        }
      }

      // Move along waypoints if walking/carrying
      if (actor.waypoints.length > 0) {
        const target = actor.waypoints[0];
        _dirVec.subVectors(target, actor.rig.root.position);
        const dist = _dirVec.length();
        const speed = 2.8;

        if (dist < 0.14) {
          actor.rig.root.position.copy(target);
          actor.waypoints.shift();
          if (actor.waypoints.length === 0) {
            if (actor.lastBackendStatus === 'handover') {
              actor.animState = 'Give';
            } else if (actor.inBreakLounge) {
              actor.animState = 'Idle';
            } else {
              actor.animState =
                actor.lastBackendStatus === 'working' || actor.lastBackendStatus === 'revising'
                  ? 'Type'
                  : 'Sit';
            }
          }
        } else {
          _dirVec.normalize();
          actor.rig.root.position.addScaledVector(_dirVec, speed * dt);
          const targetYaw = Math.atan2(_dirVec.x, _dirVec.z);
          actor.rig.root.rotation.y = lerpAngle(actor.rig.root.rotation.y, targetYaw, 10 * dt);
        }
      } else if (!actor.inBreakLounge && actor.animState !== 'Give') {
        actor.rig.root.rotation.y = lerpAngle(actor.rig.root.rotation.y, actor.deskFacingYaw, 6 * dt);
      }

      this.computeAgentPose(actor, elapsed);
      this.applyPoseDamped(actor.rig, actor.pose, dt);
    }

    // Update 3 Break Room NPCs
    for (const npc of this.npcs) {
      npc.timer -= dt;
      if (npc.phase === 'primary' && npc.timer <= 0) {
        npc.phase = 'walk_out';
        const balconySpot = new THREE.Vector3(
          11.2 + (Math.random() - 0.5) * 2.2,
          4.67,
          npc.id === 'npc_smoker' ? 2.5 : -2.1,
        );
        npc.waypoints = [new THREE.Vector3(npc.homePos.x, 4.67, -2.4), balconySpot];
        npc.timer = 9;
      } else if (npc.phase === 'walk_out' && npc.waypoints.length === 0 && npc.timer <= 0) {
        npc.phase = 'walk_in';
        npc.waypoints = [new THREE.Vector3(npc.homePos.x, 4.67, -2.4), npc.homePos.clone()];
        npc.timer = 15 + Math.random() * 8;
      }

      if (npc.waypoints.length > 0) {
        const target = npc.waypoints[0];
        _dirVec.subVectors(target, npc.rig.root.position);
        const dist = _dirVec.length();
        if (dist < 0.14) {
          npc.rig.root.position.copy(target);
          npc.waypoints.shift();
          if (npc.waypoints.length === 0 && npc.phase === 'walk_in') {
            npc.phase = 'primary';
          }
        } else {
          _dirVec.normalize();
          npc.rig.root.position.addScaledVector(_dirVec, 1.55 * dt);
          const yaw = Math.atan2(_dirVec.x, _dirVec.z);
          npc.rig.root.rotation.y = lerpAngle(npc.rig.root.rotation.y, yaw, 8 * dt);
        }
      } else if (npc.phase === 'primary') {
        npc.rig.root.rotation.y = lerpAngle(npc.rig.root.rotation.y, npc.homeYaw, 5 * dt);
      }

      this.computeNpcPose(npc, elapsed);
      this.applyPoseDamped(npc.rig, npc.pose, dt);
    }

    // Update Smoker Smoke Particles
    const smokerNpc = this.npcs.find((n) => n.id === 'npc_smoker');
    if (smokerNpc && !reducedQuality) {
      this.smokeParticles.visible = true;
      _targetPos.copy(smokerNpc.rig.root.position);
      for (let i = 0; i < this.smokeCount; i++) {
        this.smokePositions[i * 3] += (this.smokeVelocities[i * 3] + Math.sin(elapsed * 2 + i) * 0.04) * dt;
        this.smokePositions[i * 3 + 1] += this.smokeVelocities[i * 3 + 1] * dt;
        this.smokePositions[i * 3 + 2] += this.smokeVelocities[i * 3 + 2] * dt;
        if (this.smokePositions[i * 3 + 1] > _targetPos.y + 2.75) {
          this.resetSmokeParticle(i, _targetPos);
        }
      }
      this.smokeParticles.geometry.attributes.position.needsUpdate = true;
    } else {
      this.smokeParticles.visible = false;
    }
  }

  private computeAgentPose(actor: AgentActorState, t: number): void {
    const p = actor.pose;
    // Reset baseline
    p.hipsY = 0.85;
    p.hipsRotX = 0;
    p.torsoRotX = 0;
    p.headRotX = 0;
    p.headRotY = 0;
    p.lArmX = 0;
    p.rArmX = 0;
    p.lArmZ = 0.06;
    p.rArmZ = -0.06;
    p.lForearmX = -0.15;
    p.rForearmX = -0.15;
    p.lLegX = 0;
    p.rLegX = 0;

    switch (actor.animState) {
      case 'Walk': {
        const swing = Math.sin(t * 7.5) * 0.55;
        p.hipsY = 0.85 + Math.abs(Math.cos(t * 7.5)) * 0.04;
        p.lLegX = swing;
        p.rLegX = -swing;
        p.lArmX = -swing * 0.7;
        p.rArmX = swing * 0.7;
        break;
      }
      case 'Carry': {
        const swing = Math.sin(t * 7.5) * 0.52;
        p.hipsY = 0.85 + Math.abs(Math.cos(t * 7.5)) * 0.04;
        p.lLegX = swing;
        p.rLegX = -swing;
        p.lArmX = -swing * 0.5;
        p.rArmX = -0.75;
        p.rForearmX = -0.65;
        break;
      }
      case 'Give': {
        p.rArmX = -1.15;
        p.rForearmX = -0.25;
        p.torsoRotX = 0.12;
        break;
      }
      case 'Receive': {
        p.lArmX = -0.9;
        p.rArmX = -0.9;
        p.lForearmX = -0.45;
        p.rForearmX = -0.45;
        break;
      }
      case 'Sit': {
        p.hipsY = 0.58;
        p.lLegX = -1.42;
        p.rLegX = -1.42;
        p.lArmX = -0.35;
        p.rArmX = -0.35;
        p.lForearmX = -0.6;
        p.rForearmX = -0.6;
        p.headRotY = Math.sin(t * 0.6) * 0.14;
        break;
      }
      case 'Type': {
        p.hipsY = 0.58;
        p.lLegX = -1.42;
        p.rLegX = -1.42;
        p.torsoRotX = 0.08;
        p.lArmX = -0.58 + Math.sin(t * 14) * 0.08;
        p.rArmX = -0.58 + Math.cos(t * 14) * 0.08;
        p.lForearmX = -0.85;
        p.rForearmX = -0.85;
        p.headRotX = 0.15;
        p.headRotY = Math.sin(t * 1.4) * 0.12;
        break;
      }
      case 'Read': {
        p.hipsY = 0.58;
        p.lLegX = -1.42;
        p.rLegX = -1.42;
        p.lArmX = -0.45;
        p.rArmX = -0.65;
        p.rForearmX = -0.75;
        p.headRotX = 0.2;
        p.headRotY = Math.sin(t * 1.1) * 0.18;
        break;
      }
      case 'Think': {
        p.hipsY = 0.58;
        p.lLegX = -1.42;
        p.rLegX = -1.42;
        p.lArmX = -0.35;
        p.lForearmX = -0.6;
        p.rArmX = -1.1;
        p.rForearmX = -1.25;
        p.headRotY = Math.sin(t * 0.8) * 0.2;
        p.headRotX = -0.05 + Math.sin(t * 1.3) * 0.05;
        break;
      }
      case 'Celebrate': {
        p.hipsY = 0.85 + Math.abs(Math.sin(t * 6)) * 0.18;
        p.lArmX = -2.4 + Math.sin(t * 8) * 0.25;
        p.rArmX = -2.4 - Math.sin(t * 8) * 0.25;
        p.lArmZ = 0.35;
        p.rArmZ = -0.35;
        p.headRotX = -0.15;
        break;
      }
      case 'Idle':
      default: {
        p.headRotY = Math.sin(t * 0.7) * 0.2;
        p.lArmX = Math.sin(t * 1.1) * 0.04;
        p.rArmX = -Math.sin(t * 1.1) * 0.04;
        break;
      }
    }
  }

  private computeNpcPose(npc: NpcActorState, t: number): void {
    const p = npc.pose;
    p.hipsY = 0.85;
    p.hipsRotX = 0;
    p.torsoRotX = 0;
    p.headRotX = 0;
    p.headRotY = 0;
    p.lArmX = 0;
    p.rArmX = 0;
    p.lArmZ = 0.06;
    p.rArmZ = -0.06;
    p.lForearmX = -0.15;
    p.rForearmX = -0.15;
    p.lLegX = 0;
    p.rLegX = 0;

    if (npc.waypoints.length > 0) {
      const swing = Math.sin(t * 5.2) * 0.45;
      p.hipsY = 0.85 + Math.abs(Math.cos(t * 5.2)) * 0.03;
      p.lLegX = swing;
      p.rLegX = -swing;
      p.lArmX = -swing * 0.6;
      p.rArmX = swing * 0.6;
      return;
    }

    if (npc.phase === 'walk_out') {
      // Standing relaxing on balcony / break zone
      p.headRotY = Math.sin(t * 0.8) * 0.25;
      if (npc.id === 'npc_smoker') {
        const puff = (Math.sin(t * 1.4) + 1) * 0.5;
        p.rArmX = -0.55 - puff * 0.55;
        p.rForearmX = -0.7 - puff * 0.55;
      }
      return;
    }

    if (npc.id === 'npc_coffee') {
      // Sitting & periodically sipping coffee
      p.hipsY = 0.56;
      p.lLegX = -1.4;
      p.rLegX = -1.4;
      const sip = Math.max(0, Math.sin(t * 0.9));
      p.rArmX = -0.45 - sip * 0.65;
      p.rForearmX = -0.6 - sip * 0.7;
      p.headRotY = Math.sin(t * 0.5) * 0.16;
    } else if (npc.id === 'npc_sleeper') {
      // Reclining / sleeping on Break Room sofa
      p.hipsY = 0.34;
      p.hipsRotX = -1.38;
      p.headRotX = 0.25;
      p.lArmX = -0.2;
      p.rArmX = -0.3;
      p.torsoRotX = Math.sin(t * 1.6) * 0.03; // Gentle breathing
    } else if (npc.id === 'npc_smoker') {
      // Sitting casually & smoking
      p.hipsY = 0.56;
      p.lLegX = -1.4;
      p.rLegX = -1.4;
      const puff = (Math.sin(t * 1.2) + 1) * 0.5;
      p.rArmX = -0.55 - puff * 0.55;
      p.rForearmX = -0.75 - puff * 0.5;
      p.headRotY = Math.sin(t * 0.6) * 0.2;
    }
  }

  private applyPoseDamped(rig: ArticulatedCharacter, p: PoseTarget, dt: number): void {
    const k = 10;
    rig.hips.position.y = THREE.MathUtils.damp(rig.hips.position.y, p.hipsY, k, dt);
    rig.hips.rotation.x = THREE.MathUtils.damp(rig.hips.rotation.x, p.hipsRotX, k, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, p.torsoRotX, k, dt);
    rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, p.headRotX, k, dt);
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, p.headRotY, k, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, p.lArmX, k, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, p.rArmX, k, dt);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, p.lArmZ, k, dt);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, p.rArmZ, k, dt);
    rig.leftForearmPivot.rotation.x = THREE.MathUtils.damp(rig.leftForearmPivot.rotation.x, p.lForearmX, k, dt);
    rig.rightForearmPivot.rotation.x = THREE.MathUtils.damp(rig.rightForearmPivot.rotation.x, p.rForearmX, k, dt);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, p.lLegX, k, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, p.rLegX, k, dt);
  }
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, t);
}
