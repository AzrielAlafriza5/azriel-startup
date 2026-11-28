import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AgentId,
  AgentProfile,
  GraphicsQuality,
  RoomId,
  ServerRackTelemetry,
  TaskStatus,
} from '../types/company';
import { OfficeAnimationController } from './AnimationStateMachine';
import { buildGlassOfficeBuilding, setMonitorText, type BuildingHandles } from './BuildingBuilder';
import { AGENT_PALETTES, createCharacterRig, type ArticulatedCharacter } from './CharacterRig';
import { buildOutdoorEnvironment } from './EnvironmentBuilder';
import { buildServerCluster, type ServerClusterHandles } from './ServerCluster';

export interface OfficeSceneCallbacks {
  onSelectCharacter: (agentId: AgentId | null) => void;
  onSelectServer?: (telemetry: ServerRackTelemetry | null) => void;
  onFocusRoom?: (roomId: RoomId) => void;
  onWebglError?: (reason: string) => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(24, 16.5, 29);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 3.8, 1.5);

export class OfficeSceneController {
  private container: HTMLElement;
  private callbacks: OfficeSceneCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private keyLight!: THREE.DirectionalLight;
  private isSoftwareGl = false;
  private quality: GraphicsQuality = 'MEDIUM';

  private buildingHandles!: BuildingHandles;
  private serverCluster!: ServerClusterHandles;
  private envHandle!: { dispose: () => void };
  private animController!: OfficeAnimationController;
  private agentRigs!: Record<AgentId, ArticulatedCharacter>;
  private npcRigs!: {
    npc_coffee: ArticulatedCharacter;
    npc_sleeper: ArticulatedCharacter;
    npc_smoker: ArticulatedCharacter;
  };
  private clickables: THREE.Object3D[] = [];
  private roomHitboxes: THREE.Mesh[] = [];
  private selectedId: AgentId | null = null;
  private activePrinter = false;

  private camTransitionActive = false;
  private desiredCamPos = DEFAULT_CAMERA_POS.clone();
  private desiredTarget = DEFAULT_CAMERA_TARGET.clone();

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private tabHidden = false;

  constructor(
    container: HTMLElement,
    quality: GraphicsQuality,
    callbacks: OfficeSceneCallbacks,
  ) {
    this.container = container;
    this.quality = quality;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGl();
    if (!this.initRenderer()) {
      return;
    }
    this.initScene();
    this.bindEvents();
    this.startLoop();
  }

  private initRenderer(): boolean {
    try {
      const testCanvas = document.createElement('canvas');
      const gl2 = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
      if (!gl2) {
        this.callbacks.onWebglError?.('WebGL tidak tersedia di browser ini.');
        return false;
      }

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && this.quality !== 'LOW',
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;
      this.applyQualityToRenderer();

      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 240);
      this.renderer.setSize(w, h);
      this.container.appendChild(this.renderer.domElement);

      this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.callbacks.onWebglError?.('Konteks WebGL terhenti sementara.');
      });
      return true;
    } catch (err) {
      this.callbacks.onWebglError?.(err instanceof Error ? err.message : 'Gagal menginisialisasi WebGL.');
      return false;
    }
  }

  private applyQualityToRenderer(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const maxDpr = this.quality === 'HIGH' ? 2 : this.quality === 'MEDIUM' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = this.quality !== 'LOW';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090d14);
    this.scene.fog = new THREE.FogExp2(0x090d14, 0.0085);

    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 260);
    this.camera.position.copy(DEFAULT_CAMERA_POS);

    // Procedural Studio Environment Map (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Lighting Rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1dd, 1.85);
    this.keyLight.position.set(22, 34, 24);
    this.keyLight.castShadow = !this.isSoftwareGl && this.quality !== 'LOW';
    this.keyLight.shadow.mapSize.set(
      this.quality === 'HIGH' ? 2048 : 1024,
      this.quality === 'HIGH' ? 2048 : 1024,
    );
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.65);
    rimLight.position.set(-24, 16, -22);
    this.scene.add(rimLight);

    // Warm interior ambient fill point lights (without shadows to stay <= 1 shadow caster!)
    const gfWarmLight = new THREE.PointLight(0xffedd5, 16, 26, 1.5);
    gfWarmLight.position.set(0, 3.8, 4.5);
    const ufWarmLight = new THREE.PointLight(0xffedd5, 16, 26, 1.5);
    ufWarmLight.position.set(0, 8.2, -3.5);
    const breakWarmLight = new THREE.PointLight(0xfde68a, 14, 16, 1.6);
    breakWarmLight.position.set(10, 8.0, -4.5);
    this.scene.add(gfWarmLight, ufWarmLight, breakWarmLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Outdoor Plaza + Glass Office Building + Data Center Server Cluster
    this.envHandle = buildOutdoorEnvironment(this.scene, maxAniso);
    this.buildingHandles = buildGlassOfficeBuilding(this.scene, maxAniso, this.isSoftwareGl);
    this.serverCluster = buildServerCluster(this.scene, this.isSoftwareGl);
    this.roomHitboxes = this.buildingHandles.roomHitboxes;

    // 4 Main AI Agents + 3 Break Room NPCs
    this.agentRigs = {
      azril_al: createCharacterRig(AGENT_PALETTES.azril_al),
      mansuer: createCharacterRig(AGENT_PALETTES.mansuer),
      andik: createCharacterRig(AGENT_PALETTES.andik),
      azril_muz: createCharacterRig(AGENT_PALETTES.azril_muz),
    };
    this.npcRigs = {
      npc_coffee: createCharacterRig(AGENT_PALETTES.npc_coffee),
      npc_sleeper: createCharacterRig(AGENT_PALETTES.npc_sleeper),
      npc_smoker: createCharacterRig(AGENT_PALETTES.npc_smoker),
    };

    Object.values(this.agentRigs).forEach((rig) => this.clickables.push(rig.hitbox));
    this.serverCluster.serverHitboxes.forEach((hb) => this.clickables.push(hb));

    this.animController = new OfficeAnimationController(
      this.scene,
      this.agentRigs,
      this.npcRigs,
    );

    // OrbitControls (Desktop + Mobile Touch)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 68;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.target.copy(DEFAULT_CAMERA_TARGET);
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Cancel automatic camera glides the instant the user takes manual control
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const handleResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 240);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onClick = (e: MouseEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickables, false);
      if (hits.length > 0) {
        const charId = hits[0].object.userData.characterId as AgentId | undefined;
        if (charId) {
          this.selectServer(null, false);
          this.selectCharacter(charId);
          return;
        }
        const serverId = hits[0].object.userData.serverId as string | undefined;
        if (serverId) {
          this.selectCharacter(null, false);
          this.selectServer(serverId, true);
          return;
        }
      }
      this.selectCharacter(null, false);
      this.selectServer(null, false);
    };

    const onDblClick = (e: MouseEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.roomHitboxes, false);
      if (hits.length > 0) {
        const roomId = hits[0].object.userData.roomId as RoomId | undefined;
        if (roomId) {
          this.focusRoom(roomId);
          this.callbacks.onFocusRoom?.(roomId);
        }
      }
    };

    const onVisibility = () => {
      this.tabHidden = document.hidden;
    };

    window.addEventListener('resize', handleResize);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('click', onClick);
    dom.addEventListener('dblclick', onDblClick);
    document.addEventListener('visibilitychange', onVisibility);

    this.cleanupListeners = () => {
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('click', onClick);
      dom.removeEventListener('dblclick', onDblClick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  private cleanupListeners: () => void = () => {};

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.applyQualityToRenderer();
    if (this.keyLight) {
      this.keyLight.castShadow = !this.isSoftwareGl && quality !== 'LOW';
    }
  }

  public syncAgents(agents: AgentProfile[], activeTaskStatus: TaskStatus | null): void {
    if (!this.animController || !this.buildingHandles) return;
    this.animController.syncFromBackend(agents, activeTaskStatus);
    this.serverCluster?.syncFromAgents(agents, activeTaskStatus);

    let printerWorking = false;
    for (const a of agents) {
      const active = a.status !== 'idle';
      if (a.agent_id === 'andik' && active) printerWorking = true;
      setMonitorText(this.buildingHandles.monitors[a.agent_id], a.name, a.screenText, active);
    }
    this.activePrinter = printerWorking;
  }

  public selectCharacter(agentId: AgentId | null, focusCamera = true): void {
    this.selectedId = agentId;
    (Object.keys(this.agentRigs) as AgentId[]).forEach((id) => {
      this.agentRigs[id].selectionRing.visible = id === agentId;
    });
    if (agentId) {
      this.serverCluster?.selectRack(null);
      this.callbacks.onSelectServer?.(null);
    }
    this.callbacks.onSelectCharacter(agentId);

    if (agentId && focusCamera) {
      const pos = this.agentRigs[agentId].root.position;
      this.desiredTarget.set(pos.x, pos.y + 1.1, pos.z);
      this.desiredCamPos.set(pos.x + 3.2, pos.y + 2.8, pos.z + 5.6);
      this.camTransitionActive = true;
    }
  }

  public selectServer(serverId: string | null, focusCamera = true): void {
    if (!this.serverCluster) return;
    this.serverCluster.selectRack(serverId);
    const telemetry = serverId ? this.serverCluster.getRackTelemetry(serverId) : null;
    this.callbacks.onSelectServer?.(telemetry);

    if (serverId && focusCamera) {
      const targetView = this.serverCluster.getRackFocusTarget(serverId);
      if (targetView) {
        this.desiredCamPos.copy(targetView.cameraPosition);
        this.desiredTarget.copy(targetView.target);
        this.camTransitionActive = true;
      }
    }
  }

  public getServerTelemetry(serverId: string): ServerRackTelemetry | null {
    return this.serverCluster?.getRackTelemetry(serverId) ?? null;
  }

  public focusServers(): void {
    if (!this.serverCluster) return;
    const view = this.serverCluster.getClusterFocusTarget();
    this.desiredCamPos.copy(view.cameraPosition);
    this.desiredTarget.copy(view.target);
    this.camTransitionActive = true;
  }

  public focusRoom(roomId: RoomId): void {
    const rt = this.buildingHandles.roomTargets[roomId];
    if (!rt) return;
    this.desiredCamPos.copy(rt.cameraPosition);
    this.desiredTarget.copy(rt.target);
    this.camTransitionActive = true;
  }

  public resetCamera(): void {
    this.desiredCamPos.copy(DEFAULT_CAMERA_POS);
    this.desiredTarget.copy(DEFAULT_CAMERA_TARGET);
    this.camTransitionActive = true;
  }

  public focusBuilding(): void {
    this.desiredCamPos.set(20, 11.5, 25);
    this.desiredTarget.set(0, 4.4, 0.5);
    this.camTransitionActive = true;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      if (this.tabHidden) {
        this.frameId = window.setTimeout(tick, 250);
        return;
      }

      const rawDelta = this.clock.getDelta();
      const elapsed = this.clock.getElapsedTime();

      if (this.camTransitionActive) {
        const k = 4.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, k, rawDelta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, k, rawDelta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, k, rawDelta);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, k, rawDelta);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, k, rawDelta);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, k, rawDelta);

        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.08 &&
          this.controls.target.distanceTo(this.desiredTarget) < 0.08
        ) {
          this.camTransitionActive = false;
        }
      }

      this.animController.update(rawDelta, elapsed, this.quality === 'LOW');
      this.buildingHandles.updateDynamicElements(elapsed, this.activePrinter);
      this.serverCluster.update(rawDelta, elapsed, this.camera.position, this.quality === 'LOW');

      if (this.selectedId) {
        const ring = this.agentRigs[this.selectedId].selectionRing;
        ring.rotation.z = elapsed * 1.4;
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.controls?.dispose();
    this.serverCluster?.dispose();
    this.buildingHandles?.dispose();
    this.envHandle?.dispose();
    if (this.agentRigs) Object.values(this.agentRigs).forEach((r) => r.dispose());
    if (this.npcRigs) Object.values(this.npcRigs).forEach((r) => r.dispose());
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}

function detectSoftwareWebGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}
