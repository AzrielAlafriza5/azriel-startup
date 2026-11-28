import * as THREE from 'three';
import type { AgentId, RoomId } from '../types/company';
import {
  createMonitorScreenCanvas,
  makeInteriorFloorTexture,
  makeSignageTexture,
  makeWhiteboardTexture,
  updateMonitorScreenTexture,
} from './ProceduralTextures';

export interface MonitorHandle {
  agentId: AgentId;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

export interface RoomFocusTarget {
  roomId: RoomId;
  label: string;
  cameraPosition: THREE.Vector3;
  target: THREE.Vector3;
}

export interface BuildingHandles {
  monitors: Record<AgentId, MonitorHandle>;
  roomHitboxes: THREE.Mesh[];
  roomTargets: Record<RoomId, RoomFocusTarget>;
  updateDynamicElements: (elapsed: number, activePrinter: boolean) => void;
  dispose: () => void;
}

export const ROOM_TARGETS: Record<RoomId, RoomFocusTarget> = {
  admin: {
    roomId: 'admin',
    label: 'Administration Room (AZRIL AL)',
    cameraPosition: new THREE.Vector3(-10, 4.2, 13.5),
    target: new THREE.Vector3(-10, 1.3, 4.2),
  },
  research: {
    roomId: 'research',
    label: 'Research Room (MANSUER)',
    cameraPosition: new THREE.Vector3(0, 4.2, 13.5),
    target: new THREE.Vector3(0, 1.3, 4.2),
  },
  production: {
    roomId: 'production',
    label: 'Document Production Room (ANDIK)',
    cameraPosition: new THREE.Vector3(10, 4.2, 13.5),
    target: new THREE.Vector3(10, 1.3, 4.2),
  },
  qc: {
    roomId: 'qc',
    label: 'Quality Control Room (AZRIL MUZ)',
    cameraPosition: new THREE.Vector3(-10, 8.2, 6.2),
    target: new THREE.Vector3(-10, 5.8, -3.5),
  },
  meeting: {
    roomId: 'meeting',
    label: 'Meeting Room',
    cameraPosition: new THREE.Vector3(0, 8.2, 6.2),
    target: new THREE.Vector3(0, 5.8, -3.5),
  },
  break: {
    roomId: 'break',
    label: 'Break Room',
    cameraPosition: new THREE.Vector3(10, 8.2, 6.2),
    target: new THREE.Vector3(10, 5.8, -3.5),
  },
};

export function buildGlassOfficeBuilding(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean,
): BuildingHandles {
  const root = new THREE.Group();
  root.name = 'AzrielGlassOffice';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials
  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18202c,
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e141e,
      metalness: 0.65,
      roughness: 0.45,
    }),
  );
  const limeGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0xa3e635,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    }),
  );
  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    }),
  );
  const warmLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff1d6,
      emissive: 0xffd79e,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    }),
  );

  // Cyan-tinted architectural glass (sorted after interior via renderOrder + depthWrite: false)
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7ce7f7,
      metalness: 0.08,
      roughness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 0.22,
      transmission: 0, // Keep interior crisp across all GPUs without double-pass refraction blur
      ior: 1.5,
      reflectivity: 0.85,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const partitionGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xa5f3fc,
      metalness: 0.05,
      roughness: 0.1,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Floor slabs
  const groundTex = track(makeInteriorFloorTexture(maxAniso, false));
  const woodTex = track(makeInteriorFloorTexture(maxAniso, true));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.52,
      metalness: 0.15,
    }),
  );
  const breakFloorMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  // Ground floor slab (31 x 18)
  const gfSlabGeo = track(new THREE.BoxGeometry(31, 0.28, 18));
  const gfSlab = new THREE.Mesh(gfSlabGeo, floorMat);
  gfSlab.position.set(0, 0.14, 0.5);
  gfSlab.receiveShadow = true;
  root.add(gfSlab);

  // Entrance exterior steps
  const stepMat = steelMat;
  for (let i = 0; i < 3; i++) {
    const stepGeo = track(new THREE.BoxGeometry(6.8 + i * 0.6, 0.09, 0.85));
    const step = new THREE.Mesh(stepGeo, stepMat);
    step.position.set(0, 0.045 + (2 - i) * 0.09, 9.75 + i * 0.65);
    step.receiveShadow = true;
    root.add(step);
  }

  // Upper Mezzanine Slab (rear half: z = -8.5 to z = 0.5, plus open balcony terrace on front-right!)
  const ufSlabGeo = track(new THREE.BoxGeometry(31, 0.3, 9.5));
  const ufSlab = new THREE.Mesh(ufSlabGeo, floorMat);
  ufSlab.position.set(0, 4.5, -3.75);
  ufSlab.receiveShadow = true;
  ufSlab.castShadow = true;
  root.add(ufSlab);

  // Break room warm wood floor overlay (x = 5.2..15.2, z = -8.3..0.8)
  const breakFloorGeo = track(new THREE.BoxGeometry(10.1, 0.04, 9.1));
  const breakFloor = new THREE.Mesh(breakFloorGeo, breakFloorMat);
  breakFloor.position.set(10.2, 4.67, -3.75);
  breakFloor.receiveShadow = true;
  root.add(breakFloor);

  // Open cantilever architectural balcony terrace outside Break Room (x = 7.5..15.3, z = 1..4.8)
  const balconyGeo = track(new THREE.BoxGeometry(8.2, 0.24, 3.8));
  const balcony = new THREE.Mesh(balconyGeo, steelMat);
  balcony.position.set(11.3, 4.5, 2.8);
  balcony.castShadow = true;
  balcony.receiveShadow = true;
  root.add(balcony);

  // Balcony glass railings
  const railGeo = track(new THREE.BoxGeometry(8.2, 1.0, 0.06));
  const balconyRail = new THREE.Mesh(railGeo, glassMat);
  balconyRail.position.set(11.3, 5.12, 4.68);
  balconyRail.renderOrder = 14;
  root.add(balconyRail);

  const sideRailGeo = track(new THREE.BoxGeometry(0.06, 1.0, 3.8));
  const balconySideRail = new THREE.Mesh(sideRailGeo, glassMat);
  balconySideRail.position.set(15.36, 5.12, 2.8);
  balconySideRail.renderOrder = 14;
  root.add(balconySideRail);

  // Structural dark graphite steel columns (perimeter & bay dividers)
  const colGeo = track(new THREE.BoxGeometry(0.38, 9.2, 0.38));
  const colXs = [-15.3, -5.1, 5.1, 15.3];
  const colZs = [-8.3, 0.6, 9.3];
  for (const x of colXs) {
    for (const z of colZs) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(x, 4.7, z);
      col.castShadow = true;
      root.add(col);
    }
  }

  // Horizontal facade perimeter beams (mid & roof)
  const beamXGeo = track(new THREE.BoxGeometry(31.2, 0.32, 0.36));
  [4.5, 9.25].forEach((y) => {
    [-8.3, 9.3].forEach((z) => {
      const beam = new THREE.Mesh(beamXGeo, steelMat);
      beam.position.set(0, y, z);
      root.add(beam);
    });
  });

  const beamZGeo = track(new THREE.BoxGeometry(0.36, 0.32, 18.0));
  [4.5, 9.25].forEach((y) => {
    [-15.3, 15.3].forEach((x) => {
      const beam = new THREE.Mesh(beamZGeo, steelMat);
      beam.position.set(x, y, 0.5);
      root.add(beam);
    });
  });

  // Futuristic cantilevered roof structure + skylight truss
  const roofGeo = track(new THREE.BoxGeometry(32.4, 0.45, 19.2));
  const roof = new THREE.Mesh(roofGeo, darkTrimMat);
  roof.position.set(0, 9.5, 0.5);
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);

  // Roof glowing accent trims (lime & cyan architectural edge lines)
  const roofLimeGeo = track(new THREE.BoxGeometry(32.5, 0.09, 0.1));
  const roofLimeFront = new THREE.Mesh(roofLimeGeo, limeGlowMat);
  roofLimeFront.position.set(0, 9.65, 10.12);
  root.add(roofLimeFront);

  const roofCyanFront = new THREE.Mesh(roofLimeGeo, cyanGlowMat);
  roofCyanFront.position.set(0, 4.65, 9.48);
  root.add(roofCyanFront);

  // Rooftop 3D Signage: "AZRIEL STARTUP" + "YOUR AI WORKFORCE"
  const signTex = track(makeSignageTexture('AZRIEL STARTUP', 'YOUR AI WORKFORCE', maxAniso));
  const signBackingGeo = track(new THREE.BoxGeometry(13.6, 3.2, 0.45));
  const signFrontMat = track(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }),
  );
  const signMesh = new THREE.Mesh(signBackingGeo, [
    steelMat,
    steelMat,
    steelMat,
    steelMat,
    signFrontMat,
    signFrontMat, // Visible from both front and back camera angles!
  ]);
  signMesh.position.set(0, 11.45, 7.6);
  root.add(signMesh);

  // Signage support struts
  const strutGeo = track(new THREE.BoxGeometry(0.26, 0.9, 0.26));
  [-5.2, 5.2].forEach((x) => {
    const strut = new THREE.Mesh(strutGeo, steelMat);
    strut.position.set(x, 9.95, 7.6);
    root.add(strut);
  });

  // Exterior Curtain Glass Walls (with automatic sliding front doors)
  const frontGlassSideGeo = track(new THREE.PlaneGeometry(12.2, 8.9));
  const frontLeftGlass = new THREE.Mesh(frontGlassSideGeo, glassMat);
  frontLeftGlass.position.set(-9.1, 4.85, 9.3);
  frontLeftGlass.renderOrder = 12;
  root.add(frontLeftGlass);

  const frontRightGlass = new THREE.Mesh(frontGlassSideGeo, glassMat);
  frontRightGlass.position.set(9.1, 4.85, 9.3);
  frontRightGlass.renderOrder = 12;
  root.add(frontRightGlass);

  // Center transom above automatic door
  const transomGeo = track(new THREE.PlaneGeometry(6.0, 5.6));
  const transom = new THREE.Mesh(transomGeo, glassMat);
  transom.position.set(0, 6.5, 9.3);
  transom.renderOrder = 12;
  root.add(transom);

  // Automatic sliding entrance doors (left & right leaves)
  const doorGeo = track(new THREE.PlaneGeometry(1.5, 3.25));
  const doorLeft = new THREE.Mesh(doorGeo, glassMat);
  doorLeft.position.set(-0.78, 1.9, 9.32);
  doorLeft.renderOrder = 13;
  const doorRight = new THREE.Mesh(doorGeo, glassMat);
  doorRight.position.set(0.78, 1.9, 9.32);
  doorRight.renderOrder = 13;
  root.add(doorLeft, doorRight);

  // Side & back curtain glass walls
  const sideGlassGeo = track(new THREE.PlaneGeometry(17.6, 8.9));
  const leftGlass = new THREE.Mesh(sideGlassGeo, glassMat);
  leftGlass.rotation.y = Math.PI / 2;
  leftGlass.position.set(-15.3, 4.85, 0.5);
  leftGlass.renderOrder = 12;
  root.add(leftGlass);

  const rightGlass = new THREE.Mesh(sideGlassGeo, glassMat);
  rightGlass.rotation.y = Math.PI / 2;
  rightGlass.position.set(15.3, 4.85, 0.5);
  rightGlass.renderOrder = 12;
  root.add(rightGlass);

  const backGlassGeo = track(new THREE.PlaneGeometry(30.6, 8.9));
  const backGlass = new THREE.Mesh(backGlassGeo, glassMat);
  backGlass.position.set(0, 4.85, -8.3);
  backGlass.renderOrder = 12;
  root.add(backGlass);

  // Interior glass partitions separating the 6 rooms
  const gfPartitionGeo = track(new THREE.PlaneGeometry(8.6, 4.1));
  [-5.1, 5.1].forEach((x) => {
    const p = new THREE.Mesh(gfPartitionGeo, partitionGlassMat);
    p.rotation.y = Math.PI / 2;
    p.position.set(x, 2.35, 4.8);
    p.renderOrder = 10;
    root.add(p);
  });

  const ufPartitionGeo = track(new THREE.PlaneGeometry(9.0, 4.3));
  [-5.1, 5.1].forEach((x) => {
    const p = new THREE.Mesh(ufPartitionGeo, partitionGlassMat);
    p.rotation.y = Math.PI / 2;
    p.position.set(x, 6.85, -3.8);
    p.renderOrder = 10;
    root.add(p);
  });

  // Upper mezzanine front safety glass railing overlooking the atrium
  const mezRailGeo = track(new THREE.PlaneGeometry(20.4, 1.05));
  const mezRail = new THREE.Mesh(mezRailGeo, partitionGlassMat);
  mezRail.position.set(-5.1, 5.15, 0.95);
  mezRail.renderOrder = 11;
  root.add(mezRail);

  // Central Architectural Staircase (connecting x = -4.2.. -2.2, z = 1.5 -> -1.5, y = 0.28 -> 4.65)
  const treadGeo = track(new THREE.BoxGeometry(2.1, 0.12, 0.42));
  const treadMat = track(new THREE.MeshStandardMaterial({ color: 0x243044, metalness: 0.5, roughness: 0.4 }));
  for (let s = 0; s < 12; s++) {
    const t = s / 11;
    const tread = new THREE.Mesh(treadGeo, treadMat);
    tread.position.set(-5.1, 0.42 + t * 4.15, 0.8 - t * 3.4);
    tread.castShadow = true;
    tread.receiveShadow = true;
    root.add(tread);
  }

  // Interior Ceiling Light Strips (warm white & soft cyan accents)
  const lightStripGeo = track(new THREE.BoxGeometry(4.2, 0.08, 0.24));
  [-10, 0, 10].forEach((x) => {
    const gfLamp = new THREE.Mesh(lightStripGeo, warmLightMat);
    gfLamp.position.set(x, 4.28, 4.4);
    root.add(gfLamp);

    const ufLamp = new THREE.Mesh(lightStripGeo, warmLightMat);
    ufLamp.position.set(x, 9.2, -3.8);
    root.add(ufLamp);
  });

  // ==============================================================
  // FURNITURE FOR ALL 6 ROOMS
  // ==============================================================
  const deskMat = track(new THREE.MeshStandardMaterial({ color: 0x1c2533, roughness: 0.45, metalness: 0.2 }));
  const chairMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 }));
  const woodFurnitureMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3629, roughness: 0.7 }));
  const metalAccentMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.25 }));

  const monitors = {} as Record<AgentId, MonitorHandle>;

  // Helper to build a workstation desk + chair + computer + monitors
  function buildWorkstation(
    roomCenter: THREE.Vector3,
    agentId: AgentId,
    agentLabel: string,
    monitorCount: 2 | 3 | 1,
    wideMonitor = false,
  ): void {
    const grp = new THREE.Group();
    grp.position.copy(roomCenter);

    // Desk top + legs
    const topGeo = track(new THREE.BoxGeometry(3.2, 0.1, 1.45));
    const top = new THREE.Mesh(topGeo, deskMat);
    top.position.set(0, 0.78, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    grp.add(top);

    const legGeo = track(new THREE.BoxGeometry(0.1, 0.76, 1.25));
    [-1.45, 1.45].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, metalAccentMat);
      leg.position.set(lx, 0.38, 0);
      leg.castShadow = true;
      grp.add(leg);
    });

    // PC Tower
    const pcGeo = track(new THREE.BoxGeometry(0.28, 0.56, 0.52));
    const pc = new THREE.Mesh(pcGeo, darkTrimMat);
    pc.position.set(1.22, 1.11, -0.2);
    pc.castShadow = true;
    grp.add(pc);

    // Monitors with live CanvasTexture
    const { canvas, texture } = createMonitorScreenCanvas(agentLabel);
    disposables.push(texture);
    monitors[agentId] = { agentId, canvas, texture };

    const screenMat = track(
      new THREE.MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: 0xffffff,
        emissiveIntensity: 0.85,
        roughness: 0.15,
      }),
    );

    const offsets =
      monitorCount === 3
        ? [-0.88, 0, 0.88]
        : monitorCount === 2
          ? [-0.52, 0.52]
          : [0];

    const mWidth = wideMonitor ? 1.65 : 0.82;
    const mHeight = wideMonitor ? 0.68 : 0.52;
    const monGeo = track(new THREE.BoxGeometry(mWidth, mHeight, 0.05));
    const standGeo = track(new THREE.BoxGeometry(0.08, 0.25, 0.08));

    offsets.forEach((ox, idx) => {
      const mon = new THREE.Mesh(monGeo, [
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        screenMat,
        darkTrimMat,
      ]);
      mon.position.set(ox, 1.24, -0.35 + Math.abs(ox) * 0.1);
      if (monitorCount === 3 && idx === 0) mon.rotation.y = 0.26;
      if (monitorCount === 3 && idx === 2) mon.rotation.y = -0.26;
      if (monitorCount === 2) mon.rotation.y = ox < 0 ? 0.14 : -0.14;
      mon.castShadow = true;
      grp.add(mon);

      const stand = new THREE.Mesh(standGeo, metalAccentMat);
      stand.position.set(ox, 0.94, -0.35);
      grp.add(stand);
    });

    // Office chair
    const seatGeo = track(new THREE.BoxGeometry(0.68, 0.12, 0.65));
    const seat = new THREE.Mesh(seatGeo, chairMat);
    seat.position.set(0, 0.52, 0.92);
    const backGeo = track(new THREE.BoxGeometry(0.64, 0.85, 0.1));
    const back = new THREE.Mesh(backGeo, chairMat);
    back.position.set(0, 0.96, 1.22);
    const baseGeo = track(new THREE.CylinderGeometry(0.06, 0.34, 0.45, 8));
    const base = new THREE.Mesh(baseGeo, metalAccentMat);
    base.position.set(0, 0.24, 0.92);
    grp.add(seat, back, base);

    // Desk lamp
    const lampBaseGeo = track(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 10));
    const lampBase = new THREE.Mesh(lampBaseGeo, metalAccentMat);
    lampBase.position.set(-1.28, 0.85, -0.32);
    const lampArmGeo = track(new THREE.BoxGeometry(0.05, 0.45, 0.05));
    const lampArm = new THREE.Mesh(lampArmGeo, metalAccentMat);
    lampArm.position.set(-1.28, 1.08, -0.32);
    const lampBulbGeo = track(new THREE.BoxGeometry(0.28, 0.06, 0.12));
    const lampBulb = new THREE.Mesh(lampBulbGeo, warmLightMat);
    lampBulb.position.set(-1.18, 1.31, -0.28);
    grp.add(lampBase, lampArm, lampBulb);

    root.add(grp);
  }

  // Helper: Filing cabinet / Bookshelf
  function buildShelf(pos: THREE.Vector3, withBooks = false): void {
    const shelf = new THREE.Group();
    shelf.position.copy(pos);
    const frameGeo = track(new THREE.BoxGeometry(1.8, 2.2, 0.52));
    const frame = new THREE.Mesh(frameGeo, deskMat);
    frame.position.y = 1.1;
    frame.castShadow = true;
    shelf.add(frame);

    const bookColors = [0x22d3ee, 0xa3e635, 0x3b82f6, 0xf59e0b, 0x94a3b8];
    if (withBooks) {
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 7; b++) {
          const bGeo = track(new THREE.BoxGeometry(0.14, 0.36, 0.34));
          const bMat = track(
            new THREE.MeshStandardMaterial({
              color: bookColors[(row + b) % bookColors.length],
              roughness: 0.6,
            }),
          );
          const book = new THREE.Mesh(bGeo, bMat);
          book.position.set(-0.62 + b * 0.2, 0.48 + row * 0.62, 0.14);
          shelf.add(book);
        }
      }
    } else {
      // Document binder stacks
      for (let row = 0; row < 3; row++) {
        const boxGeo = track(new THREE.BoxGeometry(1.4, 0.14, 0.36));
        const boxMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 }));
        const stack = new THREE.Mesh(boxGeo, boxMat);
        stack.position.set(0, 0.42 + row * 0.62, 0.12);
        shelf.add(stack);
      }
    }
    root.add(shelf);
  }

  // 1. Administration Room (AZRIL AL): Front-Left (-10, 0.28, 4.2)
  buildWorkstation(new THREE.Vector3(-10, 0.28, 4.2), 'azril_al', 'AZRIL AL · ADMIN', 2);
  buildShelf(new THREE.Vector3(-13.4, 0.28, 2.2), false);

  // 2. Research Room (MANSUER): Front-Center (0, 0.28, 4.2)
  buildWorkstation(new THREE.Vector3(0, 0.28, 4.2), 'mansuer', 'MANSUER · RESEARCH', 3);
  buildShelf(new THREE.Vector3(-3.4, 0.28, 2.2), true);
  buildShelf(new THREE.Vector3(3.4, 0.28, 2.2), true);

  // 3. Document Production Room (ANDIK): Front-Right (10, 0.28, 4.2)
  buildWorkstation(new THREE.Vector3(10, 0.28, 4.2), 'andik', 'ANDIK · DOCUMENT', 1, true);
  buildShelf(new THREE.Vector3(13.5, 0.28, 2.2), false);

  // 3D Office Printer in Andik's room
  const printerGroup = new THREE.Group();
  printerGroup.position.set(12.6, 0.28, 5.8);
  const pBodyGeo = track(new THREE.BoxGeometry(1.15, 0.92, 0.85));
  const pBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
  const pBody = new THREE.Mesh(pBodyGeo, pBodyMat);
  pBody.position.y = 0.46;
  pBody.castShadow = true;
  const pLedGeo = track(new THREE.BoxGeometry(0.18, 0.06, 0.06));
  const pLed = new THREE.Mesh(pLedGeo, cyanGlowMat);
  pLed.position.set(0.35, 0.85, 0.43);
  const pPaperGeo = track(new THREE.BoxGeometry(0.45, 0.03, 0.52));
  const pPaper = new THREE.Mesh(pPaperGeo, pBodyMat);
  pPaper.position.set(0, 0.94, 0.15);
  printerGroup.add(pBody, pLed, pPaper);
  root.add(printerGroup);

  // 4. Quality Control Room (AZRIL MUZ): Upper-Left (-10, 4.65, -3.8)
  buildWorkstation(new THREE.Vector3(-10, 4.65, -3.8), 'azril_muz', 'AZRIL MUZ · QC', 2);
  buildShelf(new THREE.Vector3(-13.4, 4.65, -6.2), false);

  // 5. Meeting Room: Upper-Center (0, 4.65, -3.8)
  const meetingTableGeo = track(new THREE.BoxGeometry(4.4, 0.12, 2.1));
  const meetingTable = new THREE.Mesh(meetingTableGeo, deskMat);
  meetingTable.position.set(0, 5.45, -3.6);
  meetingTable.castShadow = true;
  meetingTable.receiveShadow = true;
  root.add(meetingTable);

  const mLegGeo = track(new THREE.CylinderGeometry(0.18, 0.3, 0.78, 10));
  [-1.3, 1.3].forEach((lx) => {
    const leg = new THREE.Mesh(mLegGeo, metalAccentMat);
    leg.position.set(lx, 5.04, -3.6);
    root.add(leg);
  });

  // 6 Meeting Chairs
  const mChairSeatGeo = track(new THREE.BoxGeometry(0.55, 0.1, 0.55));
  const mChairBackGeo = track(new THREE.BoxGeometry(0.52, 0.65, 0.08));
  [-1.4, 0, 1.4].forEach((cx) => {
    [-1.35, 1.35].forEach((cz) => {
      const s = new THREE.Mesh(mChairSeatGeo, chairMat);
      s.position.set(cx, 5.15, -3.6 + cz);
      const b = new THREE.Mesh(mChairBackGeo, chairMat);
      b.position.set(cx, 5.5, -3.6 + cz + (cz > 0 ? 0.24 : -0.24));
      root.add(s, b);
    });
  });

  // Whiteboard & Presentation Monitor on Meeting Room Back Wall
  const wbTex = track(makeWhiteboardTexture(maxAniso));
  const wbGeo = track(new THREE.BoxGeometry(3.4, 1.75, 0.08));
  const wbMat = track(new THREE.MeshStandardMaterial({ map: wbTex, roughness: 0.35 }));
  const whiteboard = new THREE.Mesh(wbGeo, wbMat);
  whiteboard.position.set(-1.9, 6.65, -8.1);
  root.add(whiteboard);

  const presGeo = track(new THREE.BoxGeometry(3.0, 1.7, 0.1));
  const presScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x164e63,
      emissiveIntensity: 0.65,
    }),
  );
  const presMonitor = new THREE.Mesh(presGeo, presScreenMat);
  presMonitor.position.set(2.0, 6.65, -8.1);
  root.add(presMonitor);

  // 6. Break Room: Upper-Right (10, 4.65, -3.8)
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(9.4, 4.67, -5.8);
  const sofaMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }));
  const sofaBaseGeo = track(new THREE.BoxGeometry(3.6, 0.48, 1.35));
  const sofaBase = new THREE.Mesh(sofaBaseGeo, sofaMat);
  sofaBase.position.y = 0.24;
  sofaBase.castShadow = true;
  const sofaBackGeo = track(new THREE.BoxGeometry(3.6, 0.62, 0.28));
  const sofaBack = new THREE.Mesh(sofaBackGeo, sofaMat);
  sofaBack.position.set(0, 0.65, -0.54);
  const sofaArmGeo = track(new THREE.BoxGeometry(0.28, 0.42, 1.35));
  [-1.66, 1.66].forEach((ax) => {
    const arm = new THREE.Mesh(sofaArmGeo, sofaMat);
    arm.position.set(ax, 0.48, 0);
    sofaGroup.add(arm);
  });
  sofaGroup.add(sofaBase, sofaBack);
  root.add(sofaGroup);

  // Coffee Table
  const cTableGeo = track(new THREE.BoxGeometry(1.9, 0.09, 1.0));
  const cTable = new THREE.Mesh(cTableGeo, woodFurnitureMat);
  cTable.position.set(9.4, 5.12, -3.8);
  cTable.castShadow = true;
  const cLegGeo = track(new THREE.BoxGeometry(0.08, 0.42, 0.8));
  [-0.75, 0.75].forEach((lx) => {
    const l = new THREE.Mesh(cLegGeo, metalAccentMat);
    l.position.set(9.4 + lx, 4.88, -3.8);
    root.add(l);
  });
  root.add(cTable);

  // Lounge Chairs for NPC 1 (Coffee) and NPC 3 (Smoking)
  const loungeSeatGeo = track(new THREE.BoxGeometry(0.85, 0.42, 0.85));
  const loungeBackGeo = track(new THREE.BoxGeometry(0.85, 0.55, 0.2));
  const loungePositions: Array<[number, number, number]> = [
    [7.2, -3.6, Math.PI / 4],
    [12.4, -3.4, -Math.PI / 3],
  ];
  loungePositions.forEach(([lx, lz, rot]) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 4.67, lz);
    lg.rotation.y = rot;
    const ls = new THREE.Mesh(loungeSeatGeo, sofaMat);
    ls.position.y = 0.21;
    const lb = new THREE.Mesh(loungeBackGeo, sofaMat);
    lb.position.set(0, 0.52, -0.33);
    lg.add(ls, lb);
    root.add(lg);
  });

  // Coffee Counter + Espresso Machine + Small Cabinet
  const counterGeo = track(new THREE.BoxGeometry(2.4, 0.95, 0.85));
  const counter = new THREE.Mesh(counterGeo, woodFurnitureMat);
  counter.position.set(13.3, 5.14, -7.2);
  counter.castShadow = true;
  root.add(counter);

  const espressoGeo = track(new THREE.BoxGeometry(0.58, 0.62, 0.48));
  const espresso = new THREE.Mesh(espressoGeo, metalAccentMat);
  espresso.position.set(13.2, 5.93, -7.2);
  root.add(espresso);

  const espressoLightGeo = track(new THREE.BoxGeometry(0.14, 0.06, 0.05));
  const espressoLight = new THREE.Mesh(espressoLightGeo, limeGlowMat);
  espressoLight.position.set(13.2, 6.08, -6.95);
  root.add(espressoLight);

  // Decorative Potted Plant in Break Room
  const potGeo = track(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 10));
  const potMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 }));
  const plantGeo = track(new THREE.DodecahedronGeometry(0.55, 1));
  const plantMat = track(new THREE.MeshStandardMaterial({ color: 0x22704a, roughness: 0.8 }));
  const pot = new THREE.Mesh(potGeo, potMat);
  pot.position.set(6.2, 4.92, -7.3);
  const plant = new THREE.Mesh(plantGeo, plantMat);
  plant.position.set(6.2, 5.45, -7.3);
  root.add(pot, plant);

  // ==============================================================
  // INVISIBLE CLICK / DOUBLE-CLICK HITBOXES FOR ALL 6 ROOMS
  // ==============================================================
  const roomHitboxes: THREE.Mesh[] = [];
  const hitboxMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const roomBounds: Array<{ id: RoomId; pos: [number, number, number]; size: [number, number, number] }> = [
    { id: 'admin', pos: [-10, 2.2, 4.8], size: [9.5, 4.0, 8.2] },
    { id: 'research', pos: [0, 2.2, 4.8], size: [9.5, 4.0, 8.2] },
    { id: 'production', pos: [10, 2.2, 4.8], size: [9.5, 4.0, 8.2] },
    { id: 'qc', pos: [-10, 6.8, -3.8], size: [9.5, 4.0, 8.2] },
    { id: 'meeting', pos: [0, 6.8, -3.8], size: [9.5, 4.0, 8.2] },
    { id: 'break', pos: [10, 6.8, -3.8], size: [9.5, 4.0, 8.2] },
  ];
  for (const rb of roomBounds) {
    const hbGeo = track(new THREE.BoxGeometry(...rb.size));
    const hb = new THREE.Mesh(hbGeo, hitboxMat);
    hb.position.set(...rb.pos);
    hb.userData.roomId = rb.id;
    roomHitboxes.push(hb);
    root.add(hb);
  }

  scene.add(root);

  return {
    monitors,
    roomHitboxes,
    roomTargets: ROOM_TARGETS,
    updateDynamicElements: (elapsed: number, activePrinter: boolean) => {
      // Gentle automatic sliding entrance doors cycle
      const openFactor = (Math.sin(elapsed * 0.45) + 1) * 0.5;
      const slide = openFactor > 0.72 ? (openFactor - 0.72) * 3.5 : 0;
      doorLeft.position.x = -0.78 - slide;
      doorRight.position.x = 0.78 + slide;

      // Printer paper oscillation when Andik is creating documents
      if (activePrinter) {
        pPaper.position.z = 0.15 + Math.sin(elapsed * 8) * 0.12;
        pLed.material = limeGlowMat;
      } else {
        pPaper.position.z = 0.15;
        pLed.material = cyanGlowMat;
      }
    },
    dispose: () => {
      scene.remove(root);
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function setMonitorText(
  handle: MonitorHandle | undefined,
  agentLabel: string,
  statusText: string,
  active: boolean,
): void {
  if (!handle) return;
  updateMonitorScreenTexture(handle.canvas, handle.texture, agentLabel, statusText, active);
}
