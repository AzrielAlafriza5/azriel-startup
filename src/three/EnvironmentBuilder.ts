import * as THREE from 'three';
import {
  makeNpcBuildingFacadeTexture,
  makeStonePlazaTexture,
  type NpcFacadeVariant,
} from './ProceduralTextures';

interface NpcBuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  variant: NpcFacadeVariant;
  accentColor: number;
  hasCrown: boolean;
  hasSpire: boolean;
  hasBeacon?: boolean;
}

interface CruisingVehicle {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  lanePos: number;
  range: number;
  speed: number;
  phase: number;
  dir: 1 | -1;
}

interface WalkingPedestrian {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  axis: 'x' | 'z';
  fixedCoord: number;
  minCoord: number;
  maxCoord: number;
  speed: number;
  phase: number;
}

export interface OutdoorEnvironmentHandle {
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildOutdoorEnvironment(
  scene: THREE.Scene,
  maxAniso: number,
): OutdoorEnvironmentHandle {
  const envGroup = new THREE.Group();
  envGroup.name = 'OutdoorEnvironment';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Extended ground terrain so the world never floats in a cut-off box
  const groundGeo = track(new THREE.PlaneGeometry(460, 460));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x090e17,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.02;
  groundMesh.receiveShadow = true;
  envGroup.add(groundMesh);

  // Main architectural stone plaza around the building
  const plazaTex = track(makeStonePlazaTexture(maxAniso));
  const plazaGeo = track(new THREE.BoxGeometry(56, 0.24, 42));
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTex,
      roughness: 0.72,
      metalness: 0.12,
    }),
  );
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.set(0, -0.1, 4);
  plazaMesh.receiveShadow = true;
  envGroup.add(plazaMesh);

  // Surrounding urban road network (Front, Rear, Left & Right Avenues)
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111620,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );

  const frontRoadGeo = track(new THREE.BoxGeometry(250, 0.06, 7.5));
  const frontRoad = new THREE.Mesh(frontRoadGeo, roadMat);
  frontRoad.position.set(0, 0.01, 21.5);
  frontRoad.receiveShadow = true;
  envGroup.add(frontRoad);

  const rearRoadGeo = track(new THREE.BoxGeometry(250, 0.06, 7.0));
  const rearRoad = new THREE.Mesh(rearRoadGeo, roadMat);
  rearRoad.position.set(0, 0.01, -25.5);
  rearRoad.receiveShadow = true;
  envGroup.add(rearRoad);

  const sideRoadGeo = track(new THREE.BoxGeometry(7.0, 0.06, 230));
  [-37.5, 37.5].forEach((x) => {
    const sideRoad = new THREE.Mesh(sideRoadGeo, roadMat);
    sideRoad.position.set(x, 0.01, 0);
    sideRoad.receiveShadow = true;
    envGroup.add(sideRoad);
  });

  // Instanced dashed lane markings on all 4 avenues
  const stripeGeo = track(new THREE.BoxGeometry(2.6, 0.02, 0.18));
  const stripeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.6,
    }),
  );
  const stripeTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  for (let x = -84; x <= 84; x += 6) {
    if (Math.abs(Math.abs(x) - 37.5) < 4.2) continue;
    stripeTransforms.push({ x, z: 21.5, rotY: 0 });
    stripeTransforms.push({ x, z: -25.5, rotY: 0 });
  }
  for (let z = -72; z <= 72; z += 6) {
    if (Math.abs(z - 21.5) < 4.2 || Math.abs(z + 25.5) < 4.2) continue;
    stripeTransforms.push({ x: -37.5, z, rotY: Math.PI / 2 });
    stripeTransforms.push({ x: 37.5, z, rotY: Math.PI / 2 });
  }
  const stripesInstanced = new THREE.InstancedMesh(stripeGeo, stripeMat, stripeTransforms.length);
  const stripeDummy = new THREE.Object3D();
  stripeTransforms.forEach((st, idx) => {
    stripeDummy.position.set(st.x, 0.05, st.z);
    stripeDummy.rotation.set(0, st.rotY, 0);
    stripeDummy.scale.set(1, 1, 1);
    stripeDummy.updateMatrix();
    stripesInstanced.setMatrixAt(idx, stripeDummy.matrix);
  });
  stripesInstanced.instanceMatrix.needsUpdate = true;
  stripesInstanced.computeBoundingSphere();
  envGroup.add(stripesInstanced);

  // Small modern parking bay on front-right with 2 sleek parked EV cars
  const parkingGeo = track(new THREE.BoxGeometry(12, 0.05, 6.2));
  const parkingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161f2d,
      roughness: 0.78,
    }),
  );
  const parking = new THREE.Mesh(parkingGeo, parkingMat);
  parking.position.set(19, 0.02, 14.5);
  parking.receiveShadow = true;
  envGroup.add(parking);

  const carColors = [0x1e293b, 0x0f766e];
  carColors.forEach((col, idx) => {
    const car = buildModernEvCar(col, disposables);
    car.position.set(16.2 + idx * 4.6, 0.05, 14.5);
    car.rotation.y = Math.PI;
    envGroup.add(car);
  });

  // Glowing walkway accent strips leading to main entrance
  const ledGeo = track(new THREE.BoxGeometry(0.18, 0.04, 8.5));
  const ledMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0xa3e635,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );
  [-2.6, 2.6].forEach((x) => {
    const strip = new THREE.Mesh(ledGeo, ledMat);
    strip.position.set(x, 0.03, 13.5);
    envGroup.add(strip);
  });

  // Decorative concrete planters with greenery at building perimeter
  const planterGeo = track(new THREE.BoxGeometry(3.2, 0.55, 1.1));
  const planterMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.2 }));
  const hedgeGeo = track(new THREE.BoxGeometry(2.9, 0.55, 0.85));
  const hedgeMat = track(new THREE.MeshStandardMaterial({ color: 0x1e4d34, roughness: 0.85 }));
  [-11, -6, 6, 11].forEach((x) => {
    const planter = new THREE.Mesh(planterGeo, planterMat);
    planter.position.set(x, 0.28, 10.6);
    planter.castShadow = true;
    planter.receiveShadow = true;
    envGroup.add(planter);

    const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
    hedge.position.set(x, 0.65, 10.6);
    hedge.castShadow = true;
    envGroup.add(hedge);
  });

  // Garden lamp bollards along plaza edge
  const postGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8));
  const postMat = track(new THREE.MeshStandardMaterial({ color: 0x222b38, metalness: 0.7, roughness: 0.35 }));
  const lampHeadGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8));
  const lampHeadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
    }),
  );
  const lampCoords: Array<[number, number]> = [
    [-16, 14],
    [-8, 15.5],
    [8, 15.5],
    [13, 14],
    [-21, 3],
    [-21, -7],
    [22, -7],
  ];
  lampCoords.forEach(([x, z]) => {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, 0.7, z);
    post.castShadow = true;
    envGroup.add(post);

    const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
    head.position.set(x, 1.45, z);
    envGroup.add(head);
  });

  // InstancedMesh procedural modern trees (20 trees around campus perimeter)
  const treePositions: Array<[number, number]> = [
    [-24, 12],
    [-25, 4],
    [-24, -4],
    [-22, -13],
    [-14, -15],
    [-5, -16],
    [5, -16],
    [15, -15],
    [23, -12],
    [25, -3],
    [25, 6],
    [-19, 17],
    [10, 17],
    [-30, 16],
    [-32, -8],
    [32, -6],
    [30, 15],
    [-2, -20.5],
    [12, -20.5],
    [-16, -20.5],
  ];
  const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.9 }));
  const canopyGeo = track(new THREE.DodecahedronGeometry(1.45, 1));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x1f5137, roughness: 0.82 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  trunks.castShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treePositions.forEach(([x, z], i) => {
    const scale = 0.85 + ((i * 37) % 30) / 100;
    dummy.position.set(x, 1.2 * scale, z);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 3.1 * scale, z);
    dummy.scale.set(scale * 1.05, scale * 1.25, scale * 1.05);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.39 + ((i % 5) - 2) * 0.015, 0.42, 0.22 + (i % 3) * 0.03);
    canopies.setColorAt(i, tint);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  envGroup.add(trunks, canopies);

  // ============================================================================
  // SURROUNDING NPC URBAN TECH DISTRICT (City Blocks, Towers, Streetlights, Traffic & Pedestrians)
  // ============================================================================

  // Raised concrete sidewalk pads around surrounding city blocks
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x131a26,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const sidewalkPads: Array<[number, number, number, number]> = [
    [0, -94, 66, 36], // Rear Center Block (set back >= 76m from origin)
    [-82, -94, 72, 36], // Rear Left Block
    [82, -94, 72, 36], // Rear Right Block
    [-96, -2, 46, 38], // Left Mid Block (set back >= 73m from origin)
    [96, -2, 46, 38], // Right Mid Block (set back >= 73m from origin)
    [0, 92, 66, 36], // Front Across-Street Center Block (set back >= 74m from origin)
    [-82, 92, 72, 36], // Front Left Block
    [82, 92, 72, 36], // Front Right Block
  ];
  sidewalkPads.forEach(([x, z, w, d]) => {
    const padGeo = track(new THREE.BoxGeometry(w, 0.14, d));
    const pad = new THREE.Mesh(padGeo, sidewalkMat);
    pad.position.set(x, 0.05, z);
    pad.receiveShadow = true;
    envGroup.add(pad);
  });

  // Procedural facade materials (4 distinct architectural personalities)
  const facadeMaterials: Record<NpcFacadeVariant, THREE.MeshStandardMaterial> = {
    corporate: createNpcFacadeMaterial('corporate', maxAniso, track),
    warm: createNpcFacadeMaterial('warm', maxAniso, track),
    cyber: createNpcFacadeMaterial('cyber', maxAniso, track),
    slate: createNpcFacadeMaterial('slate', maxAniso, track),
  };

  const podiumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      metalness: 0.18,
      roughness: 0.72,
    }),
  );
  const lobbyGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262626,
      metalness: 0.25,
      roughness: 0.55,
    }),
  );
  const corniceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x333333,
      metalness: 0.22,
      roughness: 0.62,
    }),
  );
  const roofUnitMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x242424,
      metalness: 0.25,
      roughness: 0.68,
    }),
  );
  const unlitBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x383838,
      metalness: 0.3,
      roughness: 0.6,
    }),
  );

  const npcBuildings: NpcBuildingSpec[] = [
    // Rear District (set far back so camera orbit around AZRIEL STARTUP stays completely unobstructed)
    { x: -22, z: -88, w: 13, d: 12, h: 30, variant: 'corporate', accentColor: 0x22d3ee, hasCrown: true, hasSpire: true, hasBeacon: true },
    { x: -2, z: -94, w: 15, d: 13, h: 40, variant: 'cyber', accentColor: 0x38bdf8, hasCrown: true, hasSpire: true, hasBeacon: true },
    { x: 20, z: -88, w: 13, d: 12, h: 26, variant: 'warm', accentColor: 0xf59e0b, hasCrown: true, hasSpire: false },
    { x: -62, z: -88, w: 14, d: 12, h: 25, variant: 'slate', accentColor: 0x22d3ee, hasCrown: true, hasSpire: false },
    { x: -88, z: -95, w: 13, d: 13, h: 34, variant: 'warm', accentColor: 0xfbbf24, hasCrown: true, hasSpire: true },
    { x: 62, z: -88, w: 14, d: 12, h: 31, variant: 'corporate', accentColor: 0xa3e635, hasCrown: true, hasSpire: true, hasBeacon: true },
    { x: 88, z: -95, w: 13, d: 13, h: 24, variant: 'slate', accentColor: 0x38bdf8, hasCrown: false, hasSpire: false },

    // Left District (far west of Left Avenue, >= 82m from center)
    { x: -88, z: 8, w: 12, d: 12, h: 26, variant: 'corporate', accentColor: 0x22d3ee, hasCrown: true, hasSpire: false },
    { x: -89, z: -10, w: 13, d: 12, h: 20, variant: 'cyber', accentColor: 0xa3e635, hasCrown: false, hasSpire: true },
    { x: -106, z: -1, w: 13, d: 14, h: 34, variant: 'warm', accentColor: 0xf59e0b, hasCrown: true, hasSpire: true, hasBeacon: true },

    // Right District (far east of Right Avenue, >= 82m from center)
    { x: 88, z: -10, w: 12, d: 12, h: 24, variant: 'cyber', accentColor: 0x22d3ee, hasCrown: true, hasSpire: false },
    { x: 89, z: 7, w: 12, d: 11, h: 18, variant: 'warm', accentColor: 0xfbbf24, hasCrown: false, hasSpire: false },
    { x: 106, z: -1, w: 14, d: 14, h: 33, variant: 'corporate', accentColor: 0x38bdf8, hasCrown: true, hasSpire: true, hasBeacon: true },

    // Front Outer District (far south, >= 81.5m from center so front camera angles are clear)
    { x: -21, z: 87, w: 14, d: 11, h: 16, variant: 'warm', accentColor: 0xf59e0b, hasCrown: false, hasSpire: false },
    { x: 0, z: 92, w: 13, d: 11, h: 22, variant: 'corporate', accentColor: 0x22d3ee, hasCrown: true, hasSpire: false },
    { x: 21, z: 88, w: 13, d: 11, h: 18, variant: 'slate', accentColor: 0xa3e635, hasCrown: false, hasSpire: false },
    { x: -64, z: 88, w: 13, d: 12, h: 21, variant: 'warm', accentColor: 0xfbbf24, hasCrown: true, hasSpire: false },
    { x: 64, z: 89, w: 13, d: 12, h: 19, variant: 'cyber', accentColor: 0x22d3ee, hasCrown: true, hasSpire: false },
  ];

  npcBuildings.forEach((spec) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(spec.x, 0.12, spec.z);

    // 1. Podium base (wider ground lobby)
    const podiumH = 2.8;
    const podiumGeo = track(new THREE.BoxGeometry(spec.w + 1.1, podiumH, spec.d + 1.1));
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.y = podiumH / 2;
    podium.receiveShadow = true;
    bGroup.add(podium);

    // 2. Unlit neutral ground lobby glass band
    const lobbyBandGeo = track(new THREE.BoxGeometry(spec.w + 1.18, 1.35, spec.d + 1.18));
    const lobbyBand = new THREE.Mesh(lobbyBandGeo, lobbyGlassMat);
    lobbyBand.position.y = 1.2;
    bGroup.add(lobbyBand);

    // 3. Main Curtain-Wall Tower Shaft
    const shaftH = spec.h - podiumH;
    const shaftGeo = track(new THREE.BoxGeometry(spec.w, shaftH, spec.d));
    const shaft = new THREE.Mesh(shaftGeo, facadeMaterials[spec.variant]);
    shaft.position.y = podiumH + shaftH / 2;
    bGroup.add(shaft);

    // 4. Neutral matte architectural cornice trim (no color/glow)
    const corniceGeo = track(new THREE.BoxGeometry(spec.w + 0.24, 0.28, spec.d + 0.24));
    const cornice = new THREE.Mesh(corniceGeo, corniceMat);
    cornice.position.y = spec.h - 0.3;
    bGroup.add(cornice);

    // 5. Stepped Crown / Penthouse Tier
    let topY = spec.h;
    if (spec.hasCrown) {
      const crownH = 3.2;
      const crownGeo = track(new THREE.BoxGeometry(spec.w * 0.72, crownH, spec.d * 0.72));
      const crown = new THREE.Mesh(crownGeo, facadeMaterials[spec.variant]);
      crown.position.y = spec.h + crownH / 2;
      bGroup.add(crown);

      const crownCapGeo = track(new THREE.BoxGeometry(spec.w * 0.75, 0.25, spec.d * 0.75));
      const crownCap = new THREE.Mesh(crownCapGeo, podiumMat);
      crownCap.position.y = spec.h + crownH + 0.12;
      bGroup.add(crownCap);
      topY = spec.h + crownH + 0.25;
    }

    // 6. Rooftop HVAC Mechanical Units
    const hvacGeo = track(new THREE.BoxGeometry(1.8, 0.9, 1.4));
    const hvac = new THREE.Mesh(hvacGeo, roofUnitMat);
    hvac.position.set(-spec.w * 0.18, topY + 0.45, spec.d * 0.14);
    bGroup.add(hvac);

    // 7. Rooftop Communications Spire (unlit neutral gray)
    if (spec.hasSpire) {
      const spireH = 4.2;
      const spireGeo = track(new THREE.CylinderGeometry(0.05, 0.14, spireH, 6));
      const spire = new THREE.Mesh(spireGeo, roofUnitMat);
      spire.position.set(spec.w * 0.16, topY + spireH / 2, -spec.d * 0.12);
      bGroup.add(spire);

      if (spec.hasBeacon) {
        const beaconGeo = track(new THREE.SphereGeometry(0.22, 8, 8));
        const beacon = new THREE.Mesh(beaconGeo, unlitBeaconMat);
        beacon.position.set(spec.w * 0.16, topY + spireH + 0.12, -spec.d * 0.12);
        bGroup.add(beacon);
      }
    }

    envGroup.add(bGroup);
  });

  // Distant Skyline Silhouette Ring (28 outer towers via InstancedMesh, colorless & unlit)
  const skylineCount = 28;
  const skyGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const skyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141414,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const skyCrownGeo = track(new THREE.BoxGeometry(1.03, 0.45, 1.03));
  const skyCrownMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.15,
    }),
  );

  const skyBodies = new THREE.InstancedMesh(skyGeo, skyMat, skylineCount);
  const skyCrowns = new THREE.InstancedMesh(skyCrownGeo, skyCrownMat, skylineCount);
  const skyDummy = new THREE.Object3D();
  const skyColor = new THREE.Color();

  for (let i = 0; i < skylineCount; i++) {
    const angle = (i / skylineCount) * Math.PI * 2 + 0.11;
    const radius = 134 + ((i * 19) % 28);
    const sx = Math.cos(angle) * radius;
    const sz = Math.sin(angle) * radius;
    const sw = 12 + ((i * 7) % 9);
    const sd = 12 + ((i * 11) % 9);
    const sh = 24 + ((i * 13) % 30);

    skyDummy.position.set(sx, sh / 2, sz);
    skyDummy.rotation.set(0, (i * 0.35) % (Math.PI / 2), 0);
    skyDummy.scale.set(sw, sh, sd);
    skyDummy.updateMatrix();
    skyBodies.setMatrixAt(i, skyDummy.matrix);

    skyDummy.position.set(sx, sh - 0.6, sz);
    skyDummy.scale.set(sw, 1, sd);
    skyDummy.updateMatrix();
    skyCrowns.setMatrixAt(i, skyDummy.matrix);

    const gray = 0.14 + (i % 3) * 0.03;
    skyColor.setRGB(gray, gray, gray);
    skyCrowns.setColorAt(i, skyColor);
  }
  skyBodies.instanceMatrix.needsUpdate = true;
  skyCrowns.instanceMatrix.needsUpdate = true;
  if (skyCrowns.instanceColor) skyCrowns.instanceColor.needsUpdate = true;
  skyBodies.computeBoundingSphere();
  skyCrowns.computeBoundingSphere();
  envGroup.add(skyBodies, skyCrowns);

  // Avenue Streetlights along the 4 roads (InstancedMesh)
  const streetPoleCoords: Array<[number, number, number]> = [];
  for (let x = -60; x <= 60; x += 20) {
    if (Math.abs(Math.abs(x) - 37.5) < 6) continue;
    streetPoleCoords.push([x, 26.2, Math.PI]); // Front Ave outer sidewalk
    streetPoleCoords.push([x, -29.8, 0]); // Rear Ave outer sidewalk
  }
  for (let z = -52; z <= 52; z += 22) {
    if (Math.abs(z - 21.5) < 6 || Math.abs(z + 25.5) < 6) continue;
    streetPoleCoords.push([-41.8, z, Math.PI / 2]); // Left Ave sidewalk
    streetPoleCoords.push([41.8, z, -Math.PI / 2]); // Right Ave sidewalk
  }
  const sPoleGeo = track(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 7));
  const sPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 }));
  const sHeadGeo = track(new THREE.BoxGeometry(0.45, 0.14, 1.1));
  const sHeadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.5,
    }),
  );
  const sPoles = new THREE.InstancedMesh(sPoleGeo, sPoleMat, streetPoleCoords.length);
  const sHeads = new THREE.InstancedMesh(sHeadGeo, sHeadMat, streetPoleCoords.length);
  streetPoleCoords.forEach(([px, pz, rotY], i) => {
    dummy.position.set(px, 2.6, pz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sPoles.setMatrixAt(i, dummy.matrix);

    const armOffset = 0.55;
    dummy.position.set(px + Math.sin(rotY) * armOffset, 5.15, pz + Math.cos(rotY) * armOffset);
    dummy.updateMatrix();
    sHeads.setMatrixAt(i, dummy.matrix);
  });
  sPoles.instanceMatrix.needsUpdate = true;
  sHeads.instanceMatrix.needsUpdate = true;
  sPoles.computeBoundingSphere();
  sHeads.computeBoundingSphere();
  envGroup.add(sPoles, sHeads);

  // Cruising NPC Vehicles gliding along the surrounding avenues
  const cruisingVehicles: CruisingVehicle[] = [
    { mesh: buildModernEvCar(0x334155, disposables), axis: 'x', lanePos: 19.6, range: 78, speed: 6.5, phase: 0, dir: -1 },
    { mesh: buildModernEvCar(0x0f766e, disposables), axis: 'x', lanePos: 23.4, range: 78, speed: 7.4, phase: 55, dir: 1 },
    { mesh: buildModernEvCar(0x1e293b, disposables), axis: 'x', lanePos: -27.2, range: 78, speed: 6.8, phase: 30, dir: 1 },
    { mesh: buildModernEvCar(0x3b4252, disposables), axis: 'z', lanePos: -35.8, range: 66, speed: 6.2, phase: 15, dir: 1 },
    { mesh: buildModernEvCar(0x1d4ed8, disposables), axis: 'z', lanePos: 39.2, range: 66, speed: 7.0, phase: 72, dir: -1 },
  ];
  cruisingVehicles.forEach((v) => {
    v.mesh.rotation.y =
      v.axis === 'x' ? (v.dir === 1 ? Math.PI / 2 : -Math.PI / 2) : v.dir === 1 ? 0 : Math.PI;
    envGroup.add(v.mesh);
  });

  // Strolling Background NPC Pedestrians on outer sidewalks (non-interactive city life)
  const pedSharedGeos = {
    torso: track(new THREE.CapsuleGeometry(0.16, 0.42, 4, 8)),
    head: track(new THREE.SphereGeometry(0.13, 8, 8)),
    limb: track(new THREE.CapsuleGeometry(0.055, 0.36, 3, 6)),
  };
  const pedSkinMat = track(new THREE.MeshStandardMaterial({ color: 0xd8b49a, roughness: 0.7 }));
  const pedCoatColors = [0x334155, 0x0f766e, 0x475569, 0x1e3a8a, 0x7c2d12, 0x3f3f46];
  const pedCoatMats = pedCoatColors.map((col) =>
    track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 })),
  );
  const pedPantsMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }));

  const pedestrianConfigs: Array<{
    axis: 'x' | 'z';
    fixedCoord: number;
    minCoord: number;
    maxCoord: number;
    speed: number;
    phase: number;
  }> = [
    { axis: 'x', fixedCoord: 26.8, minCoord: -28, maxCoord: 24, speed: 1.45, phase: 0.5 },
    { axis: 'x', fixedCoord: 27.6, minCoord: -18, maxCoord: 30, speed: 1.35, phase: 18 },
    { axis: 'x', fixedCoord: 16.6, minCoord: -25, maxCoord: 4, speed: 1.25, phase: 9 },
    { axis: 'x', fixedCoord: -21.0, minCoord: -26, maxCoord: 24, speed: 1.4, phase: 22 },
    { axis: 'z', fixedCoord: -32.8, minCoord: -18, maxCoord: 14, speed: 1.3, phase: 6 },
    { axis: 'z', fixedCoord: -42.5, minCoord: -16, maxCoord: 16, speed: 1.5, phase: 14 },
    { axis: 'z', fixedCoord: 33.0, minCoord: -16, maxCoord: 14, speed: 1.35, phase: 11 },
    { axis: 'z', fixedCoord: 42.5, minCoord: -16, maxCoord: 16, speed: 1.45, phase: 27 },
  ];

  const pedestrians: WalkingPedestrian[] = pedestrianConfigs.map((cfg, idx) => {
    const pRoot = new THREE.Group();
    const coatMat = pedCoatMats[idx % pedCoatMats.length];

    const torso = new THREE.Mesh(pedSharedGeos.torso, coatMat);
    torso.position.y = 1.02;
    pRoot.add(torso);

    const head = new THREE.Mesh(pedSharedGeos.head, pedSkinMat);
    head.position.y = 1.48;
    pRoot.add(head);

    const leftLeg = new THREE.Mesh(pedSharedGeos.limb, pedPantsMat);
    leftLeg.position.set(-0.08, 0.42, 0);
    const rightLeg = new THREE.Mesh(pedSharedGeos.limb, pedPantsMat);
    rightLeg.position.set(0.08, 0.42, 0);
    const leftArm = new THREE.Mesh(pedSharedGeos.limb, coatMat);
    leftArm.position.set(-0.22, 0.96, 0);
    const rightArm = new THREE.Mesh(pedSharedGeos.limb, coatMat);
    rightArm.position.set(0.22, 0.96, 0);

    pRoot.add(leftLeg, rightLeg, leftArm, rightArm);
    envGroup.add(pRoot);

    return {
      root: pRoot,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      ...cfg,
    };
  });

  scene.add(envGroup);

  const update = (elapsed: number) => {
    // 1. Glide cruising EV traffic along outer avenues
    for (let i = 0; i < cruisingVehicles.length; i++) {
      const v = cruisingVehicles[i];
      const span = v.range * 2;
      const progress = ((elapsed * v.speed + v.phase) % span + span) % span;
      const coord = v.dir === 1 ? -v.range + progress : v.range - progress;
      if (v.axis === 'x') {
        v.mesh.position.set(coord, 0.05, v.lanePos);
      } else {
        v.mesh.position.set(v.lanePos, 0.05, coord);
      }
    }

    // 3. Stroll NPC pedestrians back and forth along sidewalks
    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      const len = p.maxCoord - p.minCoord;
      const cycle = ((elapsed * p.speed + p.phase) % (len * 2) + len * 2) % (len * 2);
      const forward = cycle <= len;
      const coord = forward ? p.minCoord + cycle : p.maxCoord - (cycle - len);

      if (p.axis === 'x') {
        p.root.position.set(coord, 0.02, p.fixedCoord);
        p.root.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;
      } else {
        p.root.position.set(p.fixedCoord, 0.02, coord);
        p.root.rotation.y = forward ? 0 : Math.PI;
      }

      const swing = Math.sin(elapsed * 5.2 + p.phase) * 0.45;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.7;
      p.rightArm.rotation.x = swing * 0.7;
    }
  };

  return {
    update,
    dispose: () => {
      scene.remove(envGroup);
      disposables.forEach((d) => d.dispose());
    },
  };
}

function createNpcFacadeMaterial(
  variant: NpcFacadeVariant,
  maxAniso: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.MeshStandardMaterial {
  const { map, emissiveMap } = makeNpcBuildingFacadeTexture(variant, maxAniso);
  track(map);
  track(emissiveMap);
  return track(
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.72,
      metalness: 0.15,
    }),
  );
}

function buildModernEvCar(
  bodyColor: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.72, roughness: 0.25 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: 0.85, roughness: 0.12 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
  });

  const chassisGeo = new THREE.BoxGeometry(2.0, 0.58, 4.1);
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.y = 0.48;
  chassis.castShadow = true;
  car.add(chassis);

  const cabinGeo = new THREE.BoxGeometry(1.7, 0.52, 2.2);
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(0, 0.96, -0.15);
  cabin.castShadow = true;
  car.add(cabin);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.96, 0.32, 1.25],
    [0.96, 0.32, 1.25],
    [-0.96, 0.32, -1.25],
    [0.96, 0.32, -1.25],
  ].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(x, y, z);
    car.add(w);
  });

  const stripGeo = new THREE.BoxGeometry(1.6, 0.08, 0.06);
  const frontLight = new THREE.Mesh(stripGeo, lightMat);
  frontLight.position.set(0, 0.52, 2.06);
  car.add(frontLight);

  disposables.push(bodyMat, cabinMat, wheelMat, lightMat, chassisGeo, cabinGeo, wheelGeo, stripGeo);
  return car;
}
