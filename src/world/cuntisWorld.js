import * as THREE from 'three';

const BOUNDS_LIMIT = 465;
const CHUNK_SIZE = 100;
const COLLISION_CELL = 16;
const FLOOR_HEIGHT = 3.1;
const RAIN_COUNT = 2600;
const MAX_WINDOWS = 3200;
const MAX_TREES = 340;

const ROAD_STYLES = {
  trunk: { width: 7.4, surface: 'asphalt', yOff: 0.09 },
  tertiary: { width: 6.0, surface: 'asphalt', yOff: 0.09 },
  residential: { width: 4.5, surface: 'asphalt', yOff: 0.08 },
  unclassified: { width: 4.2, surface: 'asphalt', yOff: 0.08 },
  living_street: { width: 4.0, surface: 'cobble', yOff: 0.11 },
  pedestrian: { width: 4.2, surface: 'cobble', yOff: 0.12 },
  service: { width: 3.1, surface: 'asphalt', yOff: 0.075 },
  track: { width: 2.8, surface: 'asphalt', yOff: 0.07 },
  footway: { width: 2.2, surface: 'cobble', yOff: 0.10 },
  path: { width: 2.0, surface: 'cobble', yOff: 0.09 },
  cycleway: { width: 2.4, surface: 'cobble', yOff: 0.10 },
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

// ---------- Crisp 256×256 pixel-art PBR texture synthesis ----------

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

function upscalePixelCanvas(srcCanvas, targetSize = 256) {
  const out = document.createElement('canvas');
  out.width = targetSize;
  out.height = targetSize;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcCanvas, 0, 0, targetSize, targetSize);
  return out;
}

function makePixelTexture(canvas, colorSpace, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildPBRSet(seed, paintFn, normalStrength = 2.6, repeatX = 1, repeatY = 1) {
  const base = 64;
  const albedoC = document.createElement('canvas');
  albedoC.width = base;
  albedoC.height = base;
  const roughC = document.createElement('canvas');
  roughC.width = base;
  roughC.height = base;
  const ctxA = albedoC.getContext('2d');
  const ctxR = roughC.getContext('2d');
  const imgA = ctxA.createImageData(base, base);
  const imgR = ctxR.createImageData(base, base);
  const heights = new Float32Array(base * base);
  const rng = mulberry32(seed);

  for (let y = 0; y < base; y++) {
    for (let x = 0; x < base; x++) {
      const i = y * base + x;
      const p = paintFn(x, y, base, rng);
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
  const normalC = createSobelNormalCanvas(heights, base, normalStrength);

  return {
    map: makePixelTexture(upscalePixelCanvas(albedoC, 256), THREE.SRGBColorSpace, repeatX, repeatY),
    normalMap: makePixelTexture(upscalePixelCanvas(normalC, 256), THREE.NoColorSpace, repeatX, repeatY),
    roughnessMap: makePixelTexture(upscalePixelCanvas(roughC, 256), THREE.NoColorSpace, repeatX, repeatY),
  };
}

function createProceduralTextureLibrary() {
  const granite = buildPBRSet(101, (x, y, s, rng) => {
    const rowH = 8;
    const row = Math.floor(y / rowH);
    const offset = (row % 2) * 8;
    const lx = (x + offset) % 16;
    const ly = y % rowH;
    const mortar = lx === 0 || ly === 0;
    const blockHash = ((row * 31 + Math.floor((x + offset) / 16) * 17) & 7) / 7;
    const n = (rng() - 0.5) * 18;
    if (mortar) {
      return { r: 62 + n * 0.4, g: 64 + n * 0.4, b: 60 + n * 0.3, rough: 0.92, h: 0.15 };
    }
    const moss = y > 48 && rng() < 0.14;
    if (moss) {
      return { r: 68 + n * 0.5, g: 88 + n * 0.6, b: 62 + n * 0.4, rough: 0.88, h: 0.55 };
    }
    const base = 118 + (blockHash - 0.5) * 28 + n;
    return { r: base + 4, g: base + 1, b: base - 5, rough: 0.78 + (rng() - 0.5) * 0.1, h: 0.78 + n * 0.005 };
  }, 3.1);

  const stucco = buildPBRSet(202, (x, y, s, rng) => {
    const streak = Math.sin(x * 0.38) * 6 + Math.sin(x * 1.1) * 3;
    const damp = y < 10 ? 0.82 : y > 54 ? 0.86 : 1.0;
    const n = (rng() - 0.5) * 14;
    const r = (176 + streak + n) * damp;
    const g = (169 + streak + n) * damp;
    const b = (154 + streak * 0.8 + n) * damp;
    const speck = rng() < 0.04 ? -0.18 : 0;
    return { r, g, b, rough: 0.84 + speck * -0.4, h: 0.6 + speck + n * 0.006 };
  }, 1.4);

  const roofTile = buildPBRSet(303, (x, y, s, rng) => {
    const col = x % 8;
    const row = Math.floor(y / 8);
    const ly = y % 8;
    const arc = Math.sin((col / 7) * Math.PI);
    const seam = col === 0 || ly === 0;
    const tint = ((row * 13 + Math.floor(x / 8) * 7) & 7) * 3 - 10;
    const n = (rng() - 0.5) * 12;
    if (seam) return { r: 64, g: 38, b: 32, rough: 0.72, h: 0.12 };
    return {
      r: 138 + arc * 26 + tint + n,
      g: 68 + arc * 16 + tint * 0.5 + n * 0.6,
      b: 50 + arc * 8 + n * 0.5,
      rough: 0.42 + (1 - arc) * 0.25,
      h: 0.28 + arc * 0.72 - ly * 0.03,
    };
  }, 3.6);

  const roofTileBright = buildPBRSet(304, (x, y, s, rng) => {
    const col = x % 8;
    const row = Math.floor(y / 8);
    const ly = y % 8;
    const arc = Math.sin((col / 7) * Math.PI);
    const seam = col === 0 || ly === 0;
    const tint = ((row * 11 + Math.floor(x / 8) * 5) & 7) * 3 - 9;
    const n = (rng() - 0.5) * 10;
    if (seam) return { r: 88, g: 44, b: 30, rough: 0.66, h: 0.12 };
    return {
      r: 174 + arc * 32 + tint + n,
      g: 84 + arc * 22 + tint * 0.6 + n * 0.6,
      b: 52 + arc * 10 + n * 0.5,
      rough: 0.34 + (1 - arc) * 0.20,
      h: 0.30 + arc * 0.70 - ly * 0.03,
    };
  }, 3.7);

  const roofTileAged = buildPBRSet(305, (x, y, s, rng) => {
    const col = x % 8;
    const row = Math.floor(y / 8);
    const ly = y % 8;
    const arc = Math.sin((col / 7) * Math.PI);
    const seam = col === 0 || ly === 0;
    const tint = ((row * 17 + Math.floor(x / 8) * 13) & 7) * 3.5 - 12;
    const soot = Math.sin(x * 0.58 + row * 0.7) * 7;
    const n = (rng() - 0.5) * 14;
    if (seam) return { r: 34, g: 23, b: 21, rough: 0.80, h: 0.10 };
    return {
      r: 86 + arc * 16 + tint + soot + n,
      g: 54 + arc * 11 + tint * 0.65 + soot * 0.7 + n * 0.7,
      b: 46 + arc * 8 + tint * 0.45 + soot * 0.6 + n * 0.6,
      rough: 0.50 + (1 - arc) * 0.26,
      h: 0.25 + arc * 0.70 - ly * 0.035,
    };
  }, 3.8);

  const roofTileMossy = buildPBRSet(306, (x, y, s, rng) => {
    const col = x % 8;
    const row = Math.floor(y / 8);
    const ly = y % 8;
    const arc = Math.sin((col / 7) * Math.PI);
    const seam = col === 0 || ly === 0;
    const tint = ((row * 13 + Math.floor(x / 8) * 9) & 7) * 3 - 10;
    const n = (rng() - 0.5) * 12;
    const mossCluster =
      Math.sin(x * 0.31 + y * 0.19) * Math.cos(x * 0.17 - y * 0.29) +
      (col <= 1 || col === 7 || ly >= 6 ? 0.46 : -0.16) +
      (rng() - 0.5) * 0.24;
    if (mossCluster > 0.38) {
      return {
        r: 58 + (rng() - 0.5) * 18,
        g: 98 + (rng() - 0.5) * 26 + (ly >= 6 ? 12 : 0),
        b: 44 + (rng() - 0.5) * 14,
        rough: 0.86,
        h: seam ? 0.42 : 0.62 + rng() * 0.18,
      };
    }
    if (seam) return { r: 44, g: 36, b: 26, rough: 0.78, h: 0.12 };
    return {
      r: 112 + arc * 20 + tint + n,
      g: 66 + arc * 12 + tint * 0.5 + n * 0.6,
      b: 46 + arc * 8 + n * 0.5,
      rough: 0.44 + (1 - arc) * 0.24,
      h: 0.28 + arc * 0.68 - ly * 0.03,
    };
  }, 3.9);

  const roofSlate = buildPBRSet(404, (x, y, s, rng) => {
    const row = Math.floor(y / 8);
    const lx = (x + (row % 2) * 4) % 8;
    const ly = y % 8;
    const seam = lx === 0 || ly === 0;
    const shade = ((row * 19 + Math.floor((x + (row % 2) * 4) / 8) * 11) & 7) * 2.5 - 8;
    const n = (rng() - 0.5) * 9;
    if (seam) return { r: 28, g: 34, b: 44, rough: 0.55, h: 0.18 };
    return {
      r: 58 + shade + n,
      g: 67 + shade + n,
      b: 82 + shade + n,
      rough: 0.34 + (rng() - 0.5) * 0.1,
      h: 0.65 + ly * 0.035,
    };
  }, 2.8);

  const roofZinc = buildPBRSet(505, (x, y, s, rng) => {
    const rib = Math.sin((x / 4) * Math.PI * 2);
    const seamY = y % 32 === 0;
    const n = (rng() - 0.5) * 10;
    const v = 96 + rib * 16 + (seamY ? -24 : 0) + n;
    return {
      r: v - 4,
      g: v + 1,
      b: v + 8,
      rough: 0.38 + (seamY ? 0.25 : 0),
      h: 0.5 + rib * 0.42 - (seamY ? 0.2 : 0),
    };
  }, 2.4);

  const puddleMask = (x, y, s) => {
    const nx = x / s;
    const ny = y / s;
    const wave =
      Math.sin(nx * Math.PI * 2 * 1.0 + 0.5) * Math.cos(ny * Math.PI * 2 * 1.0 - 0.2) +
      0.55 * Math.sin((nx + ny) * Math.PI * 2 * 2.0 + 1.1) +
      0.35 * Math.cos((nx * 2.0 - ny) * Math.PI * 2 * 1.0);
    return wave > 0.62;
  };

  const wetAsphalt = buildPBRSet(606, (x, y, s, rng) => {
    const puddle = puddleMask(x, y, s);
    const n = (rng() - 0.5) * 14;
    if (puddle) {
      return { r: 28 + n * 0.3, g: 34 + n * 0.3, b: 44 + n * 0.3, rough: 0.06, h: 0.32 };
    }
    const base = 42 + n;
    return { r: base, g: base + 2, b: base + 6, rough: 0.46 + (rng() - 0.5) * 0.14, h: 0.52 + n * 0.008 };
  }, 1.8);

  const wetCobble = buildPBRSet(707, (x, y, s, rng) => {
    const puddle = puddleMask(x + 12, y + 7, s);
    const row = Math.floor(y / 8);
    const lx = (x + (row % 2) * 4) % 8;
    const ly = y % 8;
    const mortar = lx === 0 || ly === 0;
    const tone = ((row * 17 + Math.floor((x + (row % 2) * 4) / 8) * 23) & 7) * 4 - 14;
    const n = (rng() - 0.5) * 10;
    if (mortar) {
      return { r: 28, g: 32, b: 38, rough: 0.14, h: 0.12 };
    }
    if (puddle) {
      return { r: 52 + tone * 0.5, g: 58 + tone * 0.5, b: 68 + tone * 0.5, rough: 0.06, h: 0.52 };
    }
    return {
      r: 78 + tone + n,
      g: 80 + tone + n,
      b: 86 + tone + n,
      rough: 0.32 + (rng() - 0.5) * 0.12,
      h: 0.78 + n * 0.005,
    };
  }, 3.2);

  return {
    granite,
    stucco,
    roofTile,
    roofTileBright,
    roofTileAged,
    roofTileMossy,
    roofSlate,
    roofZinc,
    wetAsphalt,
    wetCobble,
  };
}

function createWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 24;
  const ctx = c.getContext('2d');
  // Outer dark granite lintel/frame
  ctx.fillStyle = '#2c2620';
  ctx.fillRect(0, 0, 16, 24);
  // Warm cream Galician galería wood trim
  ctx.fillStyle = '#c8bfb0';
  ctx.fillRect(1, 1, 14, 22);
  // Glowing amber glass panes
  const grad = ctx.createLinearGradient(0, 2, 0, 22);
  grad.addColorStop(0, '#ffe7a6');
  grad.addColorStop(0.55, '#ffb95e');
  grad.addColorStop(1, '#d97a32');
  ctx.fillStyle = grad;
  ctx.fillRect(2, 2, 12, 20);
  // Galería muntin bars
  ctx.fillStyle = '#403428';
  ctx.fillRect(7, 2, 2, 20);
  ctx.fillRect(2, 8, 12, 1);
  ctx.fillRect(2, 15, 12, 1);
  // Tiny diagonal bright specular pixel
  ctx.fillStyle = '#fff5d6';
  ctx.fillRect(3, 3, 2, 2);
  ctx.fillRect(10, 4, 2, 1);
  // Window sill
  ctx.fillStyle = '#6c6860';
  ctx.fillRect(0, 22, 16, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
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

function attachRainRippleShader(material, sharedUniforms, isWater = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRainWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vRainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying vec3 vRainWorldPos;
         float rainHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }
         float rainRipples(vec2 uv, float t) {
           vec2 cell = floor(uv);
           vec2 f = fract(uv) - 0.5;
           float h = rainHash(cell);
           float phase = fract(t * 1.15 + h);
           float radius = phase * 0.44;
           float ring = 1.0 - smoothstep(0.0, 0.085, abs(length(f) - radius));
           return ring * (1.0 - phase) * step(0.35, h);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec2 qPos = floor(vRainWorldPos.xz * 4.0) / 4.0;
         float rip = rainRipples(qPos * 0.42, uTime) + rainRipples(qPos * 0.65 + vec2(3.7, 1.9), uTime * 1.07);
         roughnessFactor = clamp(roughnessFactor - rip * 0.25, 0.04, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         ${
           isWater
             ? `float flow = sin(vRainWorldPos.x * 0.35 + uTime * 1.3) * cos(vRainWorldPos.z * 0.28 - uTime * 1.7);
                float caustic = smoothstep(0.45, 0.95, flow * 0.5 + 0.5);
                totalEmissiveRadiance += vec3(0.05, 0.16, 0.24) * caustic + vec3(0.18, 0.28, 0.38) * rip;`
             : `totalEmissiveRadiance += vec3(0.09, 0.13, 0.18) * rip;`
         }`
      );
  };
  material.customProgramCacheKey = () => (isWater ? 'cuntis-water-ripple-v1' : 'cuntis-road-ripple-v1');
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

  // Moody Galician dusk atmosphere (dynamically clears with zoom via setCameraDistance)
  scene.background = new THREE.Color(0x1a2434);
  scene.fog = new THREE.FogExp2(0x1e2838, 0.0052);

  const sharedUniforms = {
    uTime: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 10, 0) },
  };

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
        roughness: 0.55,
        metalness: 0.08,
      });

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

  const materials = {
    granite: new THREE.MeshStandardMaterial({
      ...pbr.granite,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.05,
      normalScale: new THREE.Vector2(0.95, 0.95),
    }),
    stucco: new THREE.MeshStandardMaterial({
      ...pbr.stucco,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.6, 0.6),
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
      ...pbr.wetAsphalt,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.22,
      normalScale: new THREE.Vector2(0.7, 0.7),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    wetCobble: new THREE.MeshStandardMaterial({
      ...pbr.wetCobble,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.18,
      normalScale: new THREE.Vector2(1.05, 1.05),
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    river: new THREE.MeshStandardMaterial({
      color: 0x16384a,
      emissive: 0x0b2533,
      emissiveIntensity: 0.78,
      roughness: 0.08,
      metalness: 0.48,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    pool: new THREE.MeshStandardMaterial({
      color: 0x1e6f8c,
      emissive: 0x105470,
      emissiveIntensity: 0.9,
      roughness: 0.06,
      metalness: 0.35,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    areaTint: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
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

  attachRainRippleShader(materials.wetAsphalt, sharedUniforms, false);
  attachRainRippleShader(materials.wetCobble, sharedUniforms, false);
  attachRainRippleShader(materials.river, sharedUniforms, true);
  attachRainRippleShader(materials.pool, sharedUniforms, true);

  // ---------- 4. Wet OSM Roads, Bridges & Río Gallo ----------
  const asphaltBucket = createBucket();
  const cobbleBucket = createBucket();
  const bridgeParapetBucket = createBucket();
  const roadSegments = []; // For keeping trees/lamps out of roads

  const roads = osmData?.roads || [];
  for (const road of roads) {
    const pts = road.pts;
    if (!pts || pts.length < 2) continue;

    const style = ROAD_STYLES[road.type] || ROAD_STYLES.residential;
    const isBridge = road.bridge === 'yes';
    const nearPlaza = pts.some(([x, z]) => Math.hypot(x, z + 2) < 58);
    const useCobble =
      style.surface === 'cobble' ||
      (nearPlaza && road.type !== 'trunk' && road.type !== 'tertiary');
    const yOff = isBridge ? 0.28 : style.yOff;
    const bucket = useCobble ? cobbleBucket : asphaltBucket;
    const color = useCobble ? [0.92, 0.94, 0.98] : [0.85, 0.88, 0.94];
    addPolylineRibbon(
      bucket,
      pts,
      style.width,
      getGroundY,
      yOff,
      useCobble ? 4.5 : 8.0,
      color,
      9,
      isBridge ? bridgeParapetBucket : null
    );

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.hypot(a[0], a[1]) < 520 || Math.hypot(b[0], b[1]) < 520) {
        roadSegments.push([a[0], a[1], b[0], b[1], style.width * 0.5 + 1.1]);
      }
    }
  }

  const roadsGroup = new THREE.Group();
  roadsGroup.name = 'WetRoadsAndRiver';
  worldGroup.add(roadsGroup);

  const asphaltGeo = bucketToGeometry(asphaltBucket);
  if (asphaltGeo) {
    const m = new THREE.Mesh(asphaltGeo, materials.wetAsphalt);
    m.receiveShadow = true;
    roadsGroup.add(m);
  }
  const cobbleGeo = bucketToGeometry(cobbleBucket);
  if (cobbleGeo) {
    const m = new THREE.Mesh(cobbleGeo, materials.wetCobble);
    m.receiveShadow = true;
    roadsGroup.add(m);
  }
  const parapetGeo = bucketToGeometry(bridgeParapetBucket);
  if (parapetGeo) {
    const m = new THREE.Mesh(parapetGeo, materials.granite);
    m.castShadow = true;
    m.receiveShadow = true;
    roadsGroup.add(m);
  }

  // Río Gallo waterway ribbons + ALL 28 OSM landuse/water/park areas
  const riverBucket = createBucket();
  const poolBucket = createBucket();
  const areasBucket = createBucket();
  const residentialAreaBucket = createBucket();
  const riverBankPoints = [];
  const waterways = osmData?.waterways || [];
  for (const w of waterways) {
    const pts = w.pts;
    if (!pts || pts.length < 2) continue;
    addPolylineRibbon(
      riverBucket,
      pts,
      w.type === 'stream' ? 4.2 : 8.2,
      getGroundY,
      0.06,
      10,
      [0.9, 0.96, 1.0],
      8
    );
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.hypot(a[0], a[1]) < 490 || Math.hypot(b[0], b[1]) < 490) {
        riverBankPoints.push([a[0], a[1], b[0], b[1]]);
      }
    }
  }

  const AREA_COLORS = {
    park: [0.32, 0.56, 0.30],
    recreation_ground: [0.34, 0.58, 0.36],
    grass: [0.36, 0.54, 0.28],
    farmland: [0.58, 0.52, 0.30],
    sports_centre: [0.46, 0.54, 0.62],
    pitch: [0.24, 0.62, 0.34],
    playground: [0.72, 0.56, 0.34],
    cemetery: [0.56, 0.58, 0.62],
    bandstand: [0.76, 0.72, 0.64],
    residential: [0.72, 0.68, 0.62],
  };
  for (const area of osmData?.areas || []) {
    const pts = area.pts;
    if (!pts || pts.length < 3) continue;
    if (area.kind === 'water') {
      addAreaPolygon(riverBucket, pts, getGroundY, 0.06, 10, [0.9, 0.96, 1.0], 20, 2);
    } else if (area.kind === 'swimming_pool') {
      addAreaPolygon(poolBucket, pts, getGroundY, 0.08, 6, [0.85, 0.98, 1.0], 14, 1);
    } else if (area.kind === 'residential') {
      addAreaPolygon(residentialAreaBucket, pts, getGroundY, 0.03, 24, AREA_COLORS.residential, 48, 2);
    } else {
      const col = AREA_COLORS[area.kind] || [0.42, 0.50, 0.44];
      addAreaPolygon(areasBucket, pts, getGroundY, 0.045, 16, col, 34, 2);
    }
  }

  const riverGeo = bucketToGeometry(riverBucket);
  if (riverGeo) {
    const riverMesh = new THREE.Mesh(riverGeo, materials.river);
    riverMesh.receiveShadow = true;
    roadsGroup.add(riverMesh);
  }
  const poolGeo = bucketToGeometry(poolBucket);
  if (poolGeo) {
    const poolMesh = new THREE.Mesh(poolGeo, materials.pool);
    poolMesh.receiveShadow = true;
    poolMesh.name = 'OSMSwimmingPools';
    roadsGroup.add(poolMesh);
  }
  const areasGeo = bucketToGeometry(areasBucket);
  if (areasGeo) {
    const areasMesh = new THREE.Mesh(areasGeo, materials.areaTint);
    areasMesh.receiveShadow = true;
    areasMesh.name = 'OSMAreasOverlay';
    roadsGroup.add(areasMesh);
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

  const chunkMap = new Map();
  function getChunk(cx, cz) {
    const key = `${cx},${cz}`;
    let ch = chunkMap.get(key);
    if (!ch) {
      const group = new THREE.Group();
      group.name = `BuildingChunk_${cx}_${cz}`;
      ch = {
        key,
        group,
        box: new THREE.Box3(),
        buckets: {
          granite: createBucket(),
          stucco: createBucket(),
          roofTile: createBucket(),
          roofTileBright: createBucket(),
          roofTileAged: createBucket(),
          roofTileMossy: createBucket(),
          roofSlate: createBucket(),
          roofZinc: createBucket(),
        },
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

  const windowMatrices = [];
  const winDummy = new THREE.Object3D();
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
    const wallKey =
      isHero || distCenter < 95 || (bHash & 15) < 7 ? 'granite' : 'stucco';
    const wallBucket = chunk.buckets[wallKey];

    // Subtle Galician palette variation per building via vertex colors
    const tintR = wallKey === 'granite' ? 0.88 + ((bHash % 19) / 19) * 0.2 : 0.82 + ((bHash % 23) / 23) * 0.24;
    const tintG = wallKey === 'granite' ? 0.88 + (((bHash >> 4) % 17) / 17) * 0.18 : 0.81 + (((bHash >> 4) % 19) / 19) * 0.22;
    const tintB = wallKey === 'granite' ? 0.84 + (((bHash >> 8) % 17) / 17) * 0.18 : 0.78 + (((bHash >> 8) % 17) / 17) * 0.18;
    const wallColTop = [tintR, tintG, tintB];
    const wallColBot = [tintR * 0.72, tintG * 0.72, tintB * 0.74];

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

      // Instanced warm glowing Galician windows / galerías
      if (
        !isHero &&
        distCenter < 450 &&
        segLen >= 3.2 &&
        windowMatrices.length < MAX_WINDOWS
      ) {
        const cols = Math.min(5, Math.floor((segLen - 0.8) / 2.9));
        const yaw = Math.atan2(nx, nz);
        const groundAtMid = getGroundY((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5);
        for (let fl = 0; fl < floors; fl++) {
          const wy = groundAtMid + 1.55 + fl * FLOOR_HEIGHT;
          if (wy + 0.85 > yTop) continue;
          for (let ci = 0; ci < cols; ci++) {
            if (windowMatrices.length >= MAX_WINDOWS) break;
            if (rng() > 0.54) continue;
            const t = (ci + 0.5) / cols;
            const wx = p0[0] + dx * t + nx * 0.08;
            const wz = p0[1] + dz * t + nz * 0.08;
            winDummy.position.set(wx, wy, wz);
            winDummy.rotation.set(0, yaw, 0);
            const ws = fl === 0 ? 0.92 : 1.0 + (rng() - 0.5) * 0.08;
            winDummy.scale.set(ws, 1.0, 1.0);
            winDummy.updateMatrix();
            windowMatrices.push(winDummy.matrix.clone());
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

  // ---------- 6. Collision queries & safe spawn ----------
  function isBlocked(x, z, radius = 0.75) {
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

  // ---------- 7. Instanced Glowing Windows ----------
  if (windowMatrices.length > 0) {
    const winTex = createWindowTexture();
    const winGeo = new THREE.PlaneGeometry(0.95, 1.38);
    const winMat = new THREE.MeshStandardMaterial({
      map: winTex,
      emissiveMap: winTex,
      emissive: 0xffb866,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.1,
    });
    const winMesh = new THREE.InstancedMesh(winGeo, winMat, windowMatrices.length);
    for (let i = 0; i < windowMatrices.length; i++) {
      winMesh.setMatrixAt(i, windowMatrices[i]);
    }
    winMesh.instanceMatrix.needsUpdate = true;
    winMesh.name = 'GlowingWindows';
    worldGroup.add(winMesh);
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
    }
    posts.instanceMatrix.needsUpdate = true;
    globes.instanceMatrix.needsUpdate = true;
    cones.instanceMatrix.needsUpdate = true;
    posts.name = 'StreetlampPosts';
    globes.name = 'StreetlampGlobes';
    cones.name = 'StreetlampMistCones';
    worldGroup.add(posts, globes, cones);
  }

  // ---------- 9. Instanced Galician Trees & Pines ----------
  const treeRng = mulberry32(909);
  const treeTransforms = [];
  const tryPlaceTree = (tx, tz) => {
    if (treeTransforms.length >= MAX_TREES) return;
    if (Math.hypot(tx, tz) > 465) return;
    if (isBlocked(tx, tz, 1.9)) return;
    if (isOnRoad(tx, tz, 1.8)) return;
    for (let i = 0; i < treeTransforms.length; i++) {
      if (Math.hypot(tx - treeTransforms[i].x, tz - treeTransforms[i].z) < 6.0) return;
    }
    treeTransforms.push({
      x: tx,
      y: getGroundY(tx, tz) - 0.15,
      z: tz,
      s: 0.8 + treeRng() * 0.65,
      yaw: treeRng() * Math.PI * 2,
      hueShift: treeRng(),
    });
  };

  // Riverbank pines along Río Gallo
  for (const [ax, az, bx, bz] of riverBankPoints) {
    const segLen = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.floor(segLen / 11));
    const nx = -(bz - az) / (segLen || 1);
    const nz = (bx - ax) / (segLen || 1);
    for (let i = 0; i < count; i++) {
      const t = treeRng();
      const side = treeRng() < 0.5 ? -1 : 1;
      const dist = 7.5 + treeRng() * 12;
      tryPlaceTree(
        ax + (bx - ax) * t + nx * side * dist,
        az + (bz - az) * t + nz * side * dist
      );
    }
  }

  // Town green outskirts scatter
  for (let i = 0; i < 640 && treeTransforms.length < MAX_TREES; i++) {
    const ang = treeRng() * Math.PI * 2;
    const rad = 42 + treeRng() * 410;
    tryPlaceTree(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }

  if (treeTransforms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.0, 6);
    trunkGeo.translate(0, 1.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c22,
      roughness: 0.92,
    });

    // Two-tier stylized pine cone merged cleanly for HD-2D silhouette
    const lowCone = new THREE.ConeGeometry(2.3, 3.4, 7);
    lowCone.translate(0, 3.6, 0);
    const highCone = new THREE.ConeGeometry(1.65, 2.9, 7);
    highCone.translate(0, 5.4, 0);
    const canopyPos = new Float32Array(
      lowCone.attributes.position.array.length +
        highCone.attributes.position.array.length
    );
    canopyPos.set(lowCone.attributes.position.array, 0);
    canopyPos.set(
      highCone.attributes.position.array,
      lowCone.attributes.position.array.length
    );
    const canopyNorm = new Float32Array(
      lowCone.attributes.normal.array.length +
        highCone.attributes.normal.array.length
    );
    canopyNorm.set(lowCone.attributes.normal.array, 0);
    canopyNorm.set(
      highCone.attributes.normal.array,
      lowCone.attributes.normal.array.length
    );
    const canopyGeo = new THREE.BufferGeometry();
    canopyGeo.setAttribute('position', new THREE.BufferAttribute(canopyPos, 3));
    canopyGeo.setAttribute('normal', new THREE.BufferAttribute(canopyNorm, 3));
    const idxA = lowCone.index.array;
    const idxB = highCone.index.array;
    const offset = lowCone.attributes.position.count;
    const mergedIdx = new Uint16Array(idxA.length + idxB.length);
    mergedIdx.set(idxA, 0);
    for (let i = 0; i < idxB.length; i++) mergedIdx[idxA.length + i] = idxB[i] + offset;
    canopyGeo.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
    lowCone.dispose();
    highCone.dispose();

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
      flatShading: true,
    });

    const nT = treeTransforms.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nT);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, nT);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    for (let i = 0; i < nT; i++) {
      const tr = treeTransforms[i];
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.yaw, 0);
      dummy.scale.set(tr.s, tr.s * (0.9 + tr.hueShift * 0.25), tr.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);
      tmpCol.setHSL(0.35 + (tr.hueShift - 0.5) * 0.05, 0.32, 0.19 + tr.hueShift * 0.08);
      canopies.setColorAt(i, tmpCol);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;
    trunks.name = 'GalicianTreeTrunks';
    canopies.name = 'GalicianTreeCanopies';
    worldGroup.add(trunks, canopies);
  }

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
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute float aSpeed;
      uniform float uTime;
      uniform vec3 uFocusPos;
      varying float vAlpha;

      void main() {
        vec3 box = vec3(72.0, 34.0, 72.0);
        vec3 p = aOffset;
        p.y -= uTime * (19.0 * aSpeed);
        p.x -= uTime * (2.4 * aSpeed);
        vec3 rel = mod(p - uFocusPos + box * 0.5, box) - box * 0.5;
        vec3 worldCenter = uFocusPos + rel + vec3(0.0, 6.0, 0.0);

        // Camera-aligned thin diagonal rain streak
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 streakDir = normalize(vec3(0.12, 1.0, 0.04));
        vec3 worldPos = worldCenter + camRight * position.x + streakDir * (position.y * (0.85 + 0.35 * aSpeed));

        float fadeEdge = 1.0 - smoothstep(24.0, 36.0, length(rel.xz));
        vAlpha = (0.24 + 0.16 * uv.y) * fadeEdge;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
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

  // ---------- 13. Update, Dynamic Zoom Fog & Frustum Culling ----------
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();

  function setCameraDistance(dist) {
    if (!Number.isFinite(dist)) return;
    const t = clamp((dist - 15) / (95 - 15), 0, 1);
    const eased = t * (2 - t);
    if (scene.fog && scene.fog.isFogExp2) {
      scene.fog.density = 0.0052 + (0.0014 - 0.0052) * eased;
    }
    const fp = sharedUniforms.uFocusPos.value;
    skyDome.position.set(fp.x, fp.y, fp.z);
  }

  function update(dt, elapsed, focusPos) {
    const t = typeof elapsed === 'number' ? elapsed : sharedUniforms.uTime.value + (dt || 0);
    sharedUniforms.uTime.value = t;

    if (focusPos) {
      sharedUniforms.uFocusPos.value.set(focusPos.x, focusPos.y, focusPos.z);
      skyDome.position.set(focusPos.x, focusPos.y, focusPos.z);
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
    landmarks,
    setCameraDistance,
    update,
    updateFrustumCulling,
  };
}
