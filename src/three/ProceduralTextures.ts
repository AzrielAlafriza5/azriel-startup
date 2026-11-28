import * as THREE from 'three';

export function makeStonePlazaTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121926';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle speckle noise
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAniso;
  return tex;
}

export function makeInteriorFloorTexture(maxAniso: number, warmWood = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (warmWood) {
    ctx.fillStyle = '#33261E';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(255,220,180,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, 512, 30);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#1A2232';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#253147';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

export function makeSignageTexture(
  title: string,
  subtitle: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const drawSign = (logoImg?: HTMLImageElement) => {
    ctx.clearRect(0, 0, 1024, 256);
    ctx.fillStyle = '#0B1018';
    ctx.fillRect(0, 0, 1024, 256);

    // Lime border bar
    ctx.strokeStyle = '#A3E635';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 1000, 232);

    // Subtle corner cyan accents
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(12, 12, 48, 8);
    ctx.fillRect(964, 236, 48, 8);

    // Logo frame on the left beside "AZRIEL STARTUP"
    const logoX = 52;
    const logoY = 42;
    const logoSize = 172;
    const radius = 34;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(logoX, logoY, logoSize, logoSize, radius);
    ctx.clip();
    ctx.fillStyle = '#11161F';
    ctx.fillRect(logoX, logoY, logoSize, logoSize);
    if (logoImg) {
      ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    }
    ctx.restore();

    // Subtle glowing border around the logo badge
    ctx.save();
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(logoX, logoY, logoSize, logoSize, radius);
    ctx.stroke();
    ctx.restore();

    // Brand text aligned neatly to the right of the logo
    const textCenterX = 602;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.shadowColor = 'rgba(163, 230, 53, 0.55)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 78px Outfit, sans-serif';
    ctx.fillText(title, textCenterX, 104);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(34, 211, 238, 0.4)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#A3E635';
    ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, textCenterX, 182);
    ctx.restore();
  };

  drawSign();

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawSign(img);
    tex.needsUpdate = true;
  };
  img.src = '/pwa-512x512.png';

  return tex;
}

export function makeWhiteboardTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 250);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('AZRIEL WORKFLOW ARCHITECTURE', 24, 38);

  const boxes = [
    { x: 24, y: 74, label: 'AZRIL AL', color: '#84CC16' },
    { x: 146, y: 74, label: 'MANSUER', color: '#06B6D4' },
    { x: 268, y: 74, label: 'ANDIK', color: '#3B82F6' },
    { x: 390, y: 74, label: 'AZRIL MUZ', color: '#10B981' },
  ];
  boxes.forEach((b, i) => {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, 98, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(b.label, b.x + 12, b.y + 27);
    if (i < boxes.length - 1) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x + 98, b.y + 22);
      ctx.lineTo(b.x + 122, b.y + 22);
      ctx.stroke();
    }
  });

  // Diagram lines
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 146, 464, 80);
  ctx.fillStyle = '#475569';
  ctx.font = '14px monospace';
  ctx.fillText('Azril Al -> Gemini Research -> DOCX/PDF/PPTX -> QC', 38, 192);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMonitorScreenCanvas(agentName: string): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  updateMonitorScreenTexture(canvas, texture, agentName, 'Standby', false);
  return { canvas, texture };
}

export function updateMonitorScreenTexture(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  agentName: string,
  statusText: string,
  active: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = active ? '#0B1726' : '#0D131F';
  ctx.fillRect(0, 0, 512, 256);

  // Header strip
  ctx.fillStyle = active ? '#A3E635' : '#22D3EE';
  ctx.fillRect(0, 0, 512, 10);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(agentName, 24, 46);

  ctx.fillStyle = active ? '#A3E635' : '#22D3EE';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(statusText.slice(0, 26), 24, 104);

  // Simulated code / progress bars
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(24, 140, 464, 18);
  ctx.fillStyle = active ? '#22D3EE' : '#334155';
  ctx.fillRect(24, 140, active ? 340 : 120, 18);

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(24, 174, 380, 12);
  ctx.fillRect(24, 198, 420, 12);

  texture.needsUpdate = true;
}

export function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type NpcFacadeVariant = 'corporate' | 'warm' | 'cyber' | 'slate';

export function makeNpcBuildingFacadeTexture(
  variant: NpcFacadeVariant,
  maxAniso: number,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 512;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  const wallBase =
    variant === 'corporate'
      ? '#171717'
      : variant === 'warm'
        ? '#1C1C1C'
        : variant === 'cyber'
          ? '#141414'
          : '#1F1F1F';
  const spandrelBase =
    variant === 'warm' ? '#262626' : variant === 'slate' ? '#2B2B2B' : '#222222';

  mctx.fillStyle = wallBase;
  mctx.fillRect(0, 0, size, size);

  // Pure black emissive map so NPC buildings emit zero light
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const cols = 12;
  const rows = 16;
  const cellW = size / cols;
  const cellH = size / rows;

  let seed =
    variant === 'corporate' ? 17 : variant === 'warm' ? 53 : variant === 'cyber' ? 97 : 131;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const windowShades = ['#262626', '#2D2D2D', '#353535', '#3D3D3D'];

  for (let r = 0; r < rows; r++) {
    // Structural floor spandrel band
    mctx.fillStyle = spandrelBase;
    mctx.fillRect(0, r * cellH, size, Math.max(3, cellH * 0.24));

    const floorOccupancy = 0.35 + rand() * 0.45;
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 4;
      const wy = r * cellH + cellH * 0.28;
      const ww = cellW - 8;
      const wh = cellH * 0.64;

      const roll = rand();
      if (roll >= floorOccupancy) {
        mctx.fillStyle = '#101010';
        mctx.fillRect(wx, wy, ww, wh);
        continue;
      }

      const shadeIndex = Math.min(windowShades.length - 1, Math.floor(rand() * windowShades.length));
      mctx.fillStyle = windowShades[shadeIndex];
      mctx.fillRect(wx, wy, ww, wh);

      // Subtle unlit blind variation in neutral dark gray
      if (rand() < 0.35) {
        mctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        mctx.fillRect(wx, wy, ww, wh * 0.35);
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;

  return { map, emissiveMap };
}

