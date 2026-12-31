import * as THREE from 'three';

/**
 * 9 Self-contained HD-2D 3D Interiors for O Segredo das Termas (Cuntis, Galicia).
 * Each room is 12m × 9m, cutaway on the south side (+Z) for clean 3/4 camera framing.
 * All textures are crisp 128×128 procedural pixel-art Canvas textures (NearestFilter, SRGBColorSpace).
 * Hardware-tuned for Intel HD 5500: max 3 PointLights per room, no cubemap shadows, low-poly geometry.
 */

const ROOM_HALF_W = 5.82;
const ROOM_MIN_Z = -4.32;
const ROOM_MAX_Z = 4.45;
const EXIT_POS = { x: 0, y: 0, z: 3.6 };

// Deterministic pixel hash for crisp organic variation
function hash2(x, y, seed = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makePixelTex(drawFn, repeatX = 1, repeatY = 1, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pxRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function buildInteriorTextures() {
  const S = 128;

  const graniteFloor = makePixelTex((ctx) => {
    const base = ['#6e6b68', '#666360', '#75716c', '#5e5b58'];
    pxRect(ctx, 0, 0, S, S, '#42403e');
    const tile = 32;
    for (let ty = 0; ty < S / tile; ty++) {
      const off = (ty % 2) * 16;
      for (let tx = -1; tx < S / tile + 1; tx++) {
        const bx = tx * tile + off;
        const by = ty * tile;
        const col = base[Math.floor(hash2(tx + 9, ty, 3) * base.length)];
        pxRect(ctx, bx + 2, by + 2, tile - 3, tile - 3, col);
        pxRect(ctx, bx + 2, by + 2, tile - 3, 2, '#87837c');
        pxRect(ctx, bx + 2, by + 2, 2, tile - 3, '#7d7973');
        pxRect(ctx, bx + 2, by + tile - 3, tile - 3, 2, '#4f4c49');
        for (let i = 0; i < 14; i++) {
          const fx = bx + 3 + Math.floor(hash2(tx * 17 + i, ty * 29, 11) * (tile - 6));
          const fy = by + 3 + Math.floor(hash2(ty * 23 + i, tx * 13, 19) * (tile - 6));
          pxRect(ctx, fx, fy, 2, 2, i % 3 === 0 ? '#858077' : '#575450');
        }
      }
    }
  }, 4, 3);

  const flagstoneFloor = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#2b2d38');
    const tones = ['#494c5c', '#525566', '#414452', '#5b5e70'];
    const rowH = 32;
    for (let r = 0; r < 4; r++) {
      const y = r * rowH;
      const off = (r % 2) * 20;
      for (let c = -1; c < 4; c++) {
        const w = c % 2 === 0 ? 48 : 32;
        const x = c * 42 + off;
        const col = tones[Math.floor(hash2(c + 5, r, 7) * tones.length)];
        pxRect(ctx, x + 2, y + 2, w - 3, rowH - 3, col);
        pxRect(ctx, x + 2, y + 2, w - 3, 2, '#6c7082');
        pxRect(ctx, x + 2, y + rowH - 3, w - 3, 2, '#353845');
        for (let i = 0; i < 10; i++) {
          const fx = x + 4 + Math.floor(hash2(c + i * 7, r + i * 3, 23) * Math.max(4, w - 8));
          const fy = y + 4 + Math.floor(hash2(r + i * 11, c + i * 5, 31) * (rowH - 8));
          pxRect(ctx, fx, fy, 2, 2, i % 2 === 0 ? '#65697a' : '#3a3d4c');
        }
      }
    }
  }, 4, 3);

  const plankFloor = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#291a14');
    const tones = ['#6e452a', '#633c24', '#7a4f31', '#59351f'];
    const ph = 16;
    for (let r = 0; r < S / ph; r++) {
      const y = r * ph;
      const joint = (Math.floor(hash2(r, 1, 5) * 3) + 1) * 32;
      for (let seg = 0; seg < 2; seg++) {
        const x0 = seg === 0 ? 0 : joint;
        const w = seg === 0 ? joint : S - joint;
        const col = tones[Math.floor(hash2(r, seg, 12) * tones.length)];
        pxRect(ctx, x0 + 1, y + 1, w - 2, ph - 2, col);
        pxRect(ctx, x0 + 1, y + 1, w - 2, 2, '#8c5e3a');
        pxRect(ctx, x0 + 1, y + ph - 3, w - 2, 2, '#472a19');
        // Wood grain streaks
        for (let g = 0; g < 4; g++) {
          const gx = x0 + 4 + Math.floor(hash2(r * 13 + g, seg * 7, 41) * Math.max(6, w - 16));
          const gy = y + 4 + (g % 3) * 3;
          pxRect(ctx, gx, gy, 10, 1, g % 2 === 0 ? '#855736' : '#4f2f1c');
        }
        // Iron nail dots at plank joints
        if (w > 12) {
          pxRect(ctx, x0 + 3, y + 4, 2, 2, '#241814');
          pxRect(ctx, x0 + 3, y + ph - 6, 2, 2, '#241814');
        }
      }
    }
  }, 4, 3);

  const bathFloor = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#17292e');
    const tones = ['#2a434a', '#243a40', '#314e57', '#20353b'];
    const t = 32;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const x = tx * t;
        const y = ty * t;
        const col = tones[Math.floor(hash2(tx, ty, 53) * tones.length)];
        pxRect(ctx, x + 2, y + 2, t - 3, t - 3, col);
        pxRect(ctx, x + 2, y + 2, t - 3, 2, '#48707a');
        pxRect(ctx, x + 2, y + t - 3, t - 3, 2, '#1b2c30');
        // Damp specular cyan flecks
        if (hash2(tx, ty, 88) > 0.35) {
          const sx = x + 6 + Math.floor(hash2(tx * 5, ty, 17) * 16);
          const sy = y + 6 + Math.floor(hash2(ty * 5, tx, 29) * 16);
          pxRect(ctx, sx, sy, 4, 2, '#538c99');
        }
        // Decorative diamond corner mosaic
        pxRect(ctx, x + 1, y + 1, 2, 2, '#3d787a');
      }
    }
  }, 4, 3);

  const stoneWall = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#302f36');
    const tones = ['#636061', '#5a5759', '#6e6a68', '#525054', '#69635e'];
    const rh = 16;
    for (let r = 0; r < S / rh; r++) {
      const y = r * rh;
      let x = -(r % 2) * 16;
      while (x < S) {
        const w = 24 + Math.floor(hash2(x + 40, r, 61) * 16);
        const col = tones[Math.floor(hash2(x + 80, r, 71) * tones.length)];
        pxRect(ctx, x + 2, y + 2, w - 3, rh - 3, col);
        pxRect(ctx, x + 2, y + 2, w - 3, 2, '#827e7a');
        pxRect(ctx, x + 2, y + rh - 3, w - 3, 2, '#424045');
        for (let i = 0; i < 4; i++) {
          const fx = x + 4 + Math.floor(hash2(x + i * 9, r, 91) * Math.max(4, w - 8));
          const fy = y + 4 + Math.floor(hash2(r + i * 7, x + 20, 97) * 8);
          pxRect(ctx, fx, fy, 2, 2, i === 0 ? '#7d7770' : '#4a484c');
        }
        x += w;
      }
    }
  }, 3, 1.5);

  const woodWall = makePixelTex((ctx) => {
    // Upper warm lime plaster
    pxRect(ctx, 0, 0, S, 76, '#b8a082');
    for (let y = 0; y < 76; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const h = hash2(x, y, 101);
        if (h > 0.7) pxRect(ctx, x, y, 4, 4, '#c7b093');
        else if (h < 0.25) pxRect(ctx, x, y, 4, 4, '#a1896d');
      }
    }
    // Half-timber oak framing
    pxRect(ctx, 0, 0, S, 8, '#4a2e1d');
    pxRect(ctx, 0, 68, S, 8, '#4a2e1d');
    pxRect(ctx, 0, 68, S, 2, '#69432b');
    for (const bx of [0, 60, 120]) {
      pxRect(ctx, bx, 0, 8, 76, '#472b1b');
      pxRect(ctx, bx + 2, 0, 2, 76, '#633e28');
    }
    // Diagonal timber brace
    for (let i = 0; i < 60; i += 4) {
      pxRect(ctx, 6 + i, 64 - i, 6, 6, '#4d2f1e');
    }
    // Lower dark wood wainscoting
    pxRect(ctx, 0, 76, S, 52, '#3d2417');
    for (let x = 0; x < S; x += 16) {
      pxRect(ctx, x + 2, 78, 13, 48, '#543321');
      pxRect(ctx, x + 2, 78, 13, 2, '#70472e');
      pxRect(ctx, x + 2, 78, 2, 48, '#66402a');
      pxRect(ctx, x + 13, 78, 2, 48, '#361f14');
    }
  }, 3, 1);

  const darkOak = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#4d2f1f');
    for (let y = 0; y < S; y += 8) {
      const col = y % 16 === 0 ? '#5c3a25' : '#4a2c1c';
      pxRect(ctx, 0, y, S, 8, col);
      pxRect(ctx, 0, y, S, 2, '#6e472f');
      for (let x = 0; x < S; x += 16) {
        const s = hash2(x, y, 131);
        if (s > 0.45) pxRect(ctx, x + 2, y + 4, 12, 2, '#382115');
      }
    }
  }, 2, 1);

  const roseWindow = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#171924');
    const c = S / 2;
    const drawPixelDisc = (rad, col) => {
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          if (Math.hypot(x + 1 - c, y + 1 - c) <= rad) pxRect(ctx, x, y, 2, 2, col);
        }
      }
    };
    drawPixelDisc(60, '#2e303e');
    drawPixelDisc(54, '#1b1d29');
    // Stained-glass petal rings
    for (let y = 0; y < S; y += 2) {
      for (let x = 0; x < S; x += 2) {
        const dx = x + 1 - c;
        const dy = y + 1 - c;
        const d = Math.hypot(dx, dy);
        if (d > 52) continue;
        const ang = Math.atan2(dy, dx) + Math.PI;
        const seg12 = Math.floor((ang / (Math.PI * 2)) * 12);
        const leadA = Math.abs(((ang / (Math.PI * 2)) * 12) % 1 - 0.5) > 0.43;
        if (leadA || Math.abs(d - 52) < 2 || Math.abs(d - 34) < 2 || Math.abs(d - 16) < 2) {
          pxRect(ctx, x, y, 2, 2, '#1c1d2b');
        } else if (d < 15) {
          pxRect(ctx, x, y, 2, 2, d < 8 ? '#fff4ba' : '#f2c14e');
        } else if (d < 34) {
          const cols = ['#2f7fe0', '#f5b942', '#47a8ff', '#cf4053'];
          pxRect(ctx, x, y, 2, 2, cols[seg12 % 4]);
        } else {
          const cols = ['#2856a3', '#d99536', '#3ca0e0', '#8c314e'];
          pxRect(ctx, x, y, 2, 2, cols[(seg12 + 1) % 4]);
        }
      }
    }
    // Outer luminous edge studs
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pxRect(ctx, c + Math.cos(a) * 43 - 3, c + Math.sin(a) * 43 - 3, 6, 6, i % 2 === 0 ? '#ffe794' : '#85d6ff');
    }
  }, 1, 1);

  const turqWater = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#107882');
    for (let y = 0; y < S; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const w =
          Math.sin(x * 0.095 + Math.cos(y * 0.08) * 1.6) +
          Math.cos(y * 0.11 - Math.sin(x * 0.07) * 1.4);
        if (w > 1.25) pxRect(ctx, x, y, 4, 4, '#a6fff5');
        else if (w > 0.65) pxRect(ctx, x, y, 4, 4, '#47e8db');
        else if (w > -0.1) pxRect(ctx, x, y, 4, 4, '#1eb8bd');
        else if (w > -0.8) pxRect(ctx, x, y, 4, 4, '#138e99');
        else pxRect(ctx, x, y, 4, 4, '#0d616e');
      }
    }
  }, 2, 1.5);

  const exitMat = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#3b241d');
    pxRect(ctx, 4, 4, S - 8, S - 8, '#7a2f38');
    pxRect(ctx, 10, 10, S - 20, S - 20, '#9e3e44');
    // Glowing golden border
    pxRect(ctx, 6, 6, S - 12, 4, '#f5c75d');
    pxRect(ctx, 6, S - 10, S - 12, 4, '#f5c75d');
    pxRect(ctx, 6, 6, 4, S - 12, '#f5c75d');
    pxRect(ctx, S - 10, 6, 4, S - 12, '#f5c75d');
    // Center Galician diamond & south chevron arrow
    for (let i = 0; i < 20; i++) {
      pxRect(ctx, 64 - i * 2, 34 + i, 4, 4, '#ffe999');
      pxRect(ctx, 60 + i * 2, 34 + i, 4, 4, '#ffe999');
      pxRect(ctx, 44 + i * 2, 74 + Math.min(i, 19 - i), 4, 4, '#ffd26b');
    }
    pxRect(ctx, 48, 56, 32, 6, '#f5c75d');
    pxRect(ctx, 56, 84, 16, 6, '#fff0b3');
  }, 1, 1);

  const parchmentMap = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#dec897');
    pxRect(ctx, 0, 0, S, 6, '#a68b5b');
    pxRect(ctx, 0, S - 6, S, 6, '#a68b5b');
    pxRect(ctx, 0, 0, 6, S, '#a68b5b');
    pxRect(ctx, S - 6, 0, 6, S, '#a68b5b');
    // Aged stains
    pxRect(ctx, 18, 22, 28, 20, '#d1b782');
    pxRect(ctx, 84, 72, 26, 26, '#ccb078');
    // Río Gallo winding across Cuntis
    for (let i = 0; i < S - 16; i += 4) {
      const rx = 20 + i * 0.72;
      const ry = 56 + Math.sin(i * 0.08) * 20;
      pxRect(ctx, rx, ry, 8, 8, '#3f8a9c');
      pxRect(ctx, rx + 2, ry + 2, 4, 4, '#6fc2d4');
    }
    // Red wax seal & landmarks
    pxRect(ctx, 58, 52, 12, 12, '#9e2e2f');
    pxRect(ctx, 60, 54, 8, 8, '#cc433b');
    pxRect(ctx, 30, 34, 10, 10, '#694e34');
    pxRect(ctx, 86, 28, 12, 10, '#694e34');
    // Compass rose
    pxRect(ctx, 98, 92, 4, 22, '#5c3c24');
    pxRect(ctx, 89, 101, 22, 4, '#5c3c24');
    pxRect(ctx, 98, 92, 4, 6, '#a8332f');
  }, 1, 1);

  const shelfBooks = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#2b1a12');
    const bookCols = ['#7d2933', '#2e5948', '#2f456e', '#996c2e', '#633759', '#4f4a45', '#a65033'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = shelf * 32;
      pxRect(ctx, 0, sy + 26, S, 6, '#593622');
      pxRect(ctx, 0, sy + 26, S, 2, '#784c31');
      let x = 4;
      while (x < S - 6) {
        const w = 6 + Math.floor(hash2(x, shelf, 141) * 6);
        const h = 16 + Math.floor(hash2(shelf, x, 149) * 8);
        const col = bookCols[Math.floor(hash2(x + 11, shelf * 7, 157) * bookCols.length)];
        pxRect(ctx, x, sy + 26 - h, w - 1, h, col);
        pxRect(ctx, x, sy + 26 - h + 3, w - 1, 2, '#d4af55');
        x += w + (hash2(x, shelf, 163) > 0.78 ? 4 : 0);
      }
    }
  }, 1, 1);

  const tavernBottles = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#2b1811');
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = shelf * 42 + 6;
      pxRect(ctx, 0, sy + 30, S, 6, '#5c3823');
      pxRect(ctx, 0, sy + 30, S, 2, '#7d4f32');
      for (let x = 8; x < S - 10; x += 14) {
        const h = hash2(x, shelf, 181);
        if (h < 0.14) continue;
        const body = h > 0.65 ? '#2d7a4f' : h > 0.4 ? '#8f4726' : '#c7973e';
        const glint = h > 0.65 ? '#6ad48f' : '#ffe28f';
        pxRect(ctx, x, sy + 12, 8, 18, body);
        pxRect(ctx, x + 2, sy + 6, 4, 6, body);
        pxRect(ctx, x + 2, sy + 4, 4, 2, '#d9c39c');
        pxRect(ctx, x + 2, sy + 15, 2, 10, glint);
        pxRect(ctx, x + 1, sy + 20, 6, 4, '#ede0c0');
      }
    }
  }, 1, 1);

  const barrelTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#5c3921');
    for (let x = 0; x < S; x += 16) {
      pxRect(ctx, x + 1, 0, 14, S, x % 32 === 0 ? '#6e4529' : '#57351e');
      pxRect(ctx, x + 2, 0, 2, S, '#825433');
    }
    // Iron hoops
    for (const hy of [16, 40, 82, 106]) {
      pxRect(ctx, 0, hy, S, 8, '#2b2f38');
      pxRect(ctx, 0, hy + 1, S, 2, '#4c5261');
      for (let rx = 8; rx < S; rx += 24) pxRect(ctx, rx, hy + 3, 2, 2, '#7c8496');
    }
  }, 1, 1);

  const hearthStone = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#2b2626');
    const tones = ['#574f4c', '#4a4340', '#635a54', '#3b3533'];
    for (let r = 0; r < 8; r++) {
      const y = r * 16;
      const off = (r % 2) * 16;
      for (let c = -1; c < 5; c++) {
        const x = c * 32 + off;
        const soot = r > 4 ? '#2e2928' : tones[Math.floor(hash2(c + 5, r, 211) * tones.length)];
        pxRect(ctx, x + 2, y + 2, 28, 13, soot);
        pxRect(ctx, x + 2, y + 2, 28, 2, r > 4 ? '#403937' : '#756b64');
      }
    }
  }, 1, 1);

  const crimsonRunner = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#5c1824');
    pxRect(ctx, 8, 0, 6, S, '#d9a43d');
    pxRect(ctx, S - 14, 0, 6, S, '#d9a43d');
    pxRect(ctx, 18, 0, S - 36, S, '#7d2230');
    for (let y = 8; y < S; y += 32) {
      pxRect(ctx, 56, y, 16, 16, '#c79232');
      pxRect(ctx, 60, y + 4, 8, 8, '#5c1824');
      pxRect(ctx, 62, y + 6, 4, 4, '#ffe082');
    }
  }, 1, 3);

  const runeCircle = makePixelTex((ctx) => {
    ctx.clearRect(0, 0, S, S);
    const c = S / 2;
    for (let y = 0; y < S; y += 2) {
      for (let x = 0; x < S; x += 2) {
        const dx = x + 1 - c;
        const dy = y + 1 - c;
        const d = Math.hypot(dx, dy);
        if ((d > 54 && d < 59) || (d > 40 && d < 44) || (d > 14 && d < 18)) {
          pxRect(ctx, x, y, 2, 2, '#5bf2ea');
        } else if (d > 44 && d < 54) {
          const a = Math.atan2(dy, dx);
          if (Math.abs(Math.sin(a * 6)) > 0.85) pxRect(ctx, x, y, 2, 2, '#ffe899');
        }
      }
    }
    // Cross ticks
    for (let i = -54; i <= 54; i += 4) {
      if (Math.abs(i) > 18 && Math.abs(i) < 40) {
        pxRect(ctx, c + i - 1, c - 1, 2, 2, '#7dfff6');
        pxRect(ctx, c - 1, c + i - 1, 2, 2, '#7dfff6');
      }
    }
  }, 1, 1);

  const steamPuff = makePixelTex((ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    const pix = [
      [5, 4, 6, 2],
      [3, 6, 10, 4],
      [4, 10, 8, 2],
    ];
    for (const [x, y, w, h] of pix) pxRect(ctx, x, y, w, h, '#e8fffd');
    pxRect(ctx, 5, 5, 5, 2, '#ffffff');
    pxRect(ctx, 4, 10, 7, 1, '#a9f0ed');
  }, 1, 1, 16);

  const flameTex = makePixelTex((ctx) => {
    ctx.clearRect(0, 0, 16, 24);
    pxRect(ctx, 4, 14, 8, 8, '#ff7722');
    pxRect(ctx, 5, 10, 6, 10, '#ffae33');
    pxRect(ctx, 6, 6, 4, 8, '#ffe066');
    pxRect(ctx, 7, 3, 2, 5, '#ffaa22');
    pxRect(ctx, 6, 14, 4, 6, '#fff8c9');
  }, 1, 1, 24);

  const spectralFlameTex = makePixelTex((ctx) => {
    ctx.clearRect(0, 0, 16, 24);
    pxRect(ctx, 4, 14, 8, 8, '#1fa8ad');
    pxRect(ctx, 5, 10, 6, 10, '#5ef5e8');
    pxRect(ctx, 6, 6, 4, 8, '#b8fffb');
    pxRect(ctx, 7, 3, 2, 5, '#ffe899');
    pxRect(ctx, 6, 14, 4, 6, '#ffffff');
  }, 1, 1, 24);

  const checkerFloor = makePixelTex((ctx) => {
    const t = 32;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const dark = (tx + ty) % 2 === 0;
        const x = tx * t;
        const y = ty * t;
        pxRect(ctx, x, y, t, t, dark ? '#1f212b' : '#ccc7bc');
        pxRect(ctx, x + 2, y + 2, t - 4, t - 4, dark ? '#2a2d3a' : '#e6e1d5');
        pxRect(ctx, x + 2, y + 2, t - 4, 2, dark ? '#3f4457' : '#f5f2ea');
        if (hash2(tx, ty, 241) > 0.45) {
          pxRect(ctx, x + 10, y + 14, 4, 2, dark ? '#363a4a' : '#d6d0c4');
        }
      }
    }
  }, 4, 3);

  const barberWall = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, 72, '#e3dccd');
    for (let y = 0; y < 72; y += 8) {
      pxRect(ctx, 0, y, S, 2, '#d6cebc');
    }
    // Classic red/white/blue pinstripe dado molding
    pxRect(ctx, 0, 66, S, 3, '#c93838');
    pxRect(ctx, 0, 69, S, 3, '#f2efe8');
    pxRect(ctx, 0, 72, S, 3, '#2c5ca6');
    // Vintage teal-slate wainscoting
    pxRect(ctx, 0, 75, S, 53, '#2b4a4c');
    for (let x = 0; x < S; x += 16) {
      pxRect(ctx, x + 2, 78, 12, 46, '#396163');
      pxRect(ctx, x + 2, 78, 12, 2, '#528082');
      pxRect(ctx, x + 12, 78, 2, 46, '#223b3d');
    }
  }, 3, 1);

  const barberPoleTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#f4f2eb');
    for (let y = 0; y < S; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const band = ((x + y) % 64 + 64) % 64;
        if (band < 16) pxRect(ctx, x, y, 4, 4, '#d13232');
        else if (band >= 32 && band < 48) pxRect(ctx, x, y, 4, 4, '#235db0');
      }
    }
    // Subtle vertical glass sheen
    for (let y = 0; y < S; y += 4) {
      pxRect(ctx, 20, y, 8, 4, 'rgba(255,255,255,0.3)');
    }
  }, 1, 1);

  const mirrorGlassTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#7d9db0');
    pxRect(ctx, 4, 4, S - 8, S - 8, '#a8c8db');
    // Diagonal bright reflection streaks
    for (let i = 0; i < S; i += 4) {
      pxRect(ctx, i, S - i, 18, 4, '#d2e8f5');
      if (i % 16 === 0) pxRect(ctx, Math.max(0, i - 28), S - i, 10, 4, '#eaf6fc');
    }
    pxRect(ctx, 0, 0, S, 4, '#d9a441');
    pxRect(ctx, 0, S - 4, S, 4, '#8f5e24');
    pxRect(ctx, 0, 0, 4, S, '#d9a441');
    pxRect(ctx, S - 4, 0, 4, S, '#8f5e24');
  }, 1, 1);

  const cologneShelfTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#33221a');
    const bottles = ['#369c6c', '#e09a38', '#4482c4', '#c94c5a', '#e8dfcc', '#60b8b0'];
    for (let row = 0; row < 3; row++) {
      const sy = row * 42 + 6;
      pxRect(ctx, 0, sy + 30, S, 6, '#69422b');
      pxRect(ctx, 0, sy + 30, S, 2, '#8a593a');
      for (let x = 10; x < S - 12; x += 18) {
        const col = bottles[Math.floor(hash2(x, row, 271) * bottles.length)];
        pxRect(ctx, x, sy + 12, 10, 18, col);
        pxRect(ctx, x + 3, sy + 6, 4, 6, '#dce6ed');
        pxRect(ctx, x + 2, sy + 4, 6, 2, '#d9a441');
        pxRect(ctx, x + 2, sy + 15, 2, 10, '#ffffff');
        pxRect(ctx, x + 2, sy + 20, 6, 4, '#f2ead8');
      }
    }
  }, 1, 1);

  const marketTileFloor = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#b5bfb8');
    const tones = ['#dbe2dc', '#d1d9d2', '#e2e8e2', '#cbd4cc'];
    const t = 32;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const x = tx * t;
        const y = ty * t;
        const col = tones[Math.floor(hash2(tx, ty, 307) * tones.length)];
        pxRect(ctx, x + 2, y + 2, t - 3, t - 3, col);
        pxRect(ctx, x + 2, y + 2, t - 3, 2, '#eef2ee');
        for (let i = 0; i < 6; i++) {
          const fx = x + 4 + Math.floor(hash2(tx * 11 + i, ty, 313) * 22);
          const fy = y + 4 + Math.floor(hash2(ty * 13 + i, tx, 317) * 22);
          pxRect(ctx, fx, fy, 2, 2, i % 2 === 0 ? '#aeb8b0' : '#f2f5f2');
        }
      }
    }
  }, 4, 3);

  const marketWall = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, 76, '#eae6da');
    pxRect(ctx, 0, 74, S, 6, '#e6b847');
    pxRect(ctx, 0, 80, S, 48, '#2d7546');
    for (let x = 0; x < S; x += 16) {
      pxRect(ctx, x + 2, 84, 12, 40, '#388a54');
      pxRect(ctx, x + 2, 84, 12, 2, '#53a86f');
    }
  }, 3, 1);

  const groceryShelfA = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#4d3a2c');
    const items = ['#e0a63b', '#c93838', '#f0ebe0', '#3875b8', '#5ba34f', '#d9782b'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = shelf * 32;
      pxRect(ctx, 0, sy + 26, S, 6, '#87603c');
      pxRect(ctx, 0, sy + 26, S, 2, '#ad8157');
      if (shelf === 0) {
        // Golden bread loaves & baguettes on top shelf
        for (let x = 6; x < S - 10; x += 22) {
          pxRect(ctx, x, sy + 12, 18, 14, '#c78338');
          pxRect(ctx, x + 2, sy + 10, 14, 4, '#e3a854');
          pxRect(ctx, x + 5, sy + 14, 2, 4, '#8f5521');
          pxRect(ctx, x + 11, sy + 14, 2, 4, '#8f5521');
        }
      } else {
        for (let x = 4; x < S - 8; x += 14) {
          const col = items[Math.floor(hash2(x, shelf, 347) * items.length)];
          const h = 14 + (shelf === 2 ? 6 : Math.floor(hash2(shelf, x, 353) * 8));
          pxRect(ctx, x, sy + 26 - h, 11, h, col);
          pxRect(ctx, x + 2, sy + 26 - h + 4, 7, 4, '#f5f2ea');
          pxRect(ctx, x, sy + 26 - h, 11, 2, '#ffffff');
        }
      }
    }
  }, 1, 1);

  const groceryShelfB = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#3a423b');
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = shelf * 32;
      pxRect(ctx, 0, sy + 26, S, 6, '#6e8071');
      pxRect(ctx, 0, sy + 26, S, 2, '#99ad9c');
      if (shelf === 1 || shelf === 2) {
        // Colorful fruit crates
        const crateCols = ['#eb862f', '#d43d3d', '#ebd246', '#56a847'];
        for (let c = 0; c < 4; c++) {
          const cx = 4 + c * 31;
          pxRect(ctx, cx, sy + 14, 27, 12, '#916336');
          pxRect(ctx, cx + 2, sy + 10, 23, 8, crateCols[(c + shelf) % 4]);
          for (let fx = cx + 4; fx < cx + 22; fx += 6) {
            pxRect(ctx, fx, sy + 8, 4, 4, '#fff2c2');
          }
        }
      } else {
        // Milk cartons & dairy bottles
        for (let x = 6; x < S - 8; x += 15) {
          const blue = x % 30 === 6;
          pxRect(ctx, x, sy + 10, 11, 16, '#f2f6fa');
          pxRect(ctx, x, sy + 10, 11, 5, blue ? '#327ec7' : '#cf4040');
          pxRect(ctx, x + 3, sy + 6, 5, 4, '#d9e3eb');
          pxRect(ctx, x + 2, sy + 18, 7, 4, blue ? '#7ab8eb' : '#ed9a9a');
        }
      }
    }
  }, 1, 1);

  const saltSackTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#ded2b8');
    for (let y = 0; y < S; y += 8) {
      for (let x = 0; x < S; x += 8) {
        if ((x + y) % 16 === 0) pxRect(ctx, x, y, 4, 4, '#cfc1a3');
      }
    }
    pxRect(ctx, 0, 38, S, 10, '#2a6bb0');
    pxRect(ctx, 0, 78, S, 10, '#2a6bb0');
    ctx.fillStyle = '#1f4f85';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAL', S / 2, S / 2 + 2);
  }, 1, 1);

  const redCheckTex = makePixelTex((ctx) => {
    const t = 16;
    for (let y = 0; y < S / t; y++) {
      for (let x = 0; x < S / t; x++) {
        const rx = x % 2 === 0;
        const ry = y % 2 === 0;
        const col = rx && ry ? '#a8232d' : rx || ry ? '#d4484c' : '#f2ead9';
        pxRect(ctx, x * t, y * t, t, t, col);
      }
    }
  }, 2, 2);

  const caldoTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#a8b55c');
    for (let y = 0; y < S; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const h = hash2(x, y, 401);
        if (h > 0.78) pxRect(ctx, x, y, 6, 4, '#2d6e35'); // grelos greens
        else if (h > 0.66) pxRect(ctx, x, y, 4, 4, '#f0e7cf'); // white beans
        else if (h < 0.14) pxRect(ctx, x, y, 4, 2, '#e3c85b'); // golden broth oil
      }
    }
  }, 1, 1);

  const shoeShelfTex = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, S, '#593924');
    const shoeCols = ['#2a232b', '#873d28', '#b82d3f', '#2f5e8c', '#c7974a', '#593822'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = shelf * 32;
      pxRect(ctx, 0, sy + 26, S, 6, '#8f5d38');
      pxRect(ctx, 0, sy + 26, S, 2, '#b88254');
      for (let x = 6; x < S - 10; x += 28) {
        const col = shoeCols[Math.floor(hash2(x, shelf, 439) * shoeCols.length)];
        const isBoot = (x + shelf) % 2 === 0;
        if (isBoot) {
          // Classic ankle/rain boot pair silhouette
          pxRect(ctx, x + 2, sy + 10, 7, 16, col);
          pxRect(ctx, x + 2, sy + 20, 14, 6, col);
          pxRect(ctx, x + 1, sy + 24, 15, 2, '#1f181c');
          pxRect(ctx, x + 4, sy + 12, 2, 6, '#ffffff');
        } else {
          // Crisp low shoe / Galician zoco silhouette
          pxRect(ctx, x + 3, sy + 18, 16, 6, col);
          pxRect(ctx, x + 2, sy + 23, 18, 3, '#c7a471');
          pxRect(ctx, x + 6, sy + 16, 8, 2, col);
          pxRect(ctx, x + 10, sy + 19, 4, 2, '#ffffff');
        }
      }
    }
  }, 1, 1);

  const boutiqueWall = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, 76, '#e8dcc8');
    for (let x = 0; x < S; x += 32) {
      pxRect(ctx, x, 0, 4, 76, '#dfd0b8');
    }
    pxRect(ctx, 0, 74, S, 5, '#8a2b3d');
    pxRect(ctx, 0, 79, S, 3, '#d4a442');
    pxRect(ctx, 0, 82, S, 46, '#593622');
    for (let x = 0; x < S; x += 16) {
      pxRect(ctx, x + 2, 86, 12, 38, '#6e452b');
      pxRect(ctx, x + 2, 86, 12, 2, '#8c5c3c');
    }
  }, 3, 1);

  const clampArt = (t) => {
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  // Lotería A Meiga da Burga — clean royal-blue & cream diamond tile floor (seamless 2×2 diamonds)
  const loteriaFloor = makePixelTex((ctx) => {
    const P = 64;
    for (let y = 0; y < S; y += 2) {
      for (let x = 0; x < S; x += 2) {
        const u = x % P;
        const v = y % P;
        const d = Math.abs(u + 1 - P / 2) + Math.abs(v + 1 - P / 2);
        const checker = ((Math.floor(x / P) + Math.floor(y / P)) % 2) === 0;
        let col;
        if (Math.abs(d - 32) <= 1.5) {
          col = '#637896';
        } else if (d < 31) {
          // Cream diamond
          const edge = d > 26;
          if (edge) col = u < P / 2 && v < P / 2 ? '#fffcf2' : '#d6cdb4';
          else col = checker ? '#f5efe0' : '#ede6d3';
        } else {
          // Royal-blue diamond
          const corner = Math.min(u, P - 2 - u) + Math.min(v, P - 2 - v);
          if (corner > 24 && corner < 29) col = '#1c63a8';
          else col = (u + v) % 8 === 0 ? '#0c4170' : '#0f4c81';
        }
        pxRect(ctx, x, y, 2, 2, col);
      }
    }
    // Subtle golden corner cabochon studs at diamond vertices
    for (const [gx, gy] of [
      [30, 0],
      [94, 0],
      [30, 62],
      [94, 62],
      [30, 124],
      [94, 124],
      [0, 30],
      [62, 30],
      [124, 30],
      [0, 94],
      [62, 94],
      [124, 94],
    ]) {
      pxRect(ctx, gx, gy, 4, 4, '#d9ab38');
      pxRect(ctx, gx, gy, 2, 2, '#ffea94');
    }
  }, 4, 3);

  // Lotería walls — crisp white upper wall & official royal-blue (#0f4c81) paneling with gold trim
  const loteriaWall = makePixelTex((ctx) => {
    pxRect(ctx, 0, 0, S, 70, '#f2f5fa');
    for (let x = 0; x < S; x += 32) {
      pxRect(ctx, x, 6, 2, 62, '#dfe6f0');
    }
    // Upper crown gold molding
    pxRect(ctx, 0, 0, S, 4, '#b8861f');
    pxRect(ctx, 0, 4, S, 2, '#f5d469');
    // Royal-blue accent stripe & gleaming gold dado rail
    pxRect(ctx, 0, 64, S, 4, '#0f4c81');
    pxRect(ctx, 0, 68, S, 2, '#f7dc7e');
    pxRect(ctx, 0, 70, S, 4, '#d4a133');
    pxRect(ctx, 0, 74, S, 2, '#996e17');
    // Lower Loterías royal-blue wainscoting panels
    pxRect(ctx, 0, 76, S, 52, '#0f4c81');
    for (let x = 0; x < S; x += 32) {
      pxRect(ctx, x + 4, 82, 24, 38, '#0b3c69');
      pxRect(ctx, x + 6, 84, 20, 34, '#155a96');
      pxRect(ctx, x + 6, 84, 20, 2, '#2d79bf');
      pxRect(ctx, x + 6, 84, 2, 34, '#246fb5');
      pxRect(ctx, x + 6, 116, 20, 2, '#093054');
      // Corner gold pin studs
      pxRect(ctx, x + 8, 86, 2, 2, '#f0c854');
      pxRect(ctx, x + 22, 86, 2, 2, '#f0c854');
    }
    pxRect(ctx, 0, 122, S, 6, '#092c4d');
    pxRect(ctx, 0, 121, S, 2, '#d4a133');
  }, 3, 1);

  // Centerpiece pixel-art mural: charming Galician meiga riding a broomstick over steaming turquoise burga
  const meigaMuralTex = clampArt(
    makePixelTex((ctx) => {
      // Deep royal-blue night-sky gradient with subtle pixel dithering
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const t = y / S;
          const dith = ((x + y) / 2) % 2 === 0;
          let col = '#0a254a';
          if (t + (dith ? 0.05 : -0.05) > 0.56) col = '#175a99';
          else if (t + (dith ? 0.05 : -0.05) > 0.28) col = '#0f4c81';
          pxRect(ctx, x, y, 2, 2, col);
        }
      }
      // Subtle radial sky glow behind the flying meiga
      for (let y = 20; y < 86; y += 2) {
        for (let x = 22; x < 104; x += 2) {
          const d = Math.hypot(x - 62, y - 50);
          if (d < 30 && ((x + y) / 2) % 2 === 0) pxRect(ctx, x, y, 2, 2, '#1f6fb3');
        }
      }
      // Ornate golden inner frame border
      pxRect(ctx, 0, 0, S, 4, '#d9ab38');
      pxRect(ctx, 0, S - 4, S, 4, '#9c7119');
      pxRect(ctx, 0, 0, 4, S, '#d9ab38');
      pxRect(ctx, S - 4, 0, 4, S, '#9c7119');
      pxRect(ctx, 6, 6, S - 12, 2, '#ffe88a');
      pxRect(ctx, 6, S - 8, S - 12, 2, '#ffe88a');
      pxRect(ctx, 6, 6, 2, S - 12, '#ffe88a');
      pxRect(ctx, S - 8, 6, 2, S - 12, '#ffe88a');

      // Crescent moon upper-left
      for (let y = 12; y <= 40; y += 2) {
        for (let x = 12; x <= 40; x += 2) {
          const d1 = Math.hypot(x - 26, y - 26);
          const d2 = Math.hypot(x - 31, y - 23);
          if (d1 < 11 && d2 > 9.2) pxRect(ctx, x, y, 2, 2, d1 > 8 ? '#f5cd58' : '#fff5b8');
        }
      }

      // Steaming turquoise thermal spring (A Burga) in stone basin
      pxRect(ctx, 8, 92, S - 16, 28, '#0b6d78');
      for (let y = 92; y < 118; y += 2) {
        for (let x = 10; x < S - 10; x += 2) {
          const w = Math.sin(x * 0.16 + y * 0.35) + Math.cos(y * 0.25 - x * 0.1);
          if (w > 1.15) pxRect(ctx, x, y, 2, 2, '#c2fff8');
          else if (w > 0.5) pxRect(ctx, x, y, 2, 2, '#47e8db');
          else if (w > -0.25) pxRect(ctx, x, y, 2, 2, '#17b2bc');
        }
      }
      // Granite thermal basin rim blocks
      for (let x = 8; x < S - 8; x += 12) {
        pxRect(ctx, x, 88, 10, 6, x % 24 === 8 ? '#8792a3' : '#6f798a');
        pxRect(ctx, x, 88, 10, 2, '#adb7c7');
      }
      // Rising pixel steam curls from the burga
      const steamCols = [28, 48, 68, 90];
      steamCols.forEach((sx, idx) => {
        for (let step = 0; step < 9; step++) {
          const wy = 84 - step * 3;
          const wx = sx + Math.round(Math.sin(step * 0.8 + idx) * 3);
          pxRect(ctx, wx, wy, step < 4 ? 4 : 2, 2, step < 3 ? '#d6fffc' : '#9ce8e6');
        }
      });

      // Lucky 4-leaf clover (trevo) upper-right
      const cx = 100;
      const cy = 28;
      for (const [ox, oy] of [
        [-4, -4],
        [4, -4],
        [-4, 4],
        [4, 4],
      ]) {
        pxRect(ctx, cx + ox - 3, cy + oy - 3, 6, 6, '#26a850');
        pxRect(ctx, cx + ox - 2, cy + oy - 2, 4, 4, '#59e081');
        pxRect(ctx, cx + ox - 1, cy + oy - 2, 2, 2, '#a3ffbe');
      }
      pxRect(ctx, cx - 1, cy - 1, 2, 2, '#176b33');
      pxRect(ctx, cx - 1, cy + 5, 2, 8, '#1e8541');
      pxRect(ctx, cx + 1, cy + 11, 2, 4, '#26a850');

      // Broomstick slanted gently up-right
      for (let i = 0; i < 36; i++) {
        const bx = 28 + i * 2;
        const by = Math.round(70 - i * 0.56);
        pxRect(ctx, bx, by, 3, 3, '#9c6236');
        pxRect(ctx, bx, by, 3, 1, '#cc8b50');
      }
      // Golden straw bristles flaring left-down
      for (let i = 0; i < 10; i++) {
        const by = 62 + i * 2;
        const len = 10 + (i % 3) * 4;
        pxRect(ctx, 29 - len, by, len, 2, i % 2 === 0 ? '#f0c554' : '#cf9a2f');
      }
      pxRect(ctx, 28, 66, 4, 10, '#cf3838'); // red ribbon tie

      // Charming Galician witch (meiga) riding the broom
      // Flowing royal-purple cloak trailing back left
      pxRect(ctx, 44, 52, 22, 12, '#3c256e');
      pxRect(ctx, 36, 58, 14, 8, '#4e318a');
      pxRect(ctx, 48, 50, 14, 4, '#6947ab');
      pxRect(ctx, 42, 60, 2, 2, '#ffea85');
      pxRect(ctx, 50, 56, 2, 2, '#ffea85');
      // Buckled boot dipping below broom
      pxRect(ctx, 58, 64, 6, 4, '#1b1d2b');
      pxRect(ctx, 60, 64, 2, 2, '#f5c74c');
      // Warm auburn hair streaming back
      pxRect(ctx, 52, 38, 12, 8, '#a8422b');
      pxRect(ctx, 44, 40, 10, 6, '#d15e3d');
      pxRect(ctx, 40, 44, 6, 4, '#a8422b');
      // Friendly smiling face looking right
      pxRect(ctx, 62, 38, 10, 10, '#f5d2b3');
      pxRect(ctx, 70, 42, 2, 2, '#e0af8c'); // nose tip
      pxRect(ctx, 67, 40, 2, 2, '#1b1624'); // eye
      pxRect(ctx, 65, 44, 2, 2, '#d98a7c'); // blush
      pxRect(ctx, 68, 45, 2, 1, '#a8524c'); // smile
      // Arm reaching forward to grip broom
      pxRect(ctx, 64, 50, 8, 4, '#5e3ea1');
      pxRect(ctx, 70, 52, 4, 4, '#f5d2b3');
      // Classic pointed witch hat with gold band & buckle
      pxRect(ctx, 52, 34, 28, 4, '#1b2645');
      pxRect(ctx, 54, 34, 24, 2, '#2d4070');
      pxRect(ctx, 58, 28, 14, 6, '#1b2645');
      pxRect(ctx, 56, 22, 12, 6, '#233259');
      pxRect(ctx, 52, 18, 10, 4, '#2d4070');
      pxRect(ctx, 48, 16, 6, 4, '#1b2645');
      pxRect(ctx, 58, 30, 14, 4, '#e6b847');
      pxRect(ctx, 66, 30, 4, 4, '#fff4b5');

      // Twinkling golden stars around the meiga
      const stars = [
        [44, 24],
        [82, 20],
        [86, 56],
        [20, 48],
        [106, 52],
        [76, 76],
        [36, 78],
      ];
      for (const [sx, sy] of stars) {
        pxRect(ctx, sx, sy - 4, 2, 10, '#ffc83d');
        pxRect(ctx, sx - 4, sy, 10, 2, '#ffc83d');
        pxRect(ctx, sx, sy, 2, 2, '#fffbe0');
      }
    }, 1, 1)
  );

  // Glowing LED Jackpot Ticker Board ("BOTE 120M€ · NADAL · PRIMITIVA")
  const jackpotLedTex = clampArt(
    makePixelTex((ctx) => {
      pxRect(ctx, 0, 0, S, S, '#0a0b10');
      pxRect(ctx, 2, 2, S - 4, S - 4, '#141114');
      // Subtle amber-red outer diode border
      for (let x = 4; x < S - 4; x += 6) {
        pxRect(ctx, x, 4, 3, 3, '#ff4d2e');
        pxRect(ctx, x, S - 7, 3, 3, '#ff4d2e');
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff6b35';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('LOTERÍAS Nº 1', S / 2, 22);
      pxRect(ctx, 10, 32, S - 20, 2, '#7d2119');

      // Main glowing jackpot readout
      ctx.fillStyle = '#ffbe33';
      ctx.font = 'bold 17px monospace';
      ctx.fillText('BOTE 120M€', S / 2, 54);
      pxRect(ctx, 12, 70, S - 24, 2, '#5c3114');

      // Secondary red/amber scrolling lines
      ctx.fillStyle = '#ff4b3a';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('· NADAL ·', S / 2, 86);
      ctx.fillStyle = '#ffaa2b';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('PRIMITIVA', S / 2, 106);

      // Authentic LED dot-matrix pixel grid mask
      for (let y = 0; y < S; y += 3) pxRect(ctx, 0, y, S, 1, 'rgba(6, 7, 12, 0.48)');
      for (let x = 0; x < S; x += 3) pxRect(ctx, x, 0, 1, S, 'rgba(6, 7, 12, 0.42)');
    }, 1, 1)
  );

  // Hanging pixel-art décimos display rack behind glass
  const decimosRackTex = clampArt(
    makePixelTex((ctx) => {
      pxRect(ctx, 0, 0, S, S, '#0a2d52');
      pxRect(ctx, 2, 2, S - 4, S - 4, '#0d3b6b');
      const ticketTint = ['#f7efd5', '#f5e4b8', '#f2e8f5', '#e4f5e9'];
      const bandCol = ['#0f4c81', '#cf3838', '#d99e28', '#227a48'];
      for (let row = 0; row < 4; row++) {
        const ry = 6 + row * 30;
        // Brass hanging rail
        pxRect(ctx, 4, ry, S - 8, 2, '#d9ab38');
        for (let col = 0; col < 5; col++) {
          const tx = 8 + col * 23;
          const idx = (row + col) % 4;
          // Brass hanger pin
          pxRect(ctx, tx + 7, ry + 1, 3, 3, '#ffdf78');
          // Golden-bordered décimo ticket
          pxRect(ctx, tx, ry + 4, 18, 22, '#e6b63b');
          pxRect(ctx, tx + 2, ry + 6, 14, 18, ticketTint[idx]);
          pxRect(ctx, tx + 2, ry + 6, 14, 5, bandCol[idx]);
          // Lucky mini emblem & red serial digits
          pxRect(ctx, tx + 4, ry + 13, 10, 2, '#174a8a');
          pxRect(ctx, tx + 4, ry + 17, 6, 2, '#cf3838');
          pxRect(ctx, tx + 12, ry + 17, 3, 4, '#d9ab38');
          pxRect(ctx, tx + 4, ry + 21, 9, 2, '#4a5a73');
        }
      }
    }, 1, 1)
  );

  // Framed "AQUÍ TOCOU O PREMIO!" golden sunburst poster
  const premioPosterTex = clampArt(
    makePixelTex((ctx) => {
      const c = S / 2;
      // Alternating golden sunburst rays
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const ang = Math.atan2(y - c, x - c);
          const ray = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 16) % 2 === 0;
          pxRect(ctx, x, y, 2, 2, ray ? '#ffd64f' : '#e6a825');
        }
      }
      // Crisp royal-blue border frame
      pxRect(ctx, 4, 4, S - 8, 4, '#0f4c81');
      pxRect(ctx, 4, S - 8, S - 8, 4, '#0f4c81');
      pxRect(ctx, 4, 4, 4, S - 8, '#0f4c81');
      pxRect(ctx, S - 8, 4, 4, S - 8, '#0f4c81');

      // Deep blue celebratory ribbon banner
      pxRect(ctx, 10, 18, S - 20, 44, '#0b355e');
      pxRect(ctx, 12, 20, S - 24, 40, '#0f4c81');
      pxRect(ctx, 12, 20, S - 24, 2, '#ffe88a');
      pxRect(ctx, 12, 58, S - 24, 2, '#ffe88a');

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff5cc';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('AQUÍ TOCOU', S / 2, 33);
      ctx.fillStyle = '#ffcf40';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('O PREMIO!', S / 2, 50);

      // Gleaming golden clover/trophy star emblem below banner
      pxRect(ctx, 48, 72, 32, 22, '#f5bc2c');
      pxRect(ctx, 50, 74, 28, 18, '#ffea8a');
      pxRect(ctx, 42, 76, 6, 10, '#d99a1e');
      pxRect(ctx, 80, 76, 6, 10, '#d99a1e');
      pxRect(ctx, 58, 94, 12, 10, '#d99a1e');
      pxRect(ctx, 48, 104, 32, 8, '#0f4c81');
      pxRect(ctx, 50, 106, 28, 4, '#ffcf40');
      // Sparkle star inside trophy
      pxRect(ctx, 62, 78, 4, 10, '#cf3838');
      pxRect(ctx, 58, 81, 12, 4, '#cf3838');
      // Corner stars
      for (const [sx, sy] of [
        [20, 84],
        [106, 84],
      ]) {
        pxRect(ctx, sx - 1, sy - 6, 2, 12, '#fffbe0');
        pxRect(ctx, sx - 6, sy - 1, 12, 2, '#fffbe0');
      }
    }, 1, 1)
  );

  // Boletos writing lectern top surface (Primitiva & Euromillones slips on warm oak)
  const boletosSlipTex = clampArt(
    makePixelTex((ctx) => {
      pxRect(ctx, 0, 0, S, S, '#613c24');
      for (let y = 0; y < S; y += 8) {
        pxRect(ctx, 0, y, S, 2, '#784c2e');
        pxRect(ctx, 0, y + 6, S, 2, '#4a2c19');
      }
      // Left slip: La Primitiva (emerald green & white grid)
      pxRect(ctx, 10, 18, 48, 92, '#f5f2ea');
      pxRect(ctx, 10, 18, 48, 14, '#1e8a4a');
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 4; c++) {
          pxRect(ctx, 15 + c * 10, 38 + r * 11, 7, 7, (r + c) % 5 === 0 ? '#1e8a4a' : '#c9e8d3');
        }
      }
      // Right slip: Euromillones (royal-blue & golden star grid)
      pxRect(ctx, 70, 22, 48, 88, '#f5f2ea');
      pxRect(ctx, 70, 22, 48, 14, '#0f4c81');
      pxRect(ctx, 74, 26, 6, 6, '#ffd24d');
      pxRect(ctx, 108, 26, 6, 6, '#ffd24d');
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 4; c++) {
          pxRect(ctx, 75 + c * 10, 42 + r * 12, 7, 7, (r * 3 + c) % 6 === 0 ? '#0f4c81' : '#d2dff0');
        }
      }
    }, 1, 1)
  );

  return {
    graniteFloor,
    flagstoneFloor,
    plankFloor,
    bathFloor,
    stoneWall,
    woodWall,
    darkOak,
    roseWindow,
    turqWater,
    exitMat,
    parchmentMap,
    shelfBooks,
    tavernBottles,
    barrelTex,
    hearthStone,
    crimsonRunner,
    runeCircle,
    steamPuff,
    flameTex,
    spectralFlameTex,
    checkerFloor,
    barberWall,
    barberPoleTex,
    mirrorGlassTex,
    cologneShelfTex,
    marketTileFloor,
    marketWall,
    groceryShelfA,
    groceryShelfB,
    saltSackTex,
    redCheckTex,
    caldoTex,
    shoeShelfTex,
    boutiqueWall,
    loteriaFloor,
    loteriaWall,
    meigaMuralTex,
    jackpotLedTex,
    decimosRackTex,
    premioPosterTex,
    boletosSlipTex,
  };
}

// Helper for crisp shadow-receiving / casting box
function makeBox(w, h, d, mat, x, y, z, parent, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function addCollider(list, cx, cz, halfW, halfD) {
  list.push({
    minX: cx - halfW,
    maxX: cx + halfW,
    minZ: cz - halfD,
    maxZ: cz + halfD,
  });
}

function makePixelSign(text, bgHex, borderHex, textHex, w = 160, h = 48) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = borderHex;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bgHex;
  ctx.fillRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = textHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  ctx.fillStyle = textHex;
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.magFilter = THREE.NearestFilter;
  signTex.minFilter = THREE.NearestFilter;
  signTex.generateMipmaps = false;
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;
  return signTex;
}

function buildRoomShell(group, opts, tex) {
  const { floorTex, wallTex, wallH = 4.4, floorTint = 0xffffff, wallTint = 0xffffff } = opts;

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    color: floorTint,
    roughness: opts.floorRough ?? 0.9,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  floor.receiveShadow = true;
  floor.name = 'interior_floor';
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: wallTint,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Back wall (z = -4.5)
  makeBox(12.7, wallH, 0.35, wallMat, 0, wallH / 2, -4.5, group, false, true);
  // Left wall (x = -6.0)
  makeBox(0.35, wallH, 9.3, wallMat, -6.0, wallH / 2, 0, group, false, true);
  // Right wall (x = +6.0)
  makeBox(0.35, wallH, 9.3, wallMat, 6.0, wallH / 2, 0, group, false, true);

  // Dark cornice trim on top of cutaway walls (classic HD-2D diorama edge)
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x221c24, roughness: 0.95 });
  makeBox(12.8, 0.14, 0.44, trimMat, 0, wallH + 0.05, -4.5, group, false, false);
  makeBox(0.44, 0.14, 9.4, trimMat, -6.0, wallH + 0.05, 0, group, false, false);
  makeBox(0.44, 0.14, 9.4, trimMat, 6.0, wallH + 0.05, 0, group, false, false);

  // South low cutaway curb split for the entrance/exit doorway
  makeBox(4.95, 0.28, 0.3, trimMat, -3.65, 0.14, 4.5, group, false, true);
  makeBox(4.95, 0.28, 0.3, trimMat, 3.65, 0.14, 4.5, group, false, true);
  // Subtle doorway threshold jambs
  const jambMat = new THREE.MeshStandardMaterial({ map: tex.darkOak, roughness: 0.85 });
  makeBox(0.24, 0.62, 0.34, jambMat, -1.16, 0.31, 4.5, group, true, true);
  makeBox(0.24, 0.62, 0.34, jambMat, 1.16, 0.31, 4.5, group, true, true);

  // Glowing exit mat at (0, 0, 3.6)
  const matMaterial = new THREE.MeshStandardMaterial({
    map: tex.exitMat,
    emissive: new THREE.Color(0xffc766),
    emissiveMap: tex.exitMat,
    emissiveIntensity: 0.45,
    roughness: 0.9,
  });
  const exitMatMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), matMaterial);
  exitMatMesh.rotation.x = -Math.PI / 2;
  exitMatMesh.position.set(EXIT_POS.x, 0.02, EXIT_POS.z);
  exitMatMesh.receiveShadow = true;
  group.add(exitMatMesh);

  return { floor, exitMatMesh, exitMatMaterial: matMaterial };
}

function makeFlamePlane(tex, w, h, x, y, z, parent) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(0, h * 0.42, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addWallLantern(x, y, z, parent, colorHex = 0xffbd63, flames = null, flameTex = null) {
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x292b33, roughness: 0.7, metalness: 0.5 });
  const glowMat = new THREE.MeshBasicMaterial({ color: colorHex });
  makeBox(0.14, 0.14, 0.24, ironMat, x, y + 0.18, z, parent, false, false);
  makeBox(0.24, 0.34, 0.24, ironMat, x, y, z, parent, false, false);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), glowMat);
  core.position.set(x, y, z);
  parent.add(core);
  if (flames && flameTex) {
    const f = makeFlamePlane(flameTex, 0.22, 0.32, x, y - 0.05, z, parent);
    flames.push({ mesh: f, phase: x * 1.7 + z * 2.3, baseScale: 1.0 });
  }
}

function registerNpc(npcList, createCharacterSprite, opts) {
  const sprite = createCharacterSprite(opts.characterKey);
  sprite.mesh.position.set(opts.x, opts.y ?? 0, opts.z);
  sprite.setState(opts.dir ?? 0, false, 0);
  opts.parent.add(sprite.mesh);
  npcList.push({
    id: opts.id,
    characterKey: opts.characterKey,
    name: opts.name,
    sprite,
    mesh: sprite.mesh,
    portraitUrl: sprite.portraitUrl,
    x: opts.x,
    y: opts.y ?? 0,
    z: opts.z,
    pos: new THREE.Vector3(opts.x, opts.y ?? 0, opts.z),
    radius: 0.65,
  });
}

// ============================================================================
// PUBLIC MANAGER
// ============================================================================

export function createInteriorsManager(scene, createCharacterSprite) {
  const interiorsRoot = new THREE.Group();
  interiorsRoot.name = 'interiors_root';
  interiorsRoot.visible = false;
  scene.add(interiorsRoot);

  // Dark diorama ink backdrop surrounding all interior rooms
  const skirt = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    new THREE.MeshBasicMaterial({ color: 0x090c14 })
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.set(0, -0.06, 0);
  interiorsRoot.add(skirt);

  let tex = null;
  let oakMat = null;
  let darkStoneMat = null;
  let warmStoneMat = null;
  let brassMat = null;
  let ironMat = null;
  let creamMat = null;
  let waxMat = null;
  const rooms = new Map();
  let activeId = null;

  function ensureSharedAssets() {
    if (tex) return;
    tex = buildInteriorTextures();
    oakMat = new THREE.MeshStandardMaterial({ map: tex.darkOak, roughness: 0.82, metalness: 0.05 });
    darkStoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneWall, color: 0x9b9ba6, roughness: 0.92 });
    warmStoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneWall, color: 0xc2b8ac, roughness: 0.9 });
    brassMat = new THREE.MeshStandardMaterial({ color: 0xcfa042, roughness: 0.45, metalness: 0.65 });
    ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2c36, roughness: 0.65, metalness: 0.55 });
    creamMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.9 });
    waxMat = new THREE.MeshStandardMaterial({ color: 0xf5ebd0, roughness: 0.85 });
  }

  // --------------------------------------------------------------------------
  // 1. CASA DO CONCELLO (Municipal Hall)
  // --------------------------------------------------------------------------
  function buildConcello() {
    const group = new THREE.Group();
    group.name = 'interior_concello';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      { floorTex: tex.graniteFloor, wallTex: tex.stoneWall, wallH: 4.3, floorTint: 0xd9d2c5, wallTint: 0xbbb4a8 },
      tex
    );

    // Subtle warm ambient fill + chandelier + emerald banker lamp
    const hemi = new THREE.HemisphereLight(0xd9e4f5, 0x4f4338, 0.72);
    group.add(hemi);

    const chandLight = new THREE.PointLight(0xffd28c, 11, 16, 1.35);
    chandLight.position.set(0, 3.2, 0.2);
    group.add(chandLight);
    lights.push({ light: chandLight, base: 11, amp: 0.65, speed: 3.1, phase: 0 });

    const deskLampLight = new THREE.PointLight(0x52eb9c, 6.2, 7.5, 1.4);
    deskLampLight.position.set(-1.35, 1.5, -1.75);
    group.add(deskLampLight);
    lights.push({ light: deskLampLight, base: 6.2, amp: 0.35, speed: 2.2, phase: 1.4 });

    // Wooden wainscoting band around walls
    makeBox(11.65, 1.05, 0.14, oakMat, 0, 0.525, -4.26, group, false, true);
    makeBox(0.14, 1.05, 8.8, oakMat, -5.78, 0.525, 0, group, false, true);
    makeBox(0.14, 1.05, 8.8, oakMat, 5.78, 0.525, 0, group, false, true);

    // Crimson municipal runner leading from exit to desk
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 4.4),
      new THREE.MeshStandardMaterial({ map: tex.crimsonRunner, roughness: 0.94 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.015, 0.95);
    runner.receiveShadow = true;
    group.add(runner);

    // Municipal banner/crest on back wall
    const crestMat = new THREE.MeshStandardMaterial({ color: 0x264469, roughness: 0.88 });
    makeBox(1.5, 1.9, 0.08, crestMat, 0, 2.75, -4.28, group, false, true);
    makeBox(1.66, 0.14, 0.12, brassMat, 0, 3.72, -4.25, group, false, false);
    makeBox(0.65, 0.8, 0.1, brassMat, 0, 2.8, -4.23, group, false, false);

    // Rainy mullioned window on left wall emitting soft cool slate-blue light
    const winGlass = new THREE.MeshBasicMaterial({ color: 0x7aa4c9 });
    makeBox(0.12, 1.9, 1.5, oakMat, -5.78, 2.45, -1.6, group, false, false);
    makeBox(0.16, 1.65, 1.25, winGlass, -5.76, 2.45, -1.6, group, false, false);
    makeBox(0.18, 1.7, 0.08, oakMat, -5.75, 2.45, -1.6, group, false, false);
    makeBox(0.18, 0.08, 1.3, oakMat, -5.75, 2.45, -1.6, group, false, false);
    const moonBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.2),
      new THREE.MeshBasicMaterial({
        color: 0x7eaed9,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    moonBeam.position.set(-4.5, 1.55, -1.55);
    moonBeam.rotation.set(0, 0.1, -0.78);
    group.add(moonBeam);

    // Tall oak archive bookshelves
    const bookMat = new THREE.MeshStandardMaterial({ map: tex.shelfBooks, roughness: 0.9 });
    for (const sx of [-3.7, 3.7]) {
      makeBox(2.5, 2.85, 0.65, oakMat, sx, 1.425, -3.95, group);
      const books = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 2.55), bookMat);
      books.position.set(sx, 1.42, -3.61);
      group.add(books);
      addCollider(colliders, sx, -3.95, 1.28, 0.42);
    }
    // Side shelf on right wall
    makeBox(0.65, 2.5, 2.4, oakMat, 5.45, 1.25, -0.7, group);
    const rBooks = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.2), bookMat);
    rBooks.rotation.y = -Math.PI / 2;
    rBooks.position.set(5.11, 1.25, -0.7);
    group.add(rBooks);
    addCollider(colliders, 5.45, -0.7, 0.4, 1.25);

    // Municipal wooden desk at (0, 0, -1.9)
    makeBox(3.5, 0.88, 1.15, oakMat, 0, 0.44, -1.9, group);
    makeBox(3.7, 0.1, 1.32, oakMat, 0, 0.92, -1.9, group);
    addCollider(colliders, 0, -1.9, 1.85, 0.68);

    // Rolled antique Cuntis map flat on the desk
    const mapPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.82),
      new THREE.MeshStandardMaterial({ map: tex.parchmentMap, roughness: 0.88 })
    );
    mapPlane.rotation.x = -Math.PI / 2;
    mapPlane.rotation.z = 0.08;
    mapPlane.position.set(0.15, 0.985, -1.85);
    group.add(mapPlane);
    // Scroll tube ends
    const scrollCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.86, 12), creamMat);
    scrollCyl.rotation.x = Math.PI / 2;
    scrollCyl.position.set(-0.42, 1.02, -1.85);
    group.add(scrollCyl);

    // Green banker's desk lamp
    makeBox(0.24, 0.06, 0.24, brassMat, -1.32, 1.0, -1.78, group);
    makeBox(0.06, 0.42, 0.06, brassMat, -1.32, 1.2, -1.78, group);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0x24a86e,
      emissive: new THREE.Color(0x38e094),
      emissiveIntensity: 1.05,
      roughness: 0.35,
    });
    makeBox(0.46, 0.18, 0.28, shadeMat, -1.32, 1.44, -1.78, group, false, false);

    // Ledger stack on right side of desk
    makeBox(0.5, 0.1, 0.38, new THREE.MeshStandardMaterial({ color: 0x6e2b2b, roughness: 0.85 }), 1.22, 1.02, -1.9, group);
    makeBox(0.44, 0.09, 0.34, new THREE.MeshStandardMaterial({ color: 0x2d4a43, roughness: 0.85 }), 1.18, 1.11, -1.92, group);

    // Suspended warm chandelier
    const chandY = 3.35;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), ironMat);
    rod.position.set(0, chandY + 0.75, 0.2);
    group.add(rod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 18), ironMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, chandY, 0.2);
    group.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cx = Math.cos(a) * 0.68;
      const cz = 0.2 + Math.sin(a) * 0.68;
      makeBox(0.08, 0.22, 0.08, waxMat, cx, chandY + 0.14, cz, group, false, false);
      const f = makeFlamePlane(tex.flameTex, 0.18, 0.26, cx, chandY + 0.26, cz, group);
      flames.push({ mesh: f, phase: i * 1.4, baseScale: 1.0 });
    }

    // Wooden bench & potted plant near corners
    makeBox(1.9, 0.48, 0.65, oakMat, -4.15, 0.24, 1.35, group);
    makeBox(1.9, 0.45, 0.14, oakMat, -4.15, 0.66, 1.08, group);
    addCollider(colliders, -4.15, 1.3, 1.0, 0.42);

    const potMat = new THREE.MeshStandardMaterial({ color: 0x874e38, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7843, roughness: 0.85 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.52, 10), potMat);
    pot.position.set(4.5, 0.26, 2.3);
    pot.castShadow = true;
    group.add(pot);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), leafMat);
    foliage.position.set(4.5, 0.92, 2.3);
    foliage.castShadow = true;
    group.add(foliage);
    addCollider(colliders, 4.5, 2.3, 0.45, 0.45);

    registerNpc(npcs, createCharacterSprite, {
      id: 'xose',
      characterKey: 'xose',
      name: 'Secretario Xosé',
      x: 0,
      y: 0,
      z: -2.85,
      parent: group,
    });

    rooms.set('concello', {
      id: 'concello',
      title: 'Casa do Concello',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 2. IGREXA DE SANTA MARÍA DE BAÑOS (Parish Church)
  // --------------------------------------------------------------------------
  function buildIglesia() {
    const group = new THREE.Group();
    group.name = 'interior_iglesia';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      { floorTex: tex.flagstoneFloor, wallTex: tex.stoneWall, wallH: 5.0, floorTint: 0xbfc2d4, wallTint: 0x9ea0b3 },
      tex
    );

    const hemi = new THREE.HemisphereLight(0x88b0eb, 0x3b312d, 0.58);
    group.add(hemi);

    // Rose window cool blue-gold light
    const roseLight = new THREE.PointLight(0x8ec3ff, 11.5, 16, 1.35);
    roseLight.position.set(0, 3.0, -3.2);
    group.add(roseLight);
    lights.push({ light: roseLight, base: 11.5, amp: 0.4, speed: 1.5, phase: 0.5 });

    // Twin warm altar candlelight PointLights
    const altarLightL = new THREE.PointLight(0xffb85c, 7.5, 9, 1.4);
    altarLightL.position.set(-1.6, 1.85, -2.55);
    group.add(altarLightL);
    lights.push({ light: altarLightL, base: 7.5, amp: 1.1, speed: 5.8, phase: 0.2 });

    const altarLightR = new THREE.PointLight(0xffb85c, 7.5, 9, 1.4);
    altarLightR.position.set(1.6, 1.85, -2.55);
    group.add(altarLightR);
    lights.push({ light: altarLightR, base: 7.5, amp: 1.0, speed: 6.4, phase: 2.3 });

    // Central burgundy-gold aisle runner
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 5.2),
      new THREE.MeshStandardMaterial({ map: tex.crimsonRunner, roughness: 0.94 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.015, 0.65);
    runner.receiveShadow = true;
    group.add(runner);

    // Stained-glass rose window high on the back wall
    const roseMat = new THREE.MeshStandardMaterial({
      map: tex.roseWindow,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex.roseWindow,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });
    const roseMesh = new THREE.Mesh(new THREE.CircleGeometry(1.38, 24), roseMat);
    roseMesh.position.set(0, 3.25, -4.3);
    group.add(roseMesh);
    const roseRim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.14, 8, 24), darkStoneMat);
    roseRim.position.set(0, 3.25, -4.28);
    group.add(roseRim);

    // Soft blue-gold volumetric light shafts from rose window
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x9cd0ff,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ray1 = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 5.2), rayMat);
    ray1.position.set(0, 1.8, -2.0);
    ray1.rotation.x = -0.78;
    group.add(ray1);
    const rayGold = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 4.4),
      new THREE.MeshBasicMaterial({
        color: 0xffe296,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    rayGold.position.set(0.15, 1.9, -2.2);
    rayGold.rotation.x = -0.75;
    rayGold.rotation.z = -0.14;
    group.add(rayGold);

    // 4 Carved stone nave pillars
    for (const px of [-3.6, 3.6]) {
      for (const pz of [-1.4, 1.2]) {
        makeBox(0.95, 0.35, 0.95, darkStoneMat, px, 0.175, pz, group);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.3, 12), warmStoneMat);
        col.position.set(px, 2.5, pz);
        col.castShadow = true;
        col.receiveShadow = true;
        group.add(col);
        makeBox(0.95, 0.32, 0.95, darkStoneMat, px, 4.65, pz, group);
        addCollider(colliders, px, pz, 0.52, 0.52);
      }
    }

    // Raised granite altar dais & draped altar table
    makeBox(5.2, 0.22, 2.2, darkStoneMat, 0, 0.11, -3.25, group, false, true);
    makeBox(2.8, 0.95, 1.05, warmStoneMat, 0, 0.695, -3.1, group);
    // Draped crimson & gold altar cloth
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x872331, roughness: 0.9 });
    makeBox(2.4, 0.72, 1.08, clothMat, 0, 0.85, -3.1, group, false, false);
    makeBox(2.44, 0.12, 1.1, brassMat, 0, 1.17, -3.1, group, false, false);
    // Golden altar cross & chalice
    makeBox(0.1, 0.72, 0.08, brassMat, 0, 1.56, -3.1, group);
    makeBox(0.42, 0.1, 0.08, brassMat, 0, 1.66, -3.1, group);
    makeBox(0.28, 0.08, 0.22, brassMat, 0, 1.24, -3.1, group);
    addCollider(colliders, 0, -3.1, 1.48, 0.66);

    // Flanking wrought-iron candelabra with flickering candles
    for (const cx of [-1.75, 1.75]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 1.35, 8), ironMat);
      stand.position.set(cx, 0.88, -2.75);
      stand.castShadow = true;
      group.add(stand);
      makeBox(0.65, 0.07, 0.1, ironMat, cx, 1.55, -2.75, group);
      for (const dx of [-0.26, 0, 0.26]) {
        makeBox(0.09, 0.28, 0.09, waxMat, cx + dx, 1.72, -2.75, group, false, false);
        const f = makeFlamePlane(tex.flameTex, 0.2, 0.3, cx + dx, 1.85, -2.75, group);
        flames.push({ mesh: f, phase: cx + dx * 5.0, baseScale: 1.0 });
      }
      addCollider(colliders, cx, -2.75, 0.35, 0.25);
    }

    // Wooden pews (2 rows per side, wide central aisle)
    for (const side of [-1, 1]) {
      for (const pz of [0.15, 1.65]) {
        const px = side * 2.15;
        makeBox(1.9, 0.44, 0.56, oakMat, px, 0.22, pz, group);
        makeBox(1.9, 0.46, 0.12, oakMat, px, 0.62, pz + 0.22, group);
        addCollider(colliders, px, pz, 0.98, 0.34);
      }
    }

    // Votive candle stand in north-west corner
    makeBox(1.1, 0.72, 0.62, ironMat, -4.85, 0.36, -3.1, group);
    for (let i = 0; i < 4; i++) {
      const vx = -5.2 + i * 0.24;
      makeBox(0.08, 0.18 + (i % 2) * 0.06, 0.08, waxMat, vx, 0.81, -3.1, group, false, false);
      const f = makeFlamePlane(tex.flameTex, 0.16, 0.24, vx, 0.92, -3.1, group);
      flames.push({ mesh: f, phase: i * 1.9 + 0.7, baseScale: 0.9 });
    }
    addCollider(colliders, -4.85, -3.1, 0.6, 0.38);

    registerNpc(npcs, createCharacterSprite, {
      id: 'anton',
      characterKey: 'anton',
      name: 'Padre Antón',
      x: 0.1,
      y: 0,
      z: -1.65,
      parent: group,
    });

    rooms.set('iglesia', {
      id: 'iglesia',
      title: 'Igrexa de Santa María de Baños',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 3. TABERNA DO GALLO (Cozy Galician Tavern)
  // --------------------------------------------------------------------------
  function buildTaberna() {
    const group = new THREE.Group();
    group.name = 'interior_taberna';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      { floorTex: tex.plankFloor, wallTex: tex.woodWall, wallH: 4.15, floorTint: 0xdec4a6, wallTint: 0xe6d6be },
      tex
    );

    const hemi = new THREE.HemisphereLight(0xffdcb0, 0x452b1e, 0.68);
    group.add(hemi);

    // Warm tavern hearth flickering PointLight
    const fireLight = new THREE.PointLight(0xff7e33, 14, 15, 1.35);
    fireLight.position.set(4.55, 1.45, -1.25);
    group.add(fireLight);
    lights.push({ light: fireLight, base: 14, amp: 2.6, speed: 7.4, phase: 0.3 });

    // Overhead warm amber bar lantern
    const barLight = new THREE.PointLight(0xffc970, 9.5, 12, 1.4);
    barLight.position.set(-1.5, 2.75, -1.65);
    group.add(barLight);
    lights.push({ light: barLight, base: 9.5, amp: 0.6, speed: 3.4, phase: 1.7 });

    // Cozy rug near the hearth
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.2),
      new THREE.MeshStandardMaterial({ map: tex.crimsonRunner, roughness: 0.96 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.rotation.z = Math.PI / 2;
    rug.position.set(3.2, 0.015, -1.25);
    rug.receiveShadow = true;
    group.add(rug);

    // Back tavern bottle shelf behind counter
    const bottleMat = new THREE.MeshStandardMaterial({ map: tex.tavernBottles, roughness: 0.72 });
    makeBox(3.8, 2.2, 0.45, oakMat, -1.5, 1.85, -4.1, group);
    const bottles = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.95), bottleMat);
    bottles.position.set(-1.5, 1.85, -3.86);
    group.add(bottles);

    // Hanging "O GALLO" wooden tavern sign on back-right wall
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 128;
    signCanvas.height = 48;
    const sctx = signCanvas.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.fillStyle = '#382115';
    sctx.fillRect(0, 0, 128, 48);
    sctx.fillStyle = '#c9933b';
    sctx.fillRect(4, 4, 120, 40);
    sctx.fillStyle = '#5c1f29';
    sctx.fillRect(8, 8, 112, 32);
    sctx.fillStyle = '#fff0b8';
    sctx.font = 'bold 18px monospace';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('O GALLO', 64, 25);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.magFilter = THREE.NearestFilter;
    signTex.minFilter = THREE.NearestFilter;
    signTex.generateMipmaps = false;
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.78),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 })
    );
    signMesh.position.set(2.4, 2.85, -4.28);
    group.add(signMesh);

    // Oak tavern counter (bar)
    makeBox(4.4, 1.02, 1.05, oakMat, -1.5, 0.51, -2.0, group);
    makeBox(4.65, 0.12, 1.24, new THREE.MeshStandardMaterial({ color: 0x6e4328, roughness: 0.78 }), -1.5, 1.05, -2.0, group);
    // Brass footrail
    makeBox(4.2, 0.08, 0.08, brassMat, -1.5, 0.18, -1.36, group, false, false);
    addCollider(colliders, -1.5, -2.0, 2.28, 0.62);

    // Beer mugs & lantern on bar counter
    const mugMat = new THREE.MeshStandardMaterial({ color: 0x9c6d41, roughness: 0.75 });
    for (const mx of [-2.8, -2.4, -0.3]) {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8), mugMat);
      mug.position.set(mx, 1.22, -1.75);
      group.add(mug);
    }
    addWallLantern(-0.2, 1.32, -2.15, group, 0xffd073, flames, tex.flameTex);

    // Oak wine barrels along left wall
    const barrelMat = new THREE.MeshStandardMaterial({ map: tex.barrelTex, roughness: 0.82 });
    const barrelCoords = [
      [-5.1, -3.1, 0.58, 1.15],
      [-5.1, -1.75, 0.58, 1.15],
      [-5.05, 1.55, 0.52, 1.05],
      [-4.95, 2.65, 0.52, 1.05],
    ];
    for (const [bx, bz, r, h] of barrelCoords) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, h, 14), barrelMat);
      barrel.position.set(bx, h * 0.5, bz);
      barrel.castShadow = true;
      barrel.receiveShadow = true;
      group.add(barrel);
      addCollider(colliders, bx, bz, r * 0.92, r * 0.92);
    }

    // Glowing stone hearth fireplace on the right wall
    const hearthMat = new THREE.MeshStandardMaterial({ map: tex.hearthStone, roughness: 0.95 });
    makeBox(1.2, 0.22, 2.6, hearthMat, 5.25, 0.11, -1.25, group);
    makeBox(0.95, 1.6, 0.48, hearthMat, 5.35, 0.92, -2.28, group);
    makeBox(0.95, 1.6, 0.48, hearthMat, 5.35, 0.92, -0.22, group);
    makeBox(1.12, 0.36, 2.65, hearthMat, 5.25, 1.82, -1.25, group);
    // Tapered chimney hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 1.8), hearthMat);
    hood.position.set(5.45, 3.05, -1.25);
    group.add(hood);
    // Glowing hearth firebox backdrop + oak logs
    const emberBed = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 1.25),
      new THREE.MeshBasicMaterial({ color: 0xde4e1b })
    );
    emberBed.position.set(5.32, 0.26, -1.25);
    group.add(emberBed);
    const logMat = new THREE.MeshStandardMaterial({ color: 0x3b2216, roughness: 0.95 });
    const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 8), logMat);
    log1.rotation.x = Math.PI / 2;
    log1.rotation.z = 0.18;
    log1.position.set(5.26, 0.36, -1.25);
    group.add(log1);
    const log2 = log1.clone();
    log2.rotation.z = -0.22;
    log2.position.set(5.16, 0.39, -1.22);
    group.add(log2);
    // Animated multi-tongue pixel fire
    for (let i = 0; i < 4; i++) {
      const f = makeFlamePlane(
        tex.flameTex,
        0.58 + (i % 2) * 0.18,
        0.92 + (i % 2) * 0.24,
        5.05 + (i % 2) * 0.12,
        0.34,
        -1.65 + i * 0.26,
        group
      );
      f.rotation.y = -Math.PI / 2;
      flames.push({ mesh: f, phase: i * 1.15, baseScale: 1.0, isHearth: true });
    }
    addCollider(colliders, 5.25, -1.25, 0.85, 1.38);

    // Rising fireplace ember particles
    const emberGroup = new THREE.Group();
    group.add(emberGroup);
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const emberGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const embers = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(emberGeo, emberMat);
      const item = {
        mesh: m,
        x: 5.0 + (Math.random() - 0.5) * 0.5,
        y: 0.4 + Math.random() * 1.2,
        z: -1.25 + (Math.random() - 0.5) * 1.0,
        speed: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
      };
      m.position.set(item.x, item.y, item.z);
      emberGroup.add(m);
      embers.push(item);
    }

    // Two cozy tavern tables with stools & tabletop candles
    const tableSpots = [
      [2.5, 1.15],
      [-2.85, 1.25],
    ];
    const pitcherMat = new THREE.MeshStandardMaterial({ color: 0x9c4c33, roughness: 0.78 });
    for (const [tx, tz] of tableSpots) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.1, 14), oakMat);
      top.position.set(tx, 0.78, tz);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.76, 10), oakMat);
      ped.position.set(tx, 0.38, tz);
      group.add(ped);
      addCollider(colliders, tx, tz, 0.92, 0.92);

      // Stools
      for (const [dx, dz] of [
        [-1.08, 0],
        [1.08, 0],
      ]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.46, 10), oakMat);
        stool.position.set(tx + dx, 0.23, tz + dz);
        stool.castShadow = true;
        group.add(stool);
      }
      // Candle + wine pitcher
      makeBox(0.1, 0.22, 0.1, waxMat, tx - 0.18, 0.94, tz, group, false, false);
      const f = makeFlamePlane(tex.flameTex, 0.18, 0.28, tx - 0.18, 1.04, tz, group);
      flames.push({ mesh: f, phase: tx + tz, baseScale: 0.95 });
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.28, 8), pitcherMat);
      jug.position.set(tx + 0.24, 0.96, tz - 0.1);
      group.add(jug);
    }

    registerNpc(npcs, createCharacterSprite, {
      id: 'sabela',
      characterKey: 'sabela',
      name: 'Taberneira Sabela',
      x: -1.45,
      y: 0,
      z: -3.05,
      parent: group,
    });

    rooms.set('taberna', {
      id: 'taberna',
      title: 'Taberna do Gallo',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 4. TERMAS DE CUNTIS (Thermal Bathhouse & Final Boss Altar)
  // --------------------------------------------------------------------------
  function buildTermas() {
    const group = new THREE.Group();
    group.name = 'interior_termas';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.bathFloor,
        wallTex: tex.stoneWall,
        wallH: 4.8,
        floorTint: 0xaad4db,
        wallTint: 0x8ea3ad,
        floorRough: 0.45,
      },
      tex
    );

    const hemi = new THREE.HemisphereLight(0x7be0e8, 0x24333b, 0.62);
    group.add(hemi);

    // Central glowing turquoise thermal pool PointLight
    const poolLight = new THREE.PointLight(0x30f2e2, 13.5, 16, 1.35);
    poolLight.position.set(0, 1.3, -0.15);
    group.add(poolLight);
    lights.push({ light: poolLight, base: 13.5, amp: 1.4, speed: 2.3, phase: 0 });

    // Spectral altar PointLight (Santa Compaña confrontation!)
    const altarLight = new THREE.PointLight(0x9be6ff, 9.0, 10, 1.35);
    altarLight.position.set(0, 1.9, -3.15);
    group.add(altarLight);
    lights.push({ light: altarLight, base: 9.0, amp: 1.6, speed: 3.8, phase: 1.8 });

    // Warm spa amber lantern accent
    const warmLight = new THREE.PointLight(0xffb866, 6.2, 11, 1.4);
    warmLight.position.set(-4.2, 2.3, 1.5);
    group.add(warmLight);
    lights.push({ light: warmLight, base: 6.2, amp: 0.4, speed: 2.9, phase: 0.9 });

    // Central glowing turquoise thermal pool (4.4m × 2.8m centered at (0, 0, -0.15))
    const poolW = 4.4;
    const poolD = 2.8;
    const poolCZ = -0.15;
    const waterMat = new THREE.MeshStandardMaterial({
      map: tex.turqWater,
      emissive: new THREE.Color(0x28e8d8),
      emissiveMap: tex.turqWater,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.15,
    });
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(poolW - 0.16, poolD - 0.16), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, 0.06, poolCZ);
    group.add(waterMesh);

    // Carved granite pool coping rim
    const copingMat = new THREE.MeshStandardMaterial({ map: tex.stoneWall, color: 0xa1b5bd, roughness: 0.72 });
    makeBox(poolW + 0.36, 0.26, 0.26, copingMat, 0, 0.13, poolCZ - poolD / 2, group);
    makeBox(poolW + 0.36, 0.26, 0.26, copingMat, 0, 0.13, poolCZ + poolD / 2, group);
    makeBox(0.26, 0.26, poolD, copingMat, -poolW / 2, 0.13, poolCZ, group);
    makeBox(0.26, 0.26, poolD, copingMat, poolW / 2, 0.13, poolCZ, group);
    addCollider(colliders, 0, poolCZ, poolW / 2 + 0.08, poolD / 2 + 0.08);

    // Animated rising pixel steam particles drifting over the thermal pool
    const steam = [];
    const steamGeo = new THREE.PlaneGeometry(0.62, 0.62);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex.steamPuff,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
      const m = new THREE.Mesh(steamGeo, mat);
      const item = {
        mesh: m,
        mat,
        baseX: (Math.random() - 0.5) * (poolW - 0.7),
        baseZ: poolCZ + (Math.random() - 0.5) * (poolD - 0.6),
        y: Math.random() * 2.5,
        speed: 0.42 + Math.random() * 0.45,
        drift: Math.random() * Math.PI * 2,
        scale: 0.75 + Math.random() * 0.7,
      };
      m.position.set(item.baseX, item.y, item.baseZ);
      group.add(m);
      steam.push(item);
    }

    // Roman-Galician stone arches flanking the hall
    for (const ax of [-4.55, 4.55]) {
      for (const az of [-2.35, 1.35]) {
        makeBox(0.75, 3.6, 0.75, warmStoneMat, ax, 1.8, az, group);
        makeBox(0.92, 0.28, 0.92, copingMat, ax, 0.14, az, group);
        addCollider(colliders, ax, az, 0.46, 0.46);
      }
      // Arch crown bridging the two side columns
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.26, 8, 16, Math.PI), copingMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(ax, 3.25, -0.5);
      group.add(arch);
    }
    // Back sanctuary arch framing the Spectral Altar
    const backArch = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.24, 8, 18, Math.PI), copingMat);
    backArch.position.set(0, 2.75, -4.15);
    group.add(backArch);
    makeBox(0.6, 2.8, 0.6, copingMat, -2.05, 1.4, -4.15, group);
    makeBox(0.6, 2.8, 0.6, copingMat, 2.05, 1.4, -4.15, group);

    // 4 Warm corner brass spa lanterns
    addWallLantern(-4.55, 2.25, 1.78, group, 0xffc06b, flames, tex.flameTex);
    addWallLantern(4.55, 2.25, 1.78, group, 0xffc06b, flames, tex.flameTex);
    addWallLantern(-4.55, 2.25, -2.78, group, 0xffc06b, flames, tex.flameTex);
    addWallLantern(4.55, 2.25, -2.78, group, 0xffc06b, flames, tex.flameTex);

    // Stone benches with rolled linen towels & clay amphorae on east/west edges
    const towelMat = new THREE.MeshStandardMaterial({ color: 0xebe3cf, roughness: 0.92 });
    const clayMat = new THREE.MeshStandardMaterial({ color: 0x8f593b, roughness: 0.85 });
    for (const side of [-1, 1]) {
      makeBox(0.75, 0.45, 2.1, copingMat, side * 5.25, 0.225, -0.5, group);
      const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.48, 8), towelMat);
      towel.rotation.z = Math.PI / 2;
      towel.position.set(side * 5.22, 0.56, -0.8);
      group.add(towel);
      const amp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.72, 10), clayMat);
      amp.position.set(side * 5.15, 0.36, -3.55);
      group.add(amp);
      addCollider(colliders, side * 5.25, -0.5, 0.45, 1.1);
    }

    // Spectral Altar (final Santa Compaña confrontation site!)
    const runeMat = new THREE.MeshBasicMaterial({
      map: tex.runeCircle,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const runePlane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), runeMat);
    runePlane.rotation.x = -Math.PI / 2;
    runePlane.position.set(0, 0.025, -3.15);
    group.add(runePlane);

    const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.55, metalness: 0.35 });
    makeBox(2.2, 0.22, 1.2, copingMat, 0, 0.11, -3.55, group);
    makeBox(1.55, 0.88, 0.78, obsidianMat, 0, 0.66, -3.55, group);
    makeBox(1.75, 0.12, 0.92, brassMat, 0, 1.1, -3.55, group);
    addCollider(colliders, 0, -3.55, 1.15, 0.68);

    // Twin spectral stone braziers flanking the altar
    for (const bx of [-1.55, 1.55]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.92, 8), obsidianMat);
      ped.position.set(bx, 0.46, -3.15);
      group.add(ped);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.18, 0.22, 8), brassMat);
      bowl.position.set(bx, 0.96, -3.15);
      group.add(bowl);
      const sf = makeFlamePlane(tex.spectralFlameTex, 0.46, 0.72, bx, 1.06, -3.15, group);
      flames.push({ mesh: sf, phase: bx * 1.3, baseScale: 1.05, isHearth: true });
      addCollider(colliders, bx, -3.15, 0.38, 0.38);
    }

    registerNpc(npcs, createCharacterSprite, {
      id: 'alba',
      characterKey: 'alba',
      name: 'Médica Alba',
      x: -3.25,
      y: 0,
      z: 1.55,
      parent: group,
    });

    rooms.set('termas', {
      id: 'termas',
      title: 'Termas de Cuntis',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam,
      embers: null,
      waterMat,
      runeMat,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
      bossAltarPos: { x: 0, y: 0, z: -2.55 },
    });
  }

  // --------------------------------------------------------------------------
  // 5. BARBERÍA DE PACO (Classic Cuntis Barbershop)
  // --------------------------------------------------------------------------
  function buildBarberiaPaco() {
    const group = new THREE.Group();
    group.name = 'interior_barberia_paco';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];
    const spinners = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.checkerFloor,
        wallTex: tex.barberWall,
        wallH: 4.2,
        floorTint: 0xedeae4,
        wallTint: 0xf2eee6,
        floorRough: 0.55,
      },
      tex
    );

    const hemi = new THREE.HemisphereLight(0xfff3de, 0x3b3533, 0.74);
    group.add(hemi);

    const mainLight = new THREE.PointLight(0xffe0b0, 11.5, 16, 1.35);
    mainLight.position.set(0, 3.25, 0.3);
    group.add(mainLight);
    lights.push({ light: mainLight, base: 11.5, amp: 0.35, speed: 2.2, phase: 0 });

    const vanityLight = new THREE.PointLight(0xffe8c2, 6.2, 8.5, 1.4);
    vanityLight.position.set(0, 2.25, -3.45);
    group.add(vanityLight);
    lights.push({ light: vanityLight, base: 6.2, amp: 0.25, speed: 1.9, phase: 1.2 });

    const poleLight = new THREE.PointLight(0xa3c8ff, 4.5, 7, 1.5);
    poleLight.position.set(-4.35, 2.1, -3.25);
    group.add(poleLight);
    lights.push({ light: poleLight, base: 4.5, amp: 0.5, speed: 3.6, phase: 2.1 });

    // Overhead vintage brass sign
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.72),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('BARBERÍA PACO', '#1e3547', '#c93838', '#fff0b8', 192, 48),
        roughness: 0.75,
      })
    );
    signMesh.position.set(0, 3.55, -4.27);
    group.add(signMesh);

    // Wide brass-framed wall mirror & vanity counter with cologne bottles
    const mirrorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.75),
      new THREE.MeshStandardMaterial({
        map: tex.mirrorGlassTex,
        emissive: new THREE.Color(0xb8dcf0),
        emissiveMap: tex.mirrorGlassTex,
        emissiveIntensity: 0.22,
        roughness: 0.22,
        metalness: 0.35,
      })
    );
    mirrorMesh.position.set(0, 2.25, -4.27);
    group.add(mirrorMesh);
    makeBox(3.85, 0.14, 0.16, brassMat, 0, 3.16, -4.24, group, false, false);
    makeBox(3.85, 0.14, 0.16, brassMat, 0, 1.34, -4.24, group, false, false);

    // Vanity shelf & wooden base counter
    makeBox(4.0, 0.92, 0.85, oakMat, 0, 0.46, -3.9, group);
    makeBox(4.15, 0.1, 0.95, creamMat, 0, 0.96, -3.9, group);
    addCollider(colliders, 0, -3.9, 2.08, 0.52);

    // Physical 3D cologne bottles on vanity counter
    const bottleCols = [0x38a370, 0xe09a38, 0x3f82c4, 0xc94c5a, 0xd8ebe6, 0x5ab8b0];
    for (let i = 0; i < bottleCols.length; i++) {
      const bx = -1.35 + i * 0.52;
      const bMat = new THREE.MeshStandardMaterial({ color: bottleCols[i], roughness: 0.25, metalness: 0.15 });
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.26 + (i % 2) * 0.08, 8), bMat);
      b.position.set(bx, 1.15, -3.92);
      group.add(b);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), brassMat);
      cap.position.set(bx, 1.32 + (i % 2) * 0.04, -3.92);
      group.add(cap);
    }

    // Wooden apothecary shelf on back-right wall with cologne bottles texture
    makeBox(2.05, 1.95, 0.42, oakMat, 3.65, 1.8, -4.1, group);
    const colognePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.86, 1.72),
      new THREE.MeshStandardMaterial({ map: tex.cologneShelfTex, roughness: 0.72 })
    );
    colognePlane.position.set(3.65, 1.8, -3.88);
    group.add(colognePlane);

    // Animated spinning red/white/blue barber pole on back-left wall!
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd4e0, roughness: 0.28, metalness: 0.75 });
    makeBox(0.28, 0.14, 0.45, ironMat, -4.45, 2.95, -4.12, group, false, false);
    makeBox(0.28, 0.14, 0.45, ironMat, -4.45, 1.15, -4.12, group, false, false);
    const poleGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.56, 12);
    const poleMat = new THREE.MeshStandardMaterial({
      map: tex.barberPoleTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex.barberPoleTex,
      emissiveIntensity: 0.28,
      roughness: 0.25,
    });
    const barberPole = new THREE.Mesh(poleGeo, poleMat);
    barberPole.position.set(-4.45, 2.05, -3.88);
    barberPole.castShadow = true;
    group.add(barberPole);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.18, 12), chromeMat);
    topCap.position.set(-4.45, 2.88, -3.88);
    group.add(topCap);
    const botCap = topCap.clone();
    botCap.position.set(-4.45, 1.22, -3.88);
    group.add(botCap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), chromeMat);
    finial.position.set(-4.45, 3.08, -3.88);
    group.add(finial);
    addCollider(colliders, -4.45, -3.88, 0.4, 0.4);
    spinners.push({ mesh: barberPole, axis: 'y', speed: 2.3 });

    // Iconic red leather barber chair centered at (0, 0, -1.05)
    const redLeatherMat = new THREE.MeshStandardMaterial({ color: 0xa62631, roughness: 0.52, metalness: 0.08 });
    const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.12, 12), chromeMat);
    chairBase.position.set(0, 0.06, -1.05);
    chairBase.receiveShadow = true;
    group.add(chairBase);
    const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.52, 10), chromeMat);
    chairStem.position.set(0, 0.36, -1.05);
    group.add(chairStem);
    // Seat, reclining back, headrest, armrests & footrest
    makeBox(0.92, 0.2, 0.88, redLeatherMat, 0, 0.66, -1.02, group);
    makeBox(0.88, 0.78, 0.22, redLeatherMat, 0, 1.08, -1.36, group);
    makeBox(0.46, 0.28, 0.18, redLeatherMat, 0, 1.6, -1.42, group);
    makeBox(0.12, 0.12, 0.78, chromeMat, -0.5, 0.92, -1.0, group);
    makeBox(0.12, 0.12, 0.78, chromeMat, 0.5, 0.92, -1.0, group);
    makeBox(0.76, 0.08, 0.32, chromeMat, 0, 0.28, -0.44, group);
    addCollider(colliders, 0, -1.02, 0.72, 0.72);

    // Waiting bench on left wall & towel cabinet on right wall
    makeBox(0.72, 0.44, 2.5, oakMat, -5.05, 0.22, 0.95, group);
    makeBox(0.68, 0.14, 2.42, redLeatherMat, -5.05, 0.48, 0.95, group);
    makeBox(0.16, 0.52, 2.5, oakMat, -5.36, 0.72, 0.95, group);
    addCollider(colliders, -5.05, 0.95, 0.48, 1.3);

    const towelMat = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.9 });
    makeBox(0.78, 1.35, 1.6, oakMat, 5.15, 0.675, -0.55, group);
    for (let i = 0; i < 3; i++) {
      makeBox(0.48, 0.12, 0.52, towelMat, 5.05, 1.42 + i * 0.13, -0.95, group);
    }
    addCollider(colliders, 5.15, -0.55, 0.48, 0.88);

    // Warm wall lanterns flanking mirror
    addWallLantern(-2.35, 2.35, -4.18, group, 0xffd78c, flames, tex.flameTex);
    addWallLantern(2.35, 2.35, -4.18, group, 0xffd78c, flames, tex.flameTex);

    // Potted corner fern
    const potMat = new THREE.MeshStandardMaterial({ color: 0x874e38, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7843, roughness: 0.85 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.48, 10), potMat);
    pot.position.set(4.55, 0.24, 2.35);
    pot.castShadow = true;
    group.add(pot);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), leafMat);
    foliage.position.set(4.55, 0.86, 2.35);
    foliage.castShadow = true;
    group.add(foliage);
    addCollider(colliders, 4.55, 2.35, 0.42, 0.42);

    registerNpc(npcs, createCharacterSprite, {
      id: 'paco',
      characterKey: 'paco',
      name: 'Paco o Barbeiro',
      x: 1.55,
      y: 0,
      z: -1.15,
      parent: group,
    });

    rooms.set('barberia_paco', {
      id: 'barberia_paco',
      title: 'Barbería de Paco',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      spinners,
      steam: null,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
      barberChairPos: { x: 0, y: 0, z: -0.05 },
    });
  }

  // --------------------------------------------------------------------------
  // 6. SUPERMERCADO MERCAMAS (Local Grocery Market)
  // --------------------------------------------------------------------------
  function buildMercamas() {
    const group = new THREE.Group();
    group.name = 'interior_mercamas';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.marketTileFloor,
        wallTex: tex.marketWall,
        wallH: 4.2,
        floorTint: 0xf2f5f0,
        wallTint: 0xf7f5ef,
        floorRough: 0.62,
      },
      tex
    );

    const hemi = new THREE.HemisphereLight(0xf2faed, 0x455447, 0.85);
    group.add(hemi);

    const lightA = new THREE.PointLight(0xfff6e0, 11.0, 15, 1.35);
    lightA.position.set(-2.2, 3.35, -0.6);
    group.add(lightA);
    lights.push({ light: lightA, base: 11.0, amp: 0.2, speed: 1.5, phase: 0 });

    const lightB = new THREE.PointLight(0xfff6e0, 10.5, 14, 1.35);
    lightB.position.set(2.9, 3.35, -0.8);
    group.add(lightB);
    lights.push({ light: lightB, base: 10.5, amp: 0.2, speed: 1.7, phase: 0.9 });

    const produceGlow = new THREE.PointLight(0xc2ffd2, 4.5, 8, 1.5);
    produceGlow.position.set(-1.95, 2.1, -3.35);
    group.add(produceGlow);
    lights.push({ light: produceGlow, base: 4.5, amp: 0.2, speed: 2.0, phase: 1.5 });

    // Back wall green & gold "MERCAMAS" sign
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.78),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('MERCAMAS', '#2d7546', '#e6b847', '#fff8e3', 192, 48),
        roughness: 0.72,
      })
    );
    signMesh.position.set(0, 3.45, -4.27);
    group.add(signMesh);

    // Back-wall dairy cooler display
    const coolerFrame = new THREE.MeshStandardMaterial({ color: 0x3b6e56, roughness: 0.55, metalness: 0.25 });
    const coolerGlass = new THREE.MeshStandardMaterial({
      color: 0xdff5ff,
      emissive: new THREE.Color(0x9bd7f2),
      emissiveIntensity: 0.35,
      roughness: 0.28,
    });
    makeBox(3.6, 2.15, 0.68, coolerFrame, -3.05, 1.075, -4.02, group);
    makeBox(3.25, 1.48, 0.1, coolerGlass, -3.05, 1.25, -3.65, group, false, false);
    addCollider(colliders, -3.05, -4.02, 1.85, 0.44);

    // Stacked Galician salt sacks palette near back center
    const sackMat = new THREE.MeshStandardMaterial({ map: tex.saltSackTex, roughness: 0.92 });
    const palletMat = new THREE.MeshStandardMaterial({ color: 0x8a6139, roughness: 0.9 });
    makeBox(1.5, 0.16, 0.9, palletMat, 0.45, 0.08, -3.72, group);
    makeBox(0.62, 0.42, 0.46, sackMat, 0.1, 0.36, -3.75, group);
    makeBox(0.62, 0.42, 0.46, sackMat, 0.8, 0.36, -3.75, group);
    makeBox(0.62, 0.4, 0.44, sackMat, 0.45, 0.76, -3.75, group);
    addCollider(colliders, 0.45, -3.72, 0.82, 0.52);

    // 3 Colorful stocked grocery aisles (running N–S with roomy walking lanes for radius 0.65)
    const shelfAMat = new THREE.MeshStandardMaterial({ map: tex.groceryShelfA, roughness: 0.8 });
    const shelfBMat = new THREE.MeshStandardMaterial({ map: tex.groceryShelfB, roughness: 0.8 });
    const gondolaMat = new THREE.MeshStandardMaterial({ color: 0x5c665d, roughness: 0.75 });
    const aisleDefs = [
      { x: -4.55, mat: shelfAMat, topper: 'bread' },
      { x: -2.15, mat: shelfBMat, topper: 'fruit' },
      { x: 0.3, mat: shelfBMat, topper: 'dairy' },
    ];
    for (const aisle of aisleDefs) {
      makeBox(0.72, 1.82, 2.7, gondolaMat, aisle.x, 0.91, -1.25, group);
      const faceR = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 1.72), aisle.mat);
      faceR.rotation.y = Math.PI / 2;
      faceR.position.set(aisle.x + 0.37, 0.91, -1.25);
      group.add(faceR);
      const faceL = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 1.72), aisle.mat);
      faceL.rotation.y = -Math.PI / 2;
      faceL.position.set(aisle.x - 0.37, 0.91, -1.25);
      group.add(faceL);

      if (aisle.topper === 'bread') {
        const loafMat = new THREE.MeshStandardMaterial({ color: 0xd9923d, roughness: 0.85 });
        for (const lz of [-2.05, -1.25, -0.45]) {
          const loaf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.56), loafMat);
          loaf.position.set(aisle.x, 1.94, lz);
          loaf.castShadow = true;
          group.add(loaf);
        }
      } else if (aisle.topper === 'fruit') {
        const fCols = [0xeb862f, 0xd43d3d, 0xebd246];
        for (let i = 0; i < 3; i++) {
          const fz = -2.05 + i * 0.8;
          makeBox(0.6, 0.16, 0.58, palletMat, aisle.x, 1.9, fz, group);
          makeBox(0.48, 0.14, 0.46, new THREE.MeshStandardMaterial({ color: fCols[i], roughness: 0.72 }), aisle.x, 2.02, fz, group);
        }
      } else {
        const milkMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.6 });
        const blueCap = new THREE.MeshStandardMaterial({ color: 0x327ec7, roughness: 0.6 });
        for (const mz of [-1.95, -1.25, -0.55]) {
          makeBox(0.28, 0.34, 0.26, milkMat, aisle.x - 0.14, 1.99, mz, group);
          makeBox(0.28, 0.1, 0.26, blueCap, aisle.x - 0.14, 2.18, mz, group);
        }
        // Iconic end-cap Galician salt sack on south front of aisle 3
        makeBox(0.64, 0.46, 0.44, sackMat, aisle.x, 0.23, 0.35, group);
        addCollider(colliders, aisle.x, 0.35, 0.36, 0.26);
      }

      addCollider(colliders, aisle.x, -1.25, 0.4, 1.4);
    }

    // Checkout counter with green trim & pixel cash register
    const greenTrimMat = new THREE.MeshStandardMaterial({ color: 0x2d7546, roughness: 0.68 });
    makeBox(2.7, 0.96, 1.02, greenTrimMat, 3.85, 0.48, -1.65, group);
    makeBox(2.86, 0.1, 1.16, creamMat, 3.85, 1.01, -1.65, group);
    addCollider(colliders, 3.85, -1.65, 1.42, 0.6);

    // Cash register + glowing green readout
    makeBox(0.62, 0.36, 0.52, ironMat, 3.25, 1.24, -1.62, group);
    makeBox(0.46, 0.22, 0.18, ironMat, 3.25, 1.48, -1.78, group);
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x5ef58c });
    makeBox(0.36, 0.12, 0.04, screenMat, 3.25, 1.5, -1.68, group, false, false);
    // Paper bags stacked on counter
    makeBox(0.36, 0.42, 0.28, new THREE.MeshStandardMaterial({ color: 0xc2955d, roughness: 0.9 }), 4.55, 1.27, -1.62, group);

    // Entrance basket stack
    makeBox(0.65, 0.36, 0.48, new THREE.MeshStandardMaterial({ color: 0xc93838, roughness: 0.65 }), 4.55, 0.18, 2.35, group);
    addCollider(colliders, 4.55, 2.35, 0.4, 0.32);

    registerNpc(npcs, createCharacterSprite, {
      id: 'manolo',
      characterKey: 'manolo',
      name: 'Tendero Manolo',
      x: 3.85,
      y: 0,
      z: -2.75,
      parent: group,
    });

    rooms.set('mercamas', {
      id: 'mercamas',
      title: 'Supermercado Mercamas',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 7. MESÓN O VALENCIANO (Traditional Galician Mesón & Caldo Hall)
  // --------------------------------------------------------------------------
  function buildValenciano() {
    const group = new THREE.Group();
    group.name = 'interior_valenciano';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.flagstoneFloor,
        wallTex: tex.stoneWall,
        wallH: 4.25,
        floorTint: 0xc9b9a6,
        wallTint: 0xb8ad9e,
      },
      tex
    );

    const hemi = new THREE.HemisphereLight(0xffd7a8, 0x3b261d, 0.68);
    group.add(hemi);

    const diningLight = new THREE.PointLight(0xffc06b, 11.5, 16, 1.35);
    diningLight.position.set(0.6, 3.1, 0.5);
    group.add(diningLight);
    lights.push({ light: diningLight, base: 11.5, amp: 0.7, speed: 3.2, phase: 0.2 });

    const hearthLight = new THREE.PointLight(0xff7d2b, 12.0, 11.5, 1.35);
    hearthLight.position.set(-4.35, 1.45, -1.7);
    group.add(hearthLight);
    lights.push({ light: hearthLight, base: 12.0, amp: 2.2, speed: 6.9, phase: 0.8 });

    const barLight = new THREE.PointLight(0xffca7a, 7.2, 10, 1.4);
    barLight.position.set(2.2, 2.55, -2.55);
    group.add(barLight);
    lights.push({ light: barLight, base: 7.2, amp: 0.5, speed: 2.9, phase: 1.9 });

    // Lower dark oak wainscoting around stone hall
    makeBox(11.65, 1.0, 0.14, oakMat, 0, 0.5, -4.26, group, false, true);
    makeBox(0.14, 1.0, 8.8, oakMat, -5.78, 0.5, 0, group, false, true);
    makeBox(0.14, 1.0, 8.8, oakMat, 5.78, 0.5, 0, group, false, true);

    // Back-wall "O VALENCIANO" painted tavern sign
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.76),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('O VALENCIANO', '#5c1f24', '#c9933b', '#fff0b8', 192, 48),
        roughness: 0.78,
      })
    );
    signMesh.position.set(2.2, 3.35, -4.27);
    group.add(signMesh);

    // Back bottle shelf behind bar counter
    const bottleMat = new THREE.MeshStandardMaterial({ map: tex.tavernBottles, roughness: 0.72 });
    makeBox(3.7, 2.05, 0.45, oakMat, 2.2, 1.85, -4.1, group);
    const bottles = new THREE.Mesh(new THREE.PlaneGeometry(3.46, 1.82), bottleMat);
    bottles.position.set(2.2, 1.85, -3.86);
    group.add(bottles);

    // Dark oak bar counter (right-north)
    makeBox(4.0, 1.0, 1.0, oakMat, 2.2, 0.5, -2.05, group);
    makeBox(4.24, 0.12, 1.18, new THREE.MeshStandardMaterial({ color: 0x6e4328, roughness: 0.75 }), 2.2, 1.04, -2.05, group);
    makeBox(3.8, 0.08, 0.08, brassMat, 2.2, 0.18, -1.42, group, false, false);
    addCollider(colliders, 2.2, -2.05, 2.1, 0.6);

    // Wine bottles & whole jamón serrano on wooden jamonero stand on counter!
    const wineMat = new THREE.MeshStandardMaterial({ color: 0x2d7a4f, roughness: 0.35 });
    for (const bx of [0.85, 1.18, 2.65]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.32, 8), wineMat);
      b.position.set(bx, 1.26, -1.85);
      group.add(b);
    }
    // Jamonero wooden base + tilted leg of jamón serrano
    makeBox(0.68, 0.08, 0.32, oakMat, 3.55, 1.14, -1.96, group);
    makeBox(0.08, 0.28, 0.12, oakMat, 3.3, 1.32, -1.96, group);
    const hamGroup = new THREE.Group();
    hamGroup.position.set(3.55, 1.36, -1.96);
    hamGroup.rotation.z = -0.36;
    const hamLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.09, 0.68, 10),
      new THREE.MeshStandardMaterial({ color: 0x6e2824, roughness: 0.72 })
    );
    hamLeg.rotation.z = Math.PI / 2;
    hamGroup.add(hamLeg);
    const hamSlice = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xe39486, roughness: 0.68 })
    );
    hamSlice.position.set(-0.08, 0.13, 0);
    hamGroup.add(hamSlice);
    const hamBone = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8), creamMat);
    hamBone.rotation.z = Math.PI / 2;
    hamBone.position.set(0.42, 0, 0);
    hamGroup.add(hamBone);
    group.add(hamGroup);

    // Hearth stove with steaming cast-iron pot of caldo galego on left wall
    const hearthMat = new THREE.MeshStandardMaterial({ map: tex.hearthStone, roughness: 0.94 });
    makeBox(1.5, 0.62, 1.9, hearthMat, -4.75, 0.31, -1.75, group);
    makeBox(0.36, 0.38, 1.1, new THREE.MeshBasicMaterial({ color: 0xd94b1a }), -4.05, 0.34, -1.75, group, false, false);
    const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.66, 12), ironMat);
    potBody.position.set(-4.55, 0.96, -1.75);
    potBody.castShadow = true;
    group.add(potBody);
    const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 14), ironMat);
    potRim.rotation.x = Math.PI / 2;
    potRim.position.set(-4.55, 1.29, -1.75);
    group.add(potRim);
    const caldoSurface = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 12),
      new THREE.MeshStandardMaterial({
        map: tex.caldoTex,
        emissive: new THREE.Color(0x9cb84f),
        emissiveMap: tex.caldoTex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      })
    );
    caldoSurface.rotation.x = -Math.PI / 2;
    caldoSurface.position.set(-4.55, 1.27, -1.75);
    group.add(caldoSurface);
    for (let i = 0; i < 3; i++) {
      const f = makeFlamePlane(tex.flameTex, 0.36, 0.52, -4.18, 0.26, -2.05 + i * 0.3, group);
      f.rotation.y = Math.PI / 2;
      flames.push({ mesh: f, phase: i * 1.4, baseScale: 0.95, isHearth: true });
    }
    addCollider(colliders, -4.65, -1.75, 0.96, 1.02);

    // Rising pixel steam particles above the caldo galego pot!
    const steam = [];
    const steamGeo = new THREE.PlaneGeometry(0.54, 0.54);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex.steamPuff,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const m = new THREE.Mesh(steamGeo, mat);
      const item = {
        mesh: m,
        mat,
        baseX: -4.55 + (Math.random() - 0.5) * 0.65,
        baseZ: -1.75 + (Math.random() - 0.5) * 0.65,
        minY: 1.32,
        maxY: 3.15,
        y: 1.32 + Math.random() * 1.8,
        speed: 0.48 + Math.random() * 0.35,
        drift: Math.random() * Math.PI * 2,
        scale: 0.72 + Math.random() * 0.55,
      };
      m.position.set(item.baseX, item.y, item.baseZ);
      group.add(m);
      steam.push(item);
    }

    // Wooden dining tables with red checkered tablecloths
    const checkMat = new THREE.MeshStandardMaterial({ map: tex.redCheckTex, roughness: 0.88 });
    const tables = [
      [-2.65, 1.15],
      [2.65, 1.15],
    ];
    for (const [tx, tz] of tables) {
      makeBox(1.82, 0.76, 1.24, oakMat, tx, 0.38, tz, group);
      // Draped red checkered tablecloth over tabletop
      makeBox(1.94, 0.14, 1.36, checkMat, tx, 0.78, tz, group);
      makeBox(1.94, 0.22, 0.06, checkMat, tx, 0.66, tz + 0.67, group, false, false);
      makeBox(1.94, 0.22, 0.06, checkMat, tx, 0.66, tz - 0.67, group, false, false);
      addCollider(colliders, tx, tz, 1.02, 0.72);
      // Stools
      for (const [dx, dz] of [
        [-0.55, -0.92],
        [0.55, -0.92],
        [-0.55, 0.92],
        [0.55, 0.92],
      ]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.46, 8), oakMat);
        stool.position.set(tx + dx, 0.23, tz + dz);
        stool.castShadow = true;
        group.add(stool);
      }
      // Caldo bowl & flickering candle on table
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 10), creamMat);
      bowl.position.set(tx + 0.32, 0.91, tz + 0.1);
      group.add(bowl);
      makeBox(0.08, 0.2, 0.08, waxMat, tx - 0.32, 0.94, tz - 0.08, group, false, false);
      const cf = makeFlamePlane(tex.flameTex, 0.18, 0.26, tx - 0.32, 1.04, tz - 0.08, group);
      flames.push({ mesh: cf, phase: tx + tz, baseScale: 0.95 });
    }

    // Corner oak wine barrels
    const barrelMat = new THREE.MeshStandardMaterial({ map: tex.barrelTex, roughness: 0.82 });
    for (const [bx, bz] of [
      [-5.05, -3.55],
      [5.05, 2.35],
    ]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.05, 12), barrelMat);
      barrel.position.set(bx, 0.525, bz);
      barrel.castShadow = true;
      group.add(barrel);
      addCollider(colliders, bx, bz, 0.52, 0.52);
    }

    registerNpc(npcs, createCharacterSprite, {
      id: 'valenciano',
      characterKey: 'valenciano',
      name: 'Pepe (O Valenciano)',
      x: 2.0,
      y: 0,
      z: -3.05,
      parent: group,
    });

    rooms.set('valenciano', {
      id: 'valenciano',
      title: 'Mesón O Valenciano',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 8. CALZADOS REBOREDO (Warm Boutique Shoe Shop)
  // --------------------------------------------------------------------------
  function buildReboredo() {
    const group = new THREE.Group();
    group.name = 'interior_reboredo';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.plankFloor,
        wallTex: tex.boutiqueWall,
        wallH: 4.2,
        floorTint: 0xf0cfa8,
        wallTint: 0xf7efe4,
        floorRough: 0.72,
      },
      tex
    );

    const hemi = new THREE.HemisphereLight(0xfff2e3, 0x4d3629, 0.78);
    group.add(hemi);

    const chandLight = new THREE.PointLight(0xffdfa8, 12.0, 16, 1.35);
    chandLight.position.set(0, 3.25, -0.2);
    group.add(chandLight);
    lights.push({ light: chandLight, base: 12.0, amp: 0.35, speed: 2.4, phase: 0.3 });

    const shelfLight = new THREE.PointLight(0xffcf94, 6.2, 9, 1.4);
    shelfLight.position.set(-4.2, 2.35, -1.2);
    group.add(shelfLight);
    lights.push({ light: shelfLight, base: 6.2, amp: 0.25, speed: 1.9, phase: 1.1 });

    const counterLight = new THREE.PointLight(0xffdfc2, 5.5, 9, 1.4);
    counterLight.position.set(2.9, 2.35, -1.8);
    group.add(counterLight);
    lights.push({ light: counterLight, base: 5.5, amp: 0.25, speed: 2.1, phase: 2.2 });

    // Boutique sign
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.74),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('REBOREDO', '#8a2b3d', '#d4a442', '#fff5e0', 192, 48),
        roughness: 0.72,
      })
    );
    signMesh.position.set(0, 3.45, -4.27);
    group.add(signMesh);

    // Warm burgundy woven fitting rug beneath bench
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 2.1),
      new THREE.MeshStandardMaterial({ map: tex.crimsonRunner, roughness: 0.94 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.rotation.z = Math.PI / 2;
    rug.position.set(-1.65, 0.015, 0.65);
    rug.receiveShadow = true;
    group.add(rug);

    // Back-left & left-wall shoe display shelves with crisp pixel boots/shoes
    const shoeShelfMat = new THREE.MeshStandardMaterial({ map: tex.shoeShelfTex, roughness: 0.78 });
    makeBox(3.6, 2.45, 0.56, oakMat, -2.85, 1.225, -4.02, group);
    const backShoes = new THREE.Mesh(new THREE.PlaneGeometry(3.38, 2.22), shoeShelfMat);
    backShoes.position.set(-2.85, 1.225, -3.72);
    group.add(backShoes);
    addCollider(colliders, -2.85, -4.02, 1.85, 0.38);

    makeBox(0.56, 2.35, 3.4, oakMat, -5.45, 1.175, -0.7, group);
    const sideShoes = new THREE.Mesh(new THREE.PlaneGeometry(3.16, 2.12), shoeShelfMat);
    sideShoes.rotation.y = Math.PI / 2;
    sideShoes.position.set(-5.15, 1.175, -0.7);
    group.add(sideShoes);
    addCollider(colliders, -5.45, -0.7, 0.38, 1.75);

    // Featured shoebox stack behind sales counter
    const boxCreamMat = new THREE.MeshStandardMaterial({ color: 0xebe1cf, roughness: 0.85 });
    const boxBurgMat = new THREE.MeshStandardMaterial({ color: 0x8a2b3d, roughness: 0.82 });
    makeBox(3.2, 2.25, 0.48, oakMat, 2.85, 1.125, -4.08, group);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        makeBox(0.58, 0.32, 0.36, (r + c) % 2 === 0 ? boxCreamMat : boxBurgMat, 1.85 + c * 0.66, 0.72 + r * 0.52, -3.86, group, false, false);
      }
    }
    addCollider(colliders, 2.85, -4.08, 1.65, 0.34);

    // Flagship display pedestal with mini 3D leather ankle boot
    makeBox(0.88, 0.92, 0.88, creamMat, 0.15, 0.46, -1.15, group);
    makeBox(0.96, 0.08, 0.96, brassMat, 0.15, 0.96, -1.15, group);
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x6b3324, roughness: 0.5 });
    makeBox(0.18, 0.32, 0.22, bootMat, 0.02, 1.16, -1.18, group);
    makeBox(0.18, 0.14, 0.38, bootMat, 0.02, 1.07, -1.08, group);
    makeBox(0.18, 0.32, 0.22, bootMat, 0.32, 1.16, -1.12, group);
    makeBox(0.18, 0.14, 0.38, bootMat, 0.32, 1.07, -1.02, group);
    addCollider(colliders, 0.15, -1.15, 0.54, 0.54);

    // Padded burgundy velvet fitting bench + brass trying mirror
    const velvetMat = new THREE.MeshStandardMaterial({ color: 0x8a2b3d, roughness: 0.82 });
    makeBox(1.88, 0.34, 0.66, oakMat, -1.65, 0.17, 0.65, group);
    makeBox(1.94, 0.18, 0.72, velvetMat, -1.65, 0.42, 0.65, group);
    addCollider(colliders, -1.65, 0.65, 1.04, 0.44);

    const floorMirror = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 1.35),
      new THREE.MeshStandardMaterial({ map: tex.mirrorGlassTex, roughness: 0.22, metalness: 0.3 })
    );
    floorMirror.position.set(-3.85, 0.75, 1.25);
    floorMirror.rotation.y = Math.PI / 3;
    floorMirror.rotation.x = -0.18;
    group.add(floorMirror);
    makeBox(0.16, 0.12, 0.7, brassMat, -3.85, 0.06, 1.25, group);
    addCollider(colliders, -3.85, 1.25, 0.42, 0.42);

    // Sales counter with wrapped shoeboxes & brass bell
    makeBox(3.1, 0.94, 1.02, oakMat, 2.85, 0.47, -1.75, group);
    makeBox(3.26, 0.1, 1.16, creamMat, 2.85, 0.99, -1.75, group);
    makeBox(0.56, 0.24, 0.38, boxCreamMat, 2.0, 1.16, -1.75, group);
    makeBox(0.58, 0.05, 0.4, brassMat, 2.0, 1.29, -1.75, group);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.08, 10), brassMat);
    bell.position.set(3.85, 1.08, -1.65);
    group.add(bell);
    addCollider(colliders, 2.85, -1.75, 1.64, 0.62);

    // Warm boutique chandelier
    const chandY = 3.35;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), brassMat);
    rod.position.set(0, chandY + 0.7, -0.2);
    group.add(rod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, chandY, -0.2);
    group.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cx = Math.cos(a) * 0.62;
      const cz = -0.2 + Math.sin(a) * 0.62;
      makeBox(0.08, 0.2, 0.08, waxMat, cx, chandY + 0.13, cz, group, false, false);
      const f = makeFlamePlane(tex.flameTex, 0.18, 0.26, cx, chandY + 0.24, cz, group);
      flames.push({ mesh: f, phase: i * 1.5, baseScale: 0.95 });
    }

    // Potted ficus near front-right corner
    const potMat = new THREE.MeshStandardMaterial({ color: 0x8a5136, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7843, roughness: 0.85 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 10), potMat);
    pot.position.set(4.55, 0.25, 2.25);
    pot.castShadow = true;
    group.add(pot);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), leafMat);
    foliage.position.set(4.55, 0.9, 2.25);
    foliage.castShadow = true;
    group.add(foliage);
    addCollider(colliders, 4.55, 2.25, 0.44, 0.44);

    registerNpc(npcs, createCharacterSprite, {
      id: 'rosa',
      characterKey: 'rosa',
      name: 'Tendera Rosa',
      x: 2.85,
      y: 0,
      z: -2.85,
      parent: group,
    });

    rooms.set('reboredo', {
      id: 'reboredo',
      title: 'Calzados Reboredo',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers: null,
      waterMat: null,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  // --------------------------------------------------------------------------
  // 9. ADMINISTRACIÓN DE LOTERÍAS Nº 1 "A MEIGA DA BURGA" (Rúa Colón, 4)
  // --------------------------------------------------------------------------
  function buildLoteria() {
    const group = new THREE.Group();
    group.name = 'interior_loteria';
    group.visible = false;
    interiorsRoot.add(group);

    const colliders = [];
    const npcs = [];
    const lights = [];
    const flames = [];
    const ledDots = [];

    const { floor, exitMatMaterial } = buildRoomShell(
      group,
      {
        floorTex: tex.loteriaFloor,
        wallTex: tex.loteriaWall,
        wallH: 4.3,
        floorTint: 0xffffff,
        wallTint: 0xffffff,
        floorRough: 0.42,
      },
      tex
    );

    // Lighting — strictly 3 PointLights max for Intel HD 5500
    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0x203554, 0.78);
    group.add(hemi);

    const mainLight = new THREE.PointLight(0xfff2d6, 11.5, 16, 1.35);
    mainLight.position.set(0, 3.35, 0.45);
    group.add(mainLight);
    lights.push({ light: mainLight, base: 11.5, amp: 0.28, speed: 1.8, phase: 0 });

    const ledLight = new THREE.PointLight(0xffa63d, 7.2, 9.5, 1.4);
    ledLight.position.set(2.95, 2.55, -3.55);
    group.add(ledLight);
    lights.push({ light: ledLight, base: 7.2, amp: 0.85, speed: 3.8, phase: 0.9 });

    const counterLight = new THREE.PointLight(0xd1e8ff, 6.0, 8.0, 1.45);
    counterLight.position.set(0, 2.25, -1.65);
    group.add(counterLight);
    lights.push({ light: counterLight, base: 6.0, amp: 0.25, speed: 2.1, phase: 1.7 });

    const loteriaBlueMat = new THREE.MeshStandardMaterial({ color: 0x0f4c81, roughness: 0.68, metalness: 0.08 });
    const loteriaBlueDkMat = new THREE.MeshStandardMaterial({ color: 0x0a3257, roughness: 0.75, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.14,
      metalness: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd9, roughness: 0.32, metalness: 0.72 });

    // Overhead title sign & address plaque ("A MEIGA DA BURGA · Nº 1" / "RÚA COLÓN, 4 · CUNTIS")
    const titleSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.62),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('A MEIGA DA BURGA · Nº 1', '#0f4c81', '#e0b03b', '#fff5cc', 288, 48),
        roughness: 0.65,
      })
    );
    titleSign.position.set(0, 3.74, -4.27);
    group.add(titleSign);

    const addrSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.34),
      new THREE.MeshStandardMaterial({
        map: makePixelSign('RÚA COLÓN, 4 · CUNTIS', '#103457', '#d9ab38', '#ffe88a', 256, 40),
        roughness: 0.68,
      })
    );
    addrSign.position.set(0, 3.24, -4.27);
    group.add(addrSign);

    // Royal-blue welcome runner leading from entrance mat toward security counter
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 3.1),
      new THREE.MeshStandardMaterial({ color: 0x0f4c81, roughness: 0.92 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, 1.3);
    runner.receiveShadow = true;
    group.add(runner);
    const runnerGoldL = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 3.1), brassMat);
    runnerGoldL.rotation.x = -Math.PI / 2;
    runnerGoldL.position.set(-0.88, 0.015, 1.3);
    group.add(runnerGoldL);
    const runnerGoldR = runnerGoldL.clone();
    runnerGoldR.position.x = 0.88;
    group.add(runnerGoldR);

    // Centerpiece mural: charming Galician meiga flying over steaming turquoise burga
    const muralMat = new THREE.MeshStandardMaterial({
      map: tex.meigaMuralTex,
      emissive: new THREE.Color(0x5299cc),
      emissiveMap: tex.meigaMuralTex,
      emissiveIntensity: 0.24,
      roughness: 0.72,
    });
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 1.84), muralMat);
    mural.position.set(0, 2.08, -4.24);
    group.add(mural);
    makeBox(2.24, 0.1, 0.12, brassMat, 0, 3.02, -4.22, group, false, false);
    makeBox(2.24, 0.1, 0.12, brassMat, 0, 1.14, -4.22, group, false, false);
    makeBox(0.1, 1.98, 0.12, brassMat, -1.07, 2.08, -4.22, group, false, false);
    makeBox(0.1, 1.98, 0.12, brassMat, 1.07, 2.08, -4.22, group, false, false);

    // Glowing LED Jackpot Ticker Board (back-right wall)
    makeBox(2.86, 1.66, 0.16, ironMat, 3.25, 2.38, -4.26, group, false, false);
    const ledMat = new THREE.MeshStandardMaterial({
      map: tex.jackpotLedTex,
      emissive: new THREE.Color(0xff9838),
      emissiveMap: tex.jackpotLedTex,
      emissiveIntensity: 1.15,
      roughness: 0.35,
    });
    const ledBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.64, 1.48), ledMat);
    ledBoard.position.set(3.25, 2.38, -4.17);
    group.add(ledBoard);
    // Pulsing corner LED diodes on bezel
    for (const [dx, dy] of [
      [-1.34, 0.72],
      [1.34, 0.72],
      [-1.34, -0.72],
      [1.34, -0.72],
    ]) {
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xff422e });
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), dotMat);
      dot.position.set(3.25 + dx, 2.38 + dy, -4.16);
      group.add(dot);
      ledDots.push({ mat: dotMat, phase: dx * 2 + dy });
    }

    // Back-left hanging décimos glass display case
    makeBox(2.68, 1.88, 0.24, loteriaBlueDkMat, -3.25, 2.15, -4.22, group, false, false);
    const backDecimos = new THREE.Mesh(
      new THREE.PlaneGeometry(2.44, 1.64),
      new THREE.MeshStandardMaterial({ map: tex.decimosRackTex, roughness: 0.7 })
    );
    backDecimos.position.set(-3.25, 2.15, -4.09);
    group.add(backDecimos);
    const backCaseGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 1.68), glassMat);
    backCaseGlass.position.set(-3.25, 2.15, -4.05);
    backCaseGlass.renderOrder = 2;
    group.add(backCaseGlass);
    makeBox(2.72, 0.08, 0.12, brassMat, -3.25, 3.09, -4.1, group, false, false);
    makeBox(2.72, 0.08, 0.12, brassMat, -3.25, 1.21, -4.1, group, false, false);

    // Side-wall framed "AQUÍ TOCOU O PREMIO!" golden posters
    const posterMat = new THREE.MeshStandardMaterial({
      map: tex.premioPosterTex,
      emissive: new THREE.Color(0xd99e1e),
      emissiveMap: tex.premioPosterTex,
      emissiveIntensity: 0.16,
      roughness: 0.65,
    });
    const addFramedPoster = (x, z, rotY) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(x, 2.25, z);
      pGroup.rotation.y = rotY;
      makeBox(1.56, 1.56, 0.08, brassMat, 0, 0, -0.02, pGroup, false, false);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.38), posterMat);
      face.position.set(0, 0, 0.03);
      pGroup.add(face);
      group.add(pGroup);
    };
    addFramedPoster(-5.79, -1.75, Math.PI / 2);
    addFramedPoster(-5.79, 1.05, Math.PI / 2);
    addFramedPoster(5.79, -1.55, -Math.PI / 2);
    addFramedPoster(5.79, 1.15, -Math.PI / 2);

    // Security counter & glass partition (mampara) centered in front of Charo (z = -2.3)
    const counterZ = -1.42;
    makeBox(5.2, 0.94, 0.84, loteriaBlueMat, 0, 0.47, counterZ, group);
    // Warm wood front accent panels & gold trim strips
    for (const px of [-1.7, 0, 1.7]) {
      makeBox(1.32, 0.56, 0.06, oakMat, px, 0.48, counterZ + 0.42, group, false, true);
      makeBox(1.38, 0.05, 0.08, brassMat, px, 0.77, counterZ + 0.43, group, false, false);
    }
    makeBox(5.26, 0.08, 0.88, brassMat, 0, 0.06, counterZ, group, false, false);
    // Beveled wood/cream teller countertop
    makeBox(5.38, 0.09, 0.96, creamMat, 0, 0.985, counterZ, group);
    makeBox(5.4, 0.05, 0.98, oakMat, 0, 0.935, counterZ, group, false, false);
    addCollider(colliders, 0, counterZ, 2.72, 0.52);

    // Pass-through coin tray in center opening + tiny golden coin stack & décimo edge
    makeBox(0.76, 0.04, 0.42, aluminumMat, 0, 1.045, counterZ + 0.14, group, false, false);
    makeBox(0.56, 0.03, 0.28, ironMat, 0, 1.06, counterZ + 0.14, group, false, false);
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), brassMat);
    coin.position.set(0.14, 1.085, counterZ + 0.14);
    group.add(coin);
    makeBox(0.24, 0.015, 0.14, new THREE.MeshStandardMaterial({ color: 0xf5c842, roughness: 0.6 }), -0.14, 1.08, counterZ + 0.14, group, false, false);

    // Glowing ticket validation terminal on left counter wing
    makeBox(0.56, 0.34, 0.44, ironMat, -1.52, 1.2, counterZ - 0.02, group);
    const terminalMat = new THREE.MeshStandardMaterial({
      color: 0x3ef0a8,
      emissive: new THREE.Color(0x2ce89d),
      emissiveIntensity: 0.95,
      roughness: 0.3,
    });
    const termScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), terminalMat);
    termScreen.position.set(-1.52, 1.24, counterZ + 0.21);
    termScreen.rotation.x = -0.22;
    group.add(termScreen);
    makeBox(0.28, 0.05, 0.16, creamMat, -1.52, 1.06, counterZ + 0.24, group, false, false);

    // Transparent glass partition (mampara — NO transmission, crisp opacity: 0.28)
    const stanchionXs = [-2.58, -0.62, 0.62, 2.58];
    for (const sx of stanchionXs) {
      makeBox(0.08, 1.38, 0.08, aluminumMat, sx, 1.72, counterZ + 0.12, group, false, false);
    }
    // Top aluminum header bar across mampara
    makeBox(5.26, 0.08, 0.1, aluminumMat, 0, 2.41, counterZ + 0.12, group, false, false);
    // Left, right & center-upper glass panes leaving pass-through opening below center
    const glassLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.34), glassMat);
    glassLeft.position.set(-1.6, 1.71, counterZ + 0.12);
    glassLeft.renderOrder = 2;
    group.add(glassLeft);

    const glassRight = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.34), glassMat);
    glassRight.position.set(1.6, 1.71, counterZ + 0.12);
    glassRight.renderOrder = 2;
    group.add(glassRight);

    const glassCenterTop = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.96), glassMat);
    glassCenterTop.position.set(0, 1.9, counterZ + 0.12);
    glassCenterTop.renderOrder = 2;
    group.add(glassCenterTop);

    // Rows of hanging pixel-art décimos behind the outer glass wings (keeping Charo completely clear!)
    const wingDecimosMat = new THREE.MeshStandardMaterial({ map: tex.decimosRackTex, roughness: 0.72 });
    const leftDecimos = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.92), wingDecimosMat);
    leftDecimos.position.set(-2.06, 1.88, counterZ - 0.02);
    group.add(leftDecimos);
    const rightDecimos = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.92), wingDecimosMat);
    rightDecimos.position.set(2.06, 1.88, counterZ - 0.02);
    group.add(rightDecimos);

    // Wooden boletos writing lectern (mesa de apostas with pencils & Primitiva/Euromillones slips)
    const lecX = 3.55;
    const lecZ = 0.95;
    makeBox(1.56, 0.86, 0.68, oakMat, lecX, 0.43, lecZ, group);
    makeBox(1.24, 0.56, 0.06, loteriaBlueMat, lecX, 0.44, lecZ + 0.34, group, false, true);
    makeBox(1.62, 0.06, 0.74, brassMat, lecX, 0.86, lecZ, group, false, false);
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.08, 0.82),
      new THREE.MeshStandardMaterial({ map: tex.boletosSlipTex, roughness: 0.78 })
    );
    deskTop.position.set(lecX, 0.94, lecZ);
    deskTop.rotation.x = 0.18;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    group.add(deskTop);
    // Brass pencil cup & 3 colorful pencils on lectern
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.18, 8), brassMat);
    cup.position.set(lecX + 0.58, 1.04, lecZ - 0.24);
    group.add(cup);
    const pencilCols = [0xf2c144, 0x1e8a4a, 0x0f4c81];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: pencilCols[i], roughness: 0.7 })
      );
      p.position.set(lecX + 0.55 + i * 0.03, 1.15, lecZ - 0.24);
      p.rotation.z = (i - 1) * 0.22;
      group.add(p);
    }
    // Small stacked bet-slip pads
    makeBox(0.28, 0.08, 0.2, new THREE.MeshStandardMaterial({ color: 0x1e8a4a, roughness: 0.85 }), lecX - 0.54, 1.03, lecZ - 0.22, group, false, false);
    makeBox(0.28, 0.08, 0.2, loteriaBlueMat, lecX - 0.22, 1.03, lecZ - 0.22, group, false, false);
    addCollider(colliders, lecX, lecZ, 0.92, 0.5);

    // Waiting bench against left wall
    makeBox(0.68, 0.42, 2.0, oakMat, -5.12, 0.21, -0.7, group);
    makeBox(0.64, 0.12, 1.94, loteriaBlueMat, -5.12, 0.46, -0.7, group);
    addCollider(colliders, -5.12, -0.7, 0.44, 1.06);

    // Potted lucky plants (glazed royal-blue & gold pots with lush emerald foliage)
    const glazedPotMat = new THREE.MeshStandardMaterial({ color: 0x124c85, roughness: 0.35, metalness: 0.18 });
    const luckyLeafMat = new THREE.MeshStandardMaterial({ color: 0x2ba354, roughness: 0.78 });
    const luckyLeafHiMat = new THREE.MeshStandardMaterial({ color: 0x4fd178, roughness: 0.72 });
    const addLuckyPlant = (px, pz, scale = 1.0) => {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32 * scale, 0.24 * scale, 0.52 * scale, 10),
        glazedPotMat
      );
      pot.position.set(px, 0.26 * scale, pz);
      pot.castShadow = true;
      group.add(pot);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34 * scale, 0.34 * scale, 0.07 * scale, 10),
        brassMat
      );
      rim.position.set(px, 0.5 * scale, pz);
      group.add(rim);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 0.48 * scale, 6), oakMat);
      trunk.position.set(px, 0.72 * scale, pz);
      group.add(trunk);
      // Four-leaf clover inspired emerald canopy clusters
      for (const [lx, lz, ly] of [
        [-0.2, -0.18, 1.02],
        [0.2, -0.18, 1.06],
        [-0.2, 0.18, 1.04],
        [0.2, 0.18, 1.0],
      ]) {
        const leaf = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.26 * scale, 0),
          lx > 0 ? luckyLeafHiMat : luckyLeafMat
        );
        leaf.position.set(px + lx * scale, ly * scale, pz + lz * scale);
        leaf.castShadow = true;
        group.add(leaf);
      }
      addCollider(colliders, px, pz, 0.42 * scale, 0.42 * scale);
    };
    addLuckyPlant(-4.35, 1.35, 1.05);
    addLuckyPlant(4.85, -2.95, 0.85);

    registerNpc(npcs, createCharacterSprite, {
      id: 'loteira',
      characterKey: 'loteira',
      name: 'Charo',
      x: 0,
      y: 0,
      z: -2.3,
      parent: group,
    });

    rooms.set('loteria', {
      id: 'loteria',
      title: 'Lotería A Meiga da Burga',
      group,
      floor,
      exitMatMaterial,
      colliders,
      npcs,
      lights,
      flames,
      steam: null,
      embers: null,
      waterMat: null,
      ledMat,
      terminalMat,
      muralMat,
      ledDots,
      spawn: { x: 0, y: 0, z: 2.35 },
      exitPos: { ...EXIT_POS },
    });
  }

  const roomBuilders = {
    concello: buildConcello,
    iglesia: buildIglesia,
    taberna: buildTaberna,
    termas: buildTermas,
    barberia_paco: buildBarberiaPaco,
    mercamas: buildMercamas,
    valenciano: buildValenciano,
    reboredo: buildReboredo,
    loteria: buildLoteria,
  };

  function enter(id) {
    let room = rooms.get(id);
    if (!room) {
      const builder = roomBuilders[id];
      if (!builder) return null;
      ensureSharedAssets();
      builder();
      room = rooms.get(id);
      if (!room) return null;
    }
    for (const [k, r] of rooms.entries()) {
      r.group.visible = k === id;
    }
    interiorsRoot.visible = true;
    activeId = id;
    const out = {
      spawn: { ...room.spawn },
      npcs: room.npcs,
      exitPos: { ...room.exitPos },
      groundMeshes: [room.floor],
      title: room.title,
    };
    if (room.bossAltarPos) out.bossAltarPos = { ...room.bossAltarPos };
    if (room.barberChairPos) out.barberChairPos = { ...room.barberChairPos };
    return out;
  }

  function exit() {
    for (const r of rooms.values()) {
      r.group.visible = false;
    }
    interiorsRoot.visible = false;
    activeId = null;
  }

  function getActiveId() {
    return activeId;
  }

  function isBlocked(x, z, radius = 0.65) {
    if (!activeId) return false;
    const room = rooms.get(activeId);
    if (!room) return false;

    if (
      x < -ROOM_HALF_W + radius ||
      x > ROOM_HALF_W - radius ||
      z < ROOM_MIN_Z + radius ||
      z > ROOM_MAX_Z - radius
    ) {
      return true;
    }

    for (const c of room.colliders) {
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  function update(dt = 0.016, elapsed = 0, camera = null) {
    if (!activeId) return;
    const room = rooms.get(activeId);
    if (!room) return;

    const t = elapsed || performance.now() * 0.001;

    // Gentle glowing pulse on exit mat
    room.exitMatMaterial.emissiveIntensity = 0.36 + Math.sin(t * 2.8) * 0.14;

    // Flickering lamps, chandeliers, candles, hearth & braziers
    for (const l of room.lights) {
      l.light.intensity =
        l.base + Math.sin(t * l.speed + l.phase) * l.amp * 0.65 + Math.sin(t * l.speed * 2.3 + l.phase) * l.amp * 0.35;
    }

    const camPos = camera ? camera.position : null;

    for (const f of room.flames) {
      const flick = 1 + Math.sin(t * 11.0 + f.phase) * 0.12 + Math.cos(t * 19.0 + f.phase) * 0.06;
      f.mesh.scale.set(f.baseScale * (0.94 + flick * 0.08), f.baseScale * flick, f.baseScale);
      if (!f.isHearth && camPos) {
        f.mesh.rotation.y = Math.atan2(camPos.x - f.mesh.position.x, camPos.z - f.mesh.position.z);
      }
    }

    // Fireplace rising embers (Taberna)
    if (room.embers) {
      for (const e of room.embers) {
        e.y += e.speed * dt;
        e.mesh.position.y = e.y;
        e.mesh.position.x = e.x + Math.sin(t * 3.0 + e.phase) * 0.12;
        e.mesh.position.z = e.z + Math.cos(t * 2.4 + e.phase) * 0.1;
        if (e.y > 2.2) {
          e.y = 0.38;
        }
        const s = 1.0 - (e.y - 0.38) / 2.2;
        e.mesh.scale.setScalar(Math.max(0.2, s));
      }
    }

    // Thermal pool caustics UV scroll & rising pixel steam particles (Termas)
    if (room.waterMat && room.waterMat.map) {
      room.waterMat.map.offset.set(t * 0.035, Math.sin(t * 0.45) * 0.04 + t * 0.015);
      room.waterMat.emissiveIntensity = 0.78 + Math.sin(t * 2.1) * 0.16;
    }
    if (room.runeMat) {
      room.runeMat.opacity = 0.65 + Math.sin(t * 2.4) * 0.2;
    }
    if (room.ledMat) {
      room.ledMat.emissiveIntensity = 1.0 + Math.sin(t * 3.8) * 0.24 + Math.cos(t * 8.1) * 0.08;
    }
    if (room.terminalMat) {
      room.terminalMat.emissiveIntensity = 0.85 + Math.sin(t * 2.6) * 0.16;
    }
    if (room.muralMat) {
      room.muralMat.emissiveIntensity = 0.2 + Math.sin(t * 1.9) * 0.07;
    }
    if (room.ledDots) {
      for (const d of room.ledDots) {
        const on = Math.sin(t * 5.2 + d.phase) > -0.15;
        d.mat.color.setHex(on ? 0xff422e : 0x5c1914);
      }
    }
    if (room.spinners) {
      for (const sp of room.spinners) {
        if (sp.axis === 'y') sp.mesh.rotation.y += sp.speed * dt;
      }
    }

    if (room.steam) {
      for (const s of room.steam) {
        const minY = s.minY ?? 0.12;
        const maxY = s.maxY ?? 2.75;
        s.y += s.speed * dt;
        if (s.y > maxY) {
          s.y = minY;
        }
        const life = (s.y - minY) / (maxY - minY);
        s.mesh.position.set(
          s.baseX + Math.sin(t * 1.1 + s.drift) * 0.26,
          s.y,
          s.baseZ + Math.cos(t * 0.9 + s.drift) * 0.18
        );
        const curScale = s.scale * (0.65 + life * 0.95);
        s.mesh.scale.setScalar(curScale);
        s.mat.opacity = Math.sin(life * Math.PI) * 0.42;
        if (camPos) {
          s.mesh.rotation.y = Math.atan2(camPos.x - s.mesh.position.x, camPos.z - s.mesh.position.z);
        }
      }
    }

    // Billboard interior NPCs toward camera yaw
    if (camPos) {
      for (const npc of room.npcs) {
        const dx = camPos.x - npc.mesh.position.x;
        const dz = camPos.z - npc.mesh.position.z;
        npc.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
  }

  return {
    enter,
    exit,
    getActiveId,
    isBlocked,
    update,
  };
}
