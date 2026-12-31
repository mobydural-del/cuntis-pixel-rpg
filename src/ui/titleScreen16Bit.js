// 16-Bit SNES-style Pixel Art Title Screen with authentic Mode-7 effects
// for "O Segredo das Termas" — Cuntis HD-2D Pixel RPG.
// Renders strictly onto an internal 320x180 pixel-art canvas (zero external assets).

const W = 320;
const H = 180;
const HORIZON_Y = 102;
const GROUND_H = H - HORIZON_Y;
const TEX_SIZE = 64;
const TEX_MASK = TEX_SIZE - 1;
const STYLE_ID = 'cuntis-title-screen-16bit-styles';

// Normalized 4x4 Bayer ordered-dithering matrix
const BAYER_4X4 = new Float32Array([
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
]);

// Detect buffer endianness once so Uint32 pixel writes match ImageData everywhere
const IS_LITTLE_ENDIAN = (() => {
  const buf = new ArrayBuffer(4);
  new Uint32Array(buf)[0] = 0x0a0b0c0d;
  return new Uint8Array(buf)[0] === 0x0d;
})();

function packRGBA(r, g, b, a = 255) {
  const rr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
  const gg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
  const bb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
  const aa = a < 0 ? 0 : a > 255 ? 255 : a | 0;
  return IS_LITTLE_ENDIAN
    ? ((aa << 24) | (bb << 16) | (gg << 8) | rr) >>> 0
    : ((rr << 24) | (gg << 16) | (bb << 8) | aa) >>> 0;
}

function hexToRGB(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function hexToCol(hex, a = 255) {
  const [r, g, b] = hexToRGB(hex);
  return packRGBA(r, g, b, a);
}

function hash2i(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeOutCubic(t) {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeOutBack(t) {
  const c1 = 1.45;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

// Curated SNES Twilight-Gold / Deep-Indigo / Galician Emerald palette (hue-shifted)
const PAL = {
  // Twilight sky stops
  sky0: hexToRGB('#090b1d'),
  sky1: hexToRGB('#121330'),
  sky2: hexToRGB('#1f1c45'),
  sky3: hexToRGB('#382454'),
  sky4: hexToRGB('#5c3059'),
  sky5: hexToRGB('#8b4152'),
  sky6: hexToRGB('#c26643'),
  sky7: hexToRGB('#e89e48'),
  sky8: hexToRGB('#f5cf72'),

  // Clouds
  cloudDeep: hexToCol('#1b1a3b'),
  cloudShadow: hexToCol('#332752'),
  cloudMid: hexToCol('#57375d'),
  cloudRose: hexToCol('#924f5e'),
  cloudWarm: hexToCol('#d78552'),
  cloudRim: hexToCol('#f5c570'),

  // Moon & stars
  moonCore: hexToCol('#fff8d4'),
  moonMid: hexToCol('#f7dc8e'),
  moonEdge: hexToCol('#d6b16a'),
  starCool: hexToCol('#b8d0f5'),
  starWarm: hexToCol('#fff0b5'),

  // Mountains & Galician forests (indigo -> slate-teal -> emerald)
  mtnFar: hexToCol('#191b38'),
  mtnFarHi: hexToCol('#28284d'),
  mtnMid: hexToCol('#152936'),
  mtnMidHi: hexToCol('#223f49'),
  pineDark: hexToCol('#0c1e24'),
  pineMid: hexToCol('#173634'),
  pineHi: hexToCol('#285443'),
  pineRim: hexToCol('#4d7a58'),
  eucTrunk: hexToCol('#6c7178'),
  eucTrunkHi: hexToCol('#9c9f98'),
  eucDark: hexToCol('#133033'),
  eucMid: hexToCol('#234c49'),
  eucHi: hexToCol('#3d7061'),
  eucRim: hexToCol('#6a9b7d'),

  // Granite architecture
  outline: hexToCol('#0d101c'),
  stoneDark: hexToCol('#262b3b'),
  stoneShade: hexToCol('#3b4254'),
  stoneMid: hexToCol('#586070'),
  stoneLight: hexToCol('#7b808c'),
  stoneWarm: hexToCol('#a29b91'),
  stoneGoldRim: hexToCol('#d1b98e'),
  creamDark: hexToCol('#6f6d70'),
  creamMid: hexToCol('#9a938b'),
  creamLight: hexToCol('#c4b7a3'),
  creamHi: hexToCol('#e0cfa9'),

  // Roofs
  slateDark: hexToCol('#181f2e'),
  slateMid: hexToCol('#2a3449'),
  slateHi: hexToCol('#46526b'),
  tileDark: hexToCol('#4a2229'),
  tileMid: hexToCol('#743532'),
  tileHi: hexToCol('#a8513c'),
  tileRim: hexToCol('#cf754a'),

  // Thermal turquoise & Río Gallo
  waterDeep: hexToCol('#0e2835'),
  waterMid: hexToCol('#174550'),
  turqDark: hexToCol('#1f666c'),
  turqMid: hexToCol('#359b99'),
  turqBright: hexToCol('#72d6c4'),
  turqFoam: hexToCol('#c4f5e2'),

  // Warm glow, lamps, wood, brass
  woodDark: hexToCol('#2b1e1f'),
  bronze: hexToCol('#8e6437'),
  bronzeHi: hexToCol('#c89448'),
  goldDark: hexToCol('#6e3b1b'),
  goldMid: hexToCol('#cf7b34'),
  goldBright: hexToCol('#f5be4e'),
  goldHot: hexToCol('#ffeb94'),
  whiteHot: hexToCol('#fff9d6'),
  galicianBlue: hexToCol('#4fa0da'),
  galicianWhite: hexToCol('#eef2f7'),
  smokeDark: hexToCol('#2f2f48'),
  smokeMid: hexToCol('#4c4764'),
  smokeLight: hexToCol('#746a82'),
  moss: hexToCol('#284c3c'),
  mossHi: hexToCol('#437050'),
};

// Low-level Uint32 canvas helpers
function putPx(buf, bw, bh, x, y, col) {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= bw || iy < 0 || iy >= bh) return;
  buf[iy * bw + ix] = col;
}

function fillRect(buf, bw, bh, x, y, w, h, col) {
  const x0 = Math.max(0, x | 0);
  const y0 = Math.max(0, y | 0);
  const x1 = Math.min(bw, (x + w) | 0);
  const y1 = Math.min(bh, (y + h) | 0);
  for (let py = y0; py < y1; py++) {
    const row = py * bw;
    for (let px = x0; px < x1; px++) {
      buf[row + px] = col;
    }
  }
}

function fillCircle(buf, bw, bh, cx, cy, r, col) {
  const r2 = r * r;
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(bh - 1, Math.ceil(cy + r));
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(bw - 1, Math.ceil(cx + r));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * bw;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) buf[row + x] = col;
    }
  }
}

function blendPx(buf, bw, bh, x, y, r, g, b, alpha) {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= bw || iy < 0 || iy >= bh) return;
  const idx = iy * bw + ix;
  const dst = buf[idx];
  let dr, dg, db;
  if (IS_LITTLE_ENDIAN) {
    dr = dst & 255;
    dg = (dst >> 8) & 255;
    db = (dst >> 16) & 255;
  } else {
    dr = (dst >>> 24) & 255;
    dg = (dst >> 16) & 255;
    db = (dst >> 8) & 255;
  }
  const inv = 1 - alpha;
  buf[idx] = packRGBA(dr * inv + r * alpha, dg * inv + g * alpha, db * inv + b * alpha, 255);
}

function addGlow(buf, bw, bh, cx, cy, radius, r, g, b, intensity) {
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(bh - 1, Math.ceil(cy + radius));
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(bw - 1, Math.ceil(cx + radius));
  const invR = 1 / radius;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * bw;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= radius) continue;
      const f = (1 - d * invR);
      const a = f * f * intensity;
      // Subtle Bayer sparkle bias to keep authentic 16-bit feel
      const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
      const q = a + (bayer - 0.5) * 0.04;
      if (q <= 0) continue;
      const idx = row + x;
      const dst = buf[idx];
      let dr, dg, db;
      if (IS_LITTLE_ENDIAN) {
        dr = dst & 255;
        dg = (dst >> 8) & 255;
        db = (dst >> 16) & 255;
      } else {
        dr = (dst >>> 24) & 255;
        dg = (dst >> 16) & 255;
        db = (dst >> 8) & 255;
      }
      buf[idx] = packRGBA(dr + r * q, dg + g * q, db + b * q, 255);
    }
  }
}

function drawSoftPuff(buf, bw, bh, cx, cy, rx, ry, r, g, b, alpha, rimBias = false) {
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(bh - 1, Math.ceil(cy + ry));
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(bw - 1, Math.ceil(cx + rx));
  for (let y = y0; y <= y1; y++) {
    const ny = (y - cy) / ry;
    const row = y * bw;
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const d = nx * nx + ny * ny;
      if (d >= 1) continue;
      const edge = 1 - d;
      const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
      // Subtle stepped 16-bit puff quantization with soft translucent rim
      const soft = edge * edge * alpha;
      const quant = edge > 0.35 ? soft : (edge > bayer * 0.35 ? soft * 0.72 : 0);
      if (quant <= 0.015) continue;
      const shade = rimBias ? (ny < -0.2 ? 1.12 : ny > 0.35 ? 0.72 : 0.96) : (ny < -0.2 ? 1.08 : 0.86);
      const dst = buf[row + x];
      let dr, dg, db;
      if (IS_LITTLE_ENDIAN) {
        dr = dst & 255;
        dg = (dst >> 8) & 255;
        db = (dst >> 16) & 255;
      } else {
        dr = (dst >>> 24) & 255;
        dg = (dst >> 16) & 255;
        db = (dst >> 8) & 255;
      }
      const inv = 1 - quant;
      buf[row + x] = packRGBA(
        dr * inv + Math.min(255, r * shade) * quant,
        dg * inv + Math.min(255, g * shade) * quant,
        db * inv + Math.min(255, b * shade) * quant,
        255
      );
    }
  }
}

function drawLine(buf, bw, bh, x0, y0, x1, y1, col) {
  let ix0 = x0 | 0;
  let iy0 = y0 | 0;
  const ix1 = x1 | 0;
  const iy1 = y1 | 0;
  const dx = Math.abs(ix1 - ix0);
  const dy = -Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    putPx(buf, bw, bh, ix0, iy0, col);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ix0 += sx; }
    if (e2 <= dx) { err += dx; iy0 += sy; }
  }
}

// ============================================================================
// 1. Pre-baked Twilight Sky Gradient (Bayer 4x4 Ordered Dithering)
// ============================================================================
function buildSkyLayer() {
  const sky = new Uint32Array(W * (HORIZON_Y + 2));
  const stops = [
    { y: 0, c: PAL.sky0 },
    { y: 14, c: PAL.sky1 },
    { y: 29, c: PAL.sky2 },
    { y: 44, c: PAL.sky3 },
    { y: 58, c: PAL.sky4 },
    { y: 71, c: PAL.sky5 },
    { y: 83, c: PAL.sky6 },
    { y: 93, c: PAL.sky7 },
    { y: 103, c: PAL.sky8 },
  ];

  for (let y = 0; y < HORIZON_Y + 2; y++) {
    let s = 0;
    while (s < stops.length - 2 && y >= stops[s + 1].y) s++;
    const a = stops[s];
    const b = stops[s + 1];
    const t = clamp((y - a.y) / (b.y - a.y), 0, 1);
    const row = y * W;
    for (let x = 0; x < W; x++) {
      // Slight Atlantic horizon glow warmth around x = 155..225
      const glowBias = Math.exp(-Math.pow((x - 165) / 110, 2)) * (y > 48 ? 0.14 * ((y - 48) / 55) : 0);
      const localT = clamp(t + glowBias, 0, 1);
      const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
      const pick = localT > bayer ? b.c : a.c;
      sky[row + x] = packRGBA(pick[0], pick[1], pick[2], 255);
    }
  }
  return sky;
}

// ============================================================================
// 2. Pixel-Art Cuntis Skyline & Galician Forest Layer
// ============================================================================
function drawPineTree(buf, cx, baseY, height, halfW, shadeShift = 0) {
  const trunkH = Math.max(4, Math.floor(height * 0.22));
  fillRect(buf, W, HORIZON_Y + 2, cx - 1, baseY - trunkH, 2, trunkH, PAL.woodDark);
  const tiers = Math.max(3, Math.floor((height - trunkH) / 5));
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const ty = baseY - trunkH - Math.floor(i * ((height - trunkH) / tiers)) - 2;
    const tw = Math.max(2, Math.floor(halfW * (1 - f * 0.72)));
    const th = 7 - Math.floor(f * 2);
    for (let dy = 0; dy < th; dy++) {
      const py = ty - dy;
      const span = Math.max(1, Math.floor(tw * (1 - dy / th)));
      for (let dx = -span; dx <= span; dx++) {
        const edge = dx === span || (dx === span - 1 && dy > th - 3);
        const upper = dy >= th - 2 && dx >= -1;
        const leftShade = dx < -span * 0.35;
        let col = PAL.pineMid;
        if (shadeShift > 0) {
          col = edge ? PAL.pineRim : upper ? PAL.pineHi : leftShade ? PAL.pineDark : PAL.pineMid;
        } else {
          col = edge && dy > 1 ? PAL.pineHi : leftShade ? PAL.pineDark : PAL.pineMid;
        }
        // Subtle needle stipple
        if (dy === 0 && (dx & 1) === 0 && Math.abs(dx) < span) continue;
        putPx(buf, W, HORIZON_Y + 2, cx + dx, py, col);
      }
    }
  }
  putPx(buf, W, HORIZON_Y + 2, cx, baseY - height - 2, PAL.pineHi);
}

function drawEucalyptusTree(buf, cx, baseY, height, lean = 1) {
  // Tall slender pale Galician eucalyptus trunk
  for (let i = 0; i < height - 8; i++) {
    const py = baseY - i;
    const sway = Math.round(lean * Math.sin(i * 0.08) * 1.3 + lean * (i / height) * 2.2);
    const tx = cx + sway;
    putPx(buf, W, HORIZON_Y + 2, tx, py, PAL.eucTrunk);
    if (i < height * 0.55) {
      putPx(buf, W, HORIZON_Y + 2, tx + 1, py, PAL.eucTrunkHi);
    } else if (i % 4 === 0) {
      putPx(buf, W, HORIZON_Y + 2, tx + 1, py, PAL.pineDark);
    }
  }
  const topX = cx + Math.round(lean * 2.2);
  const topY = baseY - height + 7;
  // Airy drooping feathery clusters
  const clusters = [
    { ox: -5, oy: 4, rx: 5, ry: 4 },
    { ox: 4, oy: 5, rx: 5, ry: 3 },
    { ox: -2, oy: 0, rx: 6, ry: 4 },
    { ox: 3, oy: -2, rx: 5, ry: 4 },
    { ox: 0, oy: -5, rx: 4, ry: 3 },
  ];
  for (const cl of clusters) {
    const rx = cl.rx;
    const ry = cl.ry;
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (d > 1.0) continue;
        const h = hash2i(topX + cl.ox + dx, topY + cl.oy + dy, 91);
        if (d > 0.72 && h < 0.38) continue;
        let col = PAL.eucMid;
        if (dy < -ry * 0.35 && dx >= -1) col = h > 0.55 ? PAL.eucRim : PAL.eucHi;
        else if (dx > rx * 0.3) col = PAL.eucHi;
        else if (dy > ry * 0.35 || dx < -rx * 0.45) col = PAL.eucDark;
        putPx(buf, W, HORIZON_Y + 2, topX + cl.ox + dx, topY + cl.oy + dy, col);
      }
    }
  }
}

function drawHouse(buf, x, baseY, w, h, roofH, isTile, hasChimney, windows) {
  const topY = baseY - h;
  // Walls with granite ashlar texture
  fillRect(buf, W, HORIZON_Y + 2, x, topY, w, h, PAL.stoneMid);
  for (let py = topY; py < baseY; py++) {
    for (let px = x; px < x + w; px++) {
      const mortar = (py % 4 === 0) || ((px + ((py >> 2) & 1) * 3) % 6 === 0);
      if (px === x) putPx(buf, W, HORIZON_Y + 2, px, py, PAL.stoneShade);
      else if (px === x + w - 1) putPx(buf, W, HORIZON_Y + 2, px, py, PAL.stoneWarm);
      else if (mortar) putPx(buf, W, HORIZON_Y + 2, px, py, PAL.stoneShade);
      else if (hash2i(px, py, 33) > 0.72) putPx(buf, W, HORIZON_Y + 2, px, py, PAL.stoneLight);
    }
  }
  // Roof
  const rDark = isTile ? PAL.tileDark : PAL.slateDark;
  const rMid = isTile ? PAL.tileMid : PAL.slateMid;
  const rHi = isTile ? PAL.tileHi : PAL.slateHi;
  const rRim = isTile ? PAL.tileRim : PAL.stoneGoldRim;
  for (let dy = 0; dy < roofH; dy++) {
    const py = topY - roofH + dy;
    const inset = Math.floor(((roofH - 1 - dy) / roofH) * Math.min(w * 0.25, roofH * 0.7));
    for (let px = x - 1 + inset; px <= x + w - inset; px++) {
      let col = rMid;
      if (dy === 0) col = rRim;
      else if (dy === roofH - 1) col = rDark;
      else if (px > x + w * 0.65) col = rHi;
      else if ((px + dy) % 3 === 0) col = rDark;
      putPx(buf, W, HORIZON_Y + 2, px, py, col);
    }
  }
  // Cornice shadow
  fillRect(buf, W, HORIZON_Y + 2, x, topY, w, 1, PAL.stoneDark);
  // Chimney
  if (hasChimney) {
    const chX = x + Math.floor(w * 0.22);
    fillRect(buf, W, HORIZON_Y + 2, chX, topY - roofH - 4, 3, 5, PAL.stoneShade);
    fillRect(buf, W, HORIZON_Y + 2, chX - 1, topY - roofH - 5, 5, 1, PAL.stoneLight);
  }
  // Warm lit windows
  for (const win of windows) {
    fillRect(buf, W, HORIZON_Y + 2, x + win.ox, topY + win.oy, win.w, win.h, PAL.stoneDark);
    fillRect(buf, W, HORIZON_Y + 2, x + win.ox + 1, topY + win.oy + 1, Math.max(1, win.w - 2), Math.max(1, win.h - 2), win.dim ? PAL.goldMid : PAL.goldBright);
    if (!win.dim && win.w >= 4 && win.h >= 4) {
      putPx(buf, W, HORIZON_Y + 2, x + win.ox + 1, topY + win.oy + 1, PAL.whiteHot);
    }
    // Sill
    fillRect(buf, W, HORIZON_Y + 2, x + win.ox - 1, topY + win.oy + win.h, win.w + 2, 1, PAL.stoneWarm);
  }
}

function buildSkylineAndMask() {
  const sky = new Uint32Array(W * (HORIZON_Y + 2)); // 0x00000000 = transparent
  const riverMask = new Uint8Array(W * 12); // covers y = 91..102

  // 1) Distant Galician mountains (rolling hills of Pontevedra)
  for (let x = 0; x < W; x++) {
    const ridge1 = Math.round(
      68 +
      Math.sin(x * 0.022 + 0.6) * 8 +
      Math.sin(x * 0.055 + 2.1) * 4 +
      Math.cos(x * 0.011) * 4
    );
    for (let y = ridge1; y <= HORIZON_Y; y++) {
      const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
      const nearTop = y - ridge1;
      let col = PAL.mtnFar;
      if (nearTop <= 2 && bayer < 0.65) col = PAL.mtnFarHi;
      else if (y > 88 && bayer < (y - 88) * 0.07) col = PAL.mtnMid;
      putPx(sky, W, HORIZON_Y + 2, x, y, col);
    }
  }

  // 2) Closer forested hills with serrated pine silhouettes
  for (let x = 0; x < W; x++) {
    const treeBump = Math.round(hash2i(x >> 1, 7, 19) * 3) * (x % 3 === 0 ? 1 : 0);
    const ridge2 = Math.round(
      78 +
      Math.sin(x * 0.028 + 2.8) * 5 +
      Math.cos(x * 0.068 - 0.5) * 3 -
      treeBump
    );
    for (let y = ridge2; y <= HORIZON_Y; y++) {
      const top = y - ridge2;
      const col = top <= 1 ? PAL.mtnMidHi : (top < 6 && hash2i(x, y, 5) > 0.6) ? PAL.pineDark : PAL.mtnMid;
      putPx(sky, W, HORIZON_Y + 2, x, y, col);
    }
  }

  // Midground pines & eucalyptus framing village gaps and distant valley behind bridge
  drawPineTree(sky, 8, 95, 22, 6, 0);
  drawPineTree(sky, 21, 93, 18, 5, 1);
  drawEucalyptusTree(sky, 80, 96, 30, -1);
  drawPineTree(sky, 139, 95, 19, 5, 0);
  drawPineTree(sky, 152, 87, 15, 4, 0);
  drawEucalyptusTree(sky, 166, 86, 20, -1);
  drawPineTree(sky, 179, 86, 16, 4, 1);
  drawPineTree(sky, 191, 88, 17, 5, 0);
  drawEucalyptusTree(sky, 199, 95, 29, 1);
  drawPineTree(sky, 206, 96, 17, 5, 1);
  drawEucalyptusTree(sky, 282, 95, 34, -1);
  drawPineTree(sky, 295, 96, 22, 6, 0);
  drawPineTree(sky, 310, 97, 25, 7, 1);

  // 3) Cozy flanking Galician stone cottages
  drawHouse(sky, 4, 98, 22, 16, 7, true, true, [
    { ox: 4, oy: 4, w: 4, h: 5 },
    { ox: 12, oy: 4, w: 4, h: 5, dim: true },
    { ox: 8, oy: 11, w: 4, h: 5 },
  ]);
  drawHouse(sky, 133, 98, 12, 13, 5, true, false, [
    { ox: 4, oy: 3, w: 3, h: 4 },
  ]);
  drawHouse(sky, 279, 98, 19, 17, 7, true, true, [
    { ox: 3, oy: 4, w: 4, h: 5 },
    { ox: 11, oy: 4, w: 4, h: 5 },
    { ox: 7, oy: 12, w: 4, h: 5, dim: true },
  ]);
  drawHouse(sky, 299, 98, 19, 14, 6, false, false, [
    { ox: 4, oy: 4, w: 4, h: 4, dim: true },
    { ox: 11, oy: 4, w: 4, h: 4 },
  ]);

  // 4) IGREXA DE SANTA MARÍA DE BAÑOS (x = 30..76)
  // Bell Tower / Campanario (x = 34..50, cross up to y = 39)
  const tx = 34;
  const tw = 17;
  const tBase = 98;
  const tTop = 55;
  fillRect(sky, W, HORIZON_Y + 2, tx, tTop, tw, tBase - tTop, PAL.stoneMid);
  for (let py = tTop; py < tBase; py++) {
    for (let px = tx; px < tx + tw; px++) {
      const isQuoin = (px <= tx + 1 || px >= tx + tw - 2);
      const course = (py % 4 === 0);
      const joint = ((px + ((py >> 2) & 1) * 3) % 5 === 0);
      if (px === tx) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.stoneDark);
      else if (px === tx + tw - 1) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.stoneGoldRim);
      else if (isQuoin && ((py >> 2) & 1) === 0) {
        putPx(sky, W, HORIZON_Y + 2, px, py, px < tx + 4 ? PAL.stoneShade : PAL.stoneWarm);
      } else if (course || joint) {
        putPx(sky, W, HORIZON_Y + 2, px, py, PAL.stoneShade);
      } else if (hash2i(px, py, 71) > 0.7) {
        putPx(sky, W, HORIZON_Y + 2, px, py, PAL.stoneLight);
      }
    }
  }
  // String-course cornices
  for (const cy of [81, 67, 55]) {
    fillRect(sky, W, HORIZON_Y + 2, tx - 1, cy, tw + 2, 1, PAL.stoneWarm);
    fillRect(sky, W, HORIZON_Y + 2, tx, cy + 1, tw, 1, PAL.stoneDark);
  }
  // Warm narrow lancet window in tower shaft
  fillRect(sky, W, HORIZON_Y + 2, tx + 7, 71, 3, 6, PAL.stoneDark);
  fillRect(sky, W, HORIZON_Y + 2, tx + 8, 72, 1, 4, PAL.goldBright);
  putPx(sky, W, HORIZON_Y + 2, tx + 8, 73, PAL.whiteHot);
  // Belfry arched openings showing sky glow & bronze bells
  for (const ox of [3, 10]) {
    fillRect(sky, W, HORIZON_Y + 2, tx + ox, 58, 4, 7, 0x00000000);
    // Arch rounded corners
    putPx(sky, W, HORIZON_Y + 2, tx + ox, 58, PAL.stoneShade);
    putPx(sky, W, HORIZON_Y + 2, tx + ox + 3, 58, PAL.stoneShade);
    // Bronze bell silhouette suspended inside
    fillRect(sky, W, HORIZON_Y + 2, tx + ox + 1, 60, 2, 3, PAL.bronze);
    putPx(sky, W, HORIZON_Y + 2, tx + ox + 2, 61, PAL.bronzeHi);
    putPx(sky, W, HORIZON_Y + 2, tx + ox + 1, 63, PAL.stoneDark);
    putPx(sky, W, HORIZON_Y + 2, tx + ox + 2, 63, PAL.stoneDark);
  }
  // Balustrade + corner pinnacles (pináculos)
  fillRect(sky, W, HORIZON_Y + 2, tx - 1, 52, tw + 2, 3, PAL.stoneLight);
  fillRect(sky, W, HORIZON_Y + 2, tx, 53, tw, 1, PAL.stoneShade);
  for (const px of [tx, tx + tw - 1]) {
    putPx(sky, W, HORIZON_Y + 2, px, 50, PAL.stoneWarm);
    putPx(sky, W, HORIZON_Y + 2, px, 49, PAL.stoneGoldRim);
    putPx(sky, W, HORIZON_Y + 2, px, 51, PAL.stoneLight);
  }
  // Stepped pyramidal granite spire / cupola
  for (let i = 0; i < 6; i++) {
    const py = 51 - i;
    const inset = i;
    const span = tw - 4 - inset * 2;
    if (span <= 0) break;
    for (let dx = 0; dx < span; dx++) {
      const px = tx + 2 + inset + dx;
      const col = dx > span * 0.6 ? PAL.stoneGoldRim : dx === 0 ? PAL.stoneDark : PAL.stoneMid;
      putPx(sky, W, HORIZON_Y + 2, px, py, col);
    }
  }
  // Stone finial & wrought-iron cross (x = 42, y = 39..46)
  const crossX = tx + 8;
  fillRect(sky, W, HORIZON_Y + 2, crossX, 39, 1, 7, PAL.stoneGoldRim);
  fillRect(sky, W, HORIZON_Y + 2, crossX - 2, 41, 5, 1, PAL.stoneGoldRim);
  putPx(sky, W, HORIZON_Y + 2, crossX, 39, PAL.goldHot);
  putPx(sky, W, HORIZON_Y + 2, crossX - 1, 41, PAL.goldBright);
  putPx(sky, W, HORIZON_Y + 2, crossX + 1, 41, PAL.goldBright);

  // Church Nave adjoining right of bell tower (x = 51..77)
  const nx = 51;
  const nw = 26;
  fillRect(sky, W, HORIZON_Y + 2, nx, 79, nw, 19, PAL.stoneMid);
  for (let py = 79; py < 98; py++) {
    for (let px = nx; px < nx + nw; px++) {
      const mortar = (py % 4 === 0) || ((px + ((py >> 2) & 1) * 3) % 6 === 0);
      putPx(sky, W, HORIZON_Y + 2, px, py, px === nx + nw - 1 ? PAL.stoneWarm : mortar ? PAL.stoneShade : PAL.stoneMid);
    }
  }
  // Slate nave roof
  for (let dy = 0; dy < 9; dy++) {
    const py = 70 + dy;
    const xEnd = nx + nw + 1 - Math.floor((8 - dy) * 0.4);
    for (let px = nx; px <= xEnd; px++) {
      const col = dy === 0 ? PAL.stoneGoldRim : dy === 8 ? PAL.slateDark : ((px + dy) % 3 === 0 ? PAL.slateHi : PAL.slateMid);
      putPx(sky, W, HORIZON_Y + 2, px, py, col);
    }
  }
  // Nave stone buttresses & arched glowing stained-glass windows + portal
  for (const bx of [59, 68, 75]) {
    fillRect(sky, W, HORIZON_Y + 2, bx, 80, 2, 18, PAL.stoneLight);
    fillRect(sky, W, HORIZON_Y + 2, bx, 79, 2, 1, PAL.stoneWarm);
  }
  for (const wx of [54, 63, 71]) {
    fillRect(sky, W, HORIZON_Y + 2, wx, 83, 3, 6, PAL.stoneDark);
    fillRect(sky, W, HORIZON_Y + 2, wx + 1, 84, 1, 4, PAL.goldBright);
    putPx(sky, W, HORIZON_Y + 2, wx + 1, 85, PAL.whiteHot);
  }
  // Rose window above nave door
  fillCircle(sky, W, HORIZON_Y + 2, 42, 85, 2, PAL.goldMid);
  putPx(sky, W, HORIZON_Y + 2, 42, 85, PAL.whiteHot);
  // Heavy oak arched entrance
  fillRect(sky, W, HORIZON_Y + 2, 40, 91, 5, 7, PAL.stoneDark);
  fillRect(sky, W, HORIZON_Y + 2, 41, 92, 3, 6, PAL.woodDark);
  // Small cross on nave east gable
  fillRect(sky, W, HORIZON_Y + 2, 74, 66, 1, 4, PAL.stoneWarm);
  fillRect(sky, W, HORIZON_Y + 2, 73, 67, 3, 1, PAL.stoneWarm);

  // 5) CASA DO CONCELLO (x = 84..132) — chamfered granite civic facade
  const cx0 = 84;
  const cw = 48;
  const cTop = 73;
  const cBot = 98;
  // Main granite body
  fillRect(sky, W, HORIZON_Y + 2, cx0, cTop, cw, cBot - cTop, PAL.creamMid);
  for (let py = cTop; py < cBot; py++) {
    for (let px = cx0; px < cx0 + cw; px++) {
      // Chamfered corner beveled piers (signature Galician town hall corners)
      const leftChamfer = px - cx0 < 4;
      const rightChamfer = (cx0 + cw - 1) - px < 4;
      const course = (py % 4 === 0);
      if (leftChamfer) {
        const edge = px === cx0 ? PAL.stoneDark : px === cx0 + 3 ? PAL.stoneShade : PAL.stoneMid;
        putPx(sky, W, HORIZON_Y + 2, px, py, course && px !== cx0 ? PAL.stoneDark : edge);
      } else if (rightChamfer) {
        const edge = px === cx0 + cw - 1 ? PAL.stoneGoldRim : px === cx0 + cw - 4 ? PAL.creamLight : PAL.creamHi;
        putPx(sky, W, HORIZON_Y + 2, px, py, course && px !== cx0 + cw - 1 ? PAL.creamDark : edge);
      } else if (course) {
        putPx(sky, W, HORIZON_Y + 2, px, py, PAL.creamDark);
      } else if (hash2i(px, py, 101) > 0.72) {
        putPx(sky, W, HORIZON_Y + 2, px, py, PAL.creamLight);
      }
    }
  }
  // Hipped slate roof
  for (let dy = 0; dy < 7; dy++) {
    const py = cTop - 7 + dy;
    const inset = Math.floor((6 - dy) * 1.1);
    for (let px = cx0 - 1 + inset; px <= cx0 + cw - inset; px++) {
      let col = PAL.slateMid;
      if (dy === 0) col = PAL.stoneGoldRim;
      else if (dy === 6) col = PAL.slateDark;
      else if (px > cx0 + cw * 0.6) col = PAL.slateHi;
      else if ((px + dy) % 4 === 0) col = PAL.slateDark;
      putPx(sky, W, HORIZON_Y + 2, px, py, col);
    }
  }
  // Roof cornice & belt course
  fillRect(sky, W, HORIZON_Y + 2, cx0 - 1, cTop - 1, cw + 2, 1, PAL.creamHi);
  fillRect(sky, W, HORIZON_Y + 2, cx0, cTop, cw, 1, PAL.stoneDark);
  fillRect(sky, W, HORIZON_Y + 2, cx0 + 1, 86, cw - 2, 1, PAL.creamLight);
  // Attic dormers
  for (const dx of [92, 121]) {
    fillRect(sky, W, HORIZON_Y + 2, dx, 68, 4, 4, PAL.stoneMid);
    fillRect(sky, W, HORIZON_Y + 2, dx + 1, 69, 2, 2, PAL.goldBright);
  }
  // Central gabled clock pediment (frontón) + flagpole
  const pedX = 101;
  const pedW = 14;
  fillRect(sky, W, HORIZON_Y + 2, pedX, 66, pedW, 8, PAL.creamLight);
  for (let dy = 0; dy < 6; dy++) {
    const py = 61 + dy;
    const span = dy * 2 + 2;
    const startX = pedX + ((pedW - span) >> 1);
    fillRect(sky, W, HORIZON_Y + 2, startX, py, span, 1, dy === 0 ? PAL.creamHi : PAL.creamLight);
    putPx(sky, W, HORIZON_Y + 2, startX, py, PAL.stoneGoldRim);
    putPx(sky, W, HORIZON_Y + 2, startX + span - 1, py, PAL.stoneGoldRim);
  }
  // Illuminated town-hall clock
  fillCircle(sky, W, HORIZON_Y + 2, 108, 69, 2, PAL.goldDark);
  fillCircle(sky, W, HORIZON_Y + 2, 108, 69, 1.5, PAL.whiteHot);
  // Flagpole (animated Galician flag drawn dynamically each frame!)
  fillRect(sky, W, HORIZON_Y + 2, 108, 54, 1, 7, PAL.stoneGoldRim);

  // Upper floor symmetrical glowing windows with iron balconies
  for (const wx of [89, 97, 106, 115, 123]) {
    fillRect(sky, W, HORIZON_Y + 2, wx, 77, 4, 6, PAL.stoneDark);
    fillRect(sky, W, HORIZON_Y + 2, wx + 1, 78, 2, 4, wx === 106 ? PAL.goldHot : PAL.goldBright);
    putPx(sky, W, HORIZON_Y + 2, wx + 1, 78, PAL.whiteHot);
    // Iron balcony railing
    fillRect(sky, W, HORIZON_Y + 2, wx - 1, 83, 6, 1, PAL.outline);
    putPx(sky, W, HORIZON_Y + 2, wx, 82, PAL.outline);
    putPx(sky, W, HORIZON_Y + 2, wx + 3, 82, PAL.outline);
  }
  // Ground-floor arched arcade (soportais) with warm glow behind stone piers
  for (const ax of [90, 99, 108, 117]) {
    fillRect(sky, W, HORIZON_Y + 2, ax, 89, 6, 9, PAL.stoneDark);
    fillRect(sky, W, HORIZON_Y + 2, ax + 1, 91, 4, 7, PAL.goldDark);
    putPx(sky, W, HORIZON_Y + 2, ax + 2, 92, PAL.goldMid);
    putPx(sky, W, HORIZON_Y + 2, ax + 3, 93, PAL.goldMid);
    // Rounded arch corner stones
    putPx(sky, W, HORIZON_Y + 2, ax, 89, PAL.creamLight);
    putPx(sky, W, HORIZON_Y + 2, ax + 5, 89, PAL.creamLight);
  }

  // 6) BALNEARIO / TERMAS DE CUNTIS (x = 210..278)
  const bx0 = 210;
  const bw = 68;
  const bTop = 73;
  const bBot = 98;
  // Side spa wings (left 210..231, right 257..278)
  fillRect(sky, W, HORIZON_Y + 2, bx0, bTop, bw, bBot - bTop, PAL.creamMid);
  for (let py = bTop; py < bBot; py++) {
    for (let px = bx0; px < bx0 + bw; px++) {
      const course = (py % 4 === 0);
      if (px === bx0) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.stoneShade);
      else if (px === bx0 + bw - 1) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.creamHi);
      else if (course) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.creamDark);
      else if (hash2i(px, py, 211) > 0.7) putPx(sky, W, HORIZON_Y + 2, px, py, PAL.creamLight);
    }
  }
  // Wing mansard roofs
  for (const wing of [{ x: bx0 - 1, w: 23 }, { x: 256, w: 23 }]) {
    for (let dy = 0; dy < 7; dy++) {
      const py = bTop - 7 + dy;
      const inset = Math.floor((6 - dy) * 0.7);
      for (let px = wing.x + inset; px < wing.x + wing.w - inset; px++) {
        let col = PAL.slateMid;
        if (dy === 0) col = PAL.stoneGoldRim;
        else if (dy === 6) col = PAL.slateDark;
        else if (px > wing.x + wing.w * 0.6) col = PAL.slateHi;
        putPx(sky, W, HORIZON_Y + 2, px, py, col);
      }
    }
    // Tall stone thermal chimney on each wing
    const chimX = wing.x + 10;
    fillRect(sky, W, HORIZON_Y + 2, chimX, bTop - 12, 3, 6, PAL.stoneLight);
    fillRect(sky, W, HORIZON_Y + 2, chimX - 1, bTop - 13, 5, 1, PAL.creamHi);
  }
  // Warm amber spa wing windows
  for (const wx of [214, 222, 260, 268]) {
    fillRect(sky, W, HORIZON_Y + 2, wx, 78, 4, 6, PAL.stoneDark);
    fillRect(sky, W, HORIZON_Y + 2, wx + 1, 79, 2, 4, PAL.goldBright);
    putPx(sky, W, HORIZON_Y + 2, wx + 1, 79, PAL.whiteHot);
    fillRect(sky, W, HORIZON_Y + 2, wx, 89, 4, 6, PAL.stoneDark);
    fillRect(sky, W, HORIZON_Y + 2, wx + 1, 90, 2, 4, wx < 230 ? PAL.turqBright : PAL.goldMid);
  }
  // Central Thermal Pavilion with radiant turquoise-glass cupola (x = 231..257)
  const px0 = 231;
  const pw = 26;
  fillRect(sky, W, HORIZON_Y + 2, px0, 72, pw, 26, PAL.creamLight);
  // Arched turquoise-lit thermal colonnade
  for (let i = 0; i < 3; i++) {
    const ax = px0 + 2 + i * 8;
    fillRect(sky, W, HORIZON_Y + 2, ax, 77, 6, 10, PAL.turqDark);
    fillRect(sky, W, HORIZON_Y + 2, ax + 1, 78, 4, 8, PAL.turqMid);
    fillRect(sky, W, HORIZON_Y + 2, ax + 2, 79, 2, 5, PAL.turqBright);
    putPx(sky, W, HORIZON_Y + 2, ax + 2, 80, PAL.turqFoam);
    // Lower thermal bath archway
    fillRect(sky, W, HORIZON_Y + 2, ax, 89, 6, 9, PAL.waterDeep);
    fillRect(sky, W, HORIZON_Y + 2, ax + 1, 90, 4, 8, PAL.turqDark);
    fillRect(sky, W, HORIZON_Y + 2, ax + 2, 92, 2, 6, PAL.turqBright);
  }
  // Cupola cornice
  fillRect(sky, W, HORIZON_Y + 2, px0 - 1, 71, pw + 2, 2, PAL.creamHi);
  // Glazed turquoise ironwork dome/cupola (y = 60..71)
  const domeCx = px0 + (pw >> 1);
  for (let dy = 0; dy < 11; dy++) {
    const py = 70 - dy;
    const half = Math.round(Math.sqrt(1 - Math.pow(dy / 11.4, 2)) * 12);
    for (let dx = -half; dx <= half; dx++) {
      const rib = Math.abs(dx) === half || (dx % 4 === 0);
      let col = PAL.turqMid;
      if (rib) col = PAL.slateDark;
      else if (dy > 5 && dx > -4 && dx < 4) col = PAL.turqFoam;
      else if (dy > 2) col = PAL.turqBright;
      else col = PAL.turqDark;
      putPx(sky, W, HORIZON_Y + 2, domeCx + dx, py, col);
    }
  }
  // Cupola brass lantern finial
  fillRect(sky, W, HORIZON_Y + 2, domeCx - 1, 58, 3, 2, PAL.bronze);
  fillRect(sky, W, HORIZON_Y + 2, domeCx, 55, 1, 4, PAL.goldHot);

  // 7) Riverbank Stone Embankment / Quay Wall (y = 97..102)
  for (let x = 0; x < W; x++) {
    // Open water channel for Río Gallo across x = 141..206
    if (x >= 141 && x <= 206) continue;
    fillRect(sky, W, HORIZON_Y + 2, x, 97, 1, 1, PAL.stoneWarm);
    for (let y = 98; y <= HORIZON_Y; y++) {
      const joint = (y === 99) || ((x + (y & 1) * 3) % 7 === 0);
      const col = joint ? PAL.stoneDark : hash2i(x, y, 503) > 0.7 ? PAL.moss : PAL.stoneShade;
      putPx(sky, W, HORIZON_Y + 2, x, y, col);
    }
  }

  // 8) PONTE DO RÍO GALLO — 3-arch medieval granite bridge (x = 141..206)
  // River basin water fill (y = 91..102)
  for (let y = 91; y <= HORIZON_Y; y++) {
    for (let x = 141; x <= 206; x++) {
      const col = y < 95 ? PAL.waterDeep : y < 99 ? PAL.waterMid : PAL.turqDark;
      putPx(sky, W, HORIZON_Y + 2, x, y, col);
      riverMask[(y - 91) * W + x] = 1;
    }
  }
  // Bridge stone body with slight gentle hump at center x = 173
  const bridgeArchCenters = [152, 173, 194];
  const bridgeArchR = 7;
  for (let x = 140; x <= 207; x++) {
    const u = (x - 173.5) / 34;
    const deckY = Math.round(86.5 + u * u * 4.5);
    // Low stone parapet coping
    putPx(sky, W, HORIZON_Y + 2, x, deckY, PAL.stoneGoldRim);
    putPx(sky, W, HORIZON_Y + 2, x, deckY + 1, PAL.stoneLight);
    putPx(sky, W, HORIZON_Y + 2, x, deckY + 2, PAL.stoneDark);
    for (let y = deckY + 3; y <= 97; y++) {
      // Carve 3 semicircular stone arches over Río Gallo
      let inArch = false;
      let onVoussoir = false;
      for (const ac of bridgeArchCenters) {
        const dx = x - ac;
        const dy = y - 97;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dy <= 0 && dist < bridgeArchR) {
          inArch = true;
          break;
        }
        if (dy <= 0 && dist >= bridgeArchR && dist < bridgeArchR + 1.45) {
          onVoussoir = true;
        }
      }
      if (inArch) {
        // Dark arch underside vault edge
        if (y <= 92) {
          putPx(sky, W, HORIZON_Y + 2, x, y, PAL.outline);
          riverMask[(y - 91) * W + x] = 0;
        }
        continue;
      }
      // Stone pier / cutwater / ashlar masonry
      const joint = (y % 3 === 0) || ((x + (y & 1) * 2) % 5 === 0);
      let col = onVoussoir ? PAL.stoneWarm : joint ? PAL.stoneDark : PAL.stoneMid;
      if (y > 95) col = PAL.stoneShade;
      putPx(sky, W, HORIZON_Y + 2, x, y, col);
      if (y >= 91) riverMask[(y - 91) * W + x] = 0;
    }
  }
  // Cutwater triangular pier bases dipping into water
  for (const px of [162, 183]) {
    fillRect(sky, W, HORIZON_Y + 2, px, 92, 2, 7, PAL.stoneShade);
    putPx(sky, W, HORIZON_Y + 2, px + 1, 93, PAL.stoneWarm);
    putPx(sky, W, HORIZON_Y + 2, px + 1, 95, PAL.stoneWarm);
    for (let y = 92; y <= 98; y++) {
      riverMask[(y - 91) * W + px] = 0;
      riverMask[(y - 91) * W + px + 1] = 0;
    }
  }
  // Bridge stone abutments flanking water
  fillRect(sky, W, HORIZON_Y + 2, 139, 90, 5, 13, PAL.stoneShade);
  fillRect(sky, W, HORIZON_Y + 2, 204, 90, 5, 13, PAL.stoneShade);
  for (let y = 91; y <= HORIZON_Y; y++) {
    for (let x = 139; x <= 143; x++) riverMask[(y - 91) * W + x] = 0;
    for (let x = 204; x <= 208; x++) riverMask[(y - 91) * W + x] = 0;
  }

  // 9) Wrought-iron skyline streetlamps (positions shared with dynamic glow pass)
  const lamps = [
    { x: 26, y: 97, h: 10 },
    { x: 79, y: 97, h: 10 },
    { x: 136, y: 97, h: 10 },
    { x: 152, y: 89, h: 8, bridge: true },
    { x: 173, y: 87, h: 9, bridge: true },
    { x: 195, y: 89, h: 8, bridge: true },
    { x: 208, y: 97, h: 10 },
    { x: 244, y: 97, h: 9, thermal: true },
    { x: 277, y: 97, h: 10 },
    { x: 298, y: 97, h: 10 },
  ];
  for (const lamp of lamps) {
    const bulbY = lamp.y - lamp.h;
    fillRect(sky, W, HORIZON_Y + 2, lamp.x, bulbY, 1, lamp.h, PAL.outline);
    fillRect(sky, W, HORIZON_Y + 2, lamp.x - 1, bulbY - 1, 3, 1, PAL.outline);
    putPx(sky, W, HORIZON_Y + 2, lamp.x, bulbY, lamp.thermal ? PAL.turqFoam : PAL.whiteHot);
  }

  return { skyline: sky, riverMask, lamps };
}

// ============================================================================
// 3. Seamless 64x64 Wet Cobblestone & Puddle-Reflection Mode-7 Texture
// ============================================================================
function buildCobblestoneTexture() {
  const tex = new Uint32Array(TEX_SIZE * TEX_SIZE);
  const puddle = new Uint8Array(TEX_SIZE * TEX_SIZE); // 0..255 wetness reflectivity

  // Generate staggered wet granite cobblestones (adoquíns)
  const rowH = 8;
  for (let y = 0; y < TEX_SIZE; y++) {
    const rowIdx = Math.floor(y / rowH);
    const localY = y % rowH;
    const rowOffset = (rowIdx & 1) * 5 + ((rowIdx * 3) & 3);
    // Subtle carved plaza band every 32px so Mode-7 perspective motion reads clearly
    const isBand = (rowIdx === 0 || rowIdx === 4) && localY >= 1 && localY <= 6;

    for (let x = 0; x < TEX_SIZE; x++) {
      const sx = (x + rowOffset) & TEX_MASK;
      const stoneW = isBand ? 12 : (rowIdx % 3 === 0 ? 8 : 10);
      const colIdx = Math.floor(sx / stoneW);
      const localX = sx % stoneW;

      const isMortar = localY === 0 || localX === 0;
      const stoneRnd = hash2i(colIdx, rowIdx, 777);
      const grain = hash2i(x, y, 123);

      let r, g, b;
      if (isMortar) {
        if (grain > 0.76) {
          // Subtle emerald Galician moss in wet mortar joints
          r = 30; g = 60; b = 50;
        } else {
          r = 16; g = 21; b = 34;
        }
      } else {
        // Hue-shifted slate/granite stones (slightly warmer on carved runner bands)
        const base = isBand ? 66 + stoneRnd * 18 : 44 + stoneRnd * 24;
        const warmShift = isBand ? 10 : stoneRnd > 0.65 ? 5 : -2;
        r = base + warmShift;
        g = base + 4 + (stoneRnd > 0.5 ? 2 : -1);
        b = base + 20 - warmShift * 0.4;

        // Top/left wet specular bevel
        if (localY === 1 || localX === 1) {
          r += 16; g += 20; b += 26;
        } else if (localY === rowH - 1 || localX === stoneW - 1) {
          r -= 13; g -= 13; b -= 11;
        } else {
          const texVar = (grain - 0.5) * 14;
          r += texVar; g += texVar; b += texVar;
        }
      }

      // Organic rain puddles on the seamless 64x64 tile
      const pWave =
        Math.sin((x / TEX_SIZE) * Math.PI * 2 + 0.4) *
        Math.cos((y / TEX_SIZE) * Math.PI * 2 - 0.7) +
        0.55 * Math.sin(((x + y) / TEX_SIZE) * Math.PI * 2 + 1.9);
      const wetness = clamp((pWave - 0.25) * 1.4, 0, 1);
      if (wetness > 0) {
        const w2 = wetness * wetness;
        // Dark wet absorption on puddles (reflects live skyline in Mode-7 pass)
        r = r * (1 - w2 * 0.62) + 20 * w2;
        g = g * (1 - w2 * 0.62) + 38 * w2;
        b = b * (1 - w2 * 0.62) + 56 * w2;
        puddle[y * TEX_SIZE + x] = Math.round(w2 * 235);
      }

      tex[y * TEX_SIZE + x] = packRGBA(r, g, b, 255);
    }
  }

  return { tex, puddle };
}

// ============================================================================
// 4. Crisp Bespoke 16-Bit Bitmap Fonts & Beveled Title Emblem Buffer
// ============================================================================
// Sculpted proportional display glyphs (9 rows tall) for "O SEGREDO DAS TERMAS"
const DISPLAY_GLYPHS = {
  A: [
    '...####...',
    '..##..##..',
    '.##....##.',
    '##......##',
    '##########',
    '##......##',
    '##......##',
    '##......##',
    '###....###',
  ],
  D: [
    '#######...',
    '##....##..',
    '##.....##.',
    '##.....##.',
    '##.....##.',
    '##.....##.',
    '##.....##.',
    '##....##..',
    '#######...',
  ],
  E: [
    '#########',
    '##......#',
    '##.......',
    '##...#...',
    '######...',
    '##...#...',
    '##.......',
    '##......#',
    '#########',
  ],
  G: [
    '..######.',
    '.##....##',
    '##.......',
    '##.......',
    '##..#####',
    '##.....##',
    '##.....##',
    '.##...###',
    '..#####.#',
  ],
  M: [
    '###....###',
    '####..####',
    '##.####.##',
    '##..##..##',
    '##......##',
    '##......##',
    '##......##',
    '##......##',
    '###....###',
  ],
  O: [
    '..#####..',
    '.##...##.',
    '##.....##',
    '##.....##',
    '##.....##',
    '##.....##',
    '##.....##',
    '.##...##.',
    '..#####..',
  ],
  R: [
    '#######..',
    '##....##.',
    '##.....##',
    '##....##.',
    '#######..',
    '##...##..',
    '##....##.',
    '##.....##',
    '###....##',
  ],
  S: [
    '..######.',
    '.##....##',
    '##.......',
    '.####....',
    '...####..',
    '......###',
    '.......##',
    '##....##.',
    '.######..',
  ],
  T: [
    '##########',
    '#...##...#',
    '....##....',
    '....##....',
    '....##....',
    '....##....',
    '....##....',
    '....##....',
    '...####...',
  ],
  ' ': [
    '....',
    '....',
    '....',
    '....',
    '....',
    '....',
    '....',
    '....',
    '....',
  ],
};

// Micro 5-row uppercase bitmap font for "CUNTIS · PONTEVEDRA · 16-BIT RPG"
const MICRO_GLYPHS = {
  A: ['.###', '#..#', '####', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '###.', '#...', '####'],
  G: ['.###', '#...', '#.##', '#..#', '.###'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.###', '#..#', '#..#', '#..#', '.###'],
  P: ['###.', '#..#', '###.', '#...', '#...'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '###.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#..#', '#..#', '#..#', '#..#', '.###'],
  V: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  '1': ['.#', '##', '.#', '.#', '##'],
  '6': ['.###', '#...', '###.', '#..#', '.##.'],
  '-': ['...', '...', '###', '...', '...'],
  '·': ['.', '.', '#', '.', '.'],
  ' ': ['..', '..', '..', '..', '..'],
};

function smoothScale2x(mask, mw, mh) {
  // EPX-style 2x corner smoothing turns chunky pixels into crisp beveled SNES calligraphy
  const sw = mw * 2;
  const sh = mh * 2;
  const out = new Uint8Array(sw * sh);
  const at = (x, y) => (x < 0 || x >= mw || y < 0 || y >= mh ? 0 : mask[y * mw + x]);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      let p1 = p, p2 = p, p3 = p, p4 = p;
      if (c === a && c !== d && a !== b) p1 = a;
      if (a === b && a !== c && b !== d) p2 = b;
      if (d === c && d !== b && c !== a) p3 = c;
      if (b === d && b !== a && d !== c) p4 = d;
      const ox = x * 2;
      const oy = y * 2;
      out[oy * sw + ox] = p1;
      out[oy * sw + ox + 1] = p2;
      out[(oy + 1) * sw + ox] = p3;
      out[(oy + 1) * sw + ox + 1] = p4;
    }
  }
  return { data: out, w: sw, h: sh };
}

function measureDisplay(text, spacing = 1) {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const g = DISPLAY_GLYPHS[text[i]] || DISPLAY_GLYPHS[' '];
    w += g[0].length + (i < text.length - 1 ? spacing : 0);
  }
  return w;
}

function stampTextMask(mask, mw, text, ox, oy, spacing = 1) {
  let curX = ox;
  for (let i = 0; i < text.length; i++) {
    const g = DISPLAY_GLYPHS[text[i]] || DISPLAY_GLYPHS[' '];
    for (let r = 0; r < g.length; r++) {
      const line = g[r];
      for (let c = 0; c < line.length; c++) {
        if (line[c] === '#') {
          mask[(oy + r) * mw + (curX + c)] = 1;
        }
      }
    }
    curX += g[0].length + spacing;
  }
}

function bevelShadeMask(outBuf, outMask, ow, oh, mask, mw, mh, ox, oy, yGradTop, yGradBot, extrudeDepth, isGold) {
  const goldStops = [
    [255, 246, 204], // specular top cream
    [248, 214, 118], // warm sunlit gold
    [229, 166, 68],  // mid twilight gold
    [192, 112, 46],  // amber-copper
    [138, 66, 42],   // burnt dusk bronze
  ];
  const stoneStops = [
    [242, 240, 232], // crisp ivory edge
    [214, 216, 224], // bright Galician granite
    [164, 174, 194], // slate-silver mid
    [118, 128, 152], // cool dusk granite
    [82, 92, 118],   // shadow base
  ];
  const stops = isGold ? goldStops : stoneStops;
  const at = (x, y) => (x < 0 || x >= mw || y < 0 || y >= mh ? 0 : mask[y * mw + x]);

  // 1) Outer midnight outline around extruded shadow + main face
  for (let y = -1; y < mh + extrudeDepth + 1; y++) {
    for (let x = -1; x < mw + 2; x++) {
      if (at(x, y)) continue;
      let hit = false;
      for (let dy = -1; dy <= 1 && !hit; dy++) {
        for (let dx = -1; dx <= 1 && !hit; dx++) {
          if (at(x + dx, y + dy)) hit = true;
          for (let e = 1; e <= extrudeDepth && !hit; e++) {
            if (at(x + dx - (e > 1 ? 1 : 0), y + dy - e)) hit = true;
          }
        }
      }
      if (hit) {
        const px = ox + x;
        const py = oy + y;
        if (px >= 0 && px < ow && py >= 0 && py < oh) {
          if (outMask[py * ow + px] < 2) {
            outBuf[py * ow + px] = PAL.outline;
            outMask[py * ow + px] = 1; // outline
          }
        }
      }
    }
  }

  // 2) Chiseled 3D granite-indigo extrusion
  for (let e = extrudeDepth; e >= 1; e--) {
    const extCol = e === 1 ? packRGBA(78, 86, 112, 255) : packRGBA(36, 40, 66, 255);
    const sx = e > 1 ? 1 : 0;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        if (!at(x, y)) continue;
        const px = ox + x + sx;
        const py = oy + y + e;
        if (px >= 0 && px < ow && py >= 0 && py < oh) {
          outBuf[py * ow + px] = extCol;
          outMask[py * ow + px] = 1;
        }
      }
    }
  }

  // 3) Beveled metallic face
  for (let y = 0; y < mh; y++) {
    const t = clamp((y - yGradTop) / Math.max(1, yGradBot - yGradTop), 0, 1);
    const sf = t * (stops.length - 1);
    const s0 = Math.floor(sf);
    const s1 = Math.min(stops.length - 1, s0 + 1);
    const u = sf - s0;
    for (let x = 0; x < mw; x++) {
      if (!at(x, y)) continue;
      const topEdge = !at(x, y - 1);
      const botEdge = !at(x, y + 1);
      const leftEdge = !at(x - 1, y);
      const rightEdge = !at(x + 1, y);
      let r = stops[s0][0] + (stops[s1][0] - stops[s0][0]) * u;
      let g = stops[s0][1] + (stops[s1][1] - stops[s0][1]) * u;
      let b = stops[s0][2] + (stops[s1][2] - stops[s0][2]) * u;
      if (topEdge) {
        r = Math.min(255, r + 48);
        g = Math.min(255, g + 44);
        b = Math.min(255, b + 36);
      } else if (botEdge) {
        r *= 0.68;
        g *= 0.62;
        b *= 0.66;
      } else if (leftEdge && !rightEdge) {
        r = Math.min(255, r + 18);
        g = Math.min(255, g + 16);
        b = Math.min(255, b + 12);
      } else if (rightEdge && !leftEdge) {
        r *= 0.8;
        g *= 0.78;
        b *= 0.82;
      }
      const px = ox + x;
      const py = oy + y;
      if (px >= 0 && px < ow && py >= 0 && py < oh) {
        outBuf[py * ow + px] = packRGBA(r, g, b, 255);
        outMask[py * ow + px] = isGold ? 3 : 2; // 3 = gold face (eligible for gleam sweep!)
      }
    }
  }
}

function buildTitleLogo() {
  const lw = 244;
  const lh = 39;
  const buf = new Uint32Array(lw * lh);
  const tag = new Uint8Array(lw * lh); // 0=transparent, 1=outline/shadow, 2=stone, 3=gold face

  // Line 1: "O SEGREDO" (crisp granite-ivory beveled crown line)
  const line1 = 'O SEGREDO';
  const l1w = measureDisplay(line1, 1);
  const l1Mask = new Uint8Array(l1w * 9);
  stampTextMask(l1Mask, l1w, line1, 0, 0, 1);
  bevelShadeMask(
    buf, tag, lw, lh,
    l1Mask, l1w, 9,
    Math.floor((lw - l1w) / 2), 2,
    0, 8,
    1,
    false
  );

  // Small turquoise thermal diamonds flanking "O SEGREDO"
  for (const dx of [Math.floor((lw - l1w) / 2) - 10, Math.floor((lw + l1w) / 2) + 8]) {
    putPx(buf, lw, lh, dx, 6, PAL.outline);
    putPx(buf, lw, lh, dx - 1, 6, PAL.turqDark);
    putPx(buf, lw, lh, dx + 1, 6, PAL.turqDark);
    putPx(buf, lw, lh, dx, 5, PAL.turqBright);
    putPx(buf, lw, lh, dx, 7, PAL.turqMid);
    putPx(buf, lw, lh, dx, 6, PAL.turqFoam);
    tag[6 * lw + dx] = 3;
    tag[5 * lw + dx] = 3;
  }

  // Line 2: "DAS TERMAS" (monumental EPX-smoothed 2x golden-granite SNES emblem!)
  const line2 = 'DAS TERMAS';
  const l2RawW = measureDisplay(line2, 1);
  const l2Raw = new Uint8Array(l2RawW * 9);
  stampTextMask(l2Raw, l2RawW, line2, 0, 0, 1);
  const l2Scaled = smoothScale2x(l2Raw, l2RawW, 9);
  bevelShadeMask(
    buf, tag, lw, lh,
    l2Scaled.data, l2Scaled.w, l2Scaled.h,
    Math.floor((lw - l2Scaled.w) / 2), 14,
    0, l2Scaled.h - 1,
    2,
    true
  );

  // Ornate golden/turquoise divider rule underneath "DAS TERMAS"
  const ruleY = 36;
  const ruleHalf = 86;
  const midX = lw >> 1;
  fillRect(buf, lw, lh, midX - ruleHalf, ruleY - 1, ruleHalf * 2 + 1, 3, PAL.outline);
  fillRect(buf, lw, lh, midX - ruleHalf + 1, ruleY, ruleHalf * 2 - 1, 1, PAL.goldBright);
  putPx(buf, lw, lh, midX - ruleHalf + 1, ruleY, PAL.goldMid);
  putPx(buf, lw, lh, midX + ruleHalf - 1, ruleY, PAL.goldMid);
  for (let x = midX - ruleHalf + 1; x <= midX + ruleHalf - 1; x++) {
    tag[ruleY * lw + x] = 3;
  }
  // Center thermal gem
  fillRect(buf, lw, lh, midX - 2, ruleY - 2, 5, 5, PAL.outline);
  putPx(buf, lw, lh, midX, ruleY - 1, PAL.turqBright);
  putPx(buf, lw, lh, midX - 1, ruleY, PAL.turqMid);
  putPx(buf, lw, lh, midX, ruleY, PAL.turqFoam);
  putPx(buf, lw, lh, midX + 1, ruleY, PAL.turqMid);
  putPx(buf, lw, lh, midX, ruleY + 1, PAL.turqDark);

  // Pre-render subtitle plaque separately so it stays razor-sharp at 1:1 integer pixels after fly-in!
  const sub = 'CUNTIS · PONTEVEDRA · 16-BIT RPG';
  let subW = 0;
  for (let i = 0; i < sub.length; i++) {
    const g = MICRO_GLYPHS[sub[i]] || MICRO_GLYPHS[' '];
    subW += g[0].length + (i < sub.length - 1 ? 1 : 0);
  }
  const plaqueW = subW + 12;
  const plaqueH = 9;
  const subBuf = new Uint32Array(plaqueW * plaqueH);
  fillRect(subBuf, plaqueW, plaqueH, 0, 0, plaqueW, plaqueH, PAL.outline);
  fillRect(subBuf, plaqueW, plaqueH, 1, 1, plaqueW - 2, 7, packRGBA(16, 20, 36, 240));
  fillRect(subBuf, plaqueW, plaqueH, 1, 1, plaqueW - 2, 1, packRGBA(86, 102, 134, 255));
  fillRect(subBuf, plaqueW, plaqueH, 1, 7, plaqueW - 2, 1, packRGBA(10, 13, 24, 255));
  putPx(subBuf, plaqueW, plaqueH, 0, 4, PAL.goldBright);
  putPx(subBuf, plaqueW, plaqueH, plaqueW - 1, 4, PAL.goldBright);
  putPx(subBuf, plaqueW, plaqueH, 1, 4, PAL.turqBright);
  putPx(subBuf, plaqueW, plaqueH, plaqueW - 2, 4, PAL.turqBright);

  let sx = 6;
  const sy = 2;
  for (let i = 0; i < sub.length; i++) {
    const g = MICRO_GLYPHS[sub[i]] || MICRO_GLYPHS[' '];
    const isAccent = sub[i] === '·';
    for (let r = 0; r < g.length; r++) {
      const rowStr = g[r];
      for (let c = 0; c < rowStr.length; c++) {
        if (rowStr[c] === '#') {
          putPx(subBuf, plaqueW, plaqueH, sx + c + 1, sy + r + 1, PAL.outline);
          const col = isAccent ? PAL.turqBright : r < 2 ? PAL.whiteHot : r < 4 ? PAL.goldHot : PAL.goldMid;
          putPx(subBuf, plaqueW, plaqueH, sx + c, sy + r, col);
        }
      }
    }
    sx += g[0].length + 1;
  }

  return { buf, tag, w: lw, h: lh, subBuf, subW: plaqueW, subH: plaqueH };
}

// ============================================================================
// 5. Dynamic Cloud Layer Masks (procedural pixel clouds)
// ============================================================================
function buildCloudStamp(cw, ch, puffs, seed) {
  const buf = new Uint32Array(cw * ch);
  for (const pf of puffs) {
    const rx = pf.rx;
    const ry = pf.ry;
    const y0 = Math.max(0, Math.floor(pf.cy - ry));
    const y1 = Math.min(ch - 1, Math.ceil(pf.cy + ry));
    const x0 = Math.max(0, Math.floor(pf.cx - rx));
    const x1 = Math.min(cw - 1, Math.ceil(pf.cx + rx));
    for (let y = y0; y <= y1; y++) {
      const ny = (y - pf.cy) / ry;
      if (ny > 0.72) continue; // flat dusky cloud bottom
      for (let x = x0; x <= x1; x++) {
        const nx = (x - pf.cx) / rx;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
        if (d > 0.8 && hash2i(x, y, seed) < 0.35) continue;
        let col = PAL.cloudMid;
        if (pf.warm) {
          if (ny > 0.42) col = bayer > 0.5 ? PAL.cloudWarm : PAL.cloudRose;
          else if (ny > 0.12) col = bayer > 0.45 ? PAL.cloudRose : PAL.cloudMid;
          else if (ny < -0.52) col = PAL.cloudShadow;
        } else {
          if (ny > 0.36) col = PAL.cloudDeep;
          else if (ny > 0.05) col = PAL.cloudShadow;
          else if (ny < -0.55) col = bayer > 0.5 ? PAL.cloudRose : PAL.cloudMid;
        }
        buf[y * cw + x] = col;
      }
    }
  }
  return { buf, w: cw, h: ch };
}

// ============================================================================
// 6. Self-contained Crisp Pixel UI Styles (matches project JRPG slate/gold)
// ============================================================================
function ensureStylesInjected() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.ts16-overlay {
  position: absolute;
  inset: 0;
  z-index: 900;
  background: #090b1d;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  opacity: 1;
  transition: opacity 0.28s linear;
}
.ts16-overlay.ts16-hidden {
  display: none !important;
}
.ts16-overlay.ts16-fading {
  opacity: 0;
  pointer-events: none;
}
.ts16-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
  object-position: center center;
  image-rendering: -moz-crisp-edges;
  image-rendering: -webkit-crisp-edges;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.ts16-crt {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 56%, rgba(6, 8, 18, 0.42) 100%),
    repeating-linear-gradient(
      to bottom,
      rgba(255, 255, 255, 0) 0px,
      rgba(255, 255, 255, 0) 2px,
      rgba(8, 10, 22, 0.09) 2px,
      rgba(8, 10, 22, 0.09) 4px
    );
}
.ts16-menu {
  position: absolute;
  left: 50%;
  bottom: clamp(16px, 5vh, 46px);
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(8px, 1.5vh, 14px);
  width: min(92vw, 560px);
  pointer-events: none;
  z-index: 2;
  transition: opacity 0.16s linear;
}
.ts16-menu.ts16-menu-hide {
  opacity: 0;
  pointer-events: none;
}
.ts16-prompt {
  font-family: ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', 'Liberation Mono', 'Courier New', monospace;
  font-size: clamp(11px, 1.5vw, 14px);
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #fff3b0;
  text-shadow:
    2px 2px 0 #090c18,
    -1px -1px 0 #090c18,
    1px -1px 0 #090c18,
    -1px 1px 0 #090c18,
    0 0 10px rgba(245, 190, 78, 0.5);
  animation: ts16-blink 1.15s steps(2, jump-none) infinite;
}
.ts16-btn-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 12px;
  pointer-events: auto;
}
.ts16-btn {
  appearance: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: clamp(9px, 1.3vh, 12px) clamp(16px, 2.4vw, 24px);
  font-family: ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', 'Liberation Mono', 'Courier New', monospace;
  font-size: clamp(12px, 1.55vw, 15px);
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #f7f0dc;
  background: linear-gradient(180deg, #27324a 0%, #161c2c 100%);
  border: 2px solid #d6b26d;
  border-radius: 0;
  box-shadow:
    inset 0 0 0 2px #141928,
    inset 0 0 0 4px #455470,
    0 0 0 2px #090c16,
    4px 4px 0 0 rgba(5, 7, 14, 0.9);
  text-shadow: 2px 2px 0 #090c16;
  transition: transform 0.06s steps(2), filter 0.1s linear, border-color 0.1s linear;
}
.ts16-btn:hover,
.ts16-btn:focus-visible {
  outline: none;
  border-color: #ffe99e;
  background: linear-gradient(180deg, #354463 0%, #1e273d 100%);
  filter: brightness(1.12);
  transform: translate(-1px, -1px);
  box-shadow:
    inset 0 0 0 2px #1a2135,
    inset 0 0 0 4px #6b80a3,
    0 0 0 2px #090c16,
    5px 5px 0 0 rgba(5, 7, 14, 0.95),
    0 0 14px rgba(242, 206, 118, 0.35);
}
.ts16-btn:active {
  transform: translate(2px, 2px);
  box-shadow:
    inset 0 0 0 2px #141928,
    inset 0 0 0 4px #3c4961,
    0 0 0 2px #090c16,
    2px 2px 0 0 rgba(5, 7, 14, 0.9);
}
.ts16-btn-start {
  color: #fff6cf;
  border-color: #f2c96b;
  background: linear-gradient(180deg, #3f3852 0%, #1d1e33 55%, #162a33 100%);
  box-shadow:
    inset 0 0 0 2px #161829,
    inset 0 0 0 4px #7c6244,
    0 0 0 2px #090c16,
    4px 4px 0 0 rgba(5, 7, 14, 0.92),
    0 0 16px rgba(114, 214, 196, 0.18);
}
.ts16-cursor {
  display: inline-block;
  color: #ffe28a;
  animation: ts16-nudge 0.8s steps(2, jump-none) infinite;
}
.ts16-btn-audio.ts16-muted {
  color: #9aa7bf;
  border-color: #5b6a84;
}
.ts16-btn-audio .ts16-note {
  color: #72d6c4;
}
.ts16-btn-audio.ts16-muted .ts16-note {
  color: #6c7991;
}
@keyframes ts16-blink {
  0% { opacity: 1; }
  100% { opacity: 0.22; }
}
@keyframes ts16-nudge {
  0% { transform: translateX(0); }
  100% { transform: translateX(2px); }
}
@media (max-width: 480px) {
  .ts16-btn-row {
    gap: 8px;
  }
  .ts16-btn {
    padding: 8px 13px;
  }
}
`;
  document.head.appendChild(style);
}

// ============================================================================
// 7. Main Export: createTitleScreen16Bit({ onStart, onToggleAudio })
// ============================================================================
export function createTitleScreen16Bit(options = {}) {
  const { onStart, onToggleAudio } = options;

  let overlay = null;
  let canvas = null;
  let ctx = null;
  let frameImageData = null;
  let frameBuf = null;
  let mosaicBuf = null;
  let menuEl = null;
  let startBtn = null;
  let audioBtn = null;
  let audioNoteEl = null;
  let audioLabelEl = null;

  let visible = false;
  let disposed = false;
  let muted = false;
  let transitioning = false;
  let transitionTime = 0;
  let inStartCallback = false;
  const TRANSITION_DUR = 0.88;

  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;

  // Pre-baked pixel art buffers (lazy-initialized once on first show/mount)
  let assets = null;

  function initAssets() {
    if (assets) return assets;

    const skyLayer = buildSkyLayer();
    const { skyline, riverMask, lamps } = buildSkylineAndMask();
    const { tex: groundTex, puddle: groundPuddle } = buildCobblestoneTexture();
    const logo = buildTitleLogo();

    // Multi-layer cloud stamps (high indigo, mid rose, low twilight apricot)
    const clouds = [
      {
        speed: 2.2, x: 24, y: 14,
        stamp: buildCloudStamp(78, 20, [
          { cx: 18, cy: 11, rx: 16, ry: 7 },
          { cx: 39, cy: 9, rx: 22, ry: 9 },
          { cx: 58, cy: 12, rx: 15, ry: 6 },
        ], 11),
      },
      {
        speed: 2.6, x: 188, y: 16,
        stamp: buildCloudStamp(68, 18, [
          { cx: 18, cy: 10, rx: 16, ry: 6 },
          { cx: 36, cy: 8, rx: 19, ry: 8 },
          { cx: 52, cy: 11, rx: 13, ry: 5 },
        ], 23),
      },
      {
        speed: 4.1, x: 264, y: 27,
        stamp: buildCloudStamp(64, 15, [
          { cx: 16, cy: 9, rx: 15, ry: 5, warm: true },
          { cx: 34, cy: 7, rx: 18, ry: 6, warm: true },
          { cx: 48, cy: 9, rx: 13, ry: 4, warm: true },
        ], 37),
      },
      {
        speed: 3.6, x: 88, y: 38,
        stamp: buildCloudStamp(92, 18, [
          { cx: 20, cy: 11, rx: 18, ry: 6, warm: true },
          { cx: 44, cy: 9, rx: 24, ry: 8, warm: true },
          { cx: 69, cy: 11, rx: 20, ry: 6, warm: true },
        ], 53),
      },
      {
        speed: 5.5, x: 8, y: 51,
        stamp: buildCloudStamp(74, 14, [
          { cx: 18, cy: 9, rx: 16, ry: 4, warm: true },
          { cx: 38, cy: 8, rx: 22, ry: 5, warm: true },
          { cx: 56, cy: 9, rx: 14, ry: 4, warm: true },
        ], 67),
      },
      {
        speed: 5.2, x: 168, y: 52,
        stamp: buildCloudStamp(84, 14, [
          { cx: 20, cy: 9, rx: 18, ry: 4, warm: true },
          { cx: 44, cy: 7, rx: 24, ry: 6, warm: true },
          { cx: 66, cy: 9, rx: 16, ry: 4, warm: true },
        ], 89),
      },
    ];

    // Twinkling stars (avoiding the moon crescent area around x=284,y=23)
    const stars = [];
    for (let i = 0; i < 48; i++) {
      const sx = Math.floor(hash2i(i, 1, 419) * W);
      const sy = Math.floor(hash2i(i, 2, 419) * 58) + 2;
      if (Math.hypot(sx - 284, sy - 23) < 20) continue;
      stars.push({
        x: sx,
        y: sy,
        phase: hash2i(i, 3, 419) * Math.PI * 2,
        speed: 1.5 + hash2i(i, 4, 419) * 3.0,
        big: i % 9 === 0,
        warm: i % 3 === 0,
      });
    }

    // Falling Galician raindrops (orballo)
    const rain = [];
    for (let i = 0; i < 46; i++) {
      rain.push({
        x: hash2i(i, 1, 911) * (W + 40) - 20,
        y: hash2i(i, 2, 911) * H,
        speed: 96 + hash2i(i, 3, 911) * 58,
        len: 3 + (i % 3),
        alpha: 0.22 + hash2i(i, 4, 911) * 0.22,
      });
    }

    // Expanding rain splash rings on the wet Mode-7 cobblestones
    const splashes = [];
    for (let i = 0; i < 11; i++) {
      splashes.push({
        x: 16 + hash2i(i, 1, 613) * (W - 32),
        y: HORIZON_Y + 12 + hash2i(i, 2, 613) * (GROUND_H - 18),
        age: hash2i(i, 3, 613) * 0.75,
        life: 0.42 + hash2i(i, 4, 613) * 0.3,
      });
    }

    // Thermal steam puffs rising from Balneario / Termas de Cuntis
    const steam = [];
    for (let i = 0; i < 18; i++) {
      steam.push({
        originX: i % 3 === 0 ? 244 : i % 3 === 1 ? 236 : 252,
        originY: i % 4 === 0 ? 74 : 58,
        phase: i / 18,
        drift: 0.55 + hash2i(i, 7, 307) * 0.9,
        rx: 4.5 + hash2i(i, 8, 307) * 4.5,
        ry: 3 + hash2i(i, 9, 307) * 2.5,
        turquoise: i % 3 !== 2,
      });
    }

    // Woodsmoke wisps rising from cottage chimneys
    const smoke = [];
    for (let i = 0; i < 10; i++) {
      smoke.push({
        originX: i % 2 === 0 ? 10 : 284,
        originY: i % 2 === 0 ? 71 : 70,
        phase: (i % 5) / 5,
      });
    }

    // Golden fireflies & turquoise will-o'-the-wisps (lucecús)
    const fireflies = [];
    for (let i = 0; i < 15; i++) {
      const thermalWisp = i >= 10;
      fireflies.push({
        baseX: thermalWisp
          ? 216 + hash2i(i, 1, 809) * 56
          : 18 + hash2i(i, 1, 809) * (W - 36),
        baseY: thermalWisp
          ? 64 + hash2i(i, 2, 809) * 32
          : 72 + hash2i(i, 2, 809) * 48,
        ampX: 5 + hash2i(i, 3, 809) * 14,
        ampY: 3 + hash2i(i, 4, 809) * 8,
        freqX: 0.45 + hash2i(i, 5, 809) * 0.85,
        freqY: 0.7 + hash2i(i, 6, 809) * 1.1,
        phase: hash2i(i, 7, 809) * Math.PI * 2,
        thermal: thermalWisp,
      });
    }

    assets = {
      skyLayer,
      skyline,
      riverMask,
      lamps,
      groundTex,
      groundPuddle,
      logo,
      clouds,
      stars,
      rain,
      splashes,
      steam,
      smoke,
      fireflies,
    };
    return assets;
  }

  function updateAudioButton() {
    if (!audioBtn || !audioLabelEl || !audioNoteEl) return;
    audioBtn.classList.toggle('ts16-muted', muted);
    audioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    audioLabelEl.textContent = muted ? 'MÚSICA: NON' : 'MÚSICA: SI';
    audioNoteEl.textContent = muted ? '♪' : '♪';
  }

  function triggerStart() {
    if (!visible || transitioning || disposed) return;
    transitioning = true;
    transitionTime = 0;
    if (menuEl) menuEl.classList.add('ts16-menu-hide');
    if (overlay) overlay.style.pointerEvents = 'none';
    // Fire onStart synchronously inside user gesture so WebAudio unlocks immediately
    if (typeof onStart === 'function') {
      inStartCallback = true;
      try {
        onStart();
      } finally {
        inStartCallback = false;
      }
    }
  }

  function handleToggleAudio(e) {
    if (e) e.stopPropagation();
    if (!visible || transitioning || disposed) return;
    if (typeof onToggleAudio === 'function') {
      const result = onToggleAudio();
      if (typeof result === 'boolean') {
        muted = result;
      } else {
        muted = !muted;
      }
    } else {
      muted = !muted;
    }
    updateAudioButton();
  }

  function handleKeyDown(e) {
    if (!visible || transitioning || disposed || e.repeat) return;
    const key = e.key;
    if (key === 'm' || key === 'M') {
      e.preventDefault();
      handleToggleAudio(e);
      return;
    }
    if (key === 'Enter' || key === ' ') {
      if (document.activeElement === audioBtn) {
        e.preventDefault();
        handleToggleAudio(e);
        return;
      }
      e.preventDefault();
      triggerStart();
    }
  }

  function ensureDom() {
    if (overlay || typeof document === 'undefined') return;
    ensureStylesInjected();

    overlay = document.createElement('div');
    overlay.className = 'ts16-overlay ts16-hidden';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'O Segredo das Termas — Menú principal');

    canvas = document.createElement('canvas');
    canvas.className = 'ts16-canvas';
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;

    frameImageData = ctx.createImageData(W, H);
    frameBuf = new Uint32Array(frameImageData.data.buffer);
    mosaicBuf = new Uint32Array(W * H);

    const crt = document.createElement('div');
    crt.className = 'ts16-crt';

    menuEl = document.createElement('div');
    menuEl.className = 'ts16-menu';

    const prompt = document.createElement('div');
    prompt.className = 'ts16-prompt';
    prompt.textContent = 'PREME ENTER OU FAI CLIC';

    const btnRow = document.createElement('div');
    btnRow.className = 'ts16-btn-row';

    startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'ts16-btn ts16-btn-start';
    const cursor = document.createElement('span');
    cursor.className = 'ts16-cursor';
    cursor.textContent = '►';
    const startText = document.createElement('span');
    startText.textContent = 'COMEZAR AVENTURA';
    startBtn.append(cursor, startText);
    startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerStart();
    });

    audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'ts16-btn ts16-btn-audio';
    audioNoteEl = document.createElement('span');
    audioNoteEl.className = 'ts16-note';
    audioNoteEl.textContent = '♪';
    audioLabelEl = document.createElement('span');
    audioBtn.append(audioNoteEl, audioLabelEl);
    audioBtn.addEventListener('click', handleToggleAudio);
    updateAudioButton();

    btnRow.append(startBtn, audioBtn);
    menuEl.append(prompt, btnRow);

    overlay.append(canvas, crt, menuEl);
    (document.getElementById('stage-16-9') || document.body).appendChild(overlay);
    window.addEventListener('keydown', handleKeyDown, { passive: false });
  }

  // ==========================================================================
  // Per-Frame 320x180 Pixel Art + Mode-7 Renderer
  // ==========================================================================
  function drawMoon(buf, cx, cy, r) {
    // Soft Bayer-dithered golden-ivory halo
    const hr = r + 14;
    for (let y = Math.max(0, cy - hr); y <= Math.min(HORIZON_Y, cy + hr); y++) {
      for (let x = Math.max(0, cx - hr); x <= Math.min(W - 1, cx + hr); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r || d >= hr) continue;
        const f = 1 - (d - r) / (hr - r);
        const a = f * f * 0.34;
        const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
        if (a * 1.4 > bayer * 0.65) {
          blendPx(buf, W, H, x, y, 245, 214, 134, a);
        }
      }
    }
    // Crisp pixel crescent moon
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r) continue;
        const cut = Math.hypot(x - (cx - 4.4), y - (cy - 2.6));
        if (cut < r - 1.2) continue;
        let col = PAL.moonMid;
        if (d < r - 2.0 && cut > r + 0.6) col = PAL.moonCore;
        else if (x < cx - 1 || d > r - 1.1) col = PAL.moonEdge;
        putPx(buf, W, H, x, y, col);
      }
    }
  }

  function drawClouds(buf, clouds, t) {
    for (const c of clouds) {
      const s = c.stamp;
      const drawX = (((c.x + t * c.speed) % (W + s.w + 24)) - s.w) | 0;
      const startX = Math.max(0, drawX);
      const endX = Math.min(W, drawX + s.w);
      for (let py = 0; py < s.h; py++) {
        const dy = c.y + py;
        if (dy < 0 || dy >= HORIZON_Y) continue;
        const dstRow = dy * W;
        const srcRow = py * s.w;
        for (let dx = startX; dx < endX; dx++) {
          const col = s.buf[srcRow + (dx - drawX)];
          if (col !== 0) buf[dstRow + dx] = col;
        }
      }
    }
  }

  function drawFlagAndReflections(buf, t) {
    // 1) Animated Galician flag atop Casa do Concello pediment (x = 109, y = 54..57)
    const fx = 109;
    const fy = 54;
    for (let i = 0; i < 6; i++) {
      const wave = Math.round(Math.sin(t * 5.2 - i * 0.9) * 0.55);
      for (let r = 0; r < 3; r++) {
        const isStripe = (i + r === 2 || i + r === 3 || (i === 5 && r === 2));
        putPx(buf, W, H, fx + i, fy + r + wave, isStripe ? PAL.galicianBlue : PAL.galicianWhite);
      }
    }

    // 2) Shimmering golden & turquoise horizontal scanline reflections in Río Gallo (y = 91..101)
    const { riverMask } = assets;
    const lampReflectX = [152, 173, 195];
    for (let y = 91; y <= HORIZON_Y; y++) {
      const mRow = (y - 91) * W;
      const dRow = y * W;
      const rowShift = Math.sin(t * 4.2 + y * 1.1) * 1.25;
      const rowBreak = (y & 1) === 0;
      for (let x = 141; x <= 206; x++) {
        if (!riverMask[mRow + x]) continue;
        // Arch soffit dark reflection shadow near top of river channel
        if (y <= 93) {
          buf[dRow + x] = PAL.waterDeep;
          continue;
        }
        const wave = Math.sin(t * 3.2 + x * 0.4 + y * 1.9);
        if (wave > 0.72 && !rowBreak) {
          buf[dRow + x] = PAL.turqMid;
        } else if (wave < -0.42) {
          buf[dRow + x] = PAL.waterDeep;
        } else {
          buf[dRow + x] = PAL.waterMid;
        }
        // Broken horizontal amber/gold bridge-lamp glints (classic 16-bit water)
        for (const lx of lampReflectX) {
          const dist = Math.abs(x - (lx + rowShift * (rowBreak ? 1 : -0.8)));
          const maxSpan = rowBreak ? 1.8 : 2.6 + (y - 93) * 0.08;
          if (dist < maxSpan) {
            const pulse = Math.sin(t * 6.5 + y * 2.1 + lx * 0.4) * 0.5 + 0.5;
            if (dist < 0.9 && pulse > 0.25) {
              buf[dRow + x] = PAL.goldHot;
            } else if (pulse > 0.32) {
              buf[dRow + x] = PAL.goldBright;
            } else if (pulse > 0.14) {
              buf[dRow + x] = PAL.goldMid;
            }
          }
        }
        // Soft turquoise mineral shimmer from Termas right bank
        if (x > 190 && !rowBreak && Math.sin(t * 2.6 + y * 1.7 - x * 0.35) > 0.55) {
          buf[dRow + x] = PAL.turqBright;
        }
      }
    }
  }

  function renderMode7Ground(buf, t) {
    const { groundTex, groundPuddle } = assets;
    // Camera gently glides forward & sways with subtle SNES Mode-7 yaw
    const camX = Math.sin(t * 0.34) * 26;
    const camZ = t * 22;
    const angle = Math.sin(t * 0.21) * 0.125;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const camHeight = 14.5;
    const focalLen = 96;

    for (let y = HORIZON_Y; y < H; y++) {
      const fy = y - HORIZON_Y;
      const row = fy + 3.2;
      const dist = (camHeight * focalLen) / row;
      const scale = dist / focalLen;

      // Per-scanline inverse-perspective increments:
      // px = camX + (sx * cosA - dist * sinA)
      // pz = camZ + (sx * sinA + dist * cosA)
      const dxPx = scale * cosA;
      const dxPz = scale * sinA;
      let px = camX + (-160 * dxPx - dist * sinA);
      let pz = camZ + (-160 * dxPz + dist * cosA);

      const fog = Math.pow(1 - fy / GROUND_H, 2.05);
      const bottomVignette = fy > GROUND_H - 22 ? ((fy - (GROUND_H - 22)) / 22) * 0.24 : 0;
      const dstRow = y * W;
      const reflectSrcY = clamp(HORIZON_Y - 1 - Math.floor(fy * 0.72), 18, HORIZON_Y - 1);
      const ripple = Math.round(Math.sin(t * 4.5 + y * 0.55) * 1.4);

      for (let x = 0; x < W; x++) {
        const tx = Math.floor(px) & TEX_MASK;
        const tz = Math.floor(pz) & TEX_MASK;
        const tIdx = (tz << 6) | tx;
        const texCol = groundTex[tIdx];
        const puddleAmt = groundPuddle[tIdx];

        let r, g, b;
        if (IS_LITTLE_ENDIAN) {
          r = texCol & 255;
          g = (texCol >> 8) & 255;
          b = (texCol >> 16) & 255;
        } else {
          r = (texCol >>> 24) & 255;
          g = (texCol >> 16) & 255;
          b = (texCol >> 8) & 255;
        }

        // Mirror live skyline, streetlamps & turquoise Termas glow inside wet rain puddles
        if (puddleAmt > 0) {
          const rx = clamp(x + ripple + Math.round(Math.sin(pz * 0.18 + t * 2.2) * 0.8), 0, W - 1);
          const refCol = buf[reflectSrcY * W + rx];
          let rr, rg, rb;
          if (IS_LITTLE_ENDIAN) {
            rr = refCol & 255;
            rg = (refCol >> 8) & 255;
            rb = (refCol >> 16) & 255;
          } else {
            rr = (refCol >>> 24) & 255;
            rg = (refCol >> 16) & 255;
            rb = (refCol >> 8) & 255;
          }
          const mix = (puddleAmt / 255) * (0.68 - fog * 0.26);
          r = r * (1 - mix) + rr * mix;
          g = g * (1 - mix) + rg * mix;
          b = b * (1 - mix) + rb * mix;
        }

        // Gentle warm gold / turquoise ground bounce from the plaza edge & Termas spa
        const warmPool = Math.exp(-Math.pow((x - 165) / 96, 2)) * Math.pow(1 - fy / GROUND_H, 1.35);
        const lampLeft = Math.exp(-Math.pow((x - 68) / 54, 2)) * Math.pow(1 - fy / GROUND_H, 1.5);
        const turqPool = Math.exp(-Math.pow((x - 246) / 54, 2)) * Math.pow(1 - fy / GROUND_H, 1.25);
        r += warmPool * 34 + lampLeft * 20 + turqPool * 6;
        g += warmPool * 22 + lampLeft * 13 + turqPool * 28;
        b += warmPool * 8 + lampLeft * 4 + turqPool * 30;

        // Horizon mist color (indigo-plum left -> warm bridge -> teal Termas right)
        const fR = 26 + warmPool * 42 + lampLeft * 22 + turqPool * 2;
        const fG = 28 + warmPool * 24 + lampLeft * 12 + turqPool * 34;
        const fB = 48 + warmPool * 12 + lampLeft * 4 + turqPool * 32;

        // Slight Bayer 4x4 HDMA dither band right along the horizon fog fade
        const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
        const ditherFog = fy < 14 ? clamp(fog + (bayer - 0.5) * 0.14, 0, 1) : fog;

        r = r * (1 - ditherFog) + fR * ditherFog;
        g = g * (1 - ditherFog) + fG * ditherFog;
        b = b * (1 - ditherFog) + fB * ditherFog;

        if (bottomVignette > 0) {
          const v = 1 - bottomVignette;
          r *= v; g *= v; b *= v;
        }

        buf[dstRow + x] = packRGBA(r, g, b, 255);
        px += dxPx;
        pz += dxPz;
      }
    }
  }

  function drawMode7Logo(buf, t) {
    const { logo } = assets;
    const lw = logo.w;
    const lh = logo.h;
    const halfW = lw * 0.5;
    const halfH = lh * 0.5;

    // Boot Mode-7 zoom/tilt fly-in -> gentle idle SNES perspective sway
    const introDur = 1.5;
    let scale = 1.0;
    let tilt = 0;
    let roll = 0;
    let centerY = 23;
    let shimmerAmp = 0;
    let flash = 0;

    if (t < introDur) {
      const p = clamp(t / introDur, 0, 1);
      const eScale = easeOutBack(p);
      const eTilt = easeOutCubic(p);
      scale = 0.16 + eScale * 0.84;
      tilt = (1 - eTilt) * 0.92;
      roll = (1 - eTilt) * -0.28;
      centerY = 6 + eTilt * 17;
      shimmerAmp = (1 - eTilt) * 4.5;
    } else {
      const idleT = t - introDur;
      tilt = Math.sin(idleT * 0.68) * 0.055;
      roll = Math.sin(idleT * 0.45) * 0.012;
      scale = 1.0;
      centerY = 23 + Math.sin(idleT * 1.15) * 1.1;
      // Subtle traveling SNES HDMA shimmer wave every ~4s
      const shimmerPulse = Math.max(0, Math.sin(idleT * 0.85) - 0.55) / 0.45;
      shimmerAmp = shimmerPulse * 0.58;
      // Brief celebratory flash right as title locks in
      if (idleT < 0.35) {
        flash = (1 - idleT / 0.35) * 0.72;
      }
    }

    const centerX = 160;
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const gleamPhase = ((t * 0.55) % 3.6) - 0.9; // sweeps across logo every ~3.6s
    const gleamPos = gleamPhase * (lw + lh);

    // Compute projected screen bounding box conservatively
    const drawHalfH = Math.ceil(halfH * scale * 1.38) + 8;
    const y0 = Math.max(0, Math.floor(centerY - drawHalfH));
    const y1 = Math.min(H - 1, Math.ceil(centerY + drawHalfH));

    for (let sy = y0; sy <= y1; sy++) {
      const dyScreen = (sy - centerY) / scale;
      // Inverse Mode-7 trapezoid perspective scale per scanline
      const vNorm = clamp(dyScreen / halfH, -1.6, 1.6);
      const persp = 1 / Math.max(0.28, 1 + tilt * vNorm * 0.68);
      const shimmerShift = shimmerAmp * Math.sin(sy * 0.44 - t * 4.2);

      // Estimate horizontal span for this scanline
      const maxSpan = Math.ceil((halfW + 10) * scale / persp) + 6;
      const x0 = Math.max(0, Math.floor(centerX - maxSpan));
      const x1 = Math.min(W - 1, Math.ceil(centerX + maxSpan));
      const dstRow = sy * W;

      for (let sx = x0; sx <= x1; sx++) {
        const dxScreen = ((sx - centerX) - shimmerShift) / scale;
        const pxPersp = dxScreen * persp;
        const pyPersp = dyScreen * (1 + tilt * vNorm * 0.14);

        // Apply slight roll rotation around logo center
        const lx = Math.floor(pxPersp * cosR - pyPersp * sinR + halfW);
        const ly = Math.floor(pxPersp * sinR + pyPersp * cosR + halfH);
        if (lx < 0 || lx >= lw || ly < 0 || ly >= lh) continue;

        const lIdx = ly * lw + lx;
        const col = logo.buf[lIdx];
        if (col === 0) continue;

        const tag = logo.tag[lIdx];
        // Diagonal specular gold sheen sweep & settle flash
        if (tag === 3 && (flash > 0.01 || gleamPhase < 1.25)) {
          const diag = lx + ly * 1.4;
          const distG = Math.abs(diag - gleamPos);
          const gleam = distG < 14 ? (1 - distG / 14) * 0.85 : 0;
          const boost = Math.min(1, gleam + flash);
          if (boost > 0.05) {
            let r, g, b;
            if (IS_LITTLE_ENDIAN) {
              r = col & 255; g = (col >> 8) & 255; b = (col >> 16) & 255;
            } else {
              r = (col >>> 24) & 255; g = (col >> 16) & 255; b = (col >> 8) & 255;
            }
            buf[dstRow + sx] = packRGBA(
              r + (255 - r) * boost,
              g + (250 - g) * boost,
              b + (214 - b) * boost,
              255
            );
            continue;
          }
        }
        buf[dstRow + sx] = col;
      }
    }

    // Crisp 1:1 subtitle plaque ("CUNTIS · PONTEVEDRA · 16-BIT RPG") — glides up smoothly on boot
    // and stays locked to exact integer pixels once settled so every glyph stays razor sharp!
    const subEase = t < introDur ? easeOutCubic(clamp(t / introDur, 0, 1)) : 1;
    const subStartX = Math.floor((W - logo.subW) * 0.5);
    const subTargetY = 43 + (t >= introDur ? Math.round(Math.sin((t - introDur) * 1.15) * 0.8) : 0);
    const subStartY = Math.round(subTargetY + (1 - subEase) * 14);
    if (subEase > 0.25) {
      const subAlpha = clamp((subEase - 0.25) / 0.55, 0, 1);
      for (let py = 0; py < logo.subH; py++) {
        const dy = subStartY + py;
        if (dy < 0 || dy >= H) continue;
        const dstRow = dy * W;
        const srcRow = py * logo.subW;
        for (let px = 0; px < logo.subW; px++) {
          const col = logo.subBuf[srcRow + px];
          if (col === 0) continue;
          if (subAlpha >= 0.99) {
            buf[dstRow + subStartX + px] = col;
          } else {
            let sr, sg, sb;
            if (IS_LITTLE_ENDIAN) {
              sr = col & 255; sg = (col >> 8) & 255; sb = (col >> 16) & 255;
            } else {
              sr = (col >>> 24) & 255; sg = (col >> 16) & 255; sb = (col >> 8) & 255;
            }
            blendPx(buf, W, H, subStartX + px, dy, sr, sg, sb, subAlpha);
          }
        }
      }
    }

    // Crisp SNES diamond sparkles glinting on letter peaks after settle
    if (t >= introDur) {
      const glintPts = [
        { ox: -54, oy: -4, period: 3.1, offset: 0.4 },
        { ox: 18, oy: -12, period: 3.7, offset: 1.9 },
        { ox: 76, oy: 2, period: 4.3, offset: 2.8 },
      ];
      for (const gp of glintPts) {
        const local = ((t + gp.offset) % gp.period) / gp.period;
        if (local > 0.14) continue;
        const size = local < 0.07 ? Math.ceil((local / 0.07) * 3) : Math.ceil(((0.14 - local) / 0.07) * 3);
        const gx = Math.round(centerX + gp.ox * scale);
        const gy = Math.round(centerY + gp.oy * scale);
        putPx(buf, W, H, gx, gy, PAL.whiteHot);
        for (let k = 1; k <= size; k++) {
          const c = k === size ? PAL.goldBright : PAL.goldHot;
          putPx(buf, W, H, gx - k, gy, c);
          putPx(buf, W, H, gx + k, gy, c);
          putPx(buf, W, H, gx, gy - k, c);
          putPx(buf, W, H, gx, gy + k, c);
        }
      }
    }
  }

  function applyMosaicTransition(buf, progress) {
    // Stage 1 (0..0.14): golden confirm flash glint
    if (progress < 0.16) {
      const f = Math.sin((progress / 0.16) * Math.PI) * 0.42;
      for (let i = 0; i < buf.length; i++) {
        const c = buf[i];
        let r, g, b;
        if (IS_LITTLE_ENDIAN) {
          r = c & 255; g = (c >> 8) & 255; b = (c >> 16) & 255;
        } else {
          r = (c >>> 24) & 255; g = (c >> 16) & 255; b = (c >> 8) & 255;
        }
        buf[i] = packRGBA(r + (255 - r) * f, g + (236 - g) * f, b + (168 - b) * f, 255);
      }
    }

    // Stage 2 (0.10..1.0): authentic SNES hardware pixel-mosaic + Bayer fade to #0d121a
    const m = clamp((progress - 0.08) / 0.92, 0, 1);
    const blockSteps = [1, 2, 3, 4, 6, 8, 10, 14, 18, 24];
    const block = blockSteps[Math.min(blockSteps.length - 1, Math.floor(m * blockSteps.length))];
    const fade = Math.pow(m, 1.35);

    if (block > 1) {
      for (let by = 0; by < H; by += block) {
        const sy = Math.min(H - 1, by + (block >> 1));
        for (let bx = 0; bx < W; bx += block) {
          const sx = Math.min(W - 1, bx + (block >> 1));
          const sample = buf[sy * W + sx];
          const yEnd = Math.min(H, by + block);
          const xEnd = Math.min(W, bx + block);
          for (let y = by; y < yEnd; y++) {
            const row = y * W;
            for (let x = bx; x < xEnd; x++) {
              mosaicBuf[row + x] = sample;
            }
          }
        }
      }
      buf.set(mosaicBuf);
    }

    if (fade > 0.01) {
      const targetR = 13, targetG = 18, targetB = 26;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)];
          const f = clamp(fade + (bayer - 0.5) * 0.12, 0, 1);
          const c = buf[row + x];
          let r, g, b;
          if (IS_LITTLE_ENDIAN) {
            r = c & 255; g = (c >> 8) & 255; b = (c >> 16) & 255;
          } else {
            r = (c >>> 24) & 255; g = (c >> 16) & 255; b = (c >> 8) & 255;
          }
          buf[row + x] = packRGBA(
            r + (targetR - r) * f,
            g + (targetG - g) * f,
            b + (targetB - b) * f,
            255
          );
        }
      }
    }
  }

  function renderFrame(t, dt) {
    const a = initAssets();

    // 1. Copy pre-baked Bayer-dithered twilight sky
    frameBuf.set(a.skyLayer);

    // 2. Twinkling stars in upper twilight sky
    for (const s of a.stars) {
      const tw = Math.sin(t * s.speed + s.phase) * 0.5 + 0.5;
      if (tw < 0.18) continue;
      const core = s.warm ? PAL.starWarm : PAL.starCool;
      putPx(frameBuf, W, H, s.x, s.y, tw > 0.72 ? PAL.whiteHot : core);
      if (s.big && tw > 0.76) {
        const arm = s.warm ? PAL.goldBright : PAL.starCool;
        putPx(frameBuf, W, H, s.x - 1, s.y, arm);
        putPx(frameBuf, W, H, s.x + 1, s.y, arm);
        putPx(frameBuf, W, H, s.x, s.y - 1, arm);
        putPx(frameBuf, W, H, s.x, s.y + 1, arm);
      }
    }

    // 3. Crescent moon peeking in upper-right Atlantic sky
    drawMoon(frameBuf, 284, 23, 10);

    // 4. Multi-layer drifting pixel clouds
    drawClouds(frameBuf, a.clouds, t);

    // 5. Blit pre-baked Galician mountains, pines, eucalyptus & Cuntis skyline
    const skyLen = a.skyline.length;
    for (let i = 0; i < skyLen; i++) {
      const col = a.skyline[i];
      if (col !== 0) frameBuf[i] = col;
    }

    // 6. Animated skyline life: Galician flag, Río Gallo reflections, smoke & thermal steam
    drawFlagAndReflections(frameBuf, t);

    // Woodsmoke wisps rising from flanking cottage chimneys
    for (const sm of a.smoke) {
      const p = (t * 0.18 + sm.phase) % 1;
      const sx = sm.originX + Math.sin(t * 1.1 + sm.phase * 12) * 3.5 + p * 8;
      const sy = sm.originY - p * 20;
      const fade = Math.sin(p * Math.PI) * 0.36;
      drawSoftPuff(frameBuf, W, H, sx, sy, 2.2 + p * 2.8, 1.8 + p * 2.0, 128, 114, 148, fade, true);
    }

    // Radiant billowing turquoise thermal steam rising from Balneario / Termas de Cuntis
    for (const st of a.steam) {
      const p = (t * 0.2 + st.phase) % 1;
      const sx = st.originX + Math.sin(t * st.drift + st.phase * 14) * (2 + p * 4.5) + p * 12;
      const sy = st.originY - p * 22;
      const fade = Math.sin(p * Math.PI) * 0.42;
      const rr = st.turquoise ? 104 : 178;
      const gg = st.turquoise ? 222 : 242;
      const bb = st.turquoise ? 204 : 228;
      drawSoftPuff(frameBuf, W, H, sx, sy, st.rx * (0.65 + p * 0.72), st.ry * (0.65 + p * 0.58), rr, gg, bb, fade, true);
    }

    // Soft turquoise thermal glow around the Balneario glass pavilion
    const spaPulse = 0.22 + Math.sin(t * 2.1) * 0.04;
    addGlow(frameBuf, W, H, 244, 78, 28, 86, 224, 206, spaPulse);

    // Flickering warm streetlamp amber halos along skyline & Río Gallo bridge
    for (let i = 0; i < a.lamps.length; i++) {
      const lamp = a.lamps[i];
      const flick = 0.88 + Math.sin(t * 5.1 + i * 2.3) * 0.08 + Math.cos(t * 8.3 + i) * 0.04;
      if (lamp.thermal) {
        addGlow(frameBuf, W, H, lamp.x, lamp.y - lamp.h, 14, 110, 238, 214, 0.34 * flick);
      } else {
        addGlow(frameBuf, W, H, lamp.x, lamp.y - lamp.h, 12, 255, 198, 92, 0.38 * flick);
      }
    }

    // 7. Authentic SNES Mode-7 perspective scrolling wet cobblestone ground plane (y = 102..179)
    renderMode7Ground(frameBuf, t);

    // Expanding rain splash rings on the wet Mode-7 plaza
    for (const sp of a.splashes) {
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.x = 14 + Math.random() * (W - 28);
        sp.y = HORIZON_Y + 8 + Math.random() * (GROUND_H - 14);
      }
      const u = sp.age / sp.life;
      const rad = 1 + u * 3.8;
      const aCol = (1 - u) * 0.55;
      const ix = sp.x | 0;
      const iy = sp.y | 0;
      const rx = Math.round(rad);
      blendPx(frameBuf, W, H, ix - rx, iy, 178, 226, 232, aCol);
      blendPx(frameBuf, W, H, ix + rx, iy, 178, 226, 232, aCol);
      if (rx >= 2) {
        blendPx(frameBuf, W, H, ix - rx + 1, iy - 1, 142, 194, 214, aCol * 0.55);
        blendPx(frameBuf, W, H, ix + rx - 1, iy + 1, 142, 194, 214, aCol * 0.55);
      }
    }

    // 8. Angled Atlantic pixel raindrops ("orballo")
    for (const drop of a.rain) {
      drop.y += drop.speed * dt;
      drop.x -= drop.speed * 0.25 * dt;
      if (drop.y > H + 4) {
        drop.y = -drop.len - 2;
        drop.x = Math.random() * (W + 46);
      }
      const x0 = drop.x | 0;
      const y0 = drop.y | 0;
      for (let k = 0; k < drop.len; k++) {
        blendPx(frameBuf, W, H, x0 - (k >> 1), y0 - k, 152, 196, 228, drop.alpha * (1 - k * 0.16));
      }
    }

    // 9. Floating golden fireflies & turquoise will-o'-the-wisps (lucecús)
    for (const f of a.fireflies) {
      const fx = Math.round(f.baseX + Math.sin(t * f.freqX + f.phase) * f.ampX);
      const fy = Math.round(f.baseY + Math.cos(t * f.freqY + f.phase * 1.3) * f.ampY);
      const pulse = Math.sin(t * 3.4 + f.phase) * 0.5 + 0.5;
      if (pulse < 0.14) continue;
      if (f.thermal) {
        addGlow(frameBuf, W, H, fx, fy, 5, 110, 240, 216, 0.26 * pulse);
        putPx(frameBuf, W, H, fx, fy, pulse > 0.7 ? PAL.turqFoam : PAL.turqBright);
      } else {
        addGlow(frameBuf, W, H, fx, fy, 5, 255, 212, 92, 0.28 * pulse);
        putPx(frameBuf, W, H, fx, fy, pulse > 0.7 ? PAL.whiteHot : PAL.goldHot);
      }
    }

    // 10. Mode-7 perspective title emblem ("O SEGREDO DAS TERMAS")
    drawMode7Logo(frameBuf, t);

    // 11. Smooth SNES pixel-mosaic & fade-out transition when starting
    if (transitioning) {
      const progress = clamp(transitionTime / TRANSITION_DUR, 0, 1);
      applyMosaicTransition(frameBuf, progress);
      if (progress > 0.65 && overlay) {
        overlay.classList.add('ts16-fading');
      }
    }

    ctx.putImageData(frameImageData, 0, 0);
  }

  function loop(ts) {
    if (!visible || disposed) {
      rafId = 0;
      return;
    }
    const rawDt = lastTs > 0 ? (ts - lastTs) * 0.001 : 0.016;
    lastTs = ts;
    const dt = clamp(rawDt, 0.001, 0.05);
    elapsed += dt;

    if (transitioning) {
      transitionTime += dt;
      if (transitionTime >= TRANSITION_DUR) {
        renderFrame(elapsed, dt);
        hideImmediate();
        return;
      }
    }

    renderFrame(elapsed, dt);
    rafId = requestAnimationFrame(loop);
  }

  function hideImmediate() {
    visible = false;
    transitioning = false;
    transitionTime = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (overlay) {
      overlay.classList.add('ts16-hidden');
      overlay.classList.remove('ts16-fading');
      overlay.style.pointerEvents = '';
    }
    if (menuEl) {
      menuEl.classList.remove('ts16-menu-hide');
    }
  }

  function show() {
    if (disposed) return;
    ensureDom();
    if (!overlay) return;
    initAssets();
    visible = true;
    transitioning = false;
    transitionTime = 0;
    elapsed = 0;
    lastTs = 0;
    overlay.classList.remove('ts16-hidden', 'ts16-fading');
    overlay.style.pointerEvents = '';
    if (menuEl) menuEl.classList.remove('ts16-menu-hide');
    updateAudioButton();
    renderFrame(0, 0.016);
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function hide() {
    if (inStartCallback && transitioning) return;
    hideImmediate();
  }

  function isVisible() {
    return visible;
  }

  function setMuted(value) {
    muted = Boolean(value);
    updateAudioButton();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    hideImmediate();
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
    }
    if (overlay && overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    overlay = null;
    canvas = null;
    ctx = null;
    frameImageData = null;
    frameBuf = null;
    mosaicBuf = null;
    menuEl = null;
    startBtn = null;
    audioBtn = null;
    audioNoteEl = null;
    audioLabelEl = null;
    assets = null;
  }

  return {
    show,
    hide,
    isVisible,
    setMuted,
    dispose,
  };
}
