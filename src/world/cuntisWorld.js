import * as THREE from 'three';
import {
  createSharpEnvironmentMap,
  createGroundTextureLibrary,
  createReflectionUniforms,
  updateNearestReflectionLights,
  attachCrispWetReflectionShader,
  attachTerrainMicroDetailShader,
  createWaterMaterials,
  buildRiverEnhancements,
  createFootstepRippleSystem,
} from './groundAndWater.js';

const BOUNDS_LIMIT = 465;
const CHUNK_SIZE = 100;
const COLLISION_CELL = 16;
const ROAD_CELL = 24;
const FLOOR_HEIGHT = 3.1;
const RAIN_COUNT = 2600;
const MAX_TREES = 340;
const NATIVE_TEX_SIZE = 128;

const WALL_KEYS = [
  'granite',
  'graniteMasonry',
  'graniteOchre',
  'stucco',
  'stuccoWhite',
  'stuccoTerracotta',
  'stuccoSlate',
];

const ROOF_KEYS = [
  'roofTile',
  'roofTileBright',
  'roofTileAged',
  'roofTileMossy',
  'roofSlate',
  'roofZinc',
];

const ALL_CHUNK_KEYS = [...WALL_KEYS, ...ROOF_KEYS];

const OPENING_CAPS = {
  galeriaWhite: 900,
  galeriaGreen: 700,
  balconyIron: 800,
  windowShutter: 1600,
  door: 650,
  shopfront: 420,
};

const ROAD_STYLES = {
  trunk: { width: 7.4, surface: 'wetAsphalt', yOff: 0.095 },
  tertiary: { width: 6.0, surface: 'wetAsphalt', yOff: 0.095 },
  residential: { width: 4.5, surface: 'wetVillageAsphalt', yOff: 0.085 },
  unclassified: { width: 4.2, surface: 'wetVillageAsphalt', yOff: 0.085 },
  living_street: { width: 4.1, surface: 'graniteFlagstone', yOff: 0.115 },
  pedestrian: { width: 4.4, surface: 'graniteFlagstone', yOff: 0.12 },
  service: { width: 3.1, surface: 'wetVillageAsphalt', yOff: 0.08 },
  track: { width: 2.8, surface: 'earthPath', yOff: 0.075 },
  footway: { width: 2.3, surface: 'wetCobble', yOff: 0.105 },
  path: { width: 2.1, surface: 'earthPath', yOff: 0.09 },
  cycleway: { width: 2.4, surface: 'wetCobble', yOff: 0.105 },
};

// Deterministic PRNG for rock-steady pixel textures and scatter
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function signedAreaXZ(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

function stripClosingAndDupes(pts) {
  if (!pts || pts.length < 3) return { ring: [], origSegIdx: [] };
  const last = pts.length - 1;
  const closed =
    Math.hypot(pts[0][0] - pts[last][0], pts[0][1] - pts[last][1]) < 0.02;
  const count = closed ? last : pts.length;
  const ring = [];
  const origSegIdx = [];
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    if (ring.length > 0) {
      const prev = ring[ring.length - 1];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 0.05) continue;
    }
    ring.push([p[0], p[1]]);
    origSegIdx.push(i);
  }
  if (
    ring.length > 2 &&
    Math.hypot(
      ring[0][0] - ring[ring.length - 1][0],
      ring[0][1] - ring[ring.length - 1][1]
    ) < 0.05
  ) {
    ring.pop();
    origSegIdx.pop();
  }
  return { ring, origSegIdx };
}

function isConvexRing(pts) {
  const n = pts.length;
  if (n < 3 || n > 10) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const c = pts[(i + 2) % n];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-4) {
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return false;
    }
  }
  return sign !== 0;
}

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const zi = ring[i][1];
    const xj = ring[j][0];
    const zj = ring[j][1];
    if (
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function distSqPointToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

// ---------- Geometry accumulator for fast chunk merging ----------

function createBucket() {
  return { pos: [], norm: [], uv: [], col: [] };
}

function pushTri(bucket, a, b, c, na, nb, nc, ua, ub, uc, ca, cb, cc) {
  bucket.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  bucket.norm.push(
    na[0], na[1], na[2],
    nb[0], nb[1], nb[2],
    nc[0], nc[1], nc[2]
  );
  bucket.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  bucket.col.push(
    ca[0], ca[1], ca[2],
    cb[0], cb[1], cb[2],
    cc[0], cc[1], cc[2]
  );
}

function pushQuadUp(bucket, a, b, c, d, ua, ub, uc, ud, color) {
  // Ensure upward +Y winding: (b - a) x (c - a) has positive Y
  const e1x = b[0] - a[0];
  const e1z = b[2] - a[2];
  const e2x = c[0] - a[0];
  const e2z = c[2] - a[2];
  const up = [0, 1, 0];
  if (e1z * e2x - e1x * e2z >= 0) {
    pushTri(bucket, a, b, c, up, up, up, ua, ub, uc, color, color, color);
    pushTri(bucket, a, c, d, up, up, up, ua, uc, ud, color, color, color);
  } else {
    pushTri(bucket, a, c, b, up, up, up, ua, uc, ub, color, color, color);
    pushTri(bucket, a, d, c, up, up, up, ua, ud, uc, color, color, color);
  }
}

function bucketToGeometry(bucket) {
  if (bucket.pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ---------- Native 128×128 pixel-art PBR texture synthesis ----------

function hash2i(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0);
}

function createSobelNormalCanvas(heightGrid, size, strength) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const dst = img.data;

  const h = (x, y) => {
    const px = ((x % size) + size) % size;
    const py = ((y % size) + size) % size;
    return heightGrid[py * size + px];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = h(x - 1, y - 1);
      const t = h(x, y - 1);
      const tr = h(x + 1, y - 1);
      const l = h(x - 1, y);
      const r = h(x + 1, y);
      const bl = h(x - 1, y + 1);
      const b = h(x, y + 1);
      const br = h(x + 1, y + 1);

      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      dst[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makePixelTexture(
  canvas,
  colorSpace,
  repeatX = 1,
  repeatY = 1,
  wrapMode = THREE.RepeatWrapping
) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = wrapMode;
  tex.wrapT = wrapMode;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildPBRSet(seed, paintFn, normalStrength = 2.8, repeatX = 1, repeatY = 1) {
  const size = NATIVE_TEX_SIZE;
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const ctxA = albedoC.getContext('2d');
  const ctxR = roughC.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  const heights = new Float32Array(size * size);
  const rng = mulberry32(seed);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const p = paintFn(x, y, size, rng);
      const o = i * 4;
      imgA.data[o] = clamp(Math.round(p.r), 0, 255);
      imgA.data[o + 1] = clamp(Math.round(p.g), 0, 255);
      imgA.data[o + 2] = clamp(Math.round(p.b), 0, 255);
      imgA.data[o + 3] = 255;

      const rv = clamp(Math.round(p.rough * 255), 0, 255);
      imgR.data[o] = rv;
      imgR.data[o + 1] = rv;
      imgR.data[o + 2] = rv;
      imgR.data[o + 3] = 255;

      heights[i] = p.h;
    }
  }

  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  const normalC = createSobelNormalCanvas(heights, size, normalStrength);

  return {
    map: makePixelTexture(albedoC, THREE.SRGBColorSpace, repeatX, repeatY),
    normalMap: makePixelTexture(normalC, THREE.NoColorSpace, repeatX, repeatY),
    roughnessMap: makePixelTexture(roughC, THREE.NoColorSpace, repeatX, repeatY),
  };
}

function paintBarrelTile(x, y, rng, palette) {
  const col = x % 8;
  const row = Math.floor(y / 16);
  const ly = y % 16;
  const arc = Math.sin(((col + 0.5) / 8) * Math.PI);
  const seamX = col === 0;
  const overlapShadow = ly === 0 || (ly === 1 && col !== 4);
  const lipBevel = ly >= 14;
  const tileHash = hash2i(Math.floor(x / 8), row, palette.seed);
  const tint = ((tileHash & 15) / 15 - 0.5) * palette.tintSpan;
  const grain = (rng() - 0.5) * palette.noise;
  const soot = palette.soot
    ? (Math.sin(x * 0.28 + row * 0.9) * 0.5 + 0.5) * palette.soot
    : 0;

  // Optional lichen or Atlantic moss clusters
  if (palette.mossStrength > 0) {
    const cluster =
      Math.sin(x * 0.16 + y * 0.11) * Math.cos(x * 0.12 - y * 0.17) +
      (col <= 1 || col === 7 || ly >= 12 || ly <= 2 ? 0.42 : -0.22) +
      (rng() - 0.5) * 0.24;
    if (cluster > palette.mossThreshold) {
      const mBright = ly >= 13 ? 14 : col <= 1 ? -10 : 0;
      return {
        r: 52 + mBright + (rng() - 0.5) * 18,
        g: 94 + mBright + (rng() - 0.5) * 26,
        b: 40 + mBright * 0.5 + (rng() - 0.5) * 14,
        rough: 0.88,
        h: seamX ? 0.42 : 0.64 + rng() * 0.2,
      };
    }
  } else if (palette.lichenChance > 0 && rng() < palette.lichenChance && arc > 0.45) {
    return {
      r: 146 + (rng() - 0.5) * 16,
      g: 140 + (rng() - 0.5) * 14,
      b: 98 + (rng() - 0.5) * 14,
      rough: 0.84,
      h: 0.72 + arc * 0.24,
    };
  }

  if (seamX || overlapShadow) {
    return {
      r: palette.seam[0] + grain * 0.35,
      g: palette.seam[1] + grain * 0.35,
      b: palette.seam[2] + grain * 0.3,
      rough: palette.seamRough,
      h: seamX ? 0.08 : 0.14,
    };
  }

  const crestBoost = col === 3 || col === 4 ? palette.crest : 0;
  const lipLift = lipBevel ? 10 : ly === 2 ? -10 : 0;
  return {
    r: palette.base[0] + arc * palette.arc[0] + crestBoost + lipLift + tint - soot + grain,
    g: palette.base[1] + arc * palette.arc[1] + crestBoost * 0.65 + lipLift * 0.7 + tint * 0.6 - soot * 0.75 + grain * 0.7,
    b: palette.base[2] + arc * palette.arc[2] + crestBoost * 0.45 + lipLift * 0.5 + tint * 0.45 - soot * 0.6 + grain * 0.6,
    rough: palette.roughBase + (1 - arc) * 0.24 - (lipBevel ? 0.08 : 0),
    h: 0.24 + arc * 0.68 - ly * 0.018 + (lipBevel ? 0.08 : 0),
  };
}

function paintStuccoWall(x, y, size, rng, cfg) {
  const streak =
    Math.sin(x * 0.18 + cfg.phase) * cfg.streakAmp +
    Math.sin(x * 0.51 + cfg.phase * 1.7) * (cfg.streakAmp * 0.55) +
    Math.cos(x * 0.93) * 1.8;
  const drip =
    y < 24
      ? 1.0 - (24 - y) / 24 * cfg.topDarken
      : y > 96
        ? 1.0 - ((y - 96) / 32) * cfg.botDarken
        : 1.0;
  const trowel = Math.sin((x + y * 0.65) * 0.23) * 3.0;
  const n = (rng() - 0.5) * cfg.noise;
  const speckRoll = rng();
  const isPit = speckRoll < 0.025;
  const isGrit = !isPit && speckRoll < 0.06;

  // Lower damp moss / salt efflorescence
  if (cfg.mossBase && y > 104) {
    const mProb = ((y - 104) / 24) * 0.34;
    if (rng() < mProb) {
      return {
        r: 72 + n * 0.5,
        g: 92 + n * 0.7,
        b: 64 + n * 0.5,
        rough: 0.91,
        h: 0.54 + n * 0.008,
      };
    }
  }
  if (cfg.flakeExpose && y > 86 && rng() < 0.028) {
    return { r: 122 + n * 0.5, g: 120 + n * 0.5, b: 114 + n * 0.5, rough: 0.9, h: 0.34 };
  }

  const delta = streak + trowel + n + (isPit ? -20 : isGrit ? 10 : 0);
  return {
    r: (cfg.rgb[0] + delta) * drip,
    g: (cfg.rgb[1] + delta * 0.96) * drip,
    b: (cfg.rgb[2] + delta * 0.9) * drip,
    rough: clamp(cfg.rough + (isPit ? 0.12 : (rng() - 0.5) * 0.08), 0.55, 0.98),
    h: 0.62 + trowel * 0.02 + n * 0.006 + (isPit ? -0.22 : isGrit ? 0.08 : 0),
  };
}

function createProceduralTextureLibrary() {
  // 1. Sillería gris galega (crisp chiselled granite ashlar + quartz speckles)
  const granite = buildPBRSet(101, (x, y, s, rng) => {
    const rowH = 16;
    const row = Math.floor(y / rowH);
    const offset = (row % 2) * 16;
    const blockW = 32;
    const col = Math.floor((x + offset) / blockW);
    const lx = (x + offset) % blockW;
    const ly = y % rowH;
    const mortar = lx === 0 || ly === 0;
    const bHash = hash2i(col, row, 101);
    const bTone = ((bHash & 31) / 31 - 0.5) * 32;
    const n = (rng() - 0.5) * 16;

    if (mortar) {
      return { r: 58 + n * 0.35, g: 61 + n * 0.35, b: 58 + n * 0.3, rough: 0.94, h: 0.10 };
    }
    if (y > 96 && ly <= 2 && rng() < 0.25) {
      return { r: 66 + n * 0.4, g: 92 + n * 0.6, b: 54 + n * 0.4, rough: 0.90, h: 0.48 };
    }
    const bevel = ly === 1 || lx === 1 ? 14 : ly === rowH - 1 || lx === blockW - 1 ? -16 : 0;
    const chisel = ((x + y) % 5 === 0 ? 3 : 0) * ((bHash & 1) ? 1 : -1);
    const mineral = rng();
    const quartz = mineral < 0.055 ? 28 : mineral > 0.95 ? -26 : 0;
    const base = 122 + bTone + bevel + chisel + quartz + n;
    return {
      r: base + 3,
      g: base + 1,
      b: base - 4,
      rough: clamp(0.76 - (quartz > 0 ? 0.18 : 0) + (rng() - 0.5) * 0.1, 0.45, 0.95),
      h: 0.78 + bevel * 0.01 + chisel * 0.01 + n * 0.004,
    };
  }, 3.4);

  // 2. Mampostería rústica (irregular stone rubble + deep mortar + Atlantic moss)
  const graniteMasonry = buildPBRSet(112, (x, y, s, rng) => {
    const warpX = Math.round(Math.sin(y * 0.21 + x * 0.049) * 2.2);
    const warpY = Math.round(Math.cos(x * 0.19 + y * 0.049) * 1.9);
    const px = ((x + warpX) % s + s) % s;
    const py = ((y + warpY) % s + s) % s;
    const row = Math.floor(py / 16);
    const rowShift = (hash2i(row, 3, 112) & 15) * 2;
    const widePattern = (row + Math.floor((px + rowShift) / 32)) & 1;
    const bw = widePattern ? 24 : 32;
    const bx = (px + rowShift) % bw;
    const by = py % 16;
    const edgeDist = Math.min(bx, bw - 1 - bx, by, 15 - by);
    const bHash = hash2i(Math.floor((px + rowShift) / bw), row, 112);
    const n = (rng() - 0.5) * 18;

    const isMortar = edgeDist === 0 || (edgeDist === 1 && (hash2i(x, y, 7) & 3) === 0);
    if (isMortar) {
      const moss =
        Math.sin(x * 0.14 + y * 0.19) * Math.cos(x * 0.09 - y * 0.13) > 0.15 ||
        (y > 88 && rng() < 0.35);
      if (moss) {
        return { r: 56 + n * 0.4, g: 88 + n * 0.6, b: 44 + n * 0.35, rough: 0.92, h: 0.28 };
      }
      return { r: 50 + n * 0.35, g: 52 + n * 0.35, b: 48 + n * 0.3, rough: 0.96, h: 0.08 };
    }
    const mossRim = edgeDist <= 2 && y > 64 && rng() < 0.16;
    if (mossRim) {
      return { r: 62 + n * 0.4, g: 94 + n * 0.5, b: 48 + n * 0.35, rough: 0.90, h: 0.52 };
    }
    const warmPick = (bHash >> 4) & 3;
    const tone = ((bHash & 31) / 31 - 0.5) * 34;
    const dome = Math.min(1, edgeDist / 5) * 18;
    const base = 108 + tone + dome + n;
    const rShift = warmPick === 0 ? 12 : warmPick === 1 ? -6 : 4;
    const bShift = warmPick === 0 ? -10 : warmPick === 1 ? 8 : -2;
    return {
      r: base + rShift,
      g: base + 1,
      b: base + bShift,
      rough: clamp(0.84 + (rng() - 0.5) * 0.12, 0.55, 0.98),
      h: 0.36 + dome * 0.032 + n * 0.005,
    };
  }, 4.0);

  // 3. Perpiaño dourado (warm golden-ochre ashlar stone)
  const graniteOchre = buildPBRSet(123, (x, y, s, rng) => {
    const rowH = 16;
    const row = Math.floor(y / rowH);
    const offset = (row % 2) * 16;
    const blockW = 32;
    const col = Math.floor((x + offset) / blockW);
    const lx = (x + offset) % blockW;
    const ly = y % rowH;
    const mortar = lx === 0 || ly === 0;
    const bHash = hash2i(col, row, 123);
    const tone = ((bHash & 31) / 31 - 0.5) * 30;
    const n = (rng() - 0.5) * 14;

    if (mortar) {
      return { r: 78 + n * 0.3, g: 68 + n * 0.3, b: 50 + n * 0.25, rough: 0.94, h: 0.12 };
    }
    const bevel = ly === 1 || lx === 1 ? 15 : ly === rowH - 1 || lx === blockW - 1 ? -14 : 0;
    const m = rng();
    const fleck = m < 0.05 ? 20 : m > 0.96 ? -22 : 0;
    return {
      r: 170 + tone + bevel + fleck + n,
      g: 146 + tone * 0.88 + bevel * 0.9 + fleck * 0.8 + n * 0.9,
      b: 102 + tone * 0.72 + bevel * 0.7 + fleck * 0.5 + n * 0.7,
      rough: clamp(0.79 + (rng() - 0.5) * 0.1, 0.52, 0.95),
      h: 0.76 + bevel * 0.011 + n * 0.004,
    };
  }, 3.5);

  // 4. Revoco crema
  const stucco = buildPBRSet(202, (x, y, s, rng) =>
    paintStuccoWall(x, y, s, rng, {
      rgb: [194, 184, 162],
      phase: 0.4,
      streakAmp: 6.5,
      topDarken: 0.14,
      botDarken: 0.16,
      noise: 13,
      rough: 0.85,
      mossBase: false,
      flakeExpose: false,
    }), 1.5);

  // 5. Encalado branco (crisp Atlantic whitewash + mossy damp base)
  const stuccoWhite = buildPBRSet(213, (x, y, s, rng) =>
    paintStuccoWall(x, y, s, rng, {
      rgb: [222, 224, 218],
      phase: 1.9,
      streakAmp: 5.5,
      topDarken: 0.12,
      botDarken: 0.22,
      noise: 11,
      rough: 0.83,
      mossBase: true,
      flakeExpose: true,
    }), 1.4);

  // 6. Revoco terracota termal
  const stuccoTerracotta = buildPBRSet(224, (x, y, s, rng) =>
    paintStuccoWall(x, y, s, rng, {
      rgb: [182, 118, 92],
      phase: 3.1,
      streakAmp: 7.0,
      topDarken: 0.16,
      botDarken: 0.20,
      noise: 14,
      rough: 0.86,
      mossBase: false,
      flakeExpose: false,
    }), 1.6);

  // 7. Revoco azul-gris galego
  const stuccoSlate = buildPBRSet(235, (x, y, s, rng) =>
    paintStuccoWall(x, y, s, rng, {
      rgb: [116, 134, 152],
      phase: 4.5,
      streakAmp: 6.0,
      topDarken: 0.15,
      botDarken: 0.19,
      noise: 12,
      rough: 0.84,
      mossBase: false,
      flakeExpose: false,
    }), 1.55);

  // 6 Crisp 128×128 Roof Materials
  const roofTile = buildPBRSet(303, (x, y, s, rng) =>
    paintBarrelTile(x, y, rng, {
      seed: 303,
      base: [132, 64, 46],
      arc: [30, 18, 9],
      crest: 10,
      tintSpan: 24,
      noise: 11,
      seam: [54, 32, 26],
      seamRough: 0.76,
      roughBase: 0.42,
      soot: 0,
      mossStrength: 0,
      mossThreshold: 9,
      lichenChance: 0.015,
    }), 3.8);

  const roofTileBright = buildPBRSet(304, (x, y, s, rng) =>
    paintBarrelTile(x, y, rng, {
      seed: 304,
      base: [172, 82, 48],
      arc: [36, 24, 12],
      crest: 12,
      tintSpan: 22,
      noise: 10,
      seam: [76, 38, 26],
      seamRough: 0.68,
      roughBase: 0.34,
      soot: 0,
      mossStrength: 0,
      mossThreshold: 9,
      lichenChance: 0.004,
    }), 3.9);

  const roofTileAged = buildPBRSet(305, (x, y, s, rng) =>
    paintBarrelTile(x, y, rng, {
      seed: 305,
      base: [84, 52, 44],
      arc: [20, 14, 10],
      crest: 8,
      tintSpan: 26,
      noise: 14,
      seam: [30, 20, 18],
      seamRough: 0.84,
      roughBase: 0.50,
      soot: 14,
      mossStrength: 0,
      mossThreshold: 9,
      lichenChance: 0.032,
    }), 4.0);

  const roofTileMossy = buildPBRSet(306, (x, y, s, rng) =>
    paintBarrelTile(x, y, rng, {
      seed: 306,
      base: [108, 62, 44],
      arc: [24, 14, 9],
      crest: 8,
      tintSpan: 22,
      noise: 12,
      seam: [40, 34, 24],
      seamRough: 0.82,
      roughBase: 0.45,
      soot: 6,
      mossStrength: 1,
      mossThreshold: 0.34,
      lichenChance: 0,
    }), 4.2);

  const roofSlate = buildPBRSet(404, (x, y, s, rng) => {
    const row = Math.floor(y / 16);
    const shift = (row % 2) * 8;
    const lx = (x + shift) % 16;
    const ly = y % 16;
    const seam = lx === 0 || ly === 0;
    const sHash = hash2i(Math.floor((x + shift) / 16), row, 404);
    const shade = ((sHash & 15) / 15 - 0.5) * 20;
    const n = (rng() - 0.5) * 9;
    if (seam) return { r: 22, g: 28, b: 38, rough: 0.58, h: 0.14 };
    const lip = ly === 15 ? 12 : ly === 1 ? -10 : 0;
    const cleavage = ((x + (sHash & 3)) % 9 === 0) ? -4 : 0;
    return {
      r: 58 + shade + lip + cleavage + n,
      g: 68 + shade + lip + cleavage + n,
      b: 84 + shade + lip + cleavage + n,
      rough: clamp(0.32 + (rng() - 0.5) * 0.1 - (ly === 15 ? 0.08 : 0), 0.18, 0.65),
      h: 0.56 + ly * 0.028 + cleavage * 0.015,
    };
  }, 3.1);

  const roofZinc = buildPBRSet(505, (x, y, s, rng) => {
    const rx = x % 8;
    const rib = Math.sin((rx / 8) * Math.PI * 2);
    const standingSeam = rx === 0 || rx === 1;
    const lapY = y % 32 === 0;
    const rivet = (y % 32 === 2 || y % 32 === 30) && rx === 4;
    const ox = Math.sin(x * 0.11 + y * 0.08) * 6;
    const n = (rng() - 0.5) * 9;
    const v = 98 + rib * 16 + (standingSeam ? 18 : 0) + (lapY ? -24 : 0) + (rivet ? 26 : 0) + ox + n;
    return {
      r: v - 4,
      g: v + 1,
      b: v + 9,
      rough: clamp(0.36 + (lapY ? 0.25 : 0) + (standingSeam ? -0.1 : 0), 0.18, 0.72),
      h: 0.45 + rib * 0.34 + (standingSeam ? 0.3 : 0) - (lapY ? 0.25 : 0) + (rivet ? 0.2 : 0),
    };
  }, 2.9);

  return {
    granite,
    graniteMasonry,
    graniteOchre,
    stucco,
    stuccoWhite,
    stuccoTerracotta,
    stuccoSlate,
    roofTile,
    roofTileBright,
    roofTileAged,
    roofTileMossy,
    roofSlate,
    roofZinc,
  };
}

// ---------- Native 128×128 Architectural Opening Pixel Painter ----------

function createPixelPainter(size = NATIVE_TEX_SIZE) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const emitC = document.createElement('canvas');
  emitC.width = size;
  emitC.height = size;
  const ctxA = albedoC.getContext('2d');
  const ctxE = emitC.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgE = ctxE.createImageData(size, size);
  const aData = imgA.data;
  const eData = imgE.data;

  // Initialize emissive canvas to opaque black
  for (let i = 3; i < eData.length; i += 4) eData[i] = 255;

  const set = (x, y, rgb, alpha = 255, emitRgb = null) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= size || iy < 0 || iy >= size) return;
    const o = (iy * size + ix) * 4;
    aData[o] = clamp(Math.round(rgb[0]), 0, 255);
    aData[o + 1] = clamp(Math.round(rgb[1]), 0, 255);
    aData[o + 2] = clamp(Math.round(rgb[2]), 0, 255);
    aData[o + 3] = alpha;
    if (emitRgb) {
      eData[o] = clamp(Math.round(emitRgb[0]), 0, 255);
      eData[o + 1] = clamp(Math.round(emitRgb[1]), 0, 255);
      eData[o + 2] = clamp(Math.round(emitRgb[2]), 0, 255);
    } else if (alpha >= 128) {
      eData[o] = 0;
      eData[o + 1] = 0;
      eData[o + 2] = 0;
    }
  };

  const rect = (x, y, w, h, rgb, alpha = 255, emitRgb = null) => {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(size, Math.floor(x + w));
    const y1 = Math.min(size, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        set(px, py, rgb, alpha, emitRgb);
      }
    }
  };

  const stoneRect = (x, y, w, h, baseRgb, rng, jitter = 16) => {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(size, Math.floor(x + w));
    const y1 = Math.min(size, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const bevel =
          py === y0 || px === x0 ? 18 : py === y1 - 1 || px === x1 - 1 ? -22 : 0;
        const n = (rng() - 0.5) * jitter;
        const q = rng() < 0.05 ? 24 : rng() > 0.96 ? -20 : 0;
        set(px, py, [baseRgb[0] + bevel + n + q, baseRgb[1] + bevel + n + q, baseRgb[2] + bevel + n + q - 2]);
      }
    }
  };

  const glassPane = (x, y, w, h, topRgb, botRgb, rng, curtains = false) => {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(size, Math.floor(x + w));
    const y1 = Math.min(size, Math.floor(y + h));
    const den = Math.max(1, y1 - y0 - 1);
    for (let py = y0; py < y1; py++) {
      const t = (py - y0) / den;
      for (let px = x0; px < x1; px++) {
        const lx = px - x0;
        const ly = py - y0;
        const nx = lx / Math.max(1, w - 1);
        const edgeAO = lx === 0 || ly === 0 ? 0.72 : 1.0;
        let r = (topRgb[0] * (1 - t) + botRgb[0] * t) * edgeAO;
        let g = (topRgb[1] * (1 - t) + botRgb[1] * t) * edgeAO;
        let b = (topRgb[2] * (1 - t) + botRgb[2] * t) * edgeAO;
        // Soft pixel curtain drape along outer edge
        if (curtains && (nx < 0.22 - t * 0.08 || nx > 0.78 + t * 0.08)) {
          const fold = ((lx & 1) ? 12 : -8);
          r = r * 0.78 + 48 + fold;
          g = g * 0.76 + 44 + fold;
          b = b * 0.72 + 34 + fold;
        }
        // Sharp diagonal specular glint
        const diag = lx + ly;
        const spec = (diag >= 4 && diag <= 5 && ly >= 2 && ly <= 7) || (diag === 10 && ly >= 3 && ly <= 5);
        if (spec) {
          r = 255;
          g = 248;
          b = 224;
        }
        const grain = (rng() - 0.5) * 6;
        const col = [r + grain, g + grain, b + grain];
        set(px, py, col, 255, [col[0] * 0.92, col[1] * 0.78, col[2] * 0.52]);
      }
    }
  };

  const circle = (cx, cy, r, rgb, fill = true) => {
    const r2 = r * r;
    const ri2 = Math.max(0, (r - 1.3) * (r - 1.3));
    for (let py = Math.floor(cy - r); py <= Math.ceil(cy + r); py++) {
      for (let px = Math.floor(cx - r); px <= Math.ceil(cx + r); px++) {
        const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (d2 <= r2 && (fill || d2 >= ri2)) set(px, py, rgb);
      }
    }
  };

  const toTextures = () => {
    ctxA.putImageData(imgA, 0, 0);
    ctxE.putImageData(imgE, 0, 0);
    return {
      map: makePixelTexture(albedoC, THREE.SRGBColorSpace, 1, 1, THREE.ClampToEdgeWrapping),
      emissiveMap: makePixelTexture(emitC, THREE.SRGBColorSpace, 1, 1, THREE.ClampToEdgeWrapping),
    };
  };

  return { set, rect, stoneRect, glassPane, circle, toTextures };
}

function paintGaleria(seed, trimHi, trimMid, trimDark, innerBead, glassTop, glassBot) {
  const p = createPixelPainter(NATIVE_TEX_SIZE);
  const rng = mulberry32(seed);
  // Cornice overhang (stepped silhouette at top)
  p.rect(2, 4, 124, 4, trimHi);
  p.rect(4, 8, 120, 4, trimMid);
  p.rect(6, 12, 116, 3, trimDark);

  // Main wooden gallery frame body
  p.rect(6, 15, 116, 97, trimMid);
  p.rect(6, 15, 4, 97, trimDark);
  p.rect(118, 15, 4, 97, trimDark);
  p.rect(10, 15, 2, 97, trimHi);
  p.rect(116, 15, 2, 97, trimHi);

  // Three glazed bays with decorative transom lights
  const bays = [13, 48, 83];
  for (let bi = 0; bi < 3; bi++) {
    const bx = bays[bi];
    // Transom frieze pane
    p.rect(bx - 1, 17, 34, 14, trimDark);
    p.glassPane(bx, 18, 32, 12, glassTop, [glassBot[0] + 18, glassBot[1] + 14, glassBot[2]], rng, false);
    // Diamond/fan muntins in transom
    for (let i = 0; i < 6; i++) {
      p.set(bx + 15 - i * 2, 18 + i * 2, innerBead);
      p.set(bx + 16 + i * 2, 18 + i * 2, innerBead);
      p.set(bx + 15 - i * 2, 19 + i * 2, innerBead);
      p.set(bx + 16 + i * 2, 19 + i * 2, innerBead);
    }
    p.rect(bx + 15, 18, 2, 12, innerBead);

    // Horizontal gallery divider rail
    p.rect(bx - 2, 31, 36, 4, trimHi);
    p.rect(bx - 2, 34, 36, 2, trimDark);

    // Main 2×3 glass panes
    p.rect(bx - 1, 36, 34, 56, trimDark);
    const pw = 14;
    const ph = 16;
    for (let gy = 0; gy < 3; gy++) {
      for (let gx = 0; gx < 2; gx++) {
        const px = bx + 1 + gx * 16;
        const py = 38 + gy * 18;
        const warmth = gy === 2 ? -22 : gy === 0 ? 10 : 0;
        const tCol = [glassTop[0] + warmth, glassTop[1] + warmth * 0.8, glassTop[2] + warmth * 0.4];
        const bCol = [glassBot[0] + warmth, glassBot[1] + warmth * 0.7, glassBot[2] + warmth * 0.3];
        p.glassPane(px, py, pw, ph, tCol, bCol, rng, bi !== 1 && gy < 2);
        // Inner sash beading
        p.rect(px - 1, py - 1, pw + 2, 1, innerBead);
        p.rect(px - 1, py + ph, pw + 2, 1, trimDark);
      }
    }
    p.rect(bx + 15, 36, 2, 56, innerBead);
    p.rect(bx, 54, 32, 2, innerBead);
    p.rect(bx, 72, 32, 2, innerBead);

    // Wainscot apron panel
    p.rect(bx, 96, 32, 14, trimDark);
    p.rect(bx + 2, 98, 28, 10, trimMid);
    p.rect(bx + 3, 99, 26, 1, trimHi);
    p.rect(bx + 3, 107, 26, 1, trimDark);
    // Decorative vertical slats or raised diamond
    for (let sx = bx + 7; sx < bx + 28; sx += 6) {
      p.rect(sx, 99, 1, 8, trimDark);
    }
  }

  // Bay pilasters
  p.rect(44, 15, 3, 97, trimHi);
  p.rect(79, 15, 3, 97, trimHi);
  // Horizontal apron sill
  p.rect(4, 92, 120, 3, trimHi);
  p.rect(4, 110, 120, 2, trimDark);

  // Carved granite sill & twin stepped corbels
  p.stoneRect(2, 112, 124, 6, [132, 134, 130], rng);
  p.stoneRect(12, 118, 16, 6, [110, 112, 108], rng);
  p.stoneRect(100, 118, 16, 6, [110, 112, 108], rng);
  p.stoneRect(15, 124, 10, 3, [86, 88, 86], rng);
  p.stoneRect(103, 124, 10, 3, [86, 88, 86], rng);
  return p.toTextures();
}

function createOpeningTextures() {
  // 1. Galería branca galega
  const galeriaWhite = paintGaleria(
    801,
    [244, 240, 232],
    [214, 208, 196],
    [136, 130, 120],
    [238, 232, 222],
    [255, 236, 178],
    [224, 146, 62]
  );

  // 2. Galería verde carruaje / azul
  const galeriaGreen = paintGaleria(
    802,
    [76, 134, 114],
    [44, 96, 82],
    [24, 54, 46],
    [218, 212, 194],
    [255, 228, 164],
    [214, 132, 58]
  );

  // 3. Balcón galego de forxa + geranios rojos
  const balconyIron = (() => {
    const p = createPixelPainter(NATIVE_TEX_SIZE);
    const rng = mulberry32(803);
    // Granite surround & keystone lintel
    p.stoneRect(22, 8, 84, 12, [138, 140, 136], rng);
    p.stoneRect(56, 4, 16, 16, [154, 156, 150], rng);
    p.stoneRect(24, 20, 10, 76, [126, 128, 124], rng);
    p.stoneRect(94, 20, 10, 76, [126, 128, 124], rng);

    // French doors recessed behind iron railing
    p.rect(34, 20, 60, 76, [218, 212, 200]);
    p.rect(34, 20, 60, 2, [102, 96, 86]);
    const doorLeft = 38;
    const doorRight = 66;
    for (const dx of [doorLeft, doorRight]) {
      for (let gy = 0; gy < 3; gy++) {
        const py = 24 + gy * 20;
        p.glassPane(dx, py, 24, 17, [255, 230, 168], [218, 128, 52], rng, true);
        p.rect(dx, py + 17, 24, 3, [216, 210, 198]);
      }
      // Wooden kick panel at bottom
      p.rect(dx, 84, 24, 10, [186, 178, 166]);
      p.rect(dx + 2, 86, 20, 6, [142, 134, 124]);
    }
    p.rect(62, 20, 4, 76, [146, 140, 130]);

    // Cantilevered granite deck + carved corbels
    p.stoneRect(6, 96, 116, 10, [132, 134, 130], rng);
    p.rect(6, 105, 116, 2, [74, 76, 72]);
    p.stoneRect(18, 106, 18, 10, [112, 114, 110], rng);
    p.stoneRect(22, 116, 12, 7, [90, 92, 88], rng);
    p.stoneRect(92, 106, 18, 10, [112, 114, 110], rng);
    p.stoneRect(94, 116, 12, 7, [90, 92, 88], rng);

    // Dark wrought-iron railing (transparent spaces outside doors!)
    const iron = [28, 34, 42];
    const ironHi = [68, 82, 98];
    p.rect(10, 58, 108, 3, iron);
    p.rect(10, 58, 108, 1, ironHi);
    p.rect(10, 70, 108, 2, iron);
    p.rect(10, 92, 108, 4, iron);
    for (let bx = 12; bx <= 114; bx += 8) {
      p.rect(bx, 60, 2, 34, iron);
      p.rect(bx, 60, 1, 32, ironHi);
    }
    // Ornamental scrolls inside upper frieze & central medallion
    for (let sx = 17; sx <= 110; sx += 16) {
      p.circle(sx, 65, 3.2, iron, false);
    }
    p.circle(64, 81, 8.2, iron, false);
    p.circle(64, 81, 4.5, ironHi, false);

    // 3 Terracotta geranium flower pots perched on the balcony!
    const potXs = [15, 55, 95];
    const leafDark = [34, 78, 38];
    const leafHi = [64, 128, 56];
    const flowerDark = [158, 28, 34];
    const flowerMid = [220, 46, 48];
    const flowerHi = [255, 106, 98];
    for (let i = 0; i < potXs.length; i++) {
      const px = potXs[i];
      // Terracotta pot
      p.rect(px + 1, 84, 16, 4, [198, 92, 62]);
      p.rect(px + 2, 85, 14, 1, [228, 122, 86]);
      p.rect(px + 3, 88, 12, 8, [164, 70, 46]);
      p.rect(px + 4, 89, 3, 6, [196, 90, 60]);
      // Lush leaves
      p.circle(px + 6, 81, 5.0, leafDark);
      p.circle(px + 12, 81, 4.8, leafDark);
      p.circle(px + 9, 77, 4.5, leafHi);
      p.circle(px + 4, 83, 3.2, leafHi);
      p.circle(px + 14, 83, 3.2, leafHi);
      // Red geranium clusters
      p.circle(px + 6, 75, 2.8, flowerDark);
      p.circle(px + 6, 74, 2.0, flowerMid);
      p.set(px + 6, 73, flowerHi);
      p.circle(px + 12, 76, 2.7, flowerDark);
      p.circle(px + 12, 75, 1.9, flowerMid);
      p.set(px + 13, 74, flowerHi);
      if (i === 1) {
        p.circle(px + 9, 71, 2.4, flowerMid);
        p.set(px + 9, 70, flowerHi);
      }
    }
    return p.toTextures();
  })();

  // 4. Ventá tradicional con contraventás (wooden louvered shutters + carved granite lintel & sill)
  const windowShutter = (() => {
    const p = createPixelPainter(NATIVE_TEX_SIZE);
    const rng = mulberry32(804);
    // Carved granite lintel + keystone + jambs + sill
    p.stoneRect(22, 8, 84, 14, [138, 140, 136], rng);
    p.stoneRect(56, 4, 16, 18, [156, 158, 152], rng);
    p.stoneRect(26, 22, 10, 82, [126, 128, 124], rng);
    p.stoneRect(92, 22, 10, 82, [126, 128, 124], rng);
    p.stoneRect(20, 104, 88, 10, [136, 138, 134], rng);
    p.stoneRect(26, 114, 14, 6, [104, 106, 102], rng);
    p.stoneRect(88, 114, 14, 6, [104, 106, 102], rng);

    // Cream sash & glowing warm 2×3 glass panes
    p.rect(36, 22, 56, 82, [224, 218, 206]);
    for (let gy = 0; gy < 3; gy++) {
      for (let gx = 0; gx < 2; gx++) {
        const px = 40 + gx * 25;
        const py = 26 + gy * 25;
        p.glassPane(px, py, 22, 22, [255, 232, 170], [218, 128, 52], rng, gy < 2);
      }
    }
    p.rect(62, 22, 3, 82, [228, 222, 210]);
    p.rect(36, 48, 56, 3, [228, 222, 210]);
    p.rect(36, 73, 56, 3, [228, 222, 210]);

    // Folded open louvered wooden shutters (left & right wings)
    const shMain = [60, 106, 118];
    const shHi = [90, 140, 152];
    const shDark = [30, 56, 66];
    const iron = [28, 32, 38];
    for (const sx of [4, 101]) {
      p.rect(sx, 22, 23, 82, shDark);
      p.rect(sx + 1, 23, 21, 80, shMain);
      p.rect(sx + 2, 24, 2, 78, shHi);
      p.rect(sx + 19, 24, 2, 78, shDark);
      // Horizontal louver slats
      for (let ly = 28; ly < 98; ly += 4) {
        p.rect(sx + 4, ly, 15, 2, shDark);
        p.rect(sx + 4, ly + 2, 15, 1, shHi);
      }
      p.rect(sx + 3, 60, 17, 4, shMain);
      p.rect(sx + 3, 60, 17, 1, shHi);
      // Iron hinges & bottom holdback dog
      const hx = sx < 64 ? sx + 19 : sx;
      p.rect(hx, 32, 4, 3, iron);
      p.rect(hx, 90, 4, 3, iron);
      p.rect(sx + 10, 99, 3, 5, iron);
    }
    return p.toTextures();
  })();

  // 5a. Portal de pedra e castiñeiro (solid chestnut door with carved granite surround)
  const door = (() => {
    const p = createPixelPainter(NATIVE_TEX_SIZE);
    const rng = mulberry32(805);
    // Dressed granite surround (alternating ashlar jamb stones)
    p.stoneRect(12, 8, 104, 18, [138, 140, 136], rng);
    p.stoneRect(54, 4, 20, 22, [158, 160, 154], rng);
    for (let j = 0; j < 5; j++) {
      const jy = 26 + j * 19;
      const w = (j & 1) ? 20 : 16;
      p.stoneRect(28 - w, jy, w, 18, [126 + (j & 1) * 10, 128 + (j & 1) * 10, 124], rng);
      p.stoneRect(100, jy, w, 18, [126 + ((j + 1) & 1) * 10, 128 + ((j + 1) & 1) * 10, 124], rng);
    }
    // Warm porch fanlight transom
    p.rect(28, 26, 72, 16, [44, 30, 22]);
    p.glassPane(30, 28, 68, 12, [255, 226, 156], [218, 128, 48], rng, false);
    for (let ix = 42; ix < 90; ix += 14) p.rect(ix, 28, 2, 12, [34, 38, 44]);
    p.rect(28, 42, 72, 4, [66, 42, 26]);

    // Heavy double chestnut plank doors
    const wBase = [98, 60, 38];
    const wHi = [128, 82, 52];
    const wDark = [52, 30, 18];
    p.rect(28, 46, 72, 74, wBase);
    for (let px = 28; px < 100; px += 9) {
      p.rect(px, 46, 1, 74, wDark);
      p.rect(px + 1, 46, 1, 74, wHi);
    }
    // Raised door panels
    for (const dx of [33, 68]) {
      for (const [py, ph] of [[52, 24], [84, 28]]) {
        p.rect(dx, py, 26, ph, wDark);
        p.rect(dx + 2, py + 2, 22, ph - 4, wBase);
        p.rect(dx + 3, py + 3, 20, 2, wHi);
        p.rect(dx + 3, py + ph - 4, 20, 2, wDark);
      }
    }
    // Center stile, iron studs & brass ring knockers
    p.rect(62, 46, 4, 74, wDark);
    p.rect(63, 46, 1, 74, wHi);
    for (let sy = 50; sy <= 114; sy += 16) {
      p.rect(30, sy, 2, 2, [34, 38, 44]);
      p.rect(96, sy, 2, 2, [34, 38, 44]);
    }
    p.circle(55, 80, 3.2, [196, 158, 76], false);
    p.circle(73, 80, 3.2, [196, 158, 76], false);
    p.rect(54, 76, 3, 3, [224, 184, 96]);
    p.rect(72, 76, 3, 3, [224, 184, 96]);
    // Solid granite doorstep plinth
    p.stoneRect(6, 119, 116, 8, [120, 122, 118], rng);
    return p.toTextures();
  })();

  // 5b. Escaparate iluminado (traditional Galician lit shopfront with striped awning)
  const shopfront = (() => {
    const p = createPixelPainter(NATIVE_TEX_SIZE);
    const rng = mulberry32(806);
    const trim = [38, 56, 70];
    const trimHi = [62, 88, 108];
    const gold = [206, 166, 82];

    // Cornice & heritage signboard fascia
    p.rect(4, 6, 120, 6, trimHi);
    p.rect(6, 12, 116, 14, trim);
    p.rect(10, 14, 108, 10, [26, 38, 48]);
    p.rect(10, 14, 108, 1, gold);
    p.rect(10, 23, 108, 1, gold);
    // Crisp golden pixel lettering motif
    for (let lx = 22; lx < 104; lx += 7) {
      const w = (hash2i(lx, 9, 806) & 1) ? 4 : 5;
      p.rect(lx, 17, w, 4, gold);
      p.set(lx + 1, 18, [26, 38, 48]);
    }

    // Striped red & cream canvas awning with scalloped valance
    for (let x = 4; x < 124; x++) {
      const stripe = Math.floor((x - 4) / 8) % 2 === 0;
      const col = stripe ? [164, 46, 46] : [234, 224, 200];
      const dark = stripe ? [116, 28, 28] : [188, 176, 152];
      p.rect(x, 26, 1, 12, col);
      p.rect(x, 36, 1, 2, dark);
      const wave = ((x - 4) % 8) >= 1 && ((x - 4) % 8) <= 6;
      p.rect(x, 38, 1, wave ? 4 : 2, dark);
    }

    // Outer pilasters & shop surround
    p.rect(6, 42, 6, 82, trim);
    p.rect(116, 42, 6, 82, trim);
    p.rect(40, 42, 5, 82, trim);
    p.rect(12, 42, 104, 4, [24, 34, 42]);

    // Left glazed entry door
    p.rect(12, 46, 28, 76, trimHi);
    p.glassPane(15, 50, 22, 44, [255, 228, 162], [220, 134, 54], rng, false);
    p.rect(15, 98, 22, 18, trim);
    p.rect(17, 114, 18, 6, [188, 150, 74]);
    p.rect(34, 86, 3, 7, gold);

    // Wide illuminated shop display window
    p.glassPane(46, 46, 69, 58, [255, 238, 184], [228, 152, 68], rng, false);
    // Interior silhouetted shelves with warm local goods (bottles, jars, loaves)
    for (const sy of [70, 88]) {
      p.rect(48, sy, 65, 2, [96, 56, 32]);
      for (let gx = 52; gx < 108; gx += 7) {
        const h = 6 + (hash2i(gx, sy, 806) % 6);
        const tint = (hash2i(gx, sy, 13) & 3);
        const itemCol =
          tint === 0 ? [156, 66, 42] : tint === 1 ? [62, 106, 76] : tint === 2 ? [178, 126, 56] : [118, 72, 46];
        p.rect(gx, sy - h, 4, h, itemCol);
        p.set(gx + 1, sy - h + 1, [238, 210, 154]);
      }
    }
    // Delicate window mullions
    p.rect(80, 46, 2, 58, trim);
    p.rect(46, 74, 69, 2, trim);

    // Dressed granite stallriser & threshold plinth
    p.stoneRect(45, 104, 71, 20, [118, 120, 116], rng);
    p.stoneRect(6, 121, 116, 6, [98, 100, 96], rng);
    return p.toTextures();
  })();

  return {
    galeriaWhite,
    galeriaGreen,
    balconyIron,
    windowShutter,
    door,
    shopfront,
  };
}

function createLampConeTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(255, 214, 130, 0.85)');
  grad.addColorStop(0.35, 'rgba(255, 190, 96, 0.34)');
  grad.addColorStop(1, 'rgba(255, 170, 72, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function createBeaconRingTexture(hexColor = '#ffd166') {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x + 0.5) / 16 - 1;
      const dy = (y + 0.5) / 16 - 1;
      const r = Math.hypot(dx, dy);
      if (r > 0.66 && r < 0.96) {
        const core = 1 - Math.abs(r - 0.81) / 0.15;
        ctx.fillStyle = hexColor;
        ctx.globalAlpha = clamp(core * 1.1, 0, 1);
        ctx.fillRect(x, y, 1, 1);
      } else if (r <= 0.66) {
        ctx.fillStyle = hexColor;
        ctx.globalAlpha = 0.16 * (1 - r / 0.66);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createVerticalFadeTexture(hexColor = '#ffd166') {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 32;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, 'rgba(255,210,105,0)');
  grad.addColorStop(0.55, 'rgba(255,205,95,0.28)');
  grad.addColorStop(1, hexColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

// ---------- Ribbon helper for OSM roads and Río Gallo ----------

function addPolylineRibbon(bucket, pts, width, getY, yOff, vScale, color, maxSegLen = 10, bridgeBucket = null) {
  if (!pts || pts.length < 2) return;
  const sub = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxSegLen));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sub.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  sub.push(pts[pts.length - 1]);

  const half = width * 0.5;
  let dist = 0;
  let prevL = null;
  let prevR = null;
  let prevV = 0;

  for (let i = 0; i < sub.length; i++) {
    const p = sub[i];
    const prev = sub[Math.max(0, i - 1)];
    const next = sub[Math.min(sub.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const rx = -tz;
    const rz = tx;

    if (i > 0) {
      dist += Math.hypot(p[0] - sub[i - 1][0], p[1] - sub[i - 1][1]);
    }

    const lx = p[0] - rx * half;
    const lz = p[1] - rz * half;
    const rxx = p[0] + rx * half;
    const rzz = p[1] + rz * half;
    const ly = getY(lx, lz) + yOff;
    const ry = getY(rxx, rzz) + yOff;
    const curL = [lx, ly, lz];
    const curR = [rxx, ry, rzz];
    const v = dist / vScale;

    if (prevL) {
      pushQuadUp(bucket, prevL, prevR, curR, curL, [0, prevV], [1, prevV], [1, v], [0, v], color);
      if (bridgeBucket) {
        const curbCol = [0.62, 0.62, 0.60];
        const curbH = 0.85;
        const nL = [-rx, 0, -rz];
        const nR = [rx, 0, rz];
        const up = [0, 1, 0];
        // Low stone bridge parapets on left and right edges
        pushTri(
          bridgeBucket,
          prevL,
          curL,
          [curL[0], curL[1] + curbH, curL[2]],
          nL, nL, nL,
          [0, 0], [1, 0], [1, 1],
          curbCol, curbCol, curbCol
        );
        pushTri(
          bridgeBucket,
          prevL,
          [curL[0], curL[1] + curbH, curL[2]],
          [prevL[0], prevL[1] + curbH, prevL[2]],
          nL, nL, nL,
          [0, 0], [1, 1], [0, 1],
          curbCol, curbCol, curbCol
        );
        pushTri(
          bridgeBucket,
          curR,
          prevR,
          [prevR[0], prevR[1] + curbH, prevR[2]],
          nR, nR, nR,
          [0, 0], [1, 0], [1, 1],
          curbCol, curbCol, curbCol
        );
        pushTri(
          bridgeBucket,
          curR,
          [prevR[0], prevR[1] + curbH, prevR[2]],
          [curR[0], curR[1] + curbH, curR[2]],
          nR, nR, nR,
          [0, 0], [1, 1], [0, 1],
          curbCol, curbCol, curbCol
        );
        // Inner caps
        pushTri(
          bridgeBucket,
          [prevL[0], prevL[1] + curbH, prevL[2]],
          [curL[0], curL[1] + curbH, curL[2]],
          [curL[0] + rx * 0.35, curL[1] + curbH, curL[2] + rz * 0.35],
          up, up, up, [0, 0], [1, 0], [1, 1], curbCol, curbCol, curbCol
        );
        pushTri(
          bridgeBucket,
          [prevR[0], prevR[1] + curbH, prevR[2]],
          [curR[0] - rx * 0.35, curR[1] + curbH, curR[2] - rz * 0.35],
          [curR[0], curR[1] + curbH, curR[2]],
          up, up, up, [0, 0], [1, 0], [1, 1], curbCol, curbCol, curbCol
        );
      }
    }
    prevL = curL;
    prevR = curR;
    prevV = v;
  }
}

// ---------- Terrain-hugging polygon area helper ----------

function addAreaPolygon(bucket, pts, getY, yOff, uvScale, color, maxEdgeLen = 28, maxDepth = 3) {
  const { ring } = stripClosingAndDupes(pts);
  if (ring.length < 3) return;
  const contour = ring.map(([px, pz]) => new THREE.Vector2(px, pz));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  if (!tris || tris.length === 0) return;

  let maxEdge = 0;
  for (const [ia, ib, ic] of tris) {
    const a = ring[ia];
    const b = ring[ib];
    const c = ring[ic];
    maxEdge = Math.max(
      maxEdge,
      Math.hypot(b[0] - a[0], b[1] - a[1]),
      Math.hypot(c[0] - b[0], c[1] - b[1]),
      Math.hypot(a[0] - c[0], a[1] - c[1])
    );
  }
  const levels =
    maxEdge > maxEdgeLen
      ? clamp(Math.ceil(Math.log2(maxEdge / maxEdgeLen)), 0, maxDepth)
      : 0;

  const up = [0, 1, 0];
  const emitTri = (p0, p1, p2, depth) => {
    if (depth > 0) {
      const m01 = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5];
      const m12 = [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
      const m20 = [(p2[0] + p0[0]) * 0.5, (p2[1] + p0[1]) * 0.5];
      emitTri(p0, m01, m20, depth - 1);
      emitTri(m01, p1, m12, depth - 1);
      emitTri(m20, m12, p2, depth - 1);
      emitTri(m01, m12, m20, depth - 1);
      return;
    }
    const a = [p0[0], getY(p0[0], p0[1]) + yOff, p0[1]];
    const b = [p1[0], getY(p1[0], p1[1]) + yOff, p1[1]];
    const c = [p2[0], getY(p2[0], p2[1]) + yOff, p2[1]];
    const e1x = b[0] - a[0];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2z = c[2] - a[2];
    const ua = [p0[0] / uvScale, p0[1] / uvScale];
    const ub = [p1[0] / uvScale, p1[1] / uvScale];
    const uc = [p2[0] / uvScale, p2[1] / uvScale];
    if (e1z * e2x - e1x * e2z >= 0) {
      pushTri(bucket, a, b, c, up, up, up, ua, ub, uc, color, color, color);
    } else {
      pushTri(bucket, a, c, b, up, up, up, ua, uc, ub, color, color, color);
    }
  };

  for (const [ia, ib, ic] of tris) {
    emitTri(ring[ia], ring[ib], ring[ic], levels);
  }
}

// ---------- Main world builder ----------

/**
 * Builds the HD-2D Pixel Art 3D world of real Cuntis, Pontevedra.
 */
export function buildCuntisHD2DWorld(
  scene,
  { buildingsData, osmData, elevationData, photoMappings } = {}
) {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'CuntisHD2DWorld';
  scene.add(worldGroup);

  // Moody Galician dusk atmosphere + crisp lightweight pixel environment reflections
  scene.background = new THREE.Color(0x1a2434);
  scene.fog = new THREE.FogExp2(0x1e2838, 0.0052);
  const envMap = createSharpEnvironmentMap();
  scene.environment = envMap;

  const sharedUniforms = {
    uTime: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 10, 0) },
    uRainAlpha: { value: 1.0 },
    uRainCenter: { value: new THREE.Vector3(0, 16, 0) },
    uCameraPos: { value: new THREE.Vector3(0, 22, 20) },
  };
  const reflectionUniforms = createReflectionUniforms();

  // ---------- 1. Elevation interpolation (row 0 = maxZ, row N-1 = minZ, col 0 = minX) ----------
  const { gridN, minX, maxX, minZ, maxZ, heights } = elevationData;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  function getGroundY(x, z) {
    const u = clamp((x - minX) / spanX, 0, 1);
    const v = clamp((maxZ - z) / spanZ, 0, 1);
    const col = u * (gridN - 1);
    const row = v * (gridN - 1);
    const r0 = Math.floor(row);
    const c0 = Math.floor(col);
    const r1 = Math.min(gridN - 1, r0 + 1);
    const c1 = Math.min(gridN - 1, c0 + 1);
    const dr = row - r0;
    const dc = col - c0;
    const h00 = heights[r0 * gridN + c0];
    const h01 = heights[r0 * gridN + c1];
    const h10 = heights[r1 * gridN + c0];
    const h11 = heights[r1 * gridN + c1];
    return (
      h00 * (1 - dr) * (1 - dc) +
      h01 * (1 - dr) * dc +
      h10 * dr * (1 - dc) +
      h11 * dr * dc
    );
  }

  // ---------- 2. 4×4 PNOA Orthophoto Terrain Chunks (24×24 each) ----------
  const texLoader = new THREE.TextureLoader();
  const groundMeshes = [];
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'PNOATerrain';
  worldGroup.add(terrainGroup);

  const tileW = spanX / 4;
  const tileD = spanZ / 4;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tx0 = minX + c * tileW;
      const tz0 = minZ + r * tileD;
      const cx = tx0 + tileW * 0.5;
      const cz = tz0 + tileD * 0.5;

      const geo = new THREE.PlaneGeometry(tileW, tileD, 24, 24);
      geo.rotateX(-Math.PI / 2);
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + cx;
        const wz = posAttr.getZ(i) + cz;
        posAttr.setY(i, getGroundY(wx, wz));
      }
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: 0x6c7d8c,
        roughness: 0.56,
        metalness: 0.10,
        envMap,
        envMapIntensity: 0.65,
      });
      attachTerrainMicroDetailShader(mat, sharedUniforms, reflectionUniforms);

      const url = `./textures/pnoa_tiles/tile_${r}_${c}.jpg`;
      texLoader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.LinearMipmapNearestFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = true;
        mat.map = tex;
        mat.color.setHex(0xaabac9);
        mat.needsUpdate = true;
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, 0, cz);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.name = `Terrain_${r}_${c}`;
      terrainGroup.add(mesh);
      groundMeshes.push(mesh);
    }
  }

  // ---------- 3. Procedural Crisp Pixel PBR Material Library ----------
  const pbr = createProceduralTextureLibrary();
  const groundPbr = createGroundTextureLibrary();
  const waterMats = createWaterMaterials(sharedUniforms, reflectionUniforms, envMap);

  const materials = {
    granite: new THREE.MeshStandardMaterial({
      ...pbr.granite,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.05,
      normalScale: new THREE.Vector2(1.0, 1.0),
    }),
    graniteMasonry: new THREE.MeshStandardMaterial({
      ...pbr.graniteMasonry,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.03,
      normalScale: new THREE.Vector2(1.15, 1.15),
    }),
    graniteOchre: new THREE.MeshStandardMaterial({
      ...pbr.graniteOchre,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.02, 1.02),
    }),
    stucco: new THREE.MeshStandardMaterial({
      ...pbr.stucco,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.65, 0.65),
    }),
    stuccoWhite: new THREE.MeshStandardMaterial({
      ...pbr.stuccoWhite,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.60, 0.60),
    }),
    stuccoTerracotta: new THREE.MeshStandardMaterial({
      ...pbr.stuccoTerracotta,
      vertexColors: true,
      roughness: 0.87,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.68, 0.68),
    }),
    stuccoSlate: new THREE.MeshStandardMaterial({
      ...pbr.stuccoSlate,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.03,
      normalScale: new THREE.Vector2(0.65, 0.65),
    }),
    roofTile: new THREE.MeshStandardMaterial({
      ...pbr.roofTile,
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.05,
      normalScale: new THREE.Vector2(1.0, 1.0),
    }),
    roofTileBright: new THREE.MeshStandardMaterial({
      ...pbr.roofTileBright,
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.05, 1.05),
    }),
    roofTileAged: new THREE.MeshStandardMaterial({
      ...pbr.roofTileAged,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.03,
      normalScale: new THREE.Vector2(1.05, 1.05),
    }),
    roofTileMossy: new THREE.MeshStandardMaterial({
      ...pbr.roofTileMossy,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.02,
      normalScale: new THREE.Vector2(1.1, 1.1),
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      ...pbr.roofSlate,
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.14,
      normalScale: new THREE.Vector2(0.9, 0.9),
    }),
    roofZinc: new THREE.MeshStandardMaterial({
      ...pbr.roofZinc,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.55,
      normalScale: new THREE.Vector2(0.85, 0.85),
    }),
    wetAsphalt: new THREE.MeshStandardMaterial({
      ...groundPbr.wetAsphalt,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.24,
      envMap,
      envMapIntensity: 2.15,
      normalScale: new THREE.Vector2(0.75, 0.75),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    wetVillageAsphalt: new THREE.MeshStandardMaterial({
      ...groundPbr.wetVillageAsphalt,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.20,
      envMap,
      envMapIntensity: 1.95,
      normalScale: new THREE.Vector2(0.85, 0.85),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    graniteFlagstone: new THREE.MeshStandardMaterial({
      ...groundPbr.graniteFlagstone,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.24,
      envMap,
      envMapIntensity: 2.4,
      normalScale: new THREE.Vector2(1.15, 1.15),
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    wetCobble: new THREE.MeshStandardMaterial({
      ...groundPbr.wetCobble,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.22,
      envMap,
      envMapIntensity: 2.2,
      normalScale: new THREE.Vector2(1.12, 1.12),
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    earthPath: new THREE.MeshStandardMaterial({
      ...groundPbr.earthPath,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.10,
      envMap,
      envMapIntensity: 1.45,
      normalScale: new THREE.Vector2(1.05, 1.05),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    atlanticGrass: new THREE.MeshStandardMaterial({
      ...groundPbr.atlanticGrass,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      envMap,
      envMapIntensity: 0.45,
      normalScale: new THREE.Vector2(0.9, 0.9),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    graniteGravel: new THREE.MeshStandardMaterial({
      ...groundPbr.graniteGravel,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.08,
      envMap,
      envMapIntensity: 1.1,
      normalScale: new THREE.Vector2(0.95, 0.95),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    farmlandSoil: new THREE.MeshStandardMaterial({
      ...groundPbr.farmlandSoil,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
      normalScale: new THREE.Vector2(1.05, 1.05),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    sportsCourt: new THREE.MeshStandardMaterial({
      ...groundPbr.sportsCourt,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.14,
      envMap,
      envMapIntensity: 1.65,
      normalScale: new THREE.Vector2(0.7, 0.7),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    riverbankStone: new THREE.MeshStandardMaterial({
      ...groundPbr.riverbankStone,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.14,
      envMap,
      envMapIntensity: 1.4,
      normalScale: new THREE.Vector2(1.15, 1.15),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    river: waterMats.riverMat,
    pool: waterMats.poolMat,
    areaResidential: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  };

  attachCrispWetReflectionShader(materials.wetAsphalt, sharedUniforms, reflectionUniforms, {
    id: 'asphalt',
    wetness: 1.0,
    puddleThreshold: 0.24,
    reflectionBoost: 1.65,
    rippleStrength: 0.95,
    pixelSnap: 6.0,
  });
  attachCrispWetReflectionShader(materials.wetVillageAsphalt, sharedUniforms, reflectionUniforms, {
    id: 'vasphalt',
    wetness: 0.95,
    puddleThreshold: 0.22,
    reflectionBoost: 1.50,
    rippleStrength: 0.90,
    pixelSnap: 6.0,
  });
  attachCrispWetReflectionShader(materials.graniteFlagstone, sharedUniforms, reflectionUniforms, {
    id: 'flagstone',
    wetness: 1.08,
    puddleThreshold: 0.25,
    reflectionBoost: 1.85,
    rippleStrength: 1.0,
    pixelSnap: 7.0,
  });
  attachCrispWetReflectionShader(materials.wetCobble, sharedUniforms, reflectionUniforms, {
    id: 'cobble',
    wetness: 1.0,
    puddleThreshold: 0.23,
    reflectionBoost: 1.65,
    rippleStrength: 0.95,
    pixelSnap: 6.5,
  });
  attachCrispWetReflectionShader(materials.earthPath, sharedUniforms, reflectionUniforms, {
    id: 'earth',
    wetness: 0.85,
    puddleThreshold: 0.19,
    reflectionBoost: 1.25,
    rippleStrength: 0.85,
    pixelSnap: 5.5,
  });
  attachCrispWetReflectionShader(materials.graniteGravel, sharedUniforms, reflectionUniforms, {
    id: 'gravel',
    wetness: 0.55,
    puddleThreshold: 0.15,
    reflectionBoost: 0.95,
    rippleStrength: 0.65,
    pixelSnap: 6.0,
  });
  attachCrispWetReflectionShader(materials.sportsCourt, sharedUniforms, reflectionUniforms, {
    id: 'court',
    wetness: 0.85,
    puddleThreshold: 0.22,
    reflectionBoost: 1.35,
    rippleStrength: 0.80,
    pixelSnap: 6.0,
  });
  attachCrispWetReflectionShader(materials.riverbankStone, sharedUniforms, reflectionUniforms, {
    id: 'riverbank',
    wetness: 0.92,
    puddleThreshold: 0.21,
    reflectionBoost: 1.35,
    rippleStrength: 0.82,
    pixelSnap: 6.0,
  });

  // ---------- 4. Diverse Wet Ground Surfaces, OSM Roads, Bridges & Enhanced Río Gallo ----------
  const surfaceBuckets = {
    wetAsphalt: createBucket(),
    wetVillageAsphalt: createBucket(),
    graniteFlagstone: createBucket(),
    wetCobble: createBucket(),
    earthPath: createBucket(),
  };
  const bridgeParapetBucket = createBucket();
  const roadSegments = []; // For keeping trees/lamps out of roads & allowing bridge/road river crossings
  const roadGrid = new Map(); // Spatial hash for fast street-facing door/shopfront checks

  const SURFACE_VSCALE = {
    wetAsphalt: 7.5,
    wetVillageAsphalt: 6.8,
    graniteFlagstone: 4.8,
    wetCobble: 4.2,
    earthPath: 5.2,
  };
  const SURFACE_TINT = {
    wetAsphalt: [0.88, 0.91, 0.96],
    wetVillageAsphalt: [0.90, 0.92, 0.96],
    graniteFlagstone: [0.96, 0.97, 1.0],
    wetCobble: [0.93, 0.95, 0.98],
    earthPath: [0.95, 0.92, 0.88],
  };

  const roads = osmData?.roads || [];
  for (const road of roads) {
    const pts = road.pts;
    if (!pts || pts.length < 2) continue;

    const style = ROAD_STYLES[road.type] || ROAD_STYLES.residential;
    const isBridge = road.bridge === 'yes';
    const nearPlazaCore = pts.some(([x, z]) => Math.hypot(x - 4, z + 2) < 34);
    const nearOldTown = pts.some(([x, z]) => Math.hypot(x - 4, z + 2) < 68);

    let surfaceKey = style.surface;
    if (road.type !== 'trunk' && road.type !== 'tertiary') {
      if (nearPlazaCore && surfaceKey !== 'earthPath') {
        surfaceKey = 'graniteFlagstone';
      } else if (nearOldTown && surfaceKey === 'wetVillageAsphalt') {
        surfaceKey = 'wetCobble';
      }
    }
    if (isBridge && (road.type === 'footway' || road.type === 'path' || road.type === 'pedestrian')) {
      surfaceKey = 'graniteFlagstone';
    }

    const yOff = isBridge ? 0.28 : style.yOff;
    const bucket = surfaceBuckets[surfaceKey] || surfaceBuckets.wetVillageAsphalt;
    const color = SURFACE_TINT[surfaceKey] || [0.9, 0.92, 0.96];
    const vScale = SURFACE_VSCALE[surfaceKey] || 6.0;
    addPolylineRibbon(
      bucket,
      pts,
      style.width,
      getGroundY,
      yOff,
      vScale,
      color,
      9,
      isBridge ? bridgeParapetBucket : null
    );

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.hypot(a[0], a[1]) < 520 || Math.hypot(b[0], b[1]) < 520) {
        const seg = [a[0], a[1], b[0], b[1], style.width * 0.5 + 1.25];
        roadSegments.push(seg);
        if (road.type !== 'track' && road.type !== 'path') {
          const minRx = Math.floor((Math.min(a[0], b[0]) - 20) / ROAD_CELL);
          const maxRx = Math.floor((Math.max(a[0], b[0]) + 20) / ROAD_CELL);
          const minRz = Math.floor((Math.min(a[1], b[1]) - 20) / ROAD_CELL);
          const maxRz = Math.floor((Math.max(a[1], b[1]) + 20) / ROAD_CELL);
          for (let rx = minRx; rx <= maxRx; rx++) {
            for (let rz = minRz; rz <= maxRz; rz++) {
              const rKey = `${rx},${rz}`;
              let rList = roadGrid.get(rKey);
              if (!rList) {
                rList = [];
                roadGrid.set(rKey, rList);
              }
              rList.push(seg);
            }
          }
        }
      }
    }
  }

  // Monumental Cuntis granite flagstone paving pads for Praza da Constitución, Termas & Fonte
  const plazaFlagstoneBucket = createBucket();
  const makeRoundedPad = (cx, cz, rx, rz, sides = 14) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]);
    }
    return pts;
  };
  addAreaPolygon(
    plazaFlagstoneBucket,
    makeRoundedPad(8, -2, 22, 18, 16),
    getGroundY,
    0.068,
    5.0,
    [0.97, 0.98, 1.0],
    14,
    2
  );
  addAreaPolygon(
    plazaFlagstoneBucket,
    makeRoundedPad(-116, -36, 15, 13, 14),
    getGroundY,
    0.068,
    5.0,
    [0.94, 0.98, 1.0],
    14,
    1
  );
  addAreaPolygon(
    plazaFlagstoneBucket,
    makeRoundedPad(-42.2, -130.5, 9.5, 9.5, 12),
    getGroundY,
    0.068,
    4.6,
    [0.96, 0.98, 1.0],
    10,
    1
  );

  const roadsGroup = new THREE.Group();
  roadsGroup.name = 'WetRoadsAndRiver';
  worldGroup.add(roadsGroup);

  for (const [surfaceKey, bucket] of Object.entries(surfaceBuckets)) {
    const geo = bucketToGeometry(bucket);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, materials[surfaceKey]);
    m.receiveShadow = true;
    m.name = `GroundSurface_${surfaceKey}`;
    roadsGroup.add(m);
  }
  const plazaPadGeo = bucketToGeometry(plazaFlagstoneBucket);
  if (plazaPadGeo) {
    const m = new THREE.Mesh(plazaPadGeo, materials.graniteFlagstone);
    m.receiveShadow = true;
    m.name = 'PlazaGraniteFlagstones';
    roadsGroup.add(m);
  }
  const parapetGeo = bucketToGeometry(bridgeParapetBucket);
  if (parapetGeo) {
    const m = new THREE.Mesh(parapetGeo, materials.granite);
    m.castShadow = true;
    m.receiveShadow = true;
    roadsGroup.add(m);
  }

  // Enhanced Río Gallo (stone embankments, flowing shader, boulders, foam rings, mist & river collider)
  const riverEnhancements = buildRiverEnhancements({
    osmData,
    getGroundY,
    sharedUniforms,
    reflectionUniforms,
    envMap,
    riverbankMat: materials.riverbankStone,
    riverMat: materials.river,
    bridgeSegments: roadSegments,
  });
  roadsGroup.add(riverEnhancements.group);

  // Textured OSM Landuse / Park / Grass / Gravel / Farmland / Sports Court / Pool Areas
  const poolBucket = createBucket();
  const grassAreaBucket = createBucket();
  const gravelAreaBucket = createBucket();
  const farmlandAreaBucket = createBucket();
  const courtAreaBucket = createBucket();
  const residentialAreaBucket = createBucket();

  for (const area of osmData?.areas || []) {
    const pts = area.pts;
    if (!pts || pts.length < 3) continue;
    if (area.kind === 'water') {
      // Handled with shoreline foam & depth reflections inside buildRiverEnhancements
      continue;
    } else if (area.kind === 'swimming_pool') {
      addAreaPolygon(poolBucket, pts, getGroundY, 0.085, 6, [0.90, 0.99, 1.0], 14, 1);
    } else if (area.kind === 'residential') {
      addAreaPolygon(residentialAreaBucket, pts, getGroundY, 0.03, 24, [0.72, 0.68, 0.62], 48, 2);
    } else if (
      area.kind === 'park' ||
      area.kind === 'recreation_ground' ||
      area.kind === 'grass' ||
      area.kind === 'pitch'
    ) {
      const tint =
        area.kind === 'pitch'
          ? [0.88, 1.04, 0.88]
          : area.kind === 'park'
            ? [0.94, 1.0, 0.92]
            : [0.92, 0.96, 0.88];
      addAreaPolygon(grassAreaBucket, pts, getGroundY, 0.048, 5.5, tint, 28, 2);
    } else if (area.kind === 'farmland') {
      addAreaPolygon(farmlandAreaBucket, pts, getGroundY, 0.045, 7.0, [0.96, 0.94, 0.88], 32, 2);
    } else if (area.kind === 'sports_centre') {
      addAreaPolygon(courtAreaBucket, pts, getGroundY, 0.052, 6.5, [0.95, 0.97, 1.0], 24, 2);
    } else {
      // playground, bandstand, cemetery & open plazas -> crisp compacted Galician granite gravel (xabre)
      const tint =
        area.kind === 'playground'
          ? [1.0, 0.94, 0.84]
          : area.kind === 'cemetery'
            ? [0.88, 0.90, 0.94]
            : [0.96, 0.95, 0.92];
      addAreaPolygon(gravelAreaBucket, pts, getGroundY, 0.05, 4.8, tint, 26, 2);
    }
  }

  const poolGeo = bucketToGeometry(poolBucket);
  if (poolGeo) {
    const poolMesh = new THREE.Mesh(poolGeo, materials.pool);
    poolMesh.receiveShadow = true;
    poolMesh.name = 'OSMSwimmingPools';
    roadsGroup.add(poolMesh);
  }
  const grassAreaGeo = bucketToGeometry(grassAreaBucket);
  if (grassAreaGeo) {
    const m = new THREE.Mesh(grassAreaGeo, materials.atlanticGrass);
    m.receiveShadow = true;
    m.name = 'OSMAtlanticGrass';
    roadsGroup.add(m);
  }
  const gravelAreaGeo = bucketToGeometry(gravelAreaBucket);
  if (gravelAreaGeo) {
    const m = new THREE.Mesh(gravelAreaGeo, materials.graniteGravel);
    m.receiveShadow = true;
    m.name = 'OSMGraniteGravel';
    roadsGroup.add(m);
  }
  const farmlandAreaGeo = bucketToGeometry(farmlandAreaBucket);
  if (farmlandAreaGeo) {
    const m = new THREE.Mesh(farmlandAreaGeo, materials.farmlandSoil);
    m.receiveShadow = true;
    m.name = 'OSMFarmlandSoil';
    roadsGroup.add(m);
  }
  const courtAreaGeo = bucketToGeometry(courtAreaBucket);
  if (courtAreaGeo) {
    const m = new THREE.Mesh(courtAreaGeo, materials.sportsCourt);
    m.receiveShadow = true;
    m.name = 'OSMSportsCourts';
    roadsGroup.add(m);
  }
  const resAreasGeo = bucketToGeometry(residentialAreaBucket);
  if (resAreasGeo) {
    const resAreasMesh = new THREE.Mesh(resAreasGeo, materials.areaResidential);
    resAreasMesh.receiveShadow = true;
    resAreasMesh.name = 'OSMResidentialOverlay';
    roadsGroup.add(resAreasMesh);
  }

  // ---------- 5. Catastro Buildings + Photo Facades + 100×100m Frustum Chunks ----------
  const photoMapLookup = new Map();
  const photoTextureCache = new Map();
  for (const m of photoMappings?.mappings || []) {
    photoMapLookup.set(`${m.buildingId}:${m.segIndex}`, m);
  }

  function getPhotoMaterial(photoUrl) {
    let mat = photoTextureCache.get(photoUrl);
    if (mat) return mat;
    mat = new THREE.MeshStandardMaterial({
      color: 0xb6afa3,
      roughness: 0.72,
      metalness: 0.04,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.16,
    });
    texLoader.load(photoUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapNearestFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = true;
      mat.map = tex;
      mat.emissiveMap = tex;
      mat.color.setHex(0xdcd6c8);
      mat.needsUpdate = true;
    });
    photoTextureCache.set(photoUrl, mat);
    return mat;
  }

  function isFacingStreet(mx, mz, nx, nz) {
    const cx = Math.floor(mx / ROAD_CELL);
    const cz = Math.floor(mz / ROAD_CELL);
    const list = roadGrid.get(`${cx},${cz}`);
    if (!list) return false;
    const maxDistSq = 18 * 18;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const abx = s[2] - s[0];
      const abz = s[3] - s[1];
      const lenSq = abx * abx + abz * abz;
      const t = lenSq < 1e-8 ? 0 : clamp(((mx - s[0]) * abx + (mz - s[1]) * abz) / lenSq, 0, 1);
      const px = s[0] + abx * t;
      const pz = s[1] + abz * t;
      const vx = px - mx;
      const vz = pz - mz;
      const dSq = vx * vx + vz * vz;
      if (dSq > 1e-4 && dSq <= maxDistSq) {
        const d = Math.sqrt(dSq);
        if ((nx * vx + nz * vz) / d > 0.35) return true;
      }
    }
    return false;
  }

  function selectWallKey(bHash, distCenter, isHero) {
    if (isHero) return 'granite';
    const roll = bHash % 100;
    if (distCenter < 95) {
      if (roll < 26) return 'granite';
      if (roll < 42) return 'graniteMasonry';
      if (roll < 56) return 'graniteOchre';
      if (roll < 72) return 'stucco';
      if (roll < 84) return 'stuccoWhite';
      if (roll < 93) return 'stuccoTerracotta';
      return 'stuccoSlate';
    }
    if (roll < 14) return 'granite';
    if (roll < 28) return 'graniteMasonry';
    if (roll < 38) return 'graniteOchre';
    if (roll < 56) return 'stucco';
    if (roll < 74) return 'stuccoWhite';
    if (roll < 88) return 'stuccoTerracotta';
    return 'stuccoSlate';
  }

  const chunkMap = new Map();
  function getChunk(cx, cz) {
    const key = `${cx},${cz}`;
    let ch = chunkMap.get(key);
    if (!ch) {
      const group = new THREE.Group();
      group.name = `BuildingChunk_${cx}_${cz}`;
      const buckets = {};
      for (const bk of ALL_CHUNK_KEYS) buckets[bk] = createBucket();
      ch = {
        key,
        group,
        box: new THREE.Box3(),
        buckets,
        photoMeshes: [],
      };
      chunkMap.set(key, ch);
      worldGroup.add(group);
    }
    return ch;
  }

  // Spatial hash grid for fast 2D collision detection
  const collisionGrid = new Map();
  const collisionBuildings = [];

  function insertCollisionBuilding(bCol) {
    const minCx = Math.floor((bCol.minX - 2) / COLLISION_CELL);
    const maxCx = Math.floor((bCol.maxX + 2) / COLLISION_CELL);
    const minCz = Math.floor((bCol.minZ - 2) / COLLISION_CELL);
    const maxCz = Math.floor((bCol.maxZ + 2) / COLLISION_CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        let list = collisionGrid.get(key);
        if (!list) {
          list = [];
          collisionGrid.set(key, list);
        }
        list.push(bCol);
      }
    }
    collisionBuildings.push(bCol);
  }

  const openingLists = {
    galeriaWhite: [],
    galeriaGreen: [],
    balconyIron: [],
    windowShutter: [],
    door: [],
    shopfront: [],
  };
  const winDummy = new THREE.Object3D();
  const pushOpening = (type, wx, wy, wz, yaw, sx = 1, sy = 1, tint = null) => {
    const arr = openingLists[type];
    if (!arr || arr.length >= OPENING_CAPS[type]) return false;
    winDummy.position.set(wx, wy, wz);
    winDummy.rotation.set(0, yaw, 0);
    winDummy.scale.set(sx, sy, 1);
    winDummy.updateMatrix();
    arr.push({ matrix: winDummy.matrix.clone(), tint });
    return true;
  };
  const sortedBuildings = (buildingsData?.buildings || [])
    .map((bld) => {
      const { ring, origSegIdx } = stripClosingAndDupes(bld.pts);
      if (ring.length < 3) return null;
      let centX = 0;
      let centZ = 0;
      let minX_b = Infinity;
      let maxX_b = -Infinity;
      let minZ_b = Infinity;
      let maxZ_b = -Infinity;
      for (const [px, pz] of ring) {
        centX += px;
        centZ += pz;
        if (px < minX_b) minX_b = px;
        if (px > maxX_b) maxX_b = px;
        if (pz < minZ_b) minZ_b = pz;
        if (pz > maxZ_b) maxZ_b = pz;
      }
      centX /= ring.length;
      centZ /= ring.length;
      const distCenter = Math.hypot(centX, centZ);
      return { bld, ring, origSegIdx, centX, centZ, minX_b, maxX_b, minZ_b, maxZ_b, distCenter };
    })
    .filter(Boolean)
    .sort((a, b) => a.distCenter - b.distCenter);

  for (const entry of sortedBuildings) {
    const { bld, ring, origSegIdx, centX, centZ, minX_b, maxX_b, minZ_b, maxZ_b, distCenter } = entry;

    // Normalize polygon winding to positive signed area (outward normal = up × edge)
    const hasPhoto = origSegIdx.some((si) => photoMapLookup.has(`${bld.id}:${si}`));
    if (signedAreaXZ(ring) < 0 && !hasPhoto) {
      ring.reverse();
      origSegIdx.reverse();
    }

    const holes = [];
    for (const h of bld.holes || []) {
      const { ring: hRing } = stripClosingAndDupes(h);
      if (hRing.length >= 3) holes.push(hRing);
    }

    insertCollisionBuilding({
      ring,
      holes,
      minX: minX_b,
      maxX: maxX_b,
      minZ: minZ_b,
      maxZ: maxZ_b,
    });

    // Elevation footprint grounding
    let minCornerY = Infinity;
    let maxCornerY = -Infinity;
    for (const [px, pz] of ring) {
      const gy = getGroundY(px, pz);
      if (gy < minCornerY) minCornerY = gy;
      if (gy > maxCornerY) maxCornerY = gy;
    }
    const floors = clamp(Math.round(bld.floors || 2), 1, 6);
    const yBot = minCornerY - 0.65;
    const yTop = maxCornerY + floors * FLOOR_HEIGHT;

    const chunk = getChunk(Math.floor(centX / CHUNK_SIZE), Math.floor(centZ / CHUNK_SIZE));
    chunk.box.expandByPoint(new THREE.Vector3(minX_b, yBot, minZ_b));
    chunk.box.expandByPoint(new THREE.Vector3(maxX_b, yTop + 2.6, maxZ_b));

    const bHash = hashString(bld.id || `${centX.toFixed(1)}_${centZ.toFixed(1)}`);
    const isHero =
      bld.refcat === '4903601NH3240S' || bld.refcat === '4904010NH3240S';
    const wallKey = selectWallKey(bHash, distCenter, isHero);
    const wallBucket = chunk.buckets[wallKey];

    // Subtle Galician palette variation per building via vertex colors (preserves crisp texture hues)
    const isStone = wallKey.startsWith('granite');
    const tintBase = isStone ? 0.90 : 0.91;
    const tintSpan = isStone ? 0.14 : 0.13;
    const tintR = tintBase + ((bHash % 19) / 19) * tintSpan;
    const tintG = tintBase + (((bHash >> 4) % 17) / 17) * (tintSpan * 0.92);
    const tintB = tintBase + (((bHash >> 8) % 17) / 17) * (tintSpan * 0.88);
    const wallColTop = [tintR, tintG, tintB];
    const wallColBot = [tintR * 0.72, tintG * 0.72, tintB * 0.75];

    // Coherent per-building upper-floor fenestration style
    const galRoll = (bHash >> 12) % 100;
    const preferGaleria =
      floors >= 2 && galRoll < (distCenter < 150 ? 48 : 30)
        ? galRoll % 2 === 0
          ? 'galeriaWhite'
          : 'galeriaGreen'
        : null;
    const preferBalcony = floors >= 2 && ((bHash >> 16) % 100) < 58;
    const shutterTint = (() => {
      const pick = (bHash >> 20) % 4;
      if (pick === 0) return [0.95, 1.0, 1.04]; // slate-teal heritage
      if (pick === 1) return [0.84, 1.02, 0.90]; // coastal sage-green
      if (pick === 2) return [0.92, 0.96, 1.06]; // Atlantic blue
      return [1.0, 0.95, 0.92]; // warm weathered grey-teal
    })();
    const galGreenTint =
      ((bHash >> 22) & 1) === 0 ? [0.94, 1.02, 0.96] : [0.84, 0.96, 1.08];

    const rng = mulberry32(bHash);
    const nPts = ring.length;

    for (let i = 0; i < nPts; i++) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % nPts];
      const dx = p1[0] - p0[0];
      const dz = p1[1] - p0[1];
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.08) continue;

      // Outward normal = up × edge = (dz, 0, -dx)
      const nx = dz / segLen;
      const nz = -dx / segLen;
      const segN = [nx, 0, nz];

      const origIdx = origSegIdx[i];
      const mapping = photoMapLookup.get(`${bld.id}:${origIdx}`);

      if (mapping) {
        // Dedicated perspective-rectified photo quad nudged 0.03m outward
        const off = 0.03;
        const pMidY = Math.max(
          minCornerY - 0.1,
          getGroundY((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5) - 0.08
        );
        const ax = p0[0] + nx * off;
        const az = p0[1] + nz * off;
        const bx = p1[0] + nx * off;
        const bz = p1[1] + nz * off;

        const qGeo = new THREE.BufferGeometry();
        // Outward winding (p0_bot, p0_top, p1_top) & (p0_bot, p1_top, p1_bot)
        // Standing outside facing the wall, p1 is on the LEFT (u=0) and p0 is on the RIGHT (u=1)
        qGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [
              ax, pMidY, az,
              ax, yTop, az,
              bx, yTop, bz,
              ax, pMidY, az,
              bx, yTop, bz,
              bx, pMidY, bz,
            ],
            3
          )
        );
        qGeo.setAttribute(
          'normal',
          new THREE.Float32BufferAttribute(
            [
              nx, 0, nz, nx, 0, nz, nx, 0, nz,
              nx, 0, nz, nx, 0, nz, nx, 0, nz,
            ],
            3
          )
        );
        qGeo.setAttribute(
          'uv',
          new THREE.Float32BufferAttribute(
            [1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0],
            2
          )
        );
        const photoMesh = new THREE.Mesh(qGeo, getPhotoMaterial(mapping.photoUrl));
        photoMesh.castShadow = true;
        photoMesh.receiveShadow = true;
        photoMesh.name = `Facade_${bld.id}_${origIdx}`;
        chunk.group.add(photoMesh);
        chunk.photoMeshes.push(photoMesh);
        continue;
      }

      const uMax = segLen / 4.2;
      const vMax = (yTop - yBot) / 3.8;
      const p0b = [p0[0], yBot, p0[1]];
      const p0t = [p0[0], yTop, p0[1]];
      const p1t = [p1[0], yTop, p1[1]];
      const p1b = [p1[0], yBot, p1[1]];

      pushTri(
        wallBucket,
        p0b, p0t, p1t,
        segN, segN, segN,
        [uMax, 0], [uMax, vMax], [0, vMax],
        wallColBot, wallColTop, wallColTop
      );
      pushTri(
        wallBucket,
        p0b, p1t, p1b,
        segN, segN, segN,
        [uMax, 0], [0, vMax], [0, 0],
        wallColBot, wallColTop, wallColBot
      );

      // Instanced Galician architectural openings (5 distinct 128×128 types)
      if (!isHero && distCenter < 450 && segLen >= 2.3) {
        const yaw = Math.atan2(nx, nz);
        const midX = (p0[0] + p1[0]) * 0.5;
        const midZ = (p0[1] + p1[1]) * 0.5;
        const facingStreet = isFacingStreet(midX, midZ, nx, nz);
        let doorPlacedOnEdge = false;

        for (let fl = 0; fl < floors; fl++) {
          const isGround = fl === 0;
          const isTop = fl === floors - 1;
          const spacing =
            isGround && facingStreet && segLen >= 3.6
              ? 3.8
              : preferGaleria && ((isTop && fl >= 1) || (fl === 1 && floors === 2))
                ? 3.4
                : 3.1;
          const cols = Math.min(5, Math.floor((segLen - 0.5) / spacing));
          if (cols <= 0) continue;
          const slotW = segLen / cols;

          for (let ci = 0; ci < cols; ci++) {
            const t = (ci + 0.5) / cols;
            const bx = p0[0] + dx * t;
            const bz = p0[1] + dz * t;
            const gY = getGroundY(bx, bz);
            const floorBaseY = gY + fl * FLOOR_HEIGHT;

            // Ground floor street-facing portals & lit local shopfronts
            if (isGround && facingStreet && !doorPlacedOnEdge) {
              const wantShop =
                slotW >= 2.85 &&
                rng() < (distCenter < 175 ? 0.52 : 0.18) &&
                floorBaseY + 2.65 <= yTop - 0.08;
              if (wantShop) {
                const ok = pushOpening(
                  'shopfront',
                  bx + nx * 0.09,
                  floorBaseY + 1.28,
                  bz + nz * 0.09,
                  yaw
                );
                if (ok) {
                  doorPlacedOnEdge = true;
                  continue;
                }
              } else if (slotW >= 1.85 && rng() < 0.72 && floorBaseY + 2.45 <= yTop - 0.08) {
                const ok = pushOpening(
                  'door',
                  bx + nx * 0.085,
                  floorBaseY + 1.18,
                  bz + nz * 0.085,
                  yaw
                );
                if (ok) {
                  doorPlacedOnEdge = true;
                  continue;
                }
              }
            }

            if (rng() > (facingStreet ? 0.68 : 0.44)) continue;

            // Upper floors: coherent Galician galerías, wrought-iron balconies, louvered shutters
            const useGaleria =
              !isGround &&
              preferGaleria &&
              slotW >= 2.1 &&
              ((facingStreet && isTop) || (fl === floors - 1 && rng() < 0.65) || (fl === 1 && floors >= 3 && rng() < 0.35));
            const useBalcony =
              !isGround &&
              !useGaleria &&
              preferBalcony &&
              facingStreet &&
              fl === 1 &&
              slotW >= 1.85 &&
              rng() < 0.72;

            if (useGaleria && floorBaseY + 2.62 <= yTop - 0.08) {
              pushOpening(
                preferGaleria,
                bx + nx * 0.11,
                floorBaseY + 1.48,
                bz + nz * 0.11,
                yaw,
                1.0,
                1.0,
                preferGaleria === 'galeriaGreen' ? galGreenTint : null
              );
            } else if (useBalcony && floorBaseY + 2.55 <= yTop - 0.08) {
              pushOpening(
                'balconyIron',
                bx + nx * 0.13,
                floorBaseY + 1.40,
                bz + nz * 0.13,
                yaw
              );
            } else if (slotW >= 1.65 && floorBaseY + 2.38 <= yTop - 0.08) {
              const ws = isGround ? 0.92 : 0.96 + rng() * 0.09;
              pushOpening(
                'windowShutter',
                bx + nx * 0.085,
                floorBaseY + 1.56,
                bz + nz * 0.085,
                yaw,
                ws,
                1.0,
                shutterTint
              );
            }
          }
        }
      }
    }

    // Direct PNOA roof-type material mapping (crisp per-type PBR textures)
    let roofKey = 'roofTile';
    let roofCol = [0.98, 0.93, 0.90];
    switch (bld.roofType) {
      case 'galicianSlate':
        roofKey = 'roofSlate';
        roofCol = [0.94, 0.97, 1.0];
        break;
      case 'roofZinc':
        roofKey = 'roofZinc';
        roofCol = [0.92, 0.94, 0.98];
        break;
      case 'roofTileMossy':
        roofKey = 'roofTileMossy';
        roofCol = [0.96, 1.0, 0.94];
        break;
      case 'roofTileAged':
        roofKey = 'roofTileAged';
        roofCol = [0.96, 0.92, 0.89];
        break;
      case 'roofTileBright':
        roofKey = 'roofTileBright';
        roofCol = [1.04, 0.98, 0.94];
        break;
      default:
        break;
    }
    const roofBucket = chunk.buckets[roofKey];

    // Charming low-pitched Galician hip roof for simple convex buildings, triangulated flat cap otherwise
    if (holes.length === 0 && isConvexRing(ring)) {
      let avgR = 0;
      for (const [px, pz] of ring) avgR += Math.hypot(px - centX, pz - centZ);
      avgR /= nPts;
      const apexY = yTop + clamp(avgR * 0.28, 0.85, 2.35);
      const apex = [centX, apexY, centZ];
      for (let i = 0; i < nPts; i++) {
        const p0 = ring[i];
        const p1 = ring[(i + 1) % nPts];
        const a = [p0[0], yTop, p0[1]];
        const b = [p1[0], yTop, p1[1]];
        const e1 = [apex[0] - a[0], apex[1] - a[1], apex[2] - a[2]];
        const e2 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1];
        let ny = e1[2] * e2[0] - e1[0] * e2[2];
        let nz = e1[0] * e2[1] - e1[1] * e2[0];
        if (ny < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
          const nl = Math.hypot(nx, ny, nz) || 1;
          const n = [nx / nl, ny / nl, nz / nl];
          pushTri(roofBucket, a, b, apex, n, n, n, [p0[0] * 0.22, p0[1] * 0.22], [p1[0] * 0.22, p1[1] * 0.22], [centX * 0.22, centZ * 0.22], roofCol, roofCol, roofCol);
        } else {
          const nl = Math.hypot(nx, ny, nz) || 1;
          const n = [nx / nl, ny / nl, nz / nl];
          pushTri(roofBucket, a, apex, b, n, n, n, [p0[0] * 0.22, p0[1] * 0.22], [centX * 0.22, centZ * 0.22], [p1[0] * 0.22, p1[1] * 0.22], roofCol, roofCol, roofCol);
        }
      }
    } else {
      const contour = ring.map(([px, pz]) => new THREE.Vector2(px, pz));
      const holeVecs = holes.map((h) => h.map(([px, pz]) => new THREE.Vector2(px, pz)));
      const allPts = ring.concat(...holes);
      const tris = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
      const up = [0, 1, 0];
      for (const [ia, ib, ic] of tris) {
        const va = allPts[ia];
        const vb = allPts[ib];
        const vc = allPts[ic];
        const a = [va[0], yTop, va[1]];
        const b = [vb[0], yTop, vb[1]];
        const c = [vc[0], yTop, vc[1]];
        const e1x = b[0] - a[0];
        const e1z = b[2] - a[2];
        const e2x = c[0] - a[0];
        const e2z = c[2] - a[2];
        if (e1z * e2x - e1x * e2z >= 0) {
          pushTri(roofBucket, a, b, c, up, up, up, [va[0] * 0.2, va[1] * 0.2], [vb[0] * 0.2, vb[1] * 0.2], [vc[0] * 0.2, vc[1] * 0.2], roofCol, roofCol, roofCol);
        } else {
          pushTri(roofBucket, a, c, b, up, up, up, [va[0] * 0.2, va[1] * 0.2], [vc[0] * 0.2, vc[1] * 0.2], [vb[0] * 0.2, vb[1] * 0.2], roofCol, roofCol, roofCol);
        }
      }
    }
  }

  // Finalize chunk meshes
  const chunks = [];
  for (const ch of chunkMap.values()) {
    for (const [matKey, bucket] of Object.entries(ch.buckets)) {
      const geo = bucketToGeometry(bucket);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, materials[matKey]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ch.group.add(mesh);
    }
    if (ch.box.isEmpty()) continue;
    chunks.push(ch);
  }

  // ---------- 6. Collision queries (Buildings + Urban Furniture + Streetlamps + River) ----------
  const obstacleGrid = new Map();
  const registeredObstacles = [];

  function insertObstacleIntoGrid(obs) {
    const r = obs.boundR;
    const minCx = Math.floor((obs.x - r - 1) / COLLISION_CELL);
    const maxCx = Math.floor((obs.x + r + 1) / COLLISION_CELL);
    const minCz = Math.floor((obs.z - r - 1) / COLLISION_CELL);
    const maxCz = Math.floor((obs.z + r + 1) / COLLISION_CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        let list = obstacleGrid.get(key);
        if (!list) {
          list = [];
          obstacleGrid.set(key, list);
        }
        list.push(obs);
      }
    }
    registeredObstacles.push(obs);
  }

  function registerCircleCollider(x, z, radius, tag = 'prop') {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius <= 0) return;
    insertObstacleIntoGrid({
      kind: 'circle',
      x,
      z,
      r: radius,
      boundR: radius,
      tag,
    });
  }

  function registerBoxCollider(x, z, halfW, halfD, yaw = 0, tag = 'prop') {
    if (!Number.isFinite(x) || !Number.isFinite(z) || halfW <= 0 || halfD <= 0) return;
    insertObstacleIntoGrid({
      kind: 'box',
      x,
      z,
      halfW,
      halfD,
      cosY: Math.cos(yaw),
      sinY: Math.sin(yaw),
      boundR: Math.hypot(halfW, halfD),
      tag,
    });
  }

  function isBlockedByObstacle(x, z, radius) {
    const minCx = Math.floor((x - radius - 2.5) / COLLISION_CELL);
    const maxCx = Math.floor((x + radius + 2.5) / COLLISION_CELL);
    const minCz = Math.floor((z - radius - 2.5) / COLLISION_CELL);
    const maxCz = Math.floor((z + radius + 2.5) / COLLISION_CELL);
    const checked = new Set();

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = obstacleGrid.get(`${cx},${cz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const obs = list[i];
          if (checked.has(obs)) continue;
          checked.add(obs);

          const dx = x - obs.x;
          const dz = z - obs.z;
          const maxR = obs.boundR + radius;
          if (dx * dx + dz * dz > maxR * maxR) continue;

          if (obs.kind === 'circle') {
            return true;
          }
          // Exact circle-vs-OBB check in obstacle's local XZ frame
          const lx = dx * obs.cosY - dz * obs.sinY;
          const lz = dx * obs.sinY + dz * obs.cosY;
          const cxLocal = clamp(lx, -obs.halfW, obs.halfW);
          const czLocal = clamp(lz, -obs.halfD, obs.halfD);
          const ddx = lx - cxLocal;
          const ddz = lz - czLocal;
          if (ddx * ddx + ddz * ddz < radius * radius) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function isBlocked(x, z, radius = 0.75, opts = null) {
    if (Math.abs(x) > BOUNDS_LIMIT || Math.abs(z) > BOUNDS_LIMIT) return true;
    const minCx = Math.floor((x - radius) / COLLISION_CELL);
    const maxCx = Math.floor((x + radius) / COLLISION_CELL);
    const minCz = Math.floor((z - radius) / COLLISION_CELL);
    const maxCz = Math.floor((z + radius) / COLLISION_CELL);
    const rSq = radius * radius;
    const checked = new Set();

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = collisionGrid.get(`${cx},${cz}`);
        if (!list) continue;
        for (const b of list) {
          if (checked.has(b)) continue;
          checked.add(b);
          if (
            x < b.minX - radius ||
            x > b.maxX + radius ||
            z < b.minZ - radius ||
            z > b.maxZ + radius
          ) {
            continue;
          }
          if (pointInRing(x, z, b.ring)) {
            const inHole = b.holes.some((h) => pointInRing(x, z, h));
            if (!inHole) return true;
          }
          const ring = b.ring;
          for (let i = 0; i < ring.length; i++) {
            const a = ring[i];
            const c = ring[(i + 1) % ring.length];
            if (distSqPointToSegment(x, z, a[0], a[1], c[0], c[1]) < rSq) {
              return true;
            }
          }
        }
      }
    }

    if (!opts?.ignoreObstacles && isBlockedByObstacle(x, z, radius)) {
      return true;
    }
    if (!opts?.ignoreRiver && riverEnhancements.isDeepRiver(x, z, Math.max(0.25, radius * 0.55))) {
      return true;
    }
    return false;
  }

  function findSafeSpawn(x, z) {
    if (!isBlocked(x, z, 0.75)) {
      return { x, z, y: getGroundY(x, z) };
    }
    for (let r = 1; r <= 16; r++) {
      const steps = Math.max(12, r * 8);
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (!isBlocked(nx, nz, 0.85)) {
          return { x: nx, z: nz, y: getGroundY(nx, nz) };
        }
      }
    }
    for (let r = 17; r <= 32; r += 2) {
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (!isBlocked(nx, nz, 0.85)) {
          return { x: nx, z: nz, y: getGroundY(nx, nz) };
        }
      }
    }
    return { x: 0, z: -2, y: getGroundY(0, -2) };
  }

  function isOnRoad(x, z, extra = 0) {
    for (let i = 0; i < roadSegments.length; i++) {
      const s = roadSegments[i];
      const hw = s[4] + extra;
      if (distSqPointToSegment(x, z, s[0], s[1], s[2], s[3]) < hw * hw) {
        return true;
      }
    }
    return false;
  }

  // ---------- 7. Instanced Architectural Openings (5 Crisp 128×128 Galician Types) ----------
  const openingTex = createOpeningTextures();
  const openingSpecs = [
    { key: 'galeriaWhite', name: 'GaleriaWhiteOpenings', w: 1.80, h: 2.25, emissiveIntensity: 1.48, roughness: 0.58 },
    { key: 'galeriaGreen', name: 'GaleriaGreenOpenings', w: 1.80, h: 2.25, emissiveIntensity: 1.48, roughness: 0.58 },
    { key: 'balconyIron', name: 'BalconyIronOpenings', w: 1.55, h: 2.20, emissiveIntensity: 1.45, roughness: 0.62 },
    { key: 'windowShutter', name: 'WindowShutterOpenings', w: 1.42, h: 1.52, emissiveIntensity: 1.45, roughness: 0.64 },
    { key: 'door', name: 'DoorAndShopDoors', w: 1.55, h: 2.45, emissiveIntensity: 1.35, roughness: 0.78 },
    { key: 'shopfront', name: 'DoorAndShopFronts', w: 2.55, h: 2.65, emissiveIntensity: 1.65, roughness: 0.62 },
  ];
  const tmpTint = new THREE.Color();
  for (const spec of openingSpecs) {
    const items = openingLists[spec.key];
    if (!items || items.length === 0) continue;
    const tSet = openingTex[spec.key];
    const geo = new THREE.PlaneGeometry(spec.w, spec.h);
    const mat = new THREE.MeshStandardMaterial({
      map: tSet.map,
      emissiveMap: tSet.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: spec.emissiveIntensity,
      alphaTest: 0.5,
      transparent: false,
      roughness: spec.roughness,
      metalness: spec.key === 'balconyIron' ? 0.18 : 0.06,
    });
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    let hasTint = false;
    for (let i = 0; i < items.length; i++) {
      inst.setMatrixAt(i, items[i].matrix);
      if (items[i].tint) {
        tmpTint.setRGB(items[i].tint[0], items[i].tint[1], items[i].tint[2]);
        inst.setColorAt(i, tmpTint);
        hasTint = true;
      } else {
        tmpTint.setRGB(1, 1, 1);
        inst.setColorAt(i, tmpTint);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (hasTint && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.name = spec.name;
    worldGroup.add(inst);
  }

  // ---------- 8. Instanced Warm Streetlamps + Additive Volumetric Mist Cones ----------
  const lampPositions = [];
  const tryAddLamp = (lx, lz, minSpacing = 14) => {
    if (Math.hypot(lx, lz) > 440) return;
    if (isBlocked(lx, lz, 0.55)) return;
    for (let i = 0; i < lampPositions.length; i++) {
      if (Math.hypot(lx - lampPositions[i][0], lz - lampPositions[i][2]) < minSpacing) {
        return;
      }
    }
    lampPositions.push([lx, getGroundY(lx, lz), lz]);
  };

  // Hero lamps around Praza da Constitución, Concello, Iglesia, Taberna, Termas, Shops & Bridge
  [
    [-4.5, 2.5], [4.2, -0.8], [-12.5, 1.0], [-21.5, -9.5], [-31.0, -4.5],
    [25.5, 6.0], [31.5, 10.5], [34.5, -15.5],
    [-112.0, -33.5], [-119.5, -39.0],
    [-64.5, -148.5], [7.5, -165.5], [-26.0, -241.5], [-15.5, -264.5],
    [-150.5, -135.0], [-157.5, -141.0],
  ].forEach(([lx, lz]) => tryAddLamp(lx, lz, 4.5));

  for (const road of roads) {
    if (
      road.type !== 'trunk' &&
      road.type !== 'tertiary' &&
      road.type !== 'residential' &&
      road.type !== 'pedestrian'
    ) {
      continue;
    }
    const pts = road.pts;
    if (!pts || pts.length < 2) continue;
    const style = ROAD_STYLES[road.type] || ROAD_STYLES.residential;
    let accum = 8;
    let side = 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (segLen < 0.5) continue;
      const nx = -(b[1] - a[1]) / segLen;
      const nz = (b[0] - a[0]) / segLen;
      while (accum <= segLen && lampPositions.length < 145) {
        const t = accum / segLen;
        const px = a[0] + (b[0] - a[0]) * t + nx * (style.width * 0.5 + 0.9) * side;
        const pz = a[1] + (b[1] - a[1]) * t + nz * (style.width * 0.5 + 0.9) * side;
        tryAddLamp(px, pz, 14);
        side = -side;
        accum += 19;
      }
      accum -= segLen;
    }
  }

  if (lampPositions.length > 0) {
    const postGeo = new THREE.CylinderGeometry(0.08, 0.14, 4.1, 6);
    postGeo.translate(0, 2.05, 0);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x202630,
      roughness: 0.45,
      metalness: 0.72,
    });

    const globeGeo = new THREE.BoxGeometry(0.42, 0.48, 0.42);
    globeGeo.translate(0, 4.25, 0);
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffb858,
      emissiveIntensity: 2.35,
      roughness: 0.2,
    });

    const coneGeo = new THREE.ConeGeometry(2.35, 4.2, 8, 1, true);
    coneGeo.translate(0, 2.1, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      map: createLampConeTexture(),
      color: 0xffc978,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const nL = lampPositions.length;
    const posts = new THREE.InstancedMesh(postGeo, postMat, nL);
    const globes = new THREE.InstancedMesh(globeGeo, globeMat, nL);
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, nL);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nL; i++) {
      const [x, y, z] = lampPositions[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      globes.setMatrixAt(i, dummy.matrix);
      cones.setMatrixAt(i, dummy.matrix);
      // Register solid hitbox for every cast-iron streetlamp post!
      registerCircleCollider(x, z, 0.34, 'streetlamp');
    }
    posts.instanceMatrix.needsUpdate = true;
    globes.instanceMatrix.needsUpdate = true;
    cones.instanceMatrix.needsUpdate = true;
    posts.name = 'StreetlampPosts';
    globes.name = 'StreetlampGlobes';
    cones.name = 'StreetlampMistCones';
    worldGroup.add(posts, globes, cones);
  }

  // ---------- 9. Trees are rendered 100% via Sprite Stacking in spriteStackedProps.js ----------

  // ---------- 10. Moody Overcast Dusk Sky Dome ----------
  const skyGeo = new THREE.SphereGeometry(640, 16, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 horizon = vec3(0.16, 0.22, 0.31);
        vec3 mid = vec3(0.10, 0.15, 0.23);
        vec3 zenith = vec3(0.05, 0.08, 0.14);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, h));
        col = mix(col, zenith, smoothstep(0.28, 0.85, h));

        // Subtle pixel-quantized drifting storm cloud bands
        vec2 cuv = floor((vDir.xz / (h + 0.28)) * 8.0 + vec2(uTime * 0.05, uTime * 0.02)) / 8.0;
        float cloud = sin(cuv.x * 2.1 + cuv.y * 1.4) * cos(cuv.x * 1.1 - cuv.y * 2.3);
        col += vec3(0.04, 0.05, 0.07) * smoothstep(0.15, 0.85, cloud) * (1.0 - h * 0.55);

        // Faint amber dusk glow low in the west
        float westGlow = max(0.0, dot(normalize(vec3(-0.85, 0.12, -0.35)), vDir));
        col += vec3(0.18, 0.10, 0.05) * pow(westGlow, 5.0) * (1.0 - h * 0.7);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -1000;
  skyDome.frustumCulled = false;
  skyDome.name = 'OvercastSkyDome';
  worldGroup.add(skyDome);

  // ---------- 11. GPU-Wrapped 2,600 Instanced HD-2D Rain Streaks ----------
  const rainGeo = new THREE.PlaneGeometry(0.045, 1.25);
  const rainOffsets = new Float32Array(RAIN_COUNT * 3);
  const rainSeeds = new Float32Array(RAIN_COUNT);
  const rainRng = mulberry32(1337);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainOffsets[i * 3] = rainRng() * 72 - 36;
    rainOffsets[i * 3 + 1] = rainRng() * 34;
    rainOffsets[i * 3 + 2] = rainRng() * 72 - 36;
    rainSeeds[i] = 0.75 + rainRng() * 0.65;
  }
  rainGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(rainOffsets, 3));
  rainGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(rainSeeds, 1));

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFocusPos: sharedUniforms.uFocusPos,
      uRainAlpha: sharedUniforms.uRainAlpha,
      uRainCenter: sharedUniforms.uRainCenter,
      uCameraPos: sharedUniforms.uCameraPos,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uRainAlpha;
      uniform vec3 uRainCenter;
      uniform vec3 uCameraPos;
      varying float vAlpha;

      void main() {
        vec3 box = vec3(72.0, 34.0, 72.0);
        vec3 p = aOffset;
        p.y -= uTime * (19.0 * aSpeed);
        p.x -= uTime * (2.4 * aSpeed);
        vec3 rel = mod(p - uRainCenter + box * 0.5, box) - box * 0.5;
        vec3 worldCenter = uRainCenter + rel;

        // Camera-aligned thin diagonal rain streak
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 streakDir = normalize(vec3(0.12, 1.0, 0.04));
        vec3 worldPos = worldCenter + camRight * position.x + streakDir * (position.y * (0.85 + 0.35 * aSpeed));

        // Fade near camera lens (< 2.8m) and far box edges
        float fadeNearCam = smoothstep(2.8, 6.2, length(worldCenter - uCameraPos));
        float fadeEdge = 1.0 - smoothstep(24.0, 36.0, length(rel.xz));
        vAlpha = (0.24 + 0.16 * uv.y) * fadeEdge * fadeNearCam * uRainAlpha;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        gl_FragColor = vec4(0.68, 0.80, 0.94, vAlpha);
      }
    `,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainMesh.frustumCulled = false;
  rainMesh.name = 'HD2DRainStreaks';
  worldGroup.add(rainMesh);

  // ---------- 12. Landmarks & Glowing Golden Doorway Beacons ----------
  // (10, -2) is verified 100% open in Praza da Constitución with a completely clear
  // 18m southern sightline from the camera (previously (0,-2) sat behind Casa do Concello!).
  const landmarks = {
    plaza: { ...findSafeSpawn(10, -2), label: 'Praza da Constitución' },
    concello: { ...findSafeSpawn(-8, 0.5), label: 'Casa do Concello' },
    iglesia: { ...findSafeSpawn(-27, -6), label: 'Igrexa de Santa María de Baños' },
    taberna: { ...findSafeSpawn(28, 8), label: 'Taberna do Gallo' },
    termas: { ...findSafeSpawn(-116, -36), label: 'Termas de Cuntis' },
    barberia_paco: { ...findSafeSpawn(36, -18), label: 'Barbería de Paco' },
    loteria: { ...findSafeSpawn(-66.8, -151.3), label: 'Lotería A Meiga da Burga' },
    reboredo: { ...findSafeSpawn(5.8, -168.7), label: 'Calzados Reboredo' },
    valenciano: { ...findSafeSpawn(-28.4, -244.5), label: 'Mesón O Valenciano' },
    mercamas: { ...findSafeSpawn(-17.8, -268.0), label: 'Supermercado Mercamas' },
    puente: { ...findSafeSpawn(-153.95, -138.4), label: 'Ponte do Río Gallo' },
  };

  const beaconRingTex = createBeaconRingTexture('#ffd166');
  const beaconWallTex = createVerticalFadeTexture('#ffcb5c');
  const puenteRingTex = createBeaconRingTexture('#6fd3ff');
  const beacons = [];

  function addDoorwayBeacon(lm, colorHex, ringTex, withCylinder = true) {
    const g = new THREE.Group();
    g.position.set(lm.x, lm.y + 0.16, lm.z);

    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), ringMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);

    let halo = null;
    if (withCylinder) {
      const haloMat = new THREE.MeshBasicMaterial({
        map: beaconWallTex,
        color: colorHex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      halo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.05, 1.35, 12, 1, true),
        haloMat
      );
      halo.position.y = 0.68;
      g.add(halo);
    }

    const orbGeo = new THREE.OctahedronGeometry(0.14, 0);
    const orbMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
    });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.y = 1.6;
    g.add(orb);

    worldGroup.add(g);
    beacons.push({ ring, halo, orb, phase: beacons.length * 1.4 });
  }

  addDoorwayBeacon(landmarks.concello, 0xffd166, beaconRingTex, true);
  addDoorwayBeacon(landmarks.iglesia, 0xffd166, beaconRingTex, true);
  addDoorwayBeacon(landmarks.taberna, 0xffd166, beaconRingTex, true);
  addDoorwayBeacon(landmarks.termas, 0x52f2e8, puenteRingTex, true);
  addDoorwayBeacon(landmarks.barberia_paco, 0xff7b7b, beaconRingTex, true);
  addDoorwayBeacon(landmarks.loteria, 0x4ea8ff, puenteRingTex, true);
  addDoorwayBeacon(landmarks.reboredo, 0xffd166, beaconRingTex, true);
  addDoorwayBeacon(landmarks.valenciano, 0xffb347, beaconRingTex, true);
  addDoorwayBeacon(landmarks.mercamas, 0x6ee787, beaconRingTex, true);
  addDoorwayBeacon(landmarks.puente, 0x6fd3ff, puenteRingTex, false);

  // Subtle warm local point lights on hero landmarks for shimmering wet cobbles
  const heroLights = [
    { pos: landmarks.concello, color: 0xffb860, intensity: 14, base: 14 },
    { pos: landmarks.iglesia, color: 0xffc070, intensity: 13, base: 13 },
    { pos: landmarks.taberna, color: 0xffa850, intensity: 12, base: 12 },
    { pos: landmarks.termas, color: 0x8ad9ff, intensity: 11, base: 11 },
  ].map((cfg, idx) => {
    const l = new THREE.PointLight(cfg.color, cfg.intensity, 30, 1.6);
    l.position.set(cfg.pos.x, cfg.pos.y + 4.4, cfg.pos.z);
    worldGroup.add(l);
    return { light: l, base: cfg.base, phase: idx * 2.1 };
  });

  // Soft thermal steam glow hovering near Termas de Cuntis
  const steamGeo = new THREE.PlaneGeometry(8.5, 4.2);
  const steamMat = new THREE.MeshBasicMaterial({
    map: createVerticalFadeTexture('#c8ecff'),
    color: 0xaadfff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const termasSteam = new THREE.Mesh(steamGeo, steamMat);
  termasSteam.position.set(landmarks.termas.x + 2, landmarks.termas.y + 2.0, landmarks.termas.z - 2);
  worldGroup.add(termasSteam);

  // Build crisp reflection light catalog (hero brass lantern + all streetlamps + hero landmark lights)
  const playerReflectionLight = {
    x: landmarks.plaza.x,
    y: landmarks.plaza.y + 1.55,
    z: landmarks.plaza.z,
    r: 0.42,
    g: 0.28,
    b: 0.12,
  };
  const allReflectionLights = [playerReflectionLight];
  for (let i = 0; i < lampPositions.length; i++) {
    const [lx, ly, lz] = lampPositions[i];
    allReflectionLights.push({
      x: lx,
      y: ly + 4.25,
      z: lz,
      r: 1.0,
      g: 0.78,
      b: 0.44,
    });
  }
  for (const hl of heroLights) {
    const p = hl.light.position;
    const c = hl.light.color;
    allReflectionLights.push({
      x: p.x,
      y: p.y,
      z: p.z,
      r: c.r,
      g: c.g,
      b: c.b,
    });
  }
  updateNearestReflectionLights(reflectionUniforms, allReflectionLights, landmarks.plaza);

  // Crisp pixel-art water splash ripples when Brais walks over wet streets/plazas
  const footstepRipples = createFootstepRippleSystem(worldGroup);
  function spawnFootstepRipple(x, z) {
    footstepRipples.spawn(x, getGroundY(x, z) + 0.145, z, 0x9fe0ff);
  }

  // ---------- 13. Update, Dynamic Zoom Fog, Camera-Adaptive Rain & Frustum Culling ----------
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();
  const camForward = new THREE.Vector3();
  const rainMid = new THREE.Vector3();
  const rainRayPt = new THREE.Vector3();
  const rainOffset = new THREE.Vector3();
  let lastCamDist = 16.5;

  function rainAlphaFromMetric(metric) {
    const t = clamp((metric - 18) / (56 - 18), 0, 1);
    const smooth = t * t * (3 - 2 * t);
    return 1.0 + (0.08 - 1.0) * smooth;
  }

  function setCameraDistance(dist) {
    if (!Number.isFinite(dist)) return;
    lastCamDist = dist;
    const t = clamp((dist - 15) / (95 - 15), 0, 1);
    const eased = t * (2 - t);
    if (scene.fog && scene.fog.isFogExp2) {
      scene.fog.density = 0.0052 + (0.0014 - 0.0052) * eased;
    }
    sharedUniforms.uRainAlpha.value = rainAlphaFromMetric(dist);
    const fp = sharedUniforms.uFocusPos.value;
    skyDome.position.set(fp.x, fp.y, fp.z);
  }

  function update(dt, elapsed, focusPos, camera = null) {
    const t = typeof elapsed === 'number' ? elapsed : sharedUniforms.uTime.value + (dt || 0);
    sharedUniforms.uTime.value = t;

    const fp = sharedUniforms.uFocusPos.value;
    if (focusPos) {
      fp.set(focusPos.x, focusPos.y, focusPos.z);
      skyDome.position.set(fp.x, fp.y, fp.z);
      playerReflectionLight.x = fp.x;
      playerReflectionLight.y = fp.y + 1.55;
      playerReflectionLight.z = fp.z;
      updateNearestReflectionLights(reflectionUniforms, allReflectionLights, fp);
    }

    riverEnhancements.update(dt || 0, t);
    footstepRipples.update(dt || 0);

    if (camera && camera.position) {
      if (camera.updateMatrixWorld) camera.updateMatrixWorld();
      sharedUniforms.uCameraPos.value.copy(camera.position);

      const dx = camera.position.x - fp.x;
      const dz = camera.position.z - fp.z;
      const horizDist = Math.hypot(dx, dz);
      const camHeight = Math.max(0, camera.position.y - fp.y);
      const rainMetric = Math.max(horizDist, camHeight * 1.1);
      sharedUniforms.uRainAlpha.value = rainAlphaFromMetric(rainMetric);

      // Wrap rain volume along the camera's forward look ray, clamped near midpoint(cam, focus)
      rainMid.addVectors(camera.position, fp).multiplyScalar(0.5);
      camera.getWorldDirection(camForward);
      if (camForward.lengthSq() > 1e-6) {
        camForward.normalize();
        const rayDist = clamp(camera.position.distanceTo(fp) * 0.55, 6.0, 28.0);
        rainRayPt.copy(camera.position).addScaledVector(camForward, rayDist);
        rainOffset.subVectors(rainRayPt, rainMid);
        if (rainOffset.lengthSq() > 100.0) {
          rainOffset.setLength(10.0);
        }
        sharedUniforms.uRainCenter.value.copy(rainMid).add(rainOffset);
      } else {
        sharedUniforms.uRainCenter.value.copy(rainMid);
      }
    } else {
      sharedUniforms.uRainAlpha.value = rainAlphaFromMetric(lastCamDist);
      sharedUniforms.uRainCenter.value.set(fp.x, fp.y + 6.0, fp.z);
    }

    for (const b of beacons) {
      const pulse = 1.0 + Math.sin(t * 2.8 + b.phase) * 0.08;
      b.ring.scale.set(pulse, pulse, 1);
      b.ring.rotation.z = t * 0.45 + b.phase;
      b.ring.material.opacity = 0.72 + Math.sin(t * 3.4 + b.phase) * 0.22;
      if (b.halo) {
        b.halo.material.opacity = 0.30 + Math.sin(t * 2.4 + b.phase) * 0.12;
      }
      b.orb.position.y = 1.55 + Math.sin(t * 3.1 + b.phase) * 0.22;
      b.orb.rotation.y = t * 1.9 + b.phase;
    }

    for (const hl of heroLights) {
      hl.light.intensity =
        hl.base +
        Math.sin(t * 4.3 + hl.phase) * 1.1 +
        Math.sin(t * 9.7 + hl.phase * 1.7) * 0.45;
    }

    termasSteam.position.y = landmarks.termas.y + 2.0 + Math.sin(t * 0.8) * 0.35;
    termasSteam.material.opacity = 0.11 + Math.sin(t * 1.2) * 0.04;
    termasSteam.rotation.y = t * 0.08;
  }

  function updateFrustumCulling(camera) {
    if (!camera) return;
    projScreenMatrix.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    frustum.setFromProjectionMatrix(projScreenMatrix);
    for (let i = 0; i < chunks.length; i++) {
      chunks[i].group.visible = frustum.intersectsBox(chunks[i].box);
    }
  }

  return {
    worldGroup,
    groundMeshes,
    getGroundY,
    isBlocked,
    findSafeSpawn,
    registerCircleCollider,
    registerBoxCollider,
    isDeepRiver: riverEnhancements.isDeepRiver,
    spawnFootstepRipple,
    registeredObstacles,
    landmarks,
    setCameraDistance,
    update,
    updateFrustumCulling,
  };
}
