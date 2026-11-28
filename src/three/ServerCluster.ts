import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  AgentId,
  AgentProfile,
  CoolingStatus,
  ServerRackStatus,
  ServerRackTelemetry,
  TaskStatus,
} from '../types/company';

export interface ServerClusterHandles {
  serverHitboxes: THREE.Mesh[];
  getRackFocusTarget: (rackId: string) => { cameraPosition: THREE.Vector3; target: THREE.Vector3 } | null;
  getClusterFocusTarget: () => { cameraPosition: THREE.Vector3; target: THREE.Vector3 };
  getRackTelemetry: (rackId: string) => ServerRackTelemetry | null;
  getAllTelemetry: () => ServerRackTelemetry[];
  selectRack: (rackId: string | null) => void;
  syncFromAgents: (agents: AgentProfile[], activeTaskStatus: TaskStatus | null) => void;
  update: (delta: number, elapsed: number, cameraPos: THREE.Vector3, reducedQuality: boolean) => void;
  dispose: () => void;
}

type ThermalPhase = 'normal' | 'heating' | 'mist_cooling' | 'cooldown';

interface RackSpec {
  id: string;
  label: string;
  bayLabel: string;
  assignedAgentId: AgentId;
  assignedAgentName: string;
  pos: THREE.Vector3;
  baseUptimeHours: number;
  baseCpu: number;
  baseRam: number;
  baseTemp: number;
}

interface RackRuntime {
  spec: RackSpec;
  thermalPhase: ThermalPhase;
  phaseTimer: number;
  cooldownInterval: number;
  tempC: number;
  cpuUsage: number;
  ramUsage: number;
  netMbps: number;
  fanAngle: number;
  agentBusy: boolean;
  agentHandover: boolean;
  status: ServerRackStatus;
  coolingStatus: CoolingStatus;
}

interface AgentFlowLink {
  agentId: AgentId;
  active: boolean;
  direction: 'to_agent' | 'to_server';
  curve: THREE.CatmullRomCurve3;
}

const RACK_SPECS: RackSpec[] = [
  // Left Bay (Behind Admin / Azril Al)
  {
    id: 'SRV-01',
    label: 'Gateway & Auth Node',
    bayLabel: 'Bay A · West Wing',
    assignedAgentId: 'azril_al',
    assignedAgentName: 'Azril Al',
    pos: new THREE.Vector3(-13.2, 0.28, -4.4),
    baseUptimeHours: 412,
    baseCpu: 28,
    baseRam: 46,
    baseTemp: 41,
  },
  {
    id: 'SRV-02',
    label: 'Work-Order Queue Node',
    bayLabel: 'Bay A · West Wing',
    assignedAgentId: 'azril_al',
    assignedAgentName: 'Azril Al',
    pos: new THREE.Vector3(-11.4, 0.28, -4.4),
    baseUptimeHours: 389,
    baseCpu: 22,
    baseRam: 41,
    baseTemp: 39,
  },
  {
    id: 'SRV-03',
    label: 'Prompt Orchestrator',
    bayLabel: 'Bay A · West Wing',
    assignedAgentId: 'azril_al',
    assignedAgentName: 'Azril Al',
    pos: new THREE.Vector3(-9.6, 0.28, -4.4),
    baseUptimeHours: 518,
    baseCpu: 31,
    baseRam: 52,
    baseTemp: 43,
  },
  // Center Bay (Behind Research / Mansuer)
  {
    id: 'SRV-04',
    label: 'Research Knowledge Cache',
    bayLabel: 'Bay B · Core Cluster',
    assignedAgentId: 'mansuer',
    assignedAgentName: 'Mansuer',
    pos: new THREE.Vector3(-2.4, 0.28, -4.4),
    baseUptimeHours: 642,
    baseCpu: 38,
    baseRam: 64,
    baseTemp: 45,
  },
  {
    id: 'SRV-05',
    label: 'Gemini Inference Blade 01',
    bayLabel: 'Bay B · Core Cluster',
    assignedAgentId: 'mansuer',
    assignedAgentName: 'Mansuer',
    pos: new THREE.Vector3(-0.7, 0.28, -4.4),
    baseUptimeHours: 642,
    baseCpu: 42,
    baseRam: 68,
    baseTemp: 46,
  },
  {
    id: 'SRV-06',
    label: 'Gemini Inference Blade 02',
    bayLabel: 'Bay B · Core Cluster',
    assignedAgentId: 'mansuer',
    assignedAgentName: 'Mansuer',
    pos: new THREE.Vector3(1.0, 0.28, -4.4),
    baseUptimeHours: 310,
    baseCpu: 35,
    baseRam: 58,
    baseTemp: 44,
  },
  {
    id: 'SRV-07',
    label: 'Knowledge Graph Index',
    bayLabel: 'Bay B · Core Cluster',
    assignedAgentId: 'mansuer',
    assignedAgentName: 'Mansuer',
    pos: new THREE.Vector3(2.7, 0.28, -4.4),
    baseUptimeHours: 495,
    baseCpu: 26,
    baseRam: 49,
    baseTemp: 42,
  },
  // Right Bay (Behind Production / Andik & QC / Azril Muz)
  {
    id: 'SRV-08',
    label: 'DOCX / PDF Render Engine',
    bayLabel: 'Bay C · East Wing',
    assignedAgentId: 'andik',
    assignedAgentName: 'Andik',
    pos: new THREE.Vector3(7.4, 0.28, -4.4),
    baseUptimeHours: 276,
    baseCpu: 24,
    baseRam: 45,
    baseTemp: 40,
  },
  {
    id: 'SRV-09',
    label: 'PPTX / XLSX Media Worker',
    bayLabel: 'Bay C · East Wing',
    assignedAgentId: 'andik',
    assignedAgentName: 'Andik',
    pos: new THREE.Vector3(9.2, 0.28, -4.4),
    baseUptimeHours: 198,
    baseCpu: 18,
    baseRam: 36,
    baseTemp: 38,
  },
  {
    id: 'SRV-10',
    label: 'QC Audit & Citation Vault',
    bayLabel: 'Bay C · East Wing',
    assignedAgentId: 'azril_muz',
    assignedAgentName: 'Azril Muz',
    pos: new THREE.Vector3(11.0, 0.28, -4.4),
    baseUptimeHours: 540,
    baseCpu: 29,
    baseRam: 51,
    baseTemp: 42,
  },
];

const AGENT_WORKSTATION_ANCHORS: Record<AgentId, THREE.Vector3> = {
  azril_al: new THREE.Vector3(-10, 1.45, 3.85),
  mansuer: new THREE.Vector3(0, 1.45, 3.85),
  andik: new THREE.Vector3(10, 1.45, 3.85),
  azril_muz: new THREE.Vector3(-10, 5.85, -3.95),
};

const CORE_SWITCH_POS = new THREE.Vector3(0.15, 0.28, -1.75);

// Reusable scratch math objects (zero GC allocations inside render loop)
const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _color = new THREE.Color();
const _clusterCenter = new THREE.Vector3(0, 1.8, -4.0);

const COLOR_GREEN = new THREE.Color(0x10b981);
const COLOR_BLUE = new THREE.Color(0x38bdf8);
const COLOR_CYAN = new THREE.Color(0x22d3ee);
const COLOR_LIME = new THREE.Color(0xa3e635);
const COLOR_YELLOW = new THREE.Color(0xfacc15);
const COLOR_RED = new THREE.Color(0xef4444);
const COLOR_DIM = new THREE.Color(0x1e293b);

function createSoftMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(210, 248, 255, 0.92)');
    grad.addColorStop(0.45, 'rgba(145, 232, 252, 0.45)');
    grad.addColorStop(1, 'rgba(100, 210, 245, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConsoleScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07111e';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#a3e635';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('AZRIEL NET-CORE · DATA CENTER', 26, 48);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '16px monospace';
    ctx.fillText('CLUSTER: 10 RACKS  |  MESH: ONLINE', 26, 84);
    ctx.fillText('COOLING: AUTO WATER-MIST STANDBY', 26, 112);

    // Mini utilization bars
    const bars = [0.68, 0.82, 0.54, 0.91, 0.48, 0.74, 0.62, 0.79, 0.41, 0.66];
    bars.forEach((v, idx) => {
      const bx = 26 + idx * 46;
      const bh = Math.round(v * 76);
      ctx.fillStyle = '#14263d';
      ctx.fillRect(bx, 142, 30, 82);
      ctx.fillStyle = v > 0.85 ? '#facc15' : idx % 2 === 0 ? '#22d3ee' : '#a3e635';
      ctx.fillRect(bx, 224 - bh, 30, bh);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function formatUptime(hours: number, elapsedSec: number): string {
  const totalMinutes = Math.floor(hours * 60 + elapsedSec / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const remHours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  return `${days}d ${String(remHours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

export function buildServerCluster(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): ServerClusterHandles {
  const root = new THREE.Group();
  root.name = 'AzrielServerCluster';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Subtle cool cyan ambient point lights inside server bays (non-shadow-casting)
  const bayLightLeft = new THREE.PointLight(0x22d3ee, 8.5, 13, 1.8);
  bayLightLeft.position.set(-11.4, 3.2, -3.2);
  const bayLightCenter = new THREE.PointLight(0x22d3ee, 10, 14, 1.8);
  bayLightCenter.position.set(0.2, 3.2, -3.0);
  const bayLightRight = new THREE.PointLight(0x22d3ee, 8.5, 13, 1.8);
  bayLightRight.position.set(9.2, 3.2, -3.2);
  root.add(bayLightLeft, bayLightCenter, bayLightRight);

  // Materials
  const graphiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161f2c,
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const bladeMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x222e3f,
      metalness: 0.68,
      roughness: 0.42,
    }),
  );
  const hardwareMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.84,
      roughness: 0.24,
    }),
  );
  const rackGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x102a38,
      metalness: 0.12,
      roughness: 0.1,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.32,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      depthWrite: false,
    }),
  );
  const cyanStripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    }),
  );
  const cableMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.3,
    }),
  );
  const ledBaseMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );

  const rackCount = RACK_SPECS.length;

  // 1. Instanced Rack Cabinets (10)
  const cabinetGeo = track(new THREE.BoxGeometry(1.16, 2.38, 0.94));
  const cabinetInst = new THREE.InstancedMesh(cabinetGeo, graphiteMat, rackCount);
  cabinetInst.castShadow = true;
  cabinetInst.receiveShadow = true;

  // 2. Instanced Dark Glass Front Doors (10)
  const doorGlassGeo = track(new THREE.BoxGeometry(1.02, 2.12, 0.04));
  const doorGlassInst = new THREE.InstancedMesh(doorGlassGeo, rackGlassMat, rackCount);
  doorGlassInst.renderOrder = 6;

  // 3. Instanced Cyan Vertical Accent Strips (20 - left & right bezel per rack)
  const bezelStripGeo = track(new THREE.BoxGeometry(0.035, 2.18, 0.04));
  const bezelStripInst = new THREE.InstancedMesh(bezelStripGeo, cyanStripMat, rackCount * 2);

  // 4. Instanced Top/Front Ventilation Slats (30 - 3 louvers per rack)
  const ventGeo = track(new THREE.BoxGeometry(0.96, 0.05, 0.72));
  const ventInst = new THREE.InstancedMesh(ventGeo, hardwareMat, rackCount * 3);

  // 5. Instanced Stacked Server Blade Units (70 - 7 blades per rack)
  const bladesPerRack = 7;
  const bladeGeo = track(new THREE.BoxGeometry(0.96, 0.22, 0.78));
  const bladeInst = new THREE.InstancedMesh(bladeGeo, bladeMetalMat, rackCount * bladesPerRack);

  // 6. Instanced Multi-Color LED Indicators (80 - 8 LEDs per rack: green/blue/yellow/red)
  const ledsPerRack = 8;
  const ledGeo = track(new THREE.BoxGeometry(0.055, 0.032, 0.03));
  const ledInst = new THREE.InstancedMesh(ledGeo, ledBaseMat, rackCount * ledsPerRack);

  // 7. Instanced Top Thermal Status Bars (10 - shifts Green -> Yellow -> Red)
  const statusBarGeo = track(new THREE.BoxGeometry(0.88, 0.055, 0.045));
  const statusBarInst = new THREE.InstancedMesh(statusBarGeo, ledBaseMat, rackCount);

  // 8. Instanced Rotating 4-Blade Cooling Fans (20 - 2 fans per rack: front-upper & top exhaust)
  const fansPerRack = 2;
  const bladeA = new THREE.BoxGeometry(0.30, 0.048, 0.03);
  const bladeB = new THREE.BoxGeometry(0.048, 0.30, 0.03);
  const fanGroupGeo = track(mergeGeometries([bladeA, bladeB]));
  bladeA.dispose();
  bladeB.dispose();
  const fanInst = new THREE.InstancedMesh(fanGroupGeo, hardwareMat, rackCount * fansPerRack);
  const fanShroudGeo = track(new THREE.TorusGeometry(0.18, 0.024, 8, 18));
  const fanShroudInst = new THREE.InstancedMesh(fanShroudGeo, graphiteMat, rackCount * fansPerRack);

  // 9. Instanced Overhead Mist Nozzles (10)
  const nozzleGeo = track(new THREE.CylinderGeometry(0.035, 0.055, 0.14, 10));
  const nozzleInst = new THREE.InstancedMesh(nozzleGeo, hardwareMat, rackCount);

  // Populate static instance transforms + initial colors
  for (let r = 0; r < rackCount; r++) {
    const p = RACK_SPECS[r].pos;

    // Cabinet grounded at p.y (0.28)
    _dummy.position.set(p.x, p.y + 1.19, p.z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    cabinetInst.setMatrixAt(r, _dummy.matrix);

    // Dark glass door on front (+Z)
    _dummy.position.set(p.x, p.y + 1.18, p.z + 0.48);
    _dummy.updateMatrix();
    doorGlassInst.setMatrixAt(r, _dummy.matrix);

    // Two cyan edge bezels
    _dummy.position.set(p.x - 0.53, p.y + 1.18, p.z + 0.48);
    _dummy.updateMatrix();
    bezelStripInst.setMatrixAt(r * 2, _dummy.matrix);
    _dummy.position.set(p.x + 0.53, p.y + 1.18, p.z + 0.48);
    _dummy.updateMatrix();
    bezelStripInst.setMatrixAt(r * 2 + 1, _dummy.matrix);

    // 3 top/front air vents
    for (let v = 0; v < 3; v++) {
      _dummy.position.set(p.x, p.y + 2.39, p.z - 0.22 + v * 0.22);
      _dummy.updateMatrix();
      ventInst.setMatrixAt(r * 3 + v, _dummy.matrix);
    }

    // 7 stacked server units inside cabinet
    for (let b = 0; b < bladesPerRack; b++) {
      _dummy.position.set(p.x, p.y + 0.34 + b * 0.27, p.z + 0.04);
      _dummy.updateMatrix();
      bladeInst.setMatrixAt(r * bladesPerRack + b, _dummy.matrix);
    }

    // Top thermal status bar
    _dummy.position.set(p.x, p.y + 2.31, p.z + 0.49);
    _dummy.updateMatrix();
    statusBarInst.setMatrixAt(r, _dummy.matrix);
    statusBarInst.setColorAt(r, COLOR_GREEN);

    // Fan shrouds (one mounted on top exhaust, one on lower front grille)
    _dummy.position.set(p.x, p.y + 2.42, p.z);
    _dummy.rotation.set(Math.PI / 2, 0, 0);
    _dummy.updateMatrix();
    fanShroudInst.setMatrixAt(r * 2, _dummy.matrix);

    _dummy.position.set(p.x, p.y + 0.26, p.z + 0.49);
    _dummy.rotation.set(0, 0, 0);
    _dummy.updateMatrix();
    fanShroudInst.setMatrixAt(r * 2 + 1, _dummy.matrix);

    // Overhead Mist Nozzle pointing down at rack
    _dummy.position.set(p.x, p.y + 2.74, p.z + 0.36);
    _dummy.rotation.set(0.28, 0, 0);
    _dummy.updateMatrix();
    nozzleInst.setMatrixAt(r, _dummy.matrix);
  }

  // Compute bounding spheres on static instanced meshes for frustum safety
  [
    cabinetInst,
    doorGlassInst,
    bezelStripInst,
    ventInst,
    bladeInst,
    statusBarInst,
    fanShroudInst,
    nozzleInst,
  ].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    root.add(m);
  });

  // Dynamic instanced meshes (LEDs + rotating fans)
  ledInst.frustumCulled = false;
  fanInst.frustumCulled = false;
  statusBarInst.instanceColor!.needsUpdate = true;
  root.add(ledInst, fanInst);

  // Overhead cooling pipe manifold connecting each bay's nozzles
  const pipeGeoLeft = track(new THREE.CylinderGeometry(0.04, 0.04, 5.2, 10));
  pipeGeoLeft.rotateZ(Math.PI / 2);
  const pipeLeft = new THREE.Mesh(pipeGeoLeft, hardwareMat);
  pipeLeft.position.set(-11.4, 3.08, -4.04);

  const pipeGeoCenter = track(new THREE.CylinderGeometry(0.04, 0.04, 6.4, 10));
  pipeGeoCenter.rotateZ(Math.PI / 2);
  const pipeCenter = new THREE.Mesh(pipeGeoCenter, hardwareMat);
  pipeCenter.position.set(0.15, 3.08, -4.04);

  const pipeGeoRight = track(new THREE.CylinderGeometry(0.04, 0.04, 5.2, 10));
  pipeGeoRight.rotateZ(Math.PI / 2);
  const pipeRight = new THREE.Mesh(pipeGeoRight, hardwareMat);
  pipeRight.position.set(9.2, 3.08, -4.04);
  root.add(pipeLeft, pipeCenter, pipeRight);

  // ==============================================================
  // CORE ROUTER, NETWORK SWITCH, UPS UNITS & CONTROL CONSOLE
  // ==============================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.copy(CORE_SWITCH_POS);

  // Switch/Router pedestal cabinet
  const swBaseGeo = track(new THREE.BoxGeometry(2.1, 1.05, 0.85));
  const swBase = new THREE.Mesh(swBaseGeo, graphiteMat);
  swBase.position.y = 0.525;
  swBase.castShadow = true;
  consoleGroup.add(swBase);

  // Core Network Switch Chassis
  const switchGeo = track(new THREE.BoxGeometry(1.75, 0.22, 0.68));
  const switchBox = new THREE.Mesh(switchGeo, bladeMetalMat);
  switchBox.position.set(0, 1.16, -0.04);
  consoleGroup.add(switchBox);

  // Enterprise Dual-Antenna Router on top-right
  const routerGeo = track(new THREE.BoxGeometry(0.56, 0.12, 0.36));
  const routerBox = new THREE.Mesh(routerGeo, graphiteMat);
  routerBox.position.set(0.58, 1.33, -0.1);
  consoleGroup.add(routerBox);

  const antGeo = track(new THREE.CylinderGeometry(0.014, 0.02, 0.34, 8));
  [-0.18, 0, 0.18].forEach((ax) => {
    const ant = new THREE.Mesh(antGeo, hardwareMat);
    ant.position.set(0.58 + ax, 1.54, -0.2);
    ant.rotation.x = -0.15;
    consoleGroup.add(ant);
  });

  // Angled Control Console Monitor
  const consoleTex = track(createConsoleScreenTexture());
  const consoleMonGeo = track(new THREE.BoxGeometry(0.95, 0.52, 0.05));
  const consoleScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: consoleTex,
      emissiveMap: consoleTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    }),
  );
  const consoleMon = new THREE.Mesh(consoleMonGeo, [
    graphiteMat,
    graphiteMat,
    graphiteMat,
    graphiteMat,
    consoleScreenMat,
    graphiteMat,
  ]);
  consoleMon.position.set(-0.32, 1.54, -0.08);
  consoleMon.rotation.x = -0.22;
  consoleGroup.add(consoleMon);
  root.add(consoleGroup);

  // 24 Dynamic Blinking Switch Port LEDs on Core Switch
  const portCount = 24;
  const portLedGeo = track(new THREE.BoxGeometry(0.042, 0.035, 0.025));
  const portLedInst = new THREE.InstancedMesh(portLedGeo, ledBaseMat, portCount);
  for (let i = 0; i < portCount; i++) {
    const row = i < 12 ? 0 : 1;
    const col = i % 12;
    _dummy.position.set(
      CORE_SWITCH_POS.x - 0.66 + col * 0.115,
      CORE_SWITCH_POS.y + 1.19 - row * 0.065,
      CORE_SWITCH_POS.z + 0.31,
    );
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    portLedInst.setMatrixAt(i, _dummy.matrix);
    portLedInst.setColorAt(i, COLOR_CYAN);
  }
  portLedInst.instanceMatrix.needsUpdate = true;
  portLedInst.instanceColor!.needsUpdate = true;
  portLedInst.computeBoundingSphere();
  root.add(portLedInst);

  // 2 UPS Power Units (Bay A & Bay C)
  const upsPositions = [
    new THREE.Vector3(-7.7, 0.28, -4.4),
    new THREE.Vector3(13.1, 0.28, -4.4),
  ];
  const upsGeo = track(new THREE.BoxGeometry(0.95, 1.65, 0.86));
  const upsStripGeo = track(new THREE.BoxGeometry(0.65, 0.06, 0.04));
  upsPositions.forEach((up) => {
    const ups = new THREE.Mesh(upsGeo, graphiteMat);
    ups.position.set(up.x, up.y + 0.825, up.z);
    ups.castShadow = true;
    const upsLed = new THREE.Mesh(upsStripGeo, cyanStripMat);
    upsLed.position.set(up.x, up.y + 1.38, up.z + 0.44);
    root.add(ups, upsLed);
  });

  // ==============================================================
  // NETWORK CABLES & GLOWING DATA FLOW PACKETS
  // ==============================================================
  const cableCurves: THREE.CatmullRomCurve3[] = [];
  const switchAnchor = new THREE.Vector3(CORE_SWITCH_POS.x, 0.34, CORE_SWITCH_POS.z);

  // Connect bays and each rack via clean floor-edge/overhead spline cables
  RACK_SPECS.forEach((spec, idx) => {
    const rackTop = new THREE.Vector3(spec.pos.x, 2.68, spec.pos.z);
    const trunkMid = new THREE.Vector3(
      spec.pos.x * 0.55,
      idx >= 3 && idx <= 6 ? 2.85 : 0.34,
      -2.9,
    );
    const swTarget = new THREE.Vector3(
      CORE_SWITCH_POS.x + ((idx - 4.5) * 0.14),
      idx >= 3 && idx <= 6 ? 1.15 : 0.34,
      CORE_SWITCH_POS.z,
    );
    const curve = new THREE.CatmullRomCurve3([rackTop, trunkMid, swTarget]);
    cableCurves.push(curve);

    const tubeGeo = track(new THREE.TubeGeometry(curve, 18, 0.022, 6, false));
    const tube = new THREE.Mesh(tubeGeo, cableMat);
    root.add(tube);
  });

  // Horizontal bay trunk cables linking adjacent racks
  const bayLinkPoints: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-13.2, 2.66, -4.4), new THREE.Vector3(-7.7, 1.95, -4.4)],
    [new THREE.Vector3(-2.4, 2.66, -4.4), new THREE.Vector3(2.7, 2.66, -4.4)],
    [new THREE.Vector3(7.4, 2.66, -4.4), new THREE.Vector3(13.1, 1.95, -4.4)],
  ];
  bayLinkPoints.forEach(([a, b]) => {
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 0.12;
    const c = new THREE.CatmullRomCurve3([a, mid, b]);
    const g = track(new THREE.TubeGeometry(c, 12, 0.026, 6, false));
    root.add(new THREE.Mesh(g, cableMat));
  });

  // Data Packet Spheres traveling along cableCurves (30 instances)
  const cablePacketCount = 30;
  const packetGeo = track(new THREE.SphereGeometry(0.055, 8, 8));
  const packetInst = new THREE.InstancedMesh(packetGeo, ledBaseMat, cablePacketCount);
  packetInst.frustumCulled = false;
  for (let i = 0; i < cablePacketCount; i++) {
    packetInst.setColorAt(i, i % 3 === 0 ? COLOR_LIME : COLOR_CYAN);
  }
  packetInst.instanceColor!.needsUpdate = true;
  root.add(packetInst);

  // ==============================================================
  // WI-FI ACCESS POINTS & EXPANDING SIGNAL WAVE RINGS
  // ==============================================================
  const wifiAnchors = [
    new THREE.Vector3(-11.4, 2.75, -4.2),
    new THREE.Vector3(CORE_SWITCH_POS.x + 0.58, CORE_SWITCH_POS.y + 1.85, CORE_SWITCH_POS.z - 0.1),
    new THREE.Vector3(9.2, 2.75, -4.2),
  ];

  const wifiWaves: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    origin: THREE.Vector3;
    phaseOffset: number;
  }> = [];

  const wifiHubGeo = track(new THREE.CylinderGeometry(0.12, 0.16, 0.08, 12));
  const wifiWaveGeo = track(new THREE.TorusGeometry(0.32, 0.022, 8, 28));

  wifiAnchors.forEach((origin, bIdx) => {
    const hub = new THREE.Mesh(wifiHubGeo, cyanStripMat);
    hub.position.copy(origin);
    root.add(hub);

    for (let w = 0; w < 3; w++) {
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Mesh(wifiWaveGeo, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(origin);
      root.add(ring);
      wifiWaves.push({
        mesh: ring,
        mat,
        origin,
        phaseOffset: bIdx * 0.35 + w * 0.33,
      });
    }
  });

  // ==============================================================
  // SERVER <-> AI AGENT TASK DATA FLOW STREAM
  // ==============================================================
  const agentFlowLinks: AgentFlowLink[] = (Object.keys(AGENT_WORKSTATION_ANCHORS) as AgentId[]).map(
    (agentId) => {
      const desk = AGENT_WORKSTATION_ANCHORS[agentId];
      const start = switchAnchor.clone();
      start.y = 1.35;
      const mid = start.clone().lerp(desk, 0.5);
      mid.y += agentId === 'azril_muz' ? 1.5 : 1.15;
      return {
        agentId,
        active: false,
        direction: 'to_agent',
        curve: new THREE.CatmullRomCurve3([start, mid, desk]),
      };
    },
  );

  const agentStreamCount = 48; // 12 particles per agent
  const agentStreamGeo = track(new THREE.SphereGeometry(0.068, 8, 8));
  const agentStreamInst = new THREE.InstancedMesh(agentStreamGeo, ledBaseMat, agentStreamCount);
  agentStreamInst.frustumCulled = false;
  root.add(agentStreamInst);

  // ==============================================================
  // COOLING AIRFLOW & WATER MIST SPRAY PARTICLES
  // ==============================================================
  const mistTex = track(createSoftMistTexture());
  const mistCount = 180;
  const mistPositions = new Float32Array(mistCount * 3);
  const mistVelocities = new Float32Array(mistCount * 3);
  const mistAges = new Float32Array(mistCount);
  const mistMaxAge = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    mistPositions[i * 3 + 1] = -50; // Hidden below floor until assigned to a cooling rack
    mistAges[i] = 99;
    mistMaxAge[i] = 1;
  }
  const mistGeo = track(new THREE.BufferGeometry());
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMat = track(
    new THREE.PointsMaterial({
      map: mistTex,
      color: 0xd8f8ff,
      size: 0.42,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.frustumCulled = false;
  root.add(mistPoints);

  // Ambient subtle cyan cool-air micro particles rising gently near racks
  const coolAirCount = 42;
  const coolPositions = new Float32Array(coolAirCount * 3);
  for (let i = 0; i < coolAirCount; i++) {
    const rack = RACK_SPECS[i % rackCount];
    coolPositions[i * 3] = rack.pos.x + (Math.random() - 0.5) * 1.1;
    coolPositions[i * 3 + 1] = rack.pos.y + 0.3 + Math.random() * 2.2;
    coolPositions[i * 3 + 2] = rack.pos.z + (Math.random() - 0.5) * 1.0;
  }
  const coolGeo = track(new THREE.BufferGeometry());
  coolGeo.setAttribute('position', new THREE.BufferAttribute(coolPositions, 3));
  const coolMat = track(
    new THREE.PointsMaterial({
      map: mistTex,
      color: 0x22d3ee,
      size: 0.22,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  const coolAirPoints = new THREE.Points(coolGeo, coolMat);
  coolAirPoints.frustumCulled = false;
  root.add(coolAirPoints);

  // ==============================================================
  // SELECTION RING & CLICKABLE HITBOXES
  // ==============================================================
  const selRingGeo = track(new THREE.RingGeometry(0.75, 0.92, 32));
  const selRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const selectionRing = new THREE.Mesh(selRingGeo, selRingMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.visible = false;
  root.add(selectionRing);

  const serverHitboxes: THREE.Mesh[] = [];
  const hitboxMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitboxGeo = track(new THREE.BoxGeometry(1.36, 2.55, 1.18));
  RACK_SPECS.forEach((spec) => {
    const hb = new THREE.Mesh(hitboxGeo, hitboxMat);
    hb.position.set(spec.pos.x, spec.pos.y + 1.27, spec.pos.z);
    hb.userData.serverId = spec.id;
    serverHitboxes.push(hb);
    root.add(hb);
  });

  // ==============================================================
  // RUNTIME SIMULATION STATE (Thermal + Backend Agent Integration)
  // ==============================================================
  const runtimes: RackRuntime[] = RACK_SPECS.map((spec, idx) => ({
    spec,
    thermalPhase: 'normal',
    // Stagger initial heating events so only 1-2 racks ever overheat at once
    phaseTimer: 6 + idx * 5.2 + (idx % 3) * 2.5,
    cooldownInterval: 22 + (idx % 4) * 7,
    tempC: spec.baseTemp,
    cpuUsage: spec.baseCpu,
    ramUsage: spec.baseRam,
    netMbps: 140 + idx * 24,
    fanAngle: idx * 0.7,
    agentBusy: false,
    agentHandover: false,
    status: idx === 8 ? 'Idle' : 'Online',
    coolingStatus: 'Normal Airflow',
  }));

  let selectedRackId: string | null = null;
  let lastElapsed = 0;
  let frameCounter = 0;
  let mistCursor = 0;

  scene.add(root);

  function spawnMistBurst(rackPos: THREE.Vector3, count: number): void {
    for (let k = 0; k < count; k++) {
      const idx = mistCursor % mistCount;
      mistCursor++;
      mistPositions[idx * 3] = rackPos.x + (Math.random() - 0.5) * 0.2;
      mistPositions[idx * 3 + 1] = rackPos.y + 2.68;
      mistPositions[idx * 3 + 2] = rackPos.z + 0.36 + (Math.random() - 0.5) * 0.16;

      mistVelocities[idx * 3] = (Math.random() - 0.5) * 0.55;
      mistVelocities[idx * 3 + 1] = -(0.65 + Math.random() * 0.55);
      mistVelocities[idx * 3 + 2] = 0.12 + (Math.random() - 0.5) * 0.45;
      mistAges[idx] = 0;
      mistMaxAge[idx] = 1.15 + Math.random() * 0.65;
    }
  }

  function buildTelemetry(rt: RackRuntime, elapsedSec: number): ServerRackTelemetry {
    return {
      id: rt.spec.id,
      label: rt.spec.label,
      bayLabel: rt.spec.bayLabel,
      assignedAgentId: rt.spec.assignedAgentId,
      assignedAgentName: rt.spec.assignedAgentName,
      status: rt.status,
      cpuUsage: Math.round(rt.cpuUsage),
      ramUsage: Math.round(rt.ramUsage),
      networkTrafficMbps: Math.round(rt.netMbps),
      temperatureC: Math.round(rt.tempC * 10) / 10,
      uptime: formatUptime(rt.spec.baseUptimeHours, elapsedSec),
      coolingStatus: rt.coolingStatus,
      isDemoSimulation: true,
    };
  }

  return {
    serverHitboxes,
    getRackFocusTarget: (rackId: string) => {
      const spec = RACK_SPECS.find((r) => r.id === rackId);
      if (!spec) return null;
      return {
        cameraPosition: new THREE.Vector3(spec.pos.x + 2.2, spec.pos.y + 2.1, spec.pos.z + 4.4),
        target: new THREE.Vector3(spec.pos.x, spec.pos.y + 1.25, spec.pos.z),
      };
    },
    getClusterFocusTarget: () => ({
      cameraPosition: new THREE.Vector3(0.4, 3.6, 4.8),
      target: new THREE.Vector3(0.2, 1.4, -4.2),
    }),
    getRackTelemetry: (rackId: string) => {
      const rt = runtimes.find((r) => r.spec.id === rackId);
      return rt ? buildTelemetry(rt, lastElapsed) : null;
    },
    getAllTelemetry: () => runtimes.map((rt) => buildTelemetry(rt, lastElapsed)),
    selectRack: (rackId: string | null) => {
      selectedRackId = rackId;
      const spec = RACK_SPECS.find((r) => r.id === rackId);
      if (spec) {
        selectionRing.position.set(spec.pos.x, spec.pos.y + 0.03, spec.pos.z);
        selectionRing.visible = true;
      } else {
        selectionRing.visible = false;
      }
    },
    syncFromAgents: (agents: AgentProfile[], activeTaskStatus: TaskStatus | null) => {
      const statusMap = new Map<AgentId, AgentProfile>();
      agents.forEach((a) => statusMap.set(a.agent_id, a));

      for (const link of agentFlowLinks) {
        const prof = statusMap.get(link.agentId);
        if (!prof) {
          link.active = false;
          continue;
        }
        if (prof.status === 'working' || prof.status === 'revising') {
          link.active = true;
          link.direction = 'to_agent';
        } else if (
          prof.status === 'handover' ||
          prof.status === 'celebrating' ||
          activeTaskStatus === 'completed'
        ) {
          link.active = true;
          link.direction = 'to_server';
        } else {
          link.active = false;
        }
      }

      for (const rt of runtimes) {
        const prof = statusMap.get(rt.spec.assignedAgentId);
        rt.agentBusy = Boolean(prof && (prof.status === 'working' || prof.status === 'revising'));
        rt.agentHandover = Boolean(
          prof && (prof.status === 'handover' || prof.status === 'celebrating'),
        );
      }
    },
    update: (delta: number, elapsed: number, cameraPos: THREE.Vector3, reducedQuality: boolean) => {
      const dt = Math.min(delta, 0.05);
      lastElapsed = elapsed;
      frameCounter++;

      const distToCluster = cameraPos.distanceTo(_clusterCenter);
      const farOrLow = reducedQuality || distToCluster > 52;
      const heavyUpdateTick = !farOrLow || frameCounter % 2 === 0;

      // 1. Update each rack's thermal + utilization state machine & fan/LED matrices
      for (let r = 0; r < rackCount; r++) {
        const rt = runtimes[r];
        rt.phaseTimer -= dt;

        // Thermal cycle state machine
        if (rt.thermalPhase === 'normal' && rt.phaseTimer <= 0) {
          rt.thermalPhase = 'heating';
          rt.phaseTimer = 4.6;
        } else if (rt.thermalPhase === 'heating' && rt.phaseTimer <= 0) {
          rt.thermalPhase = 'mist_cooling';
          rt.phaseTimer = 5.0;
        } else if (rt.thermalPhase === 'mist_cooling' && rt.phaseTimer <= 0) {
          rt.thermalPhase = 'cooldown';
          rt.phaseTimer = 3.8;
        } else if (rt.thermalPhase === 'cooldown' && rt.phaseTimer <= 0) {
          rt.thermalPhase = 'normal';
          rt.phaseTimer = rt.cooldownInterval + Math.random() * 10;
        }

        // Compute target telemetry smoothly
        const wave = Math.sin(elapsed * 0.9 + r * 1.3) * 4;
        let targetTemp = rt.spec.baseTemp + (rt.agentBusy ? 10 : 0) + wave * 0.4;
        let targetCpu = rt.spec.baseCpu + (rt.agentBusy ? 46 : 0) + wave;
        let targetRam = rt.spec.baseRam + (rt.agentBusy ? 22 : 0) + wave * 0.4;
        let targetNet = (rt.agentBusy ? 620 : rt.agentHandover ? 780 : 120) + r * 18 + wave * 12;

        if (rt.thermalPhase === 'heating') {
          targetTemp = 76 + Math.sin(elapsed * 3) * 2;
          targetCpu = Math.max(targetCpu, 86);
          rt.status = 'Warning';
          rt.coolingStatus = 'High RPM Fan';
        } else if (rt.thermalPhase === 'mist_cooling') {
          targetTemp = 88 - (1 - rt.phaseTimer / 5.0) * 18;
          targetCpu = Math.max(targetCpu, 78);
          rt.status = 'Warning';
          rt.coolingStatus = 'Water Mist Active';
          if (heavyUpdateTick) {
            spawnMistBurst(rt.spec.pos, reducedQuality ? 1 : 3);
          }
        } else if (rt.thermalPhase === 'cooldown') {
          targetTemp = 48;
          rt.status = rt.agentBusy ? 'Processing' : 'Online';
          rt.coolingStatus = 'Cooldown';
        } else {
          rt.status = rt.agentBusy
            ? 'Processing'
            : r === 8 && !rt.agentHandover
              ? 'Idle'
              : 'Online';
          rt.coolingStatus = rt.agentBusy ? 'High RPM Fan' : 'Normal Airflow';
        }

        rt.tempC = THREE.MathUtils.damp(rt.tempC, targetTemp, 2.2, dt);
        rt.cpuUsage = THREE.MathUtils.clamp(THREE.MathUtils.damp(rt.cpuUsage, targetCpu, 3, dt), 6, 99);
        rt.ramUsage = THREE.MathUtils.clamp(THREE.MathUtils.damp(rt.ramUsage, targetRam, 2.5, dt), 18, 96);
        rt.netMbps = Math.max(24, THREE.MathUtils.damp(rt.netMbps, targetNet, 3, dt));

        // Rotate fans faster during Processing or Cooling
        const fanSpeed =
          rt.thermalPhase === 'mist_cooling' || rt.thermalPhase === 'heating'
            ? 19
            : rt.agentBusy
              ? 13
              : 7;
        rt.fanAngle += fanSpeed * dt;

        if (heavyUpdateTick) {
          const p = rt.spec.pos;

          // Update 2 fan rotor instances (top horizontal exhaust + lower front vertical intake)
          _dummy.position.set(p.x, p.y + 2.42, p.z);
          _dummy.rotation.set(Math.PI / 2, 0, rt.fanAngle);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          fanInst.setMatrixAt(r * 2, _dummy.matrix);

          _dummy.position.set(p.x, p.y + 0.26, p.z + 0.49);
          _dummy.rotation.set(0, 0, rt.fanAngle);
          _dummy.updateMatrix();
          fanInst.setMatrixAt(r * 2 + 1, _dummy.matrix);

          // Update top thermal status bar color (Green -> Yellow -> Red)
          if (rt.thermalPhase === 'mist_cooling' || rt.tempC >= 79) {
            statusBarInst.setColorAt(r, COLOR_RED);
          } else if (rt.thermalPhase === 'heating' || rt.tempC >= 60) {
            statusBarInst.setColorAt(r, COLOR_YELLOW);
          } else if (rt.agentBusy) {
            statusBarInst.setColorAt(r, COLOR_BLUE);
          } else {
            statusBarInst.setColorAt(r, COLOR_GREEN);
          }

          // Update 8 multi-color blinking LEDs on rack blade fronts
          for (let l = 0; l < ledsPerRack; l++) {
            const bladeIdx = l % bladesPerRack;
            const colSide = l < 4 ? -0.34 : 0.34;
            _dummy.position.set(
              p.x + colSide + (l % 2 === 0 ? -0.05 : 0.05),
              p.y + 0.34 + bladeIdx * 0.27,
              p.z + 0.45,
            );
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            ledInst.setMatrixAt(r * ledsPerRack + l, _dummy.matrix);

            const blink = Math.sin(elapsed * (4.2 + l * 1.1) + r * 1.9) > -0.25;
            if (!blink) {
              ledInst.setColorAt(r * ledsPerRack + l, COLOR_DIM);
            } else if (rt.thermalPhase === 'mist_cooling' && l % 2 === 0) {
              ledInst.setColorAt(r * ledsPerRack + l, COLOR_RED);
            } else if (rt.thermalPhase === 'heating' && l % 2 === 0) {
              ledInst.setColorAt(r * ledsPerRack + l, COLOR_YELLOW);
            } else if (l === 0 || l === 4) {
              ledInst.setColorAt(r * ledsPerRack + l, COLOR_GREEN);
            } else if (l === 1 || l === 5) {
              ledInst.setColorAt(r * ledsPerRack + l, rt.agentBusy ? COLOR_LIME : COLOR_BLUE);
            } else if (l === 2) {
              ledInst.setColorAt(r * ledsPerRack + l, COLOR_CYAN);
            } else {
              ledInst.setColorAt(r * ledsPerRack + l, l === 6 ? COLOR_YELLOW : COLOR_BLUE);
            }
          }
        }
      }

      if (heavyUpdateTick) {
        fanInst.instanceMatrix.needsUpdate = true;
        ledInst.instanceMatrix.needsUpdate = true;
        if (ledInst.instanceColor) ledInst.instanceColor.needsUpdate = true;
        if (statusBarInst.instanceColor) statusBarInst.instanceColor.needsUpdate = true;

        // 2. Dynamic Core Switch Port Blinking
        for (let i = 0; i < portCount; i++) {
          const on = Math.sin(elapsed * (6 + (i % 5) * 1.7) + i * 2.1) > -0.15;
          if (!on) {
            portLedInst.setColorAt(i, COLOR_DIM);
          } else if (i % 6 === 0) {
            portLedInst.setColorAt(i, COLOR_YELLOW);
          } else if (i % 3 === 0) {
            portLedInst.setColorAt(i, COLOR_LIME);
          } else {
            portLedInst.setColorAt(i, COLOR_GREEN);
          }
        }
        if (portLedInst.instanceColor) portLedInst.instanceColor.needsUpdate = true;
      }

      // 3. Cable Data Packets flowing along network splines
      if (heavyUpdateTick) {
        for (let i = 0; i < cablePacketCount; i++) {
          const curve = cableCurves[i % cableCurves.length];
          const speed = 0.24 + (i % 4) * 0.06;
          const t = (elapsed * speed + i * 0.27) % 1;
          curve.getPointAt(t, _vecA);
          _dummy.position.copy(_vecA);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(0.85);
          _dummy.updateMatrix();
          packetInst.setMatrixAt(i, _dummy.matrix);
        }
        packetInst.instanceMatrix.needsUpdate = true;
      }

      // 4. Wi-Fi Signal Rings pulsing gently
      for (const w of wifiWaves) {
        const cycle = (elapsed * 0.42 + w.phaseOffset) % 1;
        const scale = 0.35 + cycle * 2.15;
        w.mesh.scale.set(scale, scale, 1);
        w.mesh.position.y = w.origin.y + cycle * 0.42;
        w.mat.opacity = Math.max(0, (1 - cycle) * 0.52);
      }

      // 5. Server <-> AI Agent Live Task Data Stream Particles
      for (let i = 0; i < agentStreamCount; i++) {
        const link = agentFlowLinks[i % agentFlowLinks.length];
        const localIdx = Math.floor(i / agentFlowLinks.length);
        if (!link.active) {
          _dummy.position.set(0, -40, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          agentStreamInst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const phase = (elapsed * 0.55 + localIdx / 12) % 1;
        const t = link.direction === 'to_agent' ? phase : 1 - phase;
        link.curve.getPointAt(t, _vecB);
        _dummy.position.copy(_vecB);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        agentStreamInst.setMatrixAt(i, _dummy.matrix);

        _color.copy(link.direction === 'to_agent' ? COLOR_CYAN : COLOR_LIME);
        agentStreamInst.setColorAt(i, _color);
      }
      agentStreamInst.instanceMatrix.needsUpdate = true;
      if (agentStreamInst.instanceColor) agentStreamInst.instanceColor.needsUpdate = true;

      // 6. Water Mist Spray Dissipation Physics
      let mistDirty = false;
      for (let i = 0; i < mistCount; i++) {
        if (mistAges[i] < mistMaxAge[i]) {
          mistAges[i] += dt;
          if (mistAges[i] >= mistMaxAge[i]) {
            mistPositions[i * 3 + 1] = -50;
          } else {
            mistPositions[i * 3] += mistVelocities[i * 3] * dt;
            mistPositions[i * 3 + 1] += mistVelocities[i * 3 + 1] * dt;
            mistPositions[i * 3 + 2] += mistVelocities[i * 3 + 2] * dt;
            mistVelocities[i * 3] *= 0.985;
            mistVelocities[i * 3 + 2] *= 0.985;
          }
          mistDirty = true;
        }
      }
      if (mistDirty) {
        mistGeo.attributes.position.needsUpdate = true;
      }

      // 7. Gentle Cyan Cold-Air Airflow Particles
      if (!reducedQuality && heavyUpdateTick) {
        coolAirPoints.visible = true;
        for (let i = 0; i < coolAirCount; i++) {
          coolPositions[i * 3 + 1] += (0.28 + (i % 3) * 0.08) * dt;
          coolPositions[i * 3] += Math.sin(elapsed * 1.4 + i) * 0.06 * dt;
          if (coolPositions[i * 3 + 1] > 2.95) {
            const rack = RACK_SPECS[i % rackCount];
            coolPositions[i * 3] = rack.pos.x + (Math.random() - 0.5) * 1.1;
            coolPositions[i * 3 + 1] = rack.pos.y + 0.28;
            coolPositions[i * 3 + 2] = rack.pos.z + (Math.random() - 0.5) * 1.0;
          }
        }
        coolGeo.attributes.position.needsUpdate = true;
      } else if (reducedQuality) {
        coolAirPoints.visible = false;
      }

      // 8. Selection Ring subtle rotation
      if (selectedRackId && selectionRing.visible) {
        selectionRing.rotation.z = elapsed * 1.5;
      }
    },
    dispose: () => {
      scene.remove(root);
      disposables.forEach((d) => d.dispose());
    },
  };
}
