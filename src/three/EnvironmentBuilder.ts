import * as THREE from 'three';
import { makeStonePlazaTexture } from './ProceduralTextures';

export function buildOutdoorEnvironment(
  scene: THREE.Scene,
  maxAniso: number,
): { dispose: () => void } {
  const envGroup = new THREE.Group();
  envGroup.name = 'OutdoorEnvironment';

  const disposables: Array<{ dispose: () => void }> = [];

  // Extended ground terrain so the world never floats in a cut-off box
  const groundGeo = new THREE.PlaneGeometry(240, 240);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x0b1019,
    roughness: 0.92,
    metalness: 0.05,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.02;
  groundMesh.receiveShadow = true;
  envGroup.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  // Main architectural stone plaza around the building
  const plazaTex = makeStonePlazaTexture(maxAniso);
  const plazaGeo = new THREE.BoxGeometry(56, 0.24, 42);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: plazaTex,
    roughness: 0.72,
    metalness: 0.12,
  });
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.set(0, -0.1, 4);
  plazaMesh.receiveShadow = true;
  envGroup.add(plazaMesh);
  disposables.push(plazaTex, plazaGeo, plazaMat);

  // Front access road
  const roadGeo = new THREE.BoxGeometry(110, 0.06, 7.5);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x111620,
    roughness: 0.85,
    metalness: 0.08,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.set(0, 0.01, 21.5);
  roadMesh.receiveShadow = true;
  envGroup.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  // Dashed lane markings on road
  const stripeGeo = new THREE.BoxGeometry(2.6, 0.02, 0.18);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.6,
  });
  for (let x = -42; x <= 42; x += 6) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(x, 0.05, 21.5);
    envGroup.add(stripe);
  }
  disposables.push(stripeGeo, stripeMat);

  // Small modern parking bay on front-right with 2 sleek EV cars
  const parkingGeo = new THREE.BoxGeometry(12, 0.05, 6.2);
  const parkingMat = new THREE.MeshStandardMaterial({
    color: 0x161f2d,
    roughness: 0.78,
  });
  const parking = new THREE.Mesh(parkingGeo, parkingMat);
  parking.position.set(19, 0.02, 14.5);
  parking.receiveShadow = true;
  envGroup.add(parking);
  disposables.push(parkingGeo, parkingMat);

  const carColors = [0x1e293b, 0x0f766e];
  carColors.forEach((col, idx) => {
    const car = buildModernEvCar(col, disposables);
    car.position.set(16.2 + idx * 4.6, 0.05, 14.5);
    car.rotation.y = Math.PI;
    envGroup.add(car);
  });

  // Glowing walkway accent strips leading to main entrance
  const ledGeo = new THREE.BoxGeometry(0.18, 0.04, 8.5);
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    emissive: 0xa3e635,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  [-2.6, 2.6].forEach((x) => {
    const strip = new THREE.Mesh(ledGeo, ledMat);
    strip.position.set(x, 0.03, 13.5);
    envGroup.add(strip);
  });
  disposables.push(ledGeo, ledMat);

  // Decorative concrete planters with greenery at building perimeter
  const planterGeo = new THREE.BoxGeometry(3.2, 0.55, 1.1);
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.2 });
  const hedgeGeo = new THREE.BoxGeometry(2.9, 0.55, 0.85);
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x1e4d34, roughness: 0.85 });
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
  disposables.push(planterGeo, planterMat, hedgeGeo, hedgeMat);

  // Garden lamp bollards along plaza edge
  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x222b38, metalness: 0.7, roughness: 0.35 });
  const lampHeadGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8);
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.6,
  });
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
  disposables.push(postGeo, postMat, lampHeadGeo, lampHeadMat);

  // InstancedMesh procedural modern trees (22 trees around campus perimeter)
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
    [-2, -22],
    [12, -21],
    [-16, -21],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.9 });
  const canopyGeo = new THREE.DodecahedronGeometry(1.45, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1f5137, roughness: 0.82 });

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
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  scene.add(envGroup);

  return {
    dispose: () => {
      scene.remove(envGroup);
      disposables.forEach((d) => d.dispose());
    },
  };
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
