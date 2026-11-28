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
import { buildOutdoorEnvironment, type OutdoorEnvironmentHandle } from './EnvironmentBuilder';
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
  private envHandle!: OutdoorEnvironmentHandle;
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

  // Touch gesture smoothing state (accumulated atomically from TouchEvent)
  private touchThetaDelta = 0;
  private touchPhiDelta = 0;
  private touchLogZoomDelta = 0;
  private touchPanDeltaX = 0;
  private touchPanDeltaY = 0;
  private readonly _touchSpherical = new THREE.Spherical();
  private readonly _touchOffset = new THREE.Vector3();
  private readonly _touchRight = new THREE.Vector3();
  private readonly _touchUp = new THREE.Vector3();
  private readonly _touchPanVec = new THREE.Vector3();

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
      const dom = this.renderer.domElement;
      dom.style.display = 'block';
      dom.style.touchAction = 'none';
      dom.style.userSelect = 'none';
      const vendorStyle = dom.style as CSSStyleDeclaration & {
        webkitUserSelect?: string;
        webkitTouchCallout?: string;
      };
      vendorStyle.webkitUserSelect = 'none';
      vendorStyle.webkitTouchCallout = 'none';
      this.container.appendChild(dom);

      dom.addEventListener('webglcontextlost', (e) => {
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
    this.scene.fog = new THREE.FogExp2(0x090d14, 0.0042);

    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 420);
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

    // OrbitControls (Desktop Mouse/Wheel + Touch configuration)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.9;
    this.controls.zoomSpeed = 1.05;
    this.controls.panSpeed = 1.0;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 68;
    this.controls.minPolarAngle = 0.08;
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

  private handleTapSelect(clientX: number, clientY: number): void {
    const dom = this.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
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
  }

  private handleRoomFocusAt(clientX: number, clientY: number): void {
    const dom = this.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.roomHitboxes, false);
    if (hits.length > 0) {
      const roomId = hits[0].object.userData.roomId as RoomId | undefined;
      if (roomId) {
        this.focusRoom(roomId);
        this.callbacks.onFocusRoom?.(roomId);
      }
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

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(this.container);

    // Prevent OrbitControls' PointerEvent handlers from processing touch pointers
    // (we use atomic TouchEvents below so multi-touch never suffers stale pointers or pinch-end jerks)
    const blockTouchPointerForOrbit = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        e.stopImmediatePropagation();
      }
    };

    let downPos = { x: 0, y: 0 };
    let lastTouchTime = 0;

    const onMousePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onClick = (e: MouseEvent) => {
      // Ignore synthetic click events triggered shortly after touch gestures
      if (performance.now() - lastTouchTime < 450) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      this.handleTapSelect(e.clientX, e.clientY);
    };

    const onDblClick = (e: MouseEvent) => {
      if (performance.now() - lastTouchTime < 450) return;
      this.handleRoomFocusAt(e.clientX, e.clientY);
    };

    // Atomic Mobile Touch Controller (1-finger Rotate, 2-finger Pinch Zoom & Pan)
    let lastSingle = { x: 0, y: 0 };
    let lastMid = { x: 0, y: 0 };
    let lastPinchDist = 0;
    let lastTwoFingerTime = 0;
    let tapStartPos = { x: 0, y: 0 };
    let tapMaxTouches = 0;
    let tapMoved = false;
    let lastTapTime = 0;
    let lastTapPos = { x: 0, y: 0 };

    const resetTouchGestureState = () => {
      lastPinchDist = 0;
      tapMaxTouches = 0;
      tapMoved = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      lastTouchTime = performance.now();
      this.camTransitionActive = false;

      const count = e.touches.length;
      if (count === 1) {
        const t = e.touches[0];
        lastSingle = { x: t.clientX, y: t.clientY };
        lastPinchDist = 0;
        tapStartPos = { x: t.clientX, y: t.clientY };
        tapMaxTouches = Math.max(tapMaxTouches, 1);
        tapMoved = false;
      } else if (count >= 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        tapMaxTouches = Math.max(tapMaxTouches, 2);
        tapMoved = true;
        lastTwoFingerTime = performance.now();
        lastPinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        lastMid = {
          x: (t0.clientX + t1.clientX) * 0.5,
          y: (t0.clientY + t1.clientY) * 0.5,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      lastTouchTime = performance.now();
      this.camTransitionActive = false;

      const count = e.touches.length;
      if (count === 1 && this.controls.touches.ONE === THREE.TOUCH.ROTATE && this.controls.enableRotate) {
        const t = e.touches[0];

        // Suppress brief 1-finger residual movement right after lifting a 2-finger pinch
        if (performance.now() - lastTwoFingerTime < 120) {
          lastSingle = { x: t.clientX, y: t.clientY };
          return;
        }

        const dx = t.clientX - lastSingle.x;
        const dy = t.clientY - lastSingle.y;
        lastSingle = { x: t.clientX, y: t.clientY };

        if (Math.hypot(t.clientX - tapStartPos.x, t.clientY - tapStartPos.y) > 10) {
          tapMoved = true;
        }

        // Guard against sudden pointer-swap jumps
        if (Math.hypot(dx, dy) > 140) return;

        const refSize = Math.max(240, Math.min(dom.clientWidth, dom.clientHeight));
        const rotScale = (2 * Math.PI * this.controls.rotateSpeed) / refSize;
        this.touchThetaDelta -= dx * rotScale;
        this.touchPhiDelta -= dy * rotScale;
      } else if (count >= 2 && this.controls.touches.TWO === THREE.TOUCH.DOLLY_PAN) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        lastTwoFingerTime = performance.now();
        tapMoved = true;

        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const midX = (t0.clientX + t1.clientX) * 0.5;
        const midY = (t0.clientY + t1.clientY) * 0.5;

        // Pinch to Zoom (smooth log-space scaling with zero focal drift)
        if (this.controls.enableZoom && lastPinchDist >= 12 && dist >= 12) {
          const rawRatio = lastPinchDist / dist;
          const clampedRatio = Math.max(0.75, Math.min(1.35, rawRatio));
          this.touchLogZoomDelta += Math.log(clampedRatio) * this.controls.zoomSpeed;
        }

        // Two-Finger Pan (tracks exact midpoint of both fingers)
        if (this.controls.enablePan && lastPinchDist > 0) {
          const panDx = midX - lastMid.x;
          const panDy = midY - lastMid.y;
          if (Math.hypot(panDx, panDy) < 120) {
            this.touchPanDeltaX += panDx * this.controls.panSpeed;
            this.touchPanDeltaY += panDy * this.controls.panSpeed;
          }
        }

        lastPinchDist = dist;
        lastMid = { x: midX, y: midY };
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      lastTouchTime = performance.now();

      if (e.touches.length === 1) {
        // Re-anchor remaining finger smoothly when going from 2 -> 1 finger
        const remaining = e.touches[0];
        lastSingle = { x: remaining.clientX, y: remaining.clientY };
        lastPinchDist = 0;
        lastTwoFingerTime = performance.now();
        return;
      }

      if (e.touches.length === 0) {
        const wasSingleCleanTap =
          e.type === 'touchend' && tapMaxTouches === 1 && !tapMoved && e.changedTouches.length === 1;
        if (wasSingleCleanTap) {
          const t = e.changedTouches[0];
          const now = performance.now();
          const tapDist = Math.hypot(t.clientX - lastTapPos.x, t.clientY - lastTapPos.y);
          if (now - lastTapTime < 300 && tapDist < 28) {
            this.handleRoomFocusAt(t.clientX, t.clientY);
            lastTapTime = 0;
          } else {
            this.handleTapSelect(t.clientX, t.clientY);
            lastTapTime = now;
            lastTapPos = { x: t.clientX, y: t.clientY };
          }
        }
        resetTouchGestureState();
      }
    };

    const preventIosGesture = (e: Event) => {
      e.preventDefault();
    };

    const onVisibility = () => {
      this.tabHidden = document.hidden;
      if (this.tabHidden) {
        resetTouchGestureState();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.addEventListener('blur', resetTouchGestureState);
    dom.addEventListener('pointerdown', blockTouchPointerForOrbit, { capture: true });
    dom.addEventListener('pointermove', blockTouchPointerForOrbit, { capture: true });
    dom.addEventListener('pointerup', blockTouchPointerForOrbit, { capture: true });
    dom.addEventListener('pointercancel', blockTouchPointerForOrbit, { capture: true });
    dom.addEventListener('pointerdown', onMousePointerDown);
    dom.addEventListener('click', onClick);
    dom.addEventListener('dblclick', onDblClick);
    dom.addEventListener('touchstart', onTouchStart, { passive: false });
    dom.addEventListener('touchmove', onTouchMove, { passive: false });
    dom.addEventListener('touchend', onTouchEnd, { passive: false });
    dom.addEventListener('touchcancel', onTouchEnd, { passive: false });
    dom.addEventListener('gesturestart', preventIosGesture, { passive: false });
    dom.addEventListener('gesturechange', preventIosGesture, { passive: false });
    dom.addEventListener('gestureend', preventIosGesture, { passive: false });
    document.addEventListener('visibilitychange', onVisibility);

    this.cleanupListeners = () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('blur', resetTouchGestureState);
      dom.removeEventListener('pointerdown', blockTouchPointerForOrbit, { capture: true });
      dom.removeEventListener('pointermove', blockTouchPointerForOrbit, { capture: true });
      dom.removeEventListener('pointerup', blockTouchPointerForOrbit, { capture: true });
      dom.removeEventListener('pointercancel', blockTouchPointerForOrbit, { capture: true });
      dom.removeEventListener('pointerdown', onMousePointerDown);
      dom.removeEventListener('click', onClick);
      dom.removeEventListener('dblclick', onDblClick);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      dom.removeEventListener('touchcancel', onTouchEnd);
      dom.removeEventListener('gesturestart', preventIosGesture);
      dom.removeEventListener('gesturechange', preventIosGesture);
      dom.removeEventListener('gestureend', preventIosGesture);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  private applyTouchCameraDeltas(delta: number): void {
    const hasTouchDelta =
      Math.abs(this.touchThetaDelta) > 1e-5 ||
      Math.abs(this.touchPhiDelta) > 1e-5 ||
      Math.abs(this.touchLogZoomDelta) > 1e-5 ||
      Math.abs(this.touchPanDeltaX) > 1e-4 ||
      Math.abs(this.touchPanDeltaY) > 1e-4;

    if (!hasTouchDelta) return;

    const alpha = this.controls.enableDamping
      ? Math.min(1, 1 - Math.exp(-16 * Math.max(delta, 0.001)))
      : 1;

    const stepTheta = this.touchThetaDelta * alpha;
    const stepPhi = this.touchPhiDelta * alpha;
    const stepLogZoom = this.touchLogZoomDelta * alpha;
    const stepPanX = this.touchPanDeltaX * alpha;
    const stepPanY = this.touchPanDeltaY * alpha;

    this.touchThetaDelta -= stepTheta;
    this.touchPhiDelta -= stepPhi;
    this.touchLogZoomDelta -= stepLogZoom;
    this.touchPanDeltaX -= stepPanX;
    this.touchPanDeltaY -= stepPanY;

    // 1. Apply Two-Finger Pan in screen space before orbit spherical transform
    if (Math.abs(stepPanX) > 1e-5 || Math.abs(stepPanY) > 1e-5) {
      const h = Math.max(this.renderer.domElement.clientHeight, 240);
      this._touchOffset.copy(this.camera.position).sub(this.controls.target);
      const targetDistance =
        this._touchOffset.length() * Math.tan(((this.camera.fov / 2) * Math.PI) / 180);

      this.camera.updateMatrix();
      this._touchRight.setFromMatrixColumn(this.camera.matrix, 0);
      this._touchUp.setFromMatrixColumn(this.camera.matrix, 1);

      this._touchPanVec
        .copy(this._touchRight)
        .multiplyScalar((-2 * stepPanX * targetDistance) / h)
        .addScaledVector(this._touchUp, (2 * stepPanY * targetDistance) / h);

      this.controls.target.add(this._touchPanVec);
      this.camera.position.add(this._touchPanVec);

      // Keep pan target within reasonable bounds around the building plaza
      const clampedX = Math.max(-36, Math.min(36, this.controls.target.x));
      const clampedY = Math.max(0.5, Math.min(16, this.controls.target.y));
      const clampedZ = Math.max(-36, Math.min(36, this.controls.target.z));
      const corrX = clampedX - this.controls.target.x;
      const corrY = clampedY - this.controls.target.y;
      const corrZ = clampedZ - this.controls.target.z;
      if (corrX !== 0 || corrY !== 0 || corrZ !== 0) {
        this.controls.target.set(clampedX, clampedY, clampedZ);
        this.camera.position.x += corrX;
        this.camera.position.y += corrY;
        this.camera.position.z += corrZ;
      }
    }

    // 2. Apply 1-Finger Rotate + 2-Finger Pinch Zoom smoothly in spherical coords around target
    this._touchOffset.copy(this.camera.position).sub(this.controls.target);
    this._touchSpherical.setFromVector3(this._touchOffset);
    this._touchSpherical.theta += stepTheta;

    const nextPhi = this._touchSpherical.phi + stepPhi;
    if (nextPhi <= this.controls.minPolarAngle) {
      this._touchSpherical.phi = this.controls.minPolarAngle;
      if (this.touchPhiDelta < 0) this.touchPhiDelta = 0;
    } else if (nextPhi >= this.controls.maxPolarAngle) {
      this._touchSpherical.phi = this.controls.maxPolarAngle;
      if (this.touchPhiDelta > 0) this.touchPhiDelta = 0;
    } else {
      this._touchSpherical.phi = nextPhi;
    }

    const nextRadius = this._touchSpherical.radius * Math.exp(stepLogZoom);
    if (nextRadius <= this.controls.minDistance) {
      this._touchSpherical.radius = this.controls.minDistance;
      if (this.touchLogZoomDelta < 0) this.touchLogZoomDelta = 0;
    } else if (nextRadius >= this.controls.maxDistance) {
      this._touchSpherical.radius = this.controls.maxDistance;
      if (this.touchLogZoomDelta > 0) this.touchLogZoomDelta = 0;
    } else {
      this._touchSpherical.radius = nextRadius;
    }

    this._touchSpherical.makeSafe();

    this._touchOffset.setFromSpherical(this._touchSpherical);
    this.camera.position.copy(this.controls.target).add(this._touchOffset);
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
      const delta = Math.min(rawDelta, 0.05);
      const elapsed = this.clock.getElapsedTime();

      if (this.camTransitionActive) {
        this.touchThetaDelta = 0;
        this.touchPhiDelta = 0;
        this.touchLogZoomDelta = 0;
        this.touchPanDeltaX = 0;
        this.touchPanDeltaY = 0;

        const k = 4.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, k, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, k, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, k, delta);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, k, delta);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, k, delta);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, k, delta);

        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.08 &&
          this.controls.target.distanceTo(this.desiredTarget) < 0.08
        ) {
          this.camTransitionActive = false;
        }
      } else {
        this.applyTouchCameraDeltas(delta);
      }

      this.animController.update(delta, elapsed, this.quality === 'LOW');
      this.buildingHandles.updateDynamicElements(elapsed, this.activePrinter);
      this.serverCluster.update(delta, elapsed, this.camera.position, this.quality === 'LOW');
      this.envHandle.update?.(elapsed);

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
