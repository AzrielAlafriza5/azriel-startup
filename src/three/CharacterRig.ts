import * as THREE from 'three';
import { makeContactShadowTexture } from './ProceduralTextures';

export interface CharacterPalette {
  id: string;
  name: string;
  skinColor: number;
  hairColor: number;
  shirtColor: number;
  suitColor: number;
  tieColor?: number;
  pantsColor: number;
  shoeColor: number;
  hasGlasses?: boolean;
  isNpc?: boolean;
}

export interface ArticulatedCharacter {
  id: string;
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  folderProp: THREE.Mesh;
  coffeeCupProp: THREE.Group;
  cigaretteProp: THREE.Group;
  selectionRing: THREE.Mesh;
  hitbox: THREE.Mesh;
  dispose: () => void;
}

export const AGENT_PALETTES: Record<string, CharacterPalette> = {
  azril_al: {
    id: 'azril_al',
    name: 'AZRIL AL',
    skinColor: 0xe0b596,
    hairColor: 0x18181b,
    shirtColor: 0xf8fafc,
    suitColor: 0x111827,
    tieColor: 0xa3e635,
    pantsColor: 0x0f172a,
    shoeColor: 0x090d14,
  },
  mansuer: {
    id: 'mansuer',
    name: 'MANSUER',
    skinColor: 0xd9a886,
    hairColor: 0x292524,
    shirtColor: 0x22d3ee,
    suitColor: 0x1e293b,
    pantsColor: 0x1e293b,
    shoeColor: 0x111827,
  },
  andik: {
    id: 'andik',
    name: 'ANDIK',
    skinColor: 0xe4ba9c,
    hairColor: 0x1f2937,
    shirtColor: 0xe2e8f0,
    suitColor: 0x334155,
    pantsColor: 0x1e293b,
    shoeColor: 0x0f172a,
    hasGlasses: true,
  },
  azril_muz: {
    id: 'azril_muz',
    name: 'AZRIL MUZ',
    skinColor: 0xd5a484,
    hairColor: 0x0f172a,
    shirtColor: 0xf8fafc,
    suitColor: 0x182231,
    tieColor: 0x22d3ee,
    pantsColor: 0x111827,
    shoeColor: 0x090d14,
  },
  npc_coffee: {
    id: 'npc_coffee',
    name: 'Coffee Guest',
    skinColor: 0xdeb191,
    hairColor: 0x3f2e26,
    shirtColor: 0x475569,
    suitColor: 0x334155,
    pantsColor: 0x1e293b,
    shoeColor: 0x0f172a,
    isNpc: true,
  },
  npc_sleeper: {
    id: 'npc_sleeper',
    name: 'Resting Staff',
    skinColor: 0xd6a585,
    hairColor: 0x1c1917,
    shirtColor: 0x64748b,
    suitColor: 0x475569,
    pantsColor: 0x1e293b,
    shoeColor: 0x0f172a,
    isNpc: true,
  },
  npc_smoker: {
    id: 'npc_smoker',
    name: 'Lounge Staff',
    skinColor: 0xe1b797,
    hairColor: 0x27272a,
    shirtColor: 0x0f766e,
    suitColor: 0x1f2937,
    pantsColor: 0x0f172a,
    shoeColor: 0x090d14,
    isNpc: true,
  },
};

export function createCharacterRig(palette: CharacterPalette): ArticulatedCharacter {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = `Character_${palette.id}`;

  // Contact shadow disc grounded at y=0.01
  const shadowTex = track(makeContactShadowTexture());
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    }),
  );
  const shadowGeo = track(new THREE.PlaneGeometry(0.95, 0.95));
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Selection highlight ring
  const ringGeo = track(new THREE.RingGeometry(0.45, 0.58, 28));
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.03;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Hips pivot at waist height (0.85m)
  const hips = new THREE.Group();
  hips.position.y = 0.85;
  root.add(hips);

  const skinMat = track(new THREE.MeshStandardMaterial({ color: palette.skinColor, roughness: 0.65 }));
  const hairMat = track(new THREE.MeshStandardMaterial({ color: palette.hairColor, roughness: 0.75 }));
  const suitMat = track(new THREE.MeshStandardMaterial({ color: palette.suitColor, roughness: 0.55, metalness: 0.08 }));
  const shirtMat = track(new THREE.MeshStandardMaterial({ color: palette.shirtColor, roughness: 0.5 }));
  const pantsMat = track(new THREE.MeshStandardMaterial({ color: palette.pantsColor, roughness: 0.65 }));
  const shoeMat = track(new THREE.MeshStandardMaterial({ color: palette.shoeColor, roughness: 0.35, metalness: 0.2 }));

  // Torso
  const torso = new THREE.Group();
  hips.add(torso);

  const chestGeo = track(new THREE.BoxGeometry(0.44, 0.52, 0.24));
  const chest = new THREE.Mesh(chestGeo, suitMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  torso.add(chest);

  const shirtFrontGeo = track(new THREE.BoxGeometry(0.18, 0.36, 0.255));
  const shirtFront = new THREE.Mesh(shirtFrontGeo, shirtMat);
  shirtFront.position.set(0, 0.32, 0.005);
  torso.add(shirtFront);

  if (palette.tieColor) {
    const tieGeo = track(new THREE.BoxGeometry(0.065, 0.32, 0.27));
    const tieMat = track(new THREE.MeshStandardMaterial({ color: palette.tieColor, roughness: 0.35 }));
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(0, 0.29, 0.008);
    torso.add(tie);
  }

  // Head & Neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  torso.add(headGroup);

  const neckGeo = track(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 8));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const headGeo = track(new THREE.BoxGeometry(0.24, 0.26, 0.24));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.21;
  head.castShadow = true;
  headGroup.add(head);

  const hairTopGeo = track(new THREE.BoxGeometry(0.26, 0.09, 0.26));
  const hairTop = new THREE.Mesh(hairTopGeo, hairMat);
  hairTop.position.set(0, 0.35, -0.01);
  headGroup.add(hairTop);

  const hairBackGeo = track(new THREE.BoxGeometry(0.25, 0.17, 0.07));
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.position.set(0, 0.24, -0.1);
  headGroup.add(hairBack);

  // Eyes
  const eyeGeo = track(new THREE.BoxGeometry(0.032, 0.032, 0.02));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  [-0.055, 0.055].forEach((ex) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(ex, 0.22, 0.125);
    headGroup.add(eye);
  });

  // Optional Glasses (Andik)
  if (palette.hasGlasses) {
    const glassFrameGeo = track(new THREE.BoxGeometry(0.075, 0.048, 0.02));
    const glassFrameMat = track(
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.7, roughness: 0.2, wireframe: true }),
    );
    [-0.055, 0.055].forEach((gx) => {
      const lens = new THREE.Mesh(glassFrameGeo, glassFrameMat);
      lens.position.set(gx, 0.22, 0.132);
      headGroup.add(lens);
    });
  }

  // Arms
  function makeArm(side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group; handTip: THREE.Group } {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.48, 0);
    torso.add(shoulder);

    const upperGeo = track(new THREE.BoxGeometry(0.11, 0.26, 0.11));
    const upper = new THREE.Mesh(upperGeo, suitMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    shoulder.add(upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.25, 0);
    shoulder.add(forearm);

    const lowerGeo = track(new THREE.BoxGeometry(0.095, 0.24, 0.095));
    const lower = new THREE.Mesh(lowerGeo, suitMat);
    lower.position.y = -0.11;
    forearm.add(lower);

    const handTip = new THREE.Group();
    handTip.position.set(0, -0.24, 0);
    forearm.add(handTip);

    const handGeo = track(new THREE.BoxGeometry(0.08, 0.08, 0.08));
    const hand = new THREE.Mesh(handGeo, skinMat);
    handTip.add(hand);

    return { shoulder, forearm, handTip };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  function makeLeg(side: -1 | 1): THREE.Group {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.12, 0, 0);
    hips.add(legPivot);

    const legGeo = track(new THREE.BoxGeometry(0.15, 0.74, 0.16));
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.y = -0.37;
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoeGeo = track(new THREE.BoxGeometry(0.16, 0.1, 0.24));
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.78, 0.04);
    legPivot.add(shoe);

    return legPivot;
  }

  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  // Carryable Glowing Document Folder Prop (attached to right forearm)
  const folderGeo = track(new THREE.BoxGeometry(0.28, 0.04, 0.36));
  const folderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    }),
  );
  const folderProp = new THREE.Mesh(folderGeo, folderMat);
  folderProp.position.set(0.04, -0.24, 0.12);
  folderProp.visible = false;
  rightArm.forearm.add(folderProp);

  // Coffee Cup Prop (for NPC 1)
  const coffeeCupProp = new THREE.Group();
  const cupGeo = track(new THREE.CylinderGeometry(0.045, 0.036, 0.11, 10));
  const cupMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
  const cupMesh = new THREE.Mesh(cupGeo, cupMat);
  coffeeCupProp.add(cupMesh);
  coffeeCupProp.position.set(0, -0.25, 0.05);
  coffeeCupProp.visible = false;
  rightArm.forearm.add(coffeeCupProp);

  // Cigarette Prop (for NPC 3)
  const cigaretteProp = new THREE.Group();
  const cigGeo = track(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6));
  cigGeo.rotateX(Math.PI / 2);
  const cigMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  const tipGeo = track(new THREE.SphereGeometry(0.012, 6, 6));
  const tipMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 2 }));
  const cigMesh = new THREE.Mesh(cigGeo, cigMat);
  const tipMesh = new THREE.Mesh(tipGeo, tipMat);
  tipMesh.position.z = 0.048;
  cigaretteProp.add(cigMesh, tipMesh);
  cigaretteProp.position.set(0, -0.25, 0.06);
  cigaretteProp.visible = false;
  rightArm.forearm.add(cigaretteProp);

  // Raycast click hitbox
  const hitGeo = track(new THREE.BoxGeometry(0.85, 1.85, 0.85));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitbox = new THREE.Mesh(hitGeo, hitMat);
  hitbox.position.y = 0.95;
  hitbox.userData.characterId = palette.id;
  root.add(hitbox);

  return {
    id: palette.id,
    root,
    hips,
    torso,
    headGroup,
    leftArmPivot: leftArm.shoulder,
    rightArmPivot: rightArm.shoulder,
    leftForearmPivot: leftArm.forearm,
    rightForearmPivot: rightArm.forearm,
    leftLegPivot,
    rightLegPivot,
    folderProp,
    coffeeCupProp,
    cigaretteProp,
    selectionRing,
    hitbox,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
