import * as THREE from 'three';

export interface MapTextureSet {
  sandFloor: THREE.CanvasTexture;
  concreteTile: THREE.CanvasTexture;
  sandstoneWall: THREE.CanvasTexture;
  darkSandstone: THREE.CanvasTexture;
  woodCrate: THREE.CanvasTexture;
  hazardTrim: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createMapTextureSet(maxAnisotropy: number): MapTextureSet {
  const rand = seededRand(202604);

  // 1. Desert Sand / Packed Dirt Ground
  const [sandC, sandCtx] = makeCanvas(512);
  sandCtx.fillStyle = '#cdb58d';
  sandCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 3.5;
    sandCtx.fillStyle = rand() > 0.5 ? 'rgba(182, 152, 108, 0.25)' : 'rgba(225, 206, 172, 0.25)';
    sandCtx.fillRect(x, y, r, r);
  }
  // Subtle stone paving seams
  sandCtx.strokeStyle = 'rgba(130, 106, 74, 0.16)';
  sandCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 128) {
    sandCtx.beginPath();
    sandCtx.moveTo(0, y);
    sandCtx.lineTo(512, y);
    sandCtx.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    sandCtx.beginPath();
    sandCtx.moveTo(x, 0);
    sandCtx.lineTo(x, 512);
    sandCtx.stroke();
  }
  const sandFloor = finalizeTexture(sandC, 14, 14, maxAnisotropy);

  // 2. Concrete / Courtyard Tile (A/B sites & Mid catwalk)
  const [concC, concCtx] = makeCanvas(512);
  concCtx.fillStyle = '#b9b4a8';
  concCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    concCtx.fillStyle = rand() > 0.5 ? 'rgba(155, 148, 136, 0.22)' : 'rgba(205, 200, 190, 0.22)';
    concCtx.fillRect(x, y, 2, 2);
  }
  concCtx.strokeStyle = 'rgba(92, 88, 80, 0.35)';
  concCtx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    concCtx.beginPath();
    concCtx.moveTo(i, 0);
    concCtx.lineTo(i, 512);
    concCtx.stroke();
    concCtx.beginPath();
    concCtx.moveTo(0, i);
    concCtx.lineTo(512, i);
    concCtx.stroke();
  }
  const concreteTile = finalizeTexture(concC, 6, 6, maxAnisotropy);

  // 3. Sandstone Masonry Wall
  const [wallC, wallCtx] = makeCanvas(512);
  wallCtx.fillStyle = '#d9c097';
  wallCtx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = Math.floor((rand() - 0.5) * 20);
      wallCtx.fillStyle = `rgb(${216 + shade}, ${190 + shade}, ${149 + shade})`;
      wallCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
    }
  }
  for (let i = 0; i < 4000; i++) {
    wallCtx.fillStyle = rand() > 0.5 ? 'rgba(155, 130, 92, 0.16)' : 'rgba(242, 224, 192, 0.14)';
    wallCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  // Mortar lines
  wallCtx.strokeStyle = 'rgba(148, 124, 88, 0.42)';
  wallCtx.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    wallCtx.beginPath();
    wallCtx.moveTo(0, r * rowH);
    wallCtx.lineTo(512, r * rowH);
    wallCtx.stroke();
  }
  const sandstoneWall = finalizeTexture(wallC, 2, 1, maxAnisotropy);

  // 4. Darker Sandstone / Trim & Columns
  const [darkC, darkCtx] = makeCanvas(512);
  darkCtx.fillStyle = '#ae926c';
  darkCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    darkCtx.fillStyle = rand() > 0.5 ? 'rgba(120, 98, 68, 0.2)' : 'rgba(195, 170, 132, 0.18)';
    darkCtx.fillRect(rand() * 512, rand() * 512, 2.5, 2.5);
  }
  darkCtx.fillStyle = 'rgba(85, 68, 48, 0.22)';
  darkCtx.fillRect(0, 0, 512, 28);
  darkCtx.fillRect(0, 484, 512, 28);
  const darkSandstone = finalizeTexture(darkC, 1, 1, maxAnisotropy);

  // 5. Wooden Tactical Crate (Dust2 style reinforced crate)
  const [woodC, woodCtx] = makeCanvas(512);
  woodCtx.fillStyle = '#9c6c3c';
  woodCtx.fillRect(0, 0, 512, 512);
  // Planks
  for (let p = 0; p < 8; p++) {
    const py = p * 64;
    const tone = Math.floor((rand() - 0.5) * 18);
    woodCtx.fillStyle = `rgb(${156 + tone}, ${108 + tone}, ${60 + tone})`;
    woodCtx.fillRect(0, py + 2, 512, 60);
    // Wood grain streaks
    woodCtx.fillStyle = 'rgba(72, 44, 18, 0.14)';
    for (let g = 0; g < 18; g++) {
      woodCtx.fillRect(rand() * 440, py + 6 + rand() * 50, 40 + rand() * 80, 2);
    }
  }
  // Outer frame & diagonal brace
  woodCtx.strokeStyle = '#6f4824';
  woodCtx.lineWidth = 34;
  woodCtx.strokeRect(17, 17, 478, 478);
  woodCtx.beginPath();
  woodCtx.moveTo(32, 32);
  woodCtx.lineTo(480, 480);
  woodCtx.stroke();
  woodCtx.strokeStyle = '#533417';
  woodCtx.lineWidth = 6;
  woodCtx.strokeRect(34, 34, 444, 444);
  // Corner nails
  woodCtx.fillStyle = '#3f3f46';
  for (const [nx, ny] of [
    [22, 22], [490, 22], [22, 490], [490, 490],
    [256, 22], [256, 490], [22, 256], [490, 256],
  ]) {
    woodCtx.beginPath();
    woodCtx.arc(nx, ny, 6, 0, Math.PI * 2);
    woodCtx.fill();
  }
  const woodCrate = finalizeTexture(woodC, 1, 1, maxAnisotropy);

  // 6. Hazard / Bomb-Site Tactical Stripes
  const [hazC, hazCtx] = makeCanvas(256);
  hazCtx.fillStyle = '#eab308';
  hazCtx.fillRect(0, 0, 256, 256);
  hazCtx.fillStyle = '#1f2937';
  for (let i = -256; i < 512; i += 48) {
    hazCtx.beginPath();
    hazCtx.moveTo(i, 0);
    hazCtx.lineTo(i + 24, 0);
    hazCtx.lineTo(i - 232, 256);
    hazCtx.lineTo(i - 256, 256);
    hazCtx.closePath();
    hazCtx.fill();
  }
  const hazardTrim = finalizeTexture(hazC, 4, 1, maxAnisotropy);

  // 7. Mirage Warm Plaster Wall
  const [plasterC, plasterCtx] = makeCanvas(512);
  plasterCtx.fillStyle = '#e5d3b3';
  plasterCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3500; i++) {
    plasterCtx.fillStyle = rand() > 0.5 ? 'rgba(196, 174, 140, 0.18)' : 'rgba(248, 238, 220, 0.16)';
    plasterCtx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  // Subtle stucco wainscoting at bottom
  plasterCtx.fillStyle = 'rgba(164, 138, 102, 0.28)';
  plasterCtx.fillRect(0, 390, 512, 122);
  plasterCtx.fillStyle = 'rgba(130, 105, 74, 0.35)';
  plasterCtx.fillRect(0, 386, 512, 6);
  const plasterWall = finalizeTexture(plasterC, 2, 1, maxAnisotropy);

  // 8. Bright Desert Sky Dome Gradient
  const [skyC, skyCtx] = makeCanvas(512);
  const grad = skyCtx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#3876b8');
  grad.addColorStop(0.42, '#7cb5e4');
  grad.addColorStop(0.56, '#cfe5f3');
  grad.addColorStop(0.66, '#f2e4cb');
  grad.addColorStop(1, '#d7bf98');
  skyCtx.fillStyle = grad;
  skyCtx.fillRect(0, 0, 512, 512);
  const skyDome = finalizeTexture(skyC, 1, 1, maxAnisotropy);
  skyDome.wrapS = THREE.ClampToEdgeWrapping;
  skyDome.wrapT = THREE.ClampToEdgeWrapping;

  return {
    sandFloor,
    concreteTile,
    sandstoneWall,
    darkSandstone,
    woodCrate,
    hazardTrim,
    plasterWall,
    skyDome,
    dispose: () => {
      sandFloor.dispose();
      concreteTile.dispose();
      sandstoneWall.dispose();
      darkSandstone.dispose();
      woodCrate.dispose();
      hazardTrim.dispose();
      plasterWall.dispose();
      skyDome.dispose();
    },
  };
}
