import * as THREE from 'three';

/**
 * Ground, Wet Reflections, Water & River Enhancements for
 * "O Segredo das Termas" (Cuntis, Pontevedra — HD-2D Pixel Art RPG).
 *
 * Tuned for Intel HD Graphics 5500 / Crostini Linux:
 * - Zero RoomEnvironment, zero MeshPhysicalMaterial transmission, zero planar RT passes.
 * - Native 128×128 procedural pixel-art PBR canvases with NearestFilter & no mipmaps.
 * - Compact, branch-light GLSL shaders compatible with Three.js r170 / WebGL2.
 */

export const MAX_REFLECTION_LIGHTS = 10;

const TEX_SIZE = 128;

// Reusable scratch arrays for zero-allocation nearest-light updates
const _topDistSq = new Float64Array(MAX_REFLECTION_LIGHTS);
const _topIdx = new Int32Array(MAX_REFLECTION_LIGHTS);

// Reusable temp vectors for instanced meshes and updates
const _tmpObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

// ---------- Deterministic PRNG & Seamless Periodic Noise ----------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(ix, iy, seed = 0) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1e-6));
  return t * t * (3 - 2 * t);
}

/**
 * Tileable periodic field using 2π harmonics so puddles and micro-variation
 * wrap seamlessly across 128×128 with zero visible edge seams.
 */
function tileHarmonicField(x, y, size, seed = 1) {
  const u = (x / size) * Math.PI * 2;
  const v = (y / size) * Math.PI * 2;
  const p1 = seed * 1.73;
  const p2 = seed * 2.91;
  const p3 = seed * 4.17;
  let s = 0;
  s += Math.sin(u + p1) * Math.cos(v - p2) * 0.34;
  s += Math.sin(u * 2.0 - v + p2) * 0.24;
  s += Math.cos(v * 2.0 + u + p3) * 0.20;
  s += Math.sin(u * 3.0 + v * 2.0 - p1) * 0.13;
  s += Math.cos(u * 2.0 - v * 3.0 + p3) * 0.09;
  return s * 0.5 + 0.5;
}

function tileValueNoise(x, y, period, size, seed = 1) {
  const fx = (x / size) * period;
  const fy = (y / size) * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const n00 = hash2i(ix0, iy0, seed);
  const n10 = hash2i(ix1, iy0, seed);
  const n01 = hash2i(ix0, iy1, seed);
  const n11 = hash2i(ix1, iy1, seed);
  return lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy);
}

function tilePuddleMask(x, y, size, coverage, seed) {
  // Puddles are generated aperiodically in world space inside attachCrispWetReflectionShader
  // so no repeating puddle pattern ever appears across tiled ground surfaces.
  void x; void y; void size; void coverage; void seed;
  return { f: 1.0, inPuddle: 0.0, rim: 0.0 };
}

function makeCanvas(w = TEX_SIZE, h = TEX_SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function makePixelTexture(canvas, { srgb = true, wrap = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a seamless wrap-around Sobel normal map canvas from a Float32Array heightfield.
 */
function buildSobelNormalCanvas(heights, size, strength = 2.6) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const tc = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const ml = at(x - 1, y);
      const mr = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const bc = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizePBRSet(albedoData, roughData, heights, size = TEX_SIZE, normalStrength = 2.6) {
  const cMap = makeCanvas(size, size);
  const ctxMap = cMap.getContext('2d');
  const imgMap = ctxMap.createImageData(size, size);
  imgMap.data.set(albedoData);
  ctxMap.putImageData(imgMap, 0, 0);

  const cRough = makeCanvas(size, size);
  const ctxRough = cRough.getContext('2d');
  const imgRough = ctxRough.createImageData(size, size);
  imgRough.data.set(roughData);
  ctxRough.putImageData(imgRough, 0, 0);

  const cNormal = buildSobelNormalCanvas(heights, size, normalStrength);

  return {
    map: makePixelTexture(cMap, { srgb: true, wrap: true }),
    normalMap: makePixelTexture(cNormal, { srgb: false, wrap: true }),
    roughnessMap: makePixelTexture(cRough, { srgb: false, wrap: true }),
  };
}

function setRGBA(arr, idx, r, g, b, a = 255) {
  arr[idx] = clamp(Math.round(r), 0, 255);
  arr[idx + 1] = clamp(Math.round(g), 0, 255);
  arr[idx + 2] = clamp(Math.round(b), 0, 255);
  arr[idx + 3] = a;
}

function setRough(arr, idx, rough01) {
  const v = clamp(Math.round(rough01 * 255), 0, 255);
  arr[idx] = v;
  arr[idx + 1] = v;
  arr[idx + 2] = v;
  arr[idx + 3] = 255;
}

function quantizeStep(v, levels) {
  return Math.round(clamp01(v) * levels) / levels;
}

// ---------- 1. Lightweight 128×128 Pixel Twilight CubeTexture ----------

export function createSharpEnvironmentMap() {
  const size = TEX_SIZE;
  const moonDir = new THREE.Vector3(0.28, 0.52, -0.80).normalize();
  const faces = [];

  for (let face = 0; face < 6; face++) {
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let py = 0; py < size; py++) {
      const v = ((py + 0.5) / size) * 2 - 1;
      for (let px = 0; px < size; px++) {
        const u = ((px + 0.5) / size) * 2 - 1;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        switch (face) {
          case 0: dx = 1; dy = -v; dz = -u; break;  // +X
          case 1: dx = -1; dy = -v; dz = u; break;  // -X
          case 2: dx = u; dy = 1; dz = v; break;    // +Y
          case 3: dx = u; dy = -1; dz = -v; break;  // -Y
          case 4: dx = u; dy = -v; dz = 1; break;   // +Z
          case 5: dx = -u; dy = -v; dz = -1; break; // -Z
        }
        const inv = 1 / Math.hypot(dx, dy, dz);
        dx *= inv;
        dy *= inv;
        dz *= inv;

        let r = 0;
        let g = 0;
        let b = 0;

        if (dy >= 0) {
          // Deep indigo zenith -> slate twilight blue -> warm amber horizon band
          const h = dy;
          const band = quantizeStep(Math.pow(1 - h, 1.55), 8);
          r = lerp(12, 34, band);
          g = lerp(22, 56, band);
          b = lerp(52, 96, band);

          // Crisp warm amber streetlamp glow band along the horizon
          const amber = quantizeStep(Math.exp(-h * 9.5), 6);
          r = lerp(r, 188, amber * 0.62);
          g = lerp(g, 118, amber * 0.52);
          b = lerp(b, 62, amber * 0.35);

          // Pixel-painted twilight cumulus/stratus clouds
          const cInv = 1 / (h + 0.24);
          const cx = Math.floor(dx * cInv * 7.5);
          const cz = Math.floor(dz * cInv * 7.5);
          const cn =
            hash2i(cx, cz, 91) * 0.5 +
            Math.sin(cx * 0.42 + cz * 0.28) * 0.25 +
            Math.cos(cz * 0.51 - cx * 0.19) * 0.25;
          if (h > 0.04 && h < 0.78 && cn > 0.56) {
            const rim = cn > 0.72 ? 1 : 0;
            r = lerp(r, rim ? 112 : 44, rim ? 0.65 : 0.7);
            g = lerp(g, rim ? 132 : 58, rim ? 0.65 : 0.7);
            b = lerp(b, rim ? 176 : 92, rim ? 0.65 : 0.7);
          }

          // Sharp pixel stars in high sky
          if (h > 0.28 && hash2i(px + face * 19, py + face * 31, 701) > 0.994) {
            r = 212;
            g = 228;
            b = 255;
          }

          // Bright crisp silver-blue moon disc + tight stepped halo
          const mDot = dx * moonDir.x + dy * moonDir.y + dz * moonDir.z;
          if (mDot > 0.9915) {
            const crater = hash2i(Math.floor(px / 2), Math.floor(py / 2), 313) > 0.65 ? -18 : 0;
            r = 232 + crater;
            g = 242 + crater;
            b = 255;
          } else if (mDot > 0.976) {
            const halo = quantizeStep((mDot - 0.976) / (0.9915 - 0.976), 4);
            r = lerp(r, 178, halo * 0.65);
            g = lerp(g, 204, halo * 0.65);
            b = lerp(b, 248, halo * 0.72);
          }
        } else {
          // Dark damp slate ground bounce + warm distant town-lamp pinpoints
          const gd = clamp01(-dy);
          r = lerp(42, 12, gd);
          g = lerp(34, 18, gd);
          b = lerp(40, 30, gd);
          if (gd < 0.16 && hash2i(Math.floor(dx * 22), Math.floor(dz * 22), 521) > 0.92) {
            r = 236;
            g = 172;
            b = 88;
          }
        }

        const idx = (py * size + px) * 4;
        setRGBA(data, idx, r, g, b, 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    faces.push(canvas);
  }

  const cubeTex = new THREE.CubeTexture(faces);
  cubeTex.colorSpace = THREE.SRGBColorSpace;
  cubeTex.magFilter = THREE.NearestFilter;
  cubeTex.minFilter = THREE.NearestFilter;
  cubeTex.generateMipmaps = false;
  cubeTex.needsUpdate = true;
  return cubeTex;
}

// ---------- 2. Native 128×128 Galician Pixel-Art Ground PBR Library ----------

function buildWetAsphaltSet(variant = 'main') {
  const isVillage = variant === 'village';
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);
  const coverage = isVillage ? 0.34 : 0.38;
  const seed = isVillage ? 29 : 11;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, seed + 3);
      const g2 = hash2i(Math.floor(x / 2), Math.floor(y / 2), seed + 7);
      const macro = tileHarmonicField(x, y, size, seed + 5);

      // Subtle vertical tire-wear lanes
      const laneWear = Math.exp(-Math.pow((x - 34) / 14, 2)) + Math.exp(-Math.pow((x - 94) / 14, 2));

      let baseR = isVillage ? 62 : 44;
      let baseG = isVillage ? 64 : 48;
      let baseB = isVillage ? 70 : 58;

      // Aggregate mineral speckle
      const agg = g1 > 0.87 ? 20 : g1 < 0.14 ? -11 : (g2 - 0.5) * 10;
      let r = baseR + agg + (macro - 0.5) * 10 - laneWear * 6;
      let g = baseG + agg + (macro - 0.5) * 9 - laneWear * 5;
      let b = baseB + agg + (macro - 0.5) * 12 - laneWear * 3;
      let h = 0.52 + (g1 - 0.5) * 0.24 + (macro - 0.5) * 0.16 - laneWear * 0.08;
      let ro = (isVillage ? 0.56 : 0.50) + (g1 - 0.5) * 0.10 - laneWear * 0.09;

      // Village asphalt patched tar seams
      if (isVillage) {
        const seam =
          (y === 42 || y === 43 || (x === 68 && y > 42 && y < 104)) ||
          (Math.abs(y - 104) <= 1 && x > 14 && x < 72);
        if (seam) {
          r *= 0.56;
          g *= 0.58;
          b *= 0.62;
          h -= 0.16;
          ro = 0.24;
        }
        // Faint weathered repair patch
        if (x > 16 && x < 68 && y > 43 && y < 103) {
          r += 9;
          g += 8;
          b += 6;
          h += 0.05;
          ro += 0.05;
        }
      }

      const puddle = tilePuddleMask(x, y, size, coverage, seed + 13);
      if (puddle.inPuddle) {
        // Mirror-flat water pooled inside tarmac depression
        r = r * 0.58 + 5;
        g = g * 0.60 + 8;
        b = b * 0.66 + 15;
        h = 0.12;
        ro = 0.032 + (g1 > 0.92 ? 0.008 : 0.0);
      } else if (puddle.rim) {
        r *= 0.72;
        g *= 0.74;
        b *= 0.78;
        ro = 0.19;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.03, 0.85));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, isVillage ? 2.4 : 2.1);
}

function buildGraniteFlagstoneSet() {
  // Monumental Cuntis dressed granite ashlar slabs (losas de granito)
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);
  const rowH = 16;

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const ly = y - row * rowH;
    // Mix 32×16 and 24×16 slab rhythms per row
    const slabW = row % 3 === 1 ? 24 : 32;
    // Choose an integer divisor offset so slabs wrap cleanly across 128px
    const offset = row % 2 === 0 ? 0 : slabW === 24 ? 12 : 16;

    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const sx = (x + offset) % size;
      // Make last partial slab fit cleanly into 128px when slabW=24 (5 slabs: 26,26,26,25,25)
      let col = 0;
      let lx = 0;
      let curW = slabW;
      if (slabW === 24) {
        const edges = [0, 26, 52, 78, 103, 128];
        for (let c = 0; c < 5; c++) {
          if (sx >= edges[c] && sx < edges[c + 1]) {
            col = c;
            lx = sx - edges[c];
            curW = edges[c + 1] - edges[c];
            break;
          }
        }
      } else {
        col = Math.floor(sx / 32);
        lx = sx - col * 32;
        curW = 32;
      }

      const stoneHash = hash2i(col, row, 101);
      const grain = hash2i(x, y, 109);
      const quartz = hash2i(x, y, 113);
      const joint = ly === 0 || lx === 0;
      const bevelHi = ly === 1 || lx === 1;
      const bevelLo = ly === rowH - 1 || lx === curW - 1;

      // Authentic silver-grey / warm-pale Galician granite tone per ashlar slab
      const warm = (stoneHash - 0.5) * 18;
      let r = 122 + warm + (stoneHash > 0.7 ? 8 : 0);
      let g = 124 + warm * 0.85 + (stoneHash < 0.25 ? 5 : 0); // subtle lichen tint
      let b = 128 + warm * 0.55;
      let h = 0.70 + (grain - 0.5) * 0.14;
      let ro = 0.44 + (grain - 0.5) * 0.12 + (stoneHash - 0.5) * 0.08;

      // Crisp quartz sparkle & dark biotite mica specks
      if (quartz > 0.925) {
        r += 34;
        g += 35;
        b += 38;
        ro -= 0.14;
      } else if (grain < 0.12) {
        r -= 24;
        g -= 24;
        b -= 22;
      }

      // Slight chiselled surface tooling marks
      if ((lx + ly) % 5 === 0 && grain > 0.65) {
        h -= 0.04;
      }

      if (joint) {
        r = 38;
        g = 44;
        b = 42;
        h = 0.18;
        ro = 0.16;
        // Occasional emerald moss pixel tucked into damp granite joint
        if (hash2i(x, y, 151) > 0.82) {
          r = 46;
          g = 78;
          b = 48;
          ro = 0.68;
        }
      } else if (bevelHi) {
        r += 20;
        g += 20;
        b += 22;
        h += 0.11;
        ro -= 0.08;
      } else if (bevelLo) {
        r -= 22;
        g -= 21;
        b -= 19;
        h -= 0.12;
      }

      const puddle = tilePuddleMask(x, y, size, 0.36, 131);
      if (puddle.inPuddle && !bevelHi) {
        r = r * 0.60 + 6;
        g = g * 0.63 + 10;
        b = b * 0.68 + 16;
        h = joint ? 0.16 : 0.24;
        ro = 0.03;
      } else if (puddle.inPuddle && bevelHi) {
        r *= 0.72;
        g *= 0.74;
        b *= 0.78;
        h = 0.25;
        ro = 0.035;
      } else if (puddle.rim) {
        r *= 0.78;
        g *= 0.80;
        b *= 0.84;
        ro = 0.18;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.03, 0.86));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 2.8);
}

function buildWetCobbleSet() {
  // Traditional Galician staggered granite adoquines with domed tops & wet mortar
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);
  const rowH = 8;
  const stoneW = 16;

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const ly = y - row * rowH;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const sx = (x + offset) % size;
      const col = Math.floor(sx / stoneW);
      const lx = sx - col * stoneW;

      const cx = (lx + 0.5) / stoneW - 0.5;
      const cy = (ly + 0.5) / rowH - 0.5;
      // Rounded-rectangle sett distance
      const rx = Math.max(Math.abs(cx) - 0.30, 0);
      const ry = Math.max(Math.abs(cy) - 0.25, 0);
      const cornerDist = Math.hypot(rx, ry);
      const isMortar = lx === 0 || ly === 0 || cornerDist > 0.22;

      const sh = hash2i(col, row, 211);
      const gr = hash2i(x, y, 223);
      let r;
      let g;
      let b;
      let h;
      let ro;

      if (isMortar) {
        r = 32 + gr * 8;
        g = 36 + gr * 9;
        b = 38 + gr * 10;
        h = 0.14;
        ro = 0.15;
        if (hash2i(x, y, 229) > 0.78) {
          r = 44;
          g = 80;
          b = 46;
          h = 0.19;
          ro = 0.68;
        }
      } else {
        const dome = clamp01(1.0 - (cx * cx * 2.8 + cy * cy * 2.4));
        const tint = (sh - 0.5) * 26;
        const coolWarm = sh > 0.55 ? 6 : -4;
        r = 96 + tint + coolWarm + dome * 28 + (gr - 0.5) * 16;
        g = 98 + tint * 0.9 + dome * 28 + (gr - 0.5) * 16;
        b = 104 + tint * 0.6 - coolWarm * 0.5 + dome * 30 + (gr - 0.5) * 16;
        if (gr > 0.92) {
          r += 24;
          g += 24;
          b += 26;
        }
        h = 0.42 + dome * 0.46 + (gr - 0.5) * 0.08;
        ro = 0.52 - dome * 0.22 + (gr - 0.5) * 0.08;
      }

      const puddle = tilePuddleMask(x, y, size, 0.35, 241);
      if (puddle.inPuddle) {
        r = r * 0.56 + 6;
        g = g * 0.60 + 9;
        b = b * 0.66 + 15;
        h = Math.min(h, 0.24);
        ro = 0.032;
      } else if (puddle.rim) {
        r *= 0.76;
        g *= 0.78;
        b *= 0.82;
        ro = Math.min(ro, 0.18);
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.03, 0.86));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 3.1);
}

function buildEarthPathSet() {
  // Damp reddish-brown Galician compacted soil track, quartz pebbles, ruts, moss edge tufts
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 307);
      const n1 = tileValueNoise(x, y, 8, size, 311);
      const n2 = tileHarmonicField(x, y, size, 317);

      // Subtle vertical wheel ruts
      const rut =
        Math.exp(-Math.pow((x - 36 + Math.sin((y / size) * Math.PI * 2) * 3) / 9, 2)) +
        Math.exp(-Math.pow((x - 92 + Math.sin((y / size) * Math.PI * 2) * 3) / 9, 2));

      let r = 104 + (n1 - 0.5) * 26 + (g1 - 0.5) * 18 - rut * 22;
      let g = 74 + (n1 - 0.5) * 20 + (g1 - 0.5) * 14 - rut * 16;
      let b = 50 + (n1 - 0.5) * 14 + (g1 - 0.5) * 12 - rut * 10;
      let h = 0.55 + (n1 - 0.5) * 0.25 + (g1 - 0.5) * 0.16 - rut * 0.26;
      let ro = 0.72 - rut * 0.22 + (g1 - 0.5) * 0.12;

      // Scattered pale quartz gravel pebbles
      if (g1 > 0.945) {
        r = 166;
        g = 158;
        b = 148;
        h += 0.20;
        ro = 0.42;
      } else if (g1 > 0.91 && n2 > 0.45) {
        r = 132;
        g = 118;
        b = 102;
        h += 0.11;
        ro = 0.54;
      }

      // Mossy tufts creeping near outer path edges
      const edgeDist = Math.min(x, size - 1 - x) / 22;
      if (edgeDist < 1.0 && n1 + (1.0 - edgeDist) * 0.55 > 1.02) {
        r = 56 + g1 * 18;
        g = 96 + g1 * 28;
        b = 46 + g1 * 14;
        h += 0.14;
        ro = 0.76;
      }

      const puddle = tilePuddleMask(x, y, size, 0.28 + rut * 0.18, 331);
      if (puddle.inPuddle) {
        r = r * 0.52 + 8;
        g = g * 0.54 + 8;
        b = b * 0.62 + 12;
        h = 0.14;
        ro = 0.042;
      } else if (puddle.rim) {
        r *= 0.68;
        g *= 0.68;
        b *= 0.70;
        ro = 0.26;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.04, 0.90));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 2.5);
}

function buildAtlanticGrassSet() {
  // Lush pixel-art Galician meadow: emerald/moss blades, clover, soil dappled spots, tiny daisies
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  const palette = [
    [34, 78, 38],
    [46, 102, 46],
    [62, 124, 52],
    [82, 146, 62],
    [48, 86, 48],
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 401);
      const blade = hash2i(x, Math.floor(y / 2), 409);
      const macro = tileHarmonicField(x, y, size, 419);
      const clover = tileValueNoise(x, y, 12, size, 421);

      let pIdx = Math.floor(clamp01(macro * 0.55 + blade * 0.45) * palette.length);
      if (pIdx >= palette.length) pIdx = palette.length - 1;
      let [r, g, b] = palette[pIdx];
      let h = 0.48 + blade * 0.36 + (macro - 0.5) * 0.14;
      let ro = 0.62 + (g1 - 0.5) * 0.18;

      // Dappled dark damp earth peeking through
      if (clover < 0.20 && g1 < 0.55) {
        r = 68;
        g = 56;
        b = 40;
        h = 0.22;
        ro = 0.78;
      } else if (clover > 0.78) {
        // Rich deep clover cluster
        r -= 8;
        g += 14;
        b += 4;
        h += 0.10;
      }

      // Dewy sheen patches
      if (macro > 0.68 && g1 > 0.55) {
        ro = 0.28;
        r += 8;
        g += 12;
        b += 10;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.22, 0.88));
    }
  }

  // Paint crisp tiny Galician meadow daisies (white/yellow pixels)
  const rand = mulberry32(439);
  for (let i = 0; i < 42; i++) {
    const dx = Math.floor(rand() * (size - 4)) + 2;
    const dy = Math.floor(rand() * (size - 4)) + 2;
    const yellow = rand() > 0.65;
    const petals = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [ox, oy] of petals) {
      const pi = ((dy + oy) * size + (dx + ox)) * 4;
      if (yellow) setRGBA(albedo, pi, 240, 212, 88);
      else setRGBA(albedo, pi, 238, 242, 232);
      setRough(rough, pi, 0.58);
      heights[(dy + oy) * size + (dx + ox)] = 0.92;
    }
    const ci = (dy * size + dx) * 4;
    setRGBA(albedo, ci, yellow ? 186 : 238, yellow ? 128 : 196, 56);
    heights[dy * size + dx] = 0.96;
  }

  return finalizePBRSet(albedo, rough, heights, size, 2.2);
}

function buildGraniteGravelSet() {
  // Compacted pale warm-grey crushed granite (xabre galego) for plazas/parks/cemetery
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 503);
      const g2 = hash2i(Math.floor(x / 2), Math.floor(y / 2), 509);
      const n1 = tileHarmonicField(x, y, size, 521);
      const rake = Math.sin((y / size) * Math.PI * 16) * 0.04;

      let r = 160 + (g1 - 0.5) * 34 + (n1 - 0.5) * 18;
      let g = 152 + (g1 - 0.5) * 32 + (n1 - 0.5) * 16;
      let b = 138 + (g1 - 0.5) * 28 + (n1 - 0.5) * 14;
      let h = 0.52 + (g1 - 0.5) * 0.28 + (g2 - 0.5) * 0.14 + rake;
      let ro = 0.68 + (g1 - 0.5) * 0.16;

      // Tiny pale quartz & dark mica speckles typical of crushed Galician granite
      if (g1 > 0.91) {
        r = 212;
        g = 208;
        b = 198;
        h += 0.14;
        ro = 0.36;
      } else if (g1 < 0.09) {
        r = 98;
        g = 94;
        b = 90;
        h -= 0.12;
      }

      const puddle = tilePuddleMask(x, y, size, 0.18, 541);
      if (puddle.inPuddle) {
        r = r * 0.66 + 6;
        g = g * 0.68 + 8;
        b = b * 0.72 + 12;
        h = 0.22;
        ro = 0.048;
      } else if (puddle.rim) {
        r *= 0.80;
        g *= 0.80;
        b *= 0.82;
        ro = 0.28;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.045, 0.90));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 2.3);
}

function buildFarmlandSoilSet() {
  // Dark ploughed Galician earth ridges with mossy emerald crop sprout stripes
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 601);
      const n1 = tileValueNoise(x, y, 8, size, 607);
      const furrowPhase = (x / size) * Math.PI * 16; // 8 rows per 128px tile
      const ridge = Math.sin(furrowPhase) * 0.5 + 0.5;

      let r = 64 + ridge * 32 + (g1 - 0.5) * 16;
      let g = 46 + ridge * 22 + (g1 - 0.5) * 12;
      let b = 34 + ridge * 14 + (g1 - 0.5) * 10;
      let h = 0.20 + ridge * 0.60 + (g1 - 0.5) * 0.12;
      let ro = 0.80 - (1 - ridge) * 0.26 + (g1 - 0.5) * 0.1;

      // Crop sprout tufts clustered along furrow crests
      if (ridge > 0.78 && hash2i(x, Math.floor(y / 3), 613) > 0.42 && n1 > 0.28) {
        const bright = g1 > 0.6 ? 18 : 0;
        r = 58 + bright;
        g = 118 + bright * 1.4;
        b = 44 + bright * 0.4;
        h = 0.90 + g1 * 0.08;
        ro = 0.62;
      }

      // Glossy damp water collecting in deepest troughs
      if (ridge < 0.16 && n1 < 0.58) {
        r = r * 0.54 + 4;
        g = g * 0.56 + 6;
        b = b * 0.64 + 10;
        h = 0.12;
        ro = 0.05;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.045, 0.92));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 3.0);
}

function buildSportsCourtSet() {
  // Damp textured slate-blue court with terracotta border band and crisp white markings
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 709);
      const isBorder = x < 14 || x >= size - 14 || y < 14 || y >= size - 14;
      const isLine =
        x === 14 || x === 15 || x === size - 16 || x === size - 15 ||
        y === 14 || y === 15 || y === size - 16 || y === size - 15 ||
        y === 63 || y === 64;

      let r;
      let g;
      let b;
      let h = 0.52 + (g1 - 0.5) * 0.12;
      let ro = 0.44 + (g1 - 0.5) * 0.10;

      if (isLine) {
        r = 220 + (g1 - 0.5) * 14;
        g = 224 + (g1 - 0.5) * 14;
        b = 228 + (g1 - 0.5) * 14;
        h = 0.58;
        ro = 0.32;
      } else if (isBorder) {
        r = 148 + (g1 - 0.5) * 18;
        g = 76 + (g1 - 0.5) * 12;
        b = 62 + (g1 - 0.5) * 10;
        ro = 0.48 + (g1 - 0.5) * 0.10;
      } else {
        r = 56 + (g1 - 0.5) * 14;
        g = 86 + (g1 - 0.5) * 16;
        b = 114 + (g1 - 0.5) * 18;
      }

      const puddle = tilePuddleMask(x, y, size, 0.32, 727);
      if (puddle.inPuddle) {
        r = r * 0.66 + 6;
        g = g * 0.68 + 10;
        b = b * 0.72 + 16;
        h = 0.20;
        ro = 0.032;
      } else if (puddle.rim) {
        r *= 0.80;
        g *= 0.82;
        b *= 0.84;
        ro = 0.18;
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.03, 0.80));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 1.8);
}

function buildRiverbankStoneSet() {
  // Wet mossy granite boulders, dark river cobbles & damp shoreline pebbles
  const size = TEX_SIZE;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const rough = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  // Tileable Voronoi cobble centers
  const rand = mulberry32(811);
  const numStones = 34;
  const stones = [];
  for (let i = 0; i < numStones; i++) {
    stones.push({
      x: rand() * size,
      y: rand() * size,
      rad: 8 + rand() * 9,
      tone: 0.75 + rand() * 0.5,
      mossy: rand() > 0.48,
    });
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g1 = hash2i(x, y, 821);
      let d1 = 1e9;
      let d2 = 1e9;
      let s1 = stones[0];

      for (let i = 0; i < numStones; i++) {
        const s = stones[i];
        let dx = Math.abs(x - s.x);
        let dy = Math.abs(y - s.y);
        if (dx > size * 0.5) dx = size - dx;
        if (dy > size * 0.5) dy = size - dy;
        const dist = Math.hypot(dx, dy) / s.rad;
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          s1 = s;
        } else if (dist < d2) {
          d2 = dist;
        }
      }

      const gap = d2 - d1;
      let r;
      let g;
      let b;
      let h;
      let ro;

      if (gap < 0.14 || d1 > 1.05) {
        // Dark wet sand / shoreline pebble crevices
        r = 38 + g1 * 18;
        g = 42 + g1 * 16;
        b = 40 + g1 * 14;
        h = 0.16 + g1 * 0.10;
        ro = 0.08 + g1 * 0.08;
      } else {
        const dome = clamp01(1.0 - d1 * d1 * 0.72);
        const t = s1.tone;
        r = (66 + dome * 34) * t + (g1 - 0.5) * 18;
        g = (72 + dome * 34) * t + (g1 - 0.5) * 16;
        b = (70 + dome * 32) * t + (g1 - 0.5) * 16;
        h = 0.36 + dome * 0.54 + (g1 - 0.5) * 0.08;
        ro = 0.14 + (1.0 - dome) * 0.12 + (g1 - 0.5) * 0.06;

        // Lush wet olive-emerald moss cap on upper boulder edges
        if (s1.mossy && d1 > 0.25 && d1 < 0.85 && g1 > 0.36) {
          const mossAmt = smoothstep(0.25, 0.72, d1) * 0.72;
          r = lerp(r, 46, mossAmt);
          g = lerp(g, 92, mossAmt);
          b = lerp(b, 48, mossAmt);
          ro = lerp(ro, 0.38, mossAmt);
        }
      }

      heights[y * size + x] = h;
      setRGBA(albedo, idx, r, g, b);
      setRough(rough, idx, clamp(ro, 0.05, 0.55));
    }
  }
  return finalizePBRSet(albedo, rough, heights, size, 3.3);
}

export function createGroundTextureLibrary() {
  return {
    wetAsphalt: buildWetAsphaltSet('main'),
    wetVillageAsphalt: buildWetAsphaltSet('village'),
    graniteFlagstone: buildGraniteFlagstoneSet(),
    wetCobble: buildWetCobbleSet(),
    earthPath: buildEarthPathSet(),
    atlanticGrass: buildAtlanticGrassSet(),
    graniteGravel: buildGraniteGravelSet(),
    farmlandSoil: buildFarmlandSoilSet(),
    sportsCourt: buildSportsCourtSet(),
    riverbankStone: buildRiverbankStoneSet(),
  };
}

// ---------- 3. Shared Reflection Light Uniforms ----------

export function createReflectionUniforms() {
  return {
    uLampPositions: {
      value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Vector3(0, -999, 0)),
    },
    uLampColors: {
      value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Color(0xffb858)),
    },
    uLampCount: { value: 0 },
  };
}

/**
 * Selects up to MAX_REFLECTION_LIGHTS closest lights to focusPos with zero heap allocations.
 */
export function updateNearestReflectionLights(reflectionUniforms, allLights, focusPos) {
  if (!reflectionUniforms?.uLampPositions?.value || !reflectionUniforms?.uLampColors?.value) return;
  const positions = reflectionUniforms.uLampPositions.value;
  const colors = reflectionUniforms.uLampColors.value;

  const fx = focusPos?.x || 0;
  const fy = focusPos?.y || 0;
  const fz = focusPos?.z || 0;

  let count = 0;
  for (let i = 0; i < MAX_REFLECTION_LIGHTS; i++) {
    _topDistSq[i] = Infinity;
    _topIdx[i] = -1;
  }

  if (allLights && allLights.length > 0) {
    for (let i = 0; i < allLights.length; i++) {
      const l = allLights[i];
      if (!l) continue;
      const dx = l.x - fx;
      const dy = (l.y - fy) * 0.5;
      const dz = l.z - fz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (count === MAX_REFLECTION_LIGHTS && dSq >= _topDistSq[MAX_REFLECTION_LIGHTS - 1]) {
        continue;
      }
      // Insertion into sorted top-10 array
      let pos = count < MAX_REFLECTION_LIGHTS ? count++ : MAX_REFLECTION_LIGHTS - 1;
      while (pos > 0 && dSq < _topDistSq[pos - 1]) {
        _topDistSq[pos] = _topDistSq[pos - 1];
        _topIdx[pos] = _topIdx[pos - 1];
        pos--;
      }
      _topDistSq[pos] = dSq;
      _topIdx[pos] = i;
    }
  }

  for (let i = 0; i < MAX_REFLECTION_LIGHTS; i++) {
    if (i < count) {
      const l = allLights[_topIdx[i]];
      positions[i].set(l.x, l.y, l.z);
      colors[i].setRGB(
        l.r !== undefined ? l.r : 1.0,
        l.g !== undefined ? l.g : 0.72,
        l.b !== undefined ? l.b : 0.34
      );
    } else {
      positions[i].set(0, -999, 0);
      colors[i].setRGB(0, 0, 0);
    }
  }
  reflectionUniforms.uLampCount.value = count;
}

// ---------- 4. Shared Crisp GLSL Reflection Snippet ----------

const GLSL_REFLECTION_HELPERS = /* glsl */ `
float cwHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float cwRipples(vec2 uv, float t) {
  vec2 cell = floor(uv);
  vec2 f = fract(uv) - 0.5;
  float h = cwHash(cell);
  float phase = fract(t * 1.12 + h);
  float radius = phase * 0.44;
  float ring = 1.0 - smoothstep(0.0, 0.075, abs(length(f) - radius));
  return ring * (1.0 - phase) * step(0.36, h);
}

vec3 cwTwilightSky(vec3 rd, float t) {
  float h = clamp(rd.y, 0.0, 1.0);
  vec3 zenith = vec3(0.04, 0.08, 0.22);
  vec3 midSky = vec3(0.14, 0.24, 0.44);
  vec3 horizon = vec3(0.56, 0.34, 0.20);
  vec3 sky = mix(midSky, zenith, smoothstep(0.08, 0.72, h));
  sky = mix(horizon, sky, smoothstep(0.0, 0.26, h));

  // Crisp pixel-snapped drifting twilight clouds
  vec2 cUv = floor((rd.xz / (h + 0.26)) * 6.0 + vec2(t * 0.14, t * 0.05));
  float cn = cwHash(cUv) * 0.5 + 0.25 * sin(cUv.x * 0.7 + cUv.y * 0.45) + 0.25 * cos(cUv.y * 0.8 - cUv.x * 0.3);
  if (cn > 0.54 && h > 0.04 && h < 0.78) {
    float rim = step(0.70, cn);
    vec3 cloudCol = mix(vec3(0.16, 0.22, 0.36), vec3(0.52, 0.62, 0.86), rim);
    sky = mix(sky, cloudCol, 0.68);
  }

  // Sharp silver-blue moon disc & stepped halo
  vec3 moonDir = normalize(vec3(0.28, 0.52, -0.80));
  float md = dot(normalize(rd), moonDir);
  float halo = floor(smoothstep(0.968, 0.990, md) * 4.0) * 0.25;
  float disc = step(0.9905, md);
  sky += vec3(0.32, 0.46, 0.78) * halo * 0.65;
  sky = mix(sky, vec3(0.90, 0.96, 1.00), disc);
  return sky;
}

vec3 cwLampReflections(
  vec3 worldPos,
  vec3 reflDir,
  vec2 viewDirXZ,
  float rippleWobble,
  float puddleMask,
  float wetFilm,
  vec3 lampPositions[${MAX_REFLECTION_LIGHTS}],
  vec3 lampColors[${MAX_REFLECTION_LIGHTS}],
  int lampCount
) {
  vec3 acc = vec3(0.0);
  vec2 perpXZ = vec2(-viewDirXZ.y, viewDirXZ.x);
  float ry = max(reflDir.y, 0.09);

  for (int i = 0; i < ${MAX_REFLECTION_LIGHTS}; i++) {
    if (i >= lampCount) break;
    vec3 lp = lampPositions[i];
    if (lp.y < -100.0) continue;

    vec2 toL = lp.xz - worldPos.xz;
    float d2 = dot(toL, toL);
    if (d2 > 2800.0) continue;

    float lampH = max(lp.y - worldPos.y, 0.5);
    float along = dot(toL, viewDirXZ);
    if (along < -0.5) continue;

    // Exact mirrored globe intersection on horizontal plane at lamp height (razor-sharp!)
    vec2 hitXZ = worldPos.xz + reflDir.xz * (lampH / ry);
    vec2 gDelta = hitXZ - lp.xz;
    float globe = exp(-dot(gDelta, gDelta) * 1.45);

    // Crisp rain-shimmered vertical streetlamp reflection streak
    float perp = dot(toL, perpXZ) + rippleWobble * 0.85;
    float colW = 0.17 + clamp(along, 0.0, 28.0) * 0.009;
    float pillar = exp(-(perp * perp) / (colW * colW))
      * smoothstep(-0.2, 1.4, along)
      * exp(-max(along, 0.0) * 0.068);

    float atten = 1.0 / (1.0 + d2 * 0.0052);
    float weight = globe * (1.25 * puddleMask + 0.34 * wetFilm)
      + pillar * (0.78 * puddleMask + 0.32 * wetFilm);
    acc += lampColors[i] * (weight * atten);
  }
  // Soft filmic shoulder keeps lamp reflections rich amber-gold without clipping to white
  return acc / (vec3(1.0) + acc * 0.48);
}

float cwWorldPuddleField(vec2 p) {
  // Aperiodic incommensurate-frequency world-space puddle basins (zero grid repetition)
  float f = 0.0;
  f += sin(p.x * 0.163 + 0.7) * cos(p.y * 0.191 - 0.4) * 0.36;
  f += sin(p.x * 0.317 - p.y * 0.271 + 1.9) * 0.27;
  f += cos(p.x * 0.541 + p.y * 0.467 - 2.3) * 0.19;
  f += sin(p.x * 0.913 - p.y * 0.829 + 0.5) * 0.11;
  f += cos(p.x * 1.471 + p.y * 1.319 - 1.1) * 0.07;
  return f * 0.5 + 0.5;
}
`;

// ---------- 5. Crisp Wet Ground Reflection Shader ----------

export function attachCrispWetReflectionShader(
  material,
  sharedUniforms,
  reflectionUniforms,
  options = {}
) {
  const {
    id = 'wet',
    wetness = 1.0,
    puddleThreshold = 0.22,
    reflectionBoost = 1.45,
    rippleStrength = 0.85,
    pixelSnap = 6.0,
  } = options;

  const uTime = sharedUniforms?.uTime || { value: 0 };
  const uLampPositions = reflectionUniforms?.uLampPositions || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Vector3(0, -999, 0)),
  };
  const uLampColors = reflectionUniforms?.uLampColors || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Color(0xffb858)),
  };
  const uLampCount = reflectionUniforms?.uLampCount || { value: 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uLampPositions = uLampPositions;
    shader.uniforms.uLampColors = uLampColors;
    shader.uniforms.uLampCount = uLampCount;
    shader.uniforms.uCwWetness = { value: wetness };
    shader.uniforms.uCwPuddleThreshold = { value: puddleThreshold };
    shader.uniforms.uCwReflBoost = { value: reflectionBoost };
    shader.uniforms.uCwRippleStrength = { value: rippleStrength };
    shader.uniforms.uCwPixelSnap = { value: pixelSnap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRainWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 cwLocal = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           cwLocal = instanceMatrix * cwLocal;
         #endif
         vRainWorldPos = (modelMatrix * cwLocal).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec3 uLampPositions[${MAX_REFLECTION_LIGHTS}];
         uniform vec3 uLampColors[${MAX_REFLECTION_LIGHTS}];
         uniform int uLampCount;
         uniform float uCwWetness;
         uniform float uCwPuddleThreshold;
         uniform float uCwReflBoost;
         uniform float uCwRippleStrength;
         uniform float uCwPixelSnap;
         varying vec3 vRainWorldPos;
         ${GLSL_REFLECTION_HELPERS}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 cwQPos = floor(vRainWorldPos.xz * uCwPixelSnap) / uCwPixelSnap;
         float cwField = cwWorldPuddleField(cwQPos);
         float cwCut = clamp(0.24 + uCwPuddleThreshold * 0.52, 0.22, 0.42);
         float cwPuddle = 1.0 - smoothstep(cwCut - 0.025, cwCut + 0.012, cwField);
         float cwRim = smoothstep(cwCut - 0.01, cwCut + 0.012, cwField)
           * (1.0 - smoothstep(cwCut + 0.012, cwCut + 0.042, cwField));
         // Darken submerged granite/asphalt BEFORE lighting for authentic wet-mirror contrast
         diffuseColor.rgb *= mix(1.0, 0.46, cwPuddle * uCwWetness);
         diffuseColor.rgb *= mix(1.0, 0.78, cwRim * uCwWetness);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float cwRip = cwRipples(cwQPos * 0.44, uTime)
           + cwRipples(cwQPos * 0.68 + vec2(3.7, 1.9), uTime * 1.09);
         // Mirror-smooth puddles (roughness ~0.025) contrasted against damp stone
         roughnessFactor = mix(roughnessFactor, 0.025, cwPuddle * uCwWetness);
         roughnessFactor = clamp(roughnessFactor - cwRip * 0.14 * uCwRippleStrength, 0.022, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float cwWetFilm = (1.0 - smoothstep(0.14, 0.68, roughnessFactor)) * uCwWetness;

         // Crisp pixel-snapped ripple perturbation on horizontal world normal
         float cwWaveX = (sin(cwQPos.x * 3.4 + uTime * 2.1) * cos(cwQPos.y * 2.9 - uTime * 1.7) * 0.016
           + (cwRip - 0.08) * 0.065) * uCwRippleStrength;
         float cwWaveZ = (cos(cwQPos.x * 2.7 - uTime * 1.9) * sin(cwQPos.y * 3.6 + uTime * 2.3) * 0.016)
           * uCwRippleStrength;
         vec3 cwN = normalize(vec3(cwWaveX, 1.0, cwWaveZ));
         vec3 cwV = normalize(cameraPosition - vRainWorldPos);
         float cwFresnel = pow(1.0 - max(dot(cwN, cwV), 0.0), 4.0);
         vec3 cwR = reflect(-cwV, cwN);
         cwR.y = max(cwR.y, 0.02);

         vec3 cwSky = cwTwilightSky(cwR, uTime);
         vec2 cwViewXZ = normalize(vRainWorldPos.xz - cameraPosition.xz + vec2(1e-4, 0.0));
         vec3 cwLamps = cwLampReflections(
           vRainWorldPos,
           cwR,
           cwViewXZ,
           cwWaveX * 2.6,
           cwPuddle,
           cwWetFilm,
           uLampPositions,
           uLampColors,
           uLampCount
         );

         // Deep crisp sky reflection (not washed-out blue) + razor-sharp golden lamp reflections
         float cwSkyAmt = (cwPuddle * (0.14 + 0.48 * cwFresnel) + cwWetFilm * (0.03 + 0.14 * cwFresnel))
           * uCwReflBoost * uCwWetness;
         vec3 cwAdded = cwSky * cwSkyAmt
           + cwLamps * (uCwReflBoost * uCwWetness * 1.05)
           + vec3(0.26, 0.40, 0.56) * (cwRip * uCwRippleStrength * (0.18 + 0.42 * cwPuddle) + cwRim * 0.10 * uCwWetness);
         totalEmissiveRadiance += min(cwAdded, vec3(1.85));`
      );
  };

  const cacheKey = `cuntis-wet-v2-${id}-${wetness.toFixed(2)}-${puddleThreshold.toFixed(2)}-${reflectionBoost.toFixed(2)}-${rippleStrength.toFixed(2)}-${pixelSnap.toFixed(1)}`;
  material.customProgramCacheKey = () => cacheKey;
  material.needsUpdate = true;
  return material;
}

// ---------- 6. PNOA Terrain Pixel Micro-Detail Shader ----------

export function attachTerrainMicroDetailShader(material, sharedUniforms, reflectionUniforms) {
  const uTime = sharedUniforms?.uTime || { value: 0 };
  const uLampPositions = reflectionUniforms?.uLampPositions || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Vector3(0, -999, 0)),
  };
  const uLampColors = reflectionUniforms?.uLampColors || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Color(0xffb858)),
  };
  const uLampCount = reflectionUniforms?.uLampCount || { value: 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uLampPositions = uLampPositions;
    shader.uniforms.uLampColors = uLampColors;
    shader.uniforms.uLampCount = uLampCount;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerrainWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec3 uLampPositions[${MAX_REFLECTION_LIGHTS}];
         uniform vec3 uLampColors[${MAX_REFLECTION_LIGHTS}];
         uniform int uLampCount;
         varying vec3 vTerrainWorldPos;
         float tmHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 tmGrid = floor(vTerrainWorldPos.xz / 0.35);
         float tmGrain = tmHash(tmGrid);
         float tmCoarse = tmHash(floor(vTerrainWorldPos.xz / 1.4));
         // Crisp pixel-art breakup so orthophoto ground harmonizes with 128px surface tiles
         diffuseColor.rgb *= 0.90 + tmGrain * 0.14 + (tmCoarse - 0.5) * 0.08;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec2 tmRGrid = floor(vTerrainWorldPos.xz / 0.35);
         float tmWet = smoothstep(0.62, 0.92, tmHash(floor(vTerrainWorldPos.xz / 2.8)));
         roughnessFactor = clamp(roughnessFactor - tmWet * 0.34 + (tmHash(tmRGrid) - 0.5) * 0.08, 0.22, 0.96);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         vec3 tmV = normalize(cameraPosition - vTerrainWorldPos);
         float tmFres = pow(1.0 - max(tmV.y, 0.0), 3.6);
         float tmSheenMask = smoothstep(0.62, 0.92, tmHash(floor(vTerrainWorldPos.xz / 2.8)));
         vec3 tmBounce = vec3(0.0);
         for (int i = 0; i < 4; i++) {
           if (i >= uLampCount) break;
           vec3 lp = uLampPositions[i];
           if (lp.y < -100.0) continue;
           vec3 d = lp - vTerrainWorldPos;
           float d2 = dot(d, d);
           if (d2 < 320.0) {
             tmBounce += uLampColors[i] * (0.14 / (1.0 + d2 * 0.032));
           }
         }
         float tmRipple = step(0.92, fract(tmHash(floor(vTerrainWorldPos.xz / 0.7)) + uTime * 0.55));
         totalEmissiveRadiance += vec3(0.10, 0.16, 0.28) * (tmFres * (0.18 + 0.32 * tmSheenMask))
           + tmBounce * (0.45 + 0.55 * tmSheenMask)
           + vec3(0.12, 0.18, 0.26) * (tmRipple * tmSheenMask * 0.08);`
      );
  };

  material.customProgramCacheKey = () => 'cuntis-terrain-micro-v1';
  material.needsUpdate = true;
  return material;
}

// ---------- 7. Río Gallo & Thermal Pool Water Materials ----------

export function createWaterMaterials(sharedUniforms, reflectionUniforms, envMap) {
  const uTime = sharedUniforms?.uTime || { value: 0 };
  const uLampPositions = reflectionUniforms?.uLampPositions || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Vector3(0, -999, 0)),
  };
  const uLampColors = reflectionUniforms?.uLampColors || {
    value: Array.from({ length: MAX_REFLECTION_LIGHTS }, () => new THREE.Color(0xffb858)),
  };
  const uLampCount = reflectionUniforms?.uLampCount || { value: 0 };

  const riverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    envMap: envMap || null,
    envMapIntensity: 2.2,
    roughness: 0.04,
    metalness: 0.35,
    vertexColors: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  riverMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uLampPositions = uLampPositions;
    shader.uniforms.uLampColors = uLampColors;
    shader.uniforms.uLampCount = uLampCount;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWaterWorldPos;
         varying vec2 vWaterUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vWaterUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec3 uLampPositions[${MAX_REFLECTION_LIGHTS}];
         uniform vec3 uLampColors[${MAX_REFLECTION_LIGHTS}];
         uniform int uLampCount;
         varying vec3 vWaterWorldPos;
         varying vec2 vWaterUv;
         ${GLSL_REFLECTION_HELPERS}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float edgeDist = clamp(min(vWaterUv.x, 1.0 - vWaterUv.x) * 2.0, 0.0, 1.0);
         vec2 qW = floor(vWaterWorldPos.xz * 5.0) / 5.0;

         // Shallow clear mossy/pebbled bank -> deep Galician emerald-indigo channel
         vec3 shallowCol = vec3(0.08, 0.22, 0.19);
         vec3 deepCol = vec3(0.025, 0.085, 0.16);
         vec3 bankPebble = mix(vec3(0.11, 0.15, 0.12), vec3(0.16, 0.20, 0.15), cwHash(floor(vWaterWorldPos.xz * 3.5)));
         vec3 riverBase = mix(shallowCol, deepCol, smoothstep(0.08, 0.72, edgeDist));
         riverBase = mix(bankPebble, riverBase, smoothstep(0.0, 0.20, edgeDist));

         // Dual-layer downstream animated pixel caustics
         vec2 uvFlow1 = floor(vec2(vWaterUv.x * 16.0, (vWaterUv.y - uTime * 1.45) * 14.0)) / 14.0;
         vec2 uvFlow2 = floor(vec2(vWaterUv.x * 11.0 + 2.3, (vWaterUv.y - uTime * 1.05) * 11.0)) / 11.0;
         float c1 = sin(uvFlow1.x * 6.283 + sin(uvFlow1.y * 5.2)) * cos(uvFlow1.y * 6.283);
         float c2 = cos(uvFlow2.x * 7.4 - uvFlow2.y * 5.6);
         float caustic = step(0.56, (c1 + c2) * 0.28 + 0.5);

         // Downstream pixel current streaks
         float streakBand = floor(vWaterUv.x * 18.0);
         float streakScroll = fract(vWaterUv.y * 0.85 - uTime * (0.45 + cwHash(vec2(streakBand, 3.0)) * 0.35) + cwHash(vec2(streakBand, 9.0)));
         float currentStreak = step(0.76, streakScroll) * step(0.55, cwHash(vec2(streakBand, floor(vWaterUv.y * 1.2 - uTime * 0.6)))) * smoothstep(0.08, 0.35, edgeDist);

         // Crisp animated whitewater bank foam + occasional mid-stream rapid foam
         float foamNoise = cwHash(floor(vec2(vWaterUv.x * 20.0, (vWaterUv.y - uTime * 0.9) * 16.0)));
         float bankFoam = (1.0 - smoothstep(0.0, 0.22, edgeDist + (foamNoise - 0.5) * 0.14)) * step(0.35, foamNoise + (1.0 - edgeDist * 4.0));
         float rapidFoam = step(0.93, cwHash(floor(vec2(vWaterUv.x * 10.0, (vWaterUv.y - uTime * 1.65) * 9.0))))
           * smoothstep(0.24, 0.65, edgeDist);

         // Crisp expanding pixel raindrop ripples
         float rRip = cwRipples(qW * 0.48, uTime) + cwRipples(qW * 0.72 + vec2(4.1, 2.3), uTime * 1.13);

         // Wavelet-perturbed normal for razor-sharp sky & streetlamp mirror reflections
         float wx = sin(qW.x * 3.8 + uTime * 2.4) * cos((qW.y - uTime * 1.4) * 3.2) * 0.048 + (rRip - 0.1) * 0.09;
         float wz = cos(qW.x * 3.0 - (qW.y - uTime * 1.6) * 3.8) * 0.042;
         vec3 wN = normalize(vec3(wx, 1.0, wz));
         vec3 wV = normalize(cameraPosition - vWaterWorldPos);
         float wFres = pow(1.0 - max(dot(wN, wV), 0.0), 3.4);
         vec3 wR = reflect(-wV, wN);
         wR.y = max(wR.y, 0.03);

         vec3 wSky = cwTwilightSky(wR, uTime);
         vec2 wViewXZ = normalize(vWaterWorldPos.xz - cameraPosition.xz + vec2(1e-4, 0.0));
         vec3 wLamps = cwLampReflections(
           vWaterWorldPos,
           wR,
           wViewXZ,
           wx * 3.6,
           1.0,
           0.65,
           uLampPositions,
           uLampColors,
           uLampCount
         );

         diffuseColor.rgb = mix(diffuseColor.rgb, riverBase, 0.90);
         vec3 riverGlow = riverBase * 0.55
           + vec3(0.08, 0.30, 0.34) * caustic * (0.45 + 0.55 * (1.0 - edgeDist * 0.6))
           + vec3(0.32, 0.54, 0.68) * currentStreak * 0.34
           + vec3(0.76, 0.88, 0.96) * clamp(bankFoam * 0.72 + rapidFoam * 0.42, 0.0, 0.85)
           + vec3(0.36, 0.52, 0.70) * rRip * 0.42
           + wSky * (0.36 + 0.82 * wFres)
           + wLamps * 1.15;
         totalEmissiveRadiance += min(riverGlow, vec3(2.4));`
      );
  };
  riverMat.customProgramCacheKey = () => 'cuntis-rio-gallo-v2';

  const poolMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    envMap: envMap || null,
    envMapIntensity: 2.0,
    roughness: 0.04,
    metalness: 0.25,
    vertexColors: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  poolMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uLampPositions = uLampPositions;
    shader.uniforms.uLampColors = uLampColors;
    shader.uniforms.uLampCount = uLampCount;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vPoolWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vPoolWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec3 uLampPositions[${MAX_REFLECTION_LIGHTS}];
         uniform vec3 uLampColors[${MAX_REFLECTION_LIGHTS}];
         uniform int uLampCount;
         varying vec3 vPoolWorldPos;
         ${GLSL_REFLECTION_HELPERS}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         // Crisp pixel-art cyan-turquoise underwater tile grid (0.4m tiles)
         vec2 tileF = fract(vPoolWorldPos.xz * 2.5);
         float grout = step(tileF.x, 0.08) + step(tileF.y, 0.08);
         float groutMask = clamp(grout, 0.0, 1.0);
         vec2 tileId = floor(vPoolWorldPos.xz * 2.5);
         float tileVar = cwHash(tileId) * 0.14;

         vec3 poolBase = mix(
           vec3(0.08 + tileVar * 0.4, 0.56 + tileVar, 0.72 + tileVar),
           vec3(0.05, 0.34, 0.48),
           groutMask * 0.65
         );

         // Gentle thermal shimmer + dual-layer turquoise caustics
         vec2 pQ = floor(vPoolWorldPos.xz * 6.0) / 6.0;
         float pc1 = sin(pQ.x * 4.4 + uTime * 1.4) * cos(pQ.y * 4.1 - uTime * 1.2);
         float pc2 = sin((pQ.x - pQ.y) * 3.8 - uTime * 1.0);
         float pCaustic = step(0.42, (pc1 + pc2) * 0.32 + 0.5);
         float pRip = cwRipples(pQ * 0.55, uTime) + cwRipples(pQ * 0.8 + vec2(1.7, 5.3), uTime * 1.06);
         float steamGlow = 0.5 + 0.5 * sin(pQ.x * 1.2 + uTime * 0.8) * cos(pQ.y * 1.1 - uTime * 0.65);

         vec3 pN = normalize(vec3(pc1 * 0.032 + pRip * 0.06, 1.0, pc2 * 0.032));
         vec3 pV = normalize(cameraPosition - vPoolWorldPos);
         float pFres = pow(1.0 - max(dot(pN, pV), 0.0), 3.6);
         vec3 pR = reflect(-pV, pN);
         pR.y = max(pR.y, 0.03);

         vec3 pSky = cwTwilightSky(pR, uTime);
         vec2 pViewXZ = normalize(vPoolWorldPos.xz - cameraPosition.xz + vec2(1e-4, 0.0));
         vec3 pLamps = cwLampReflections(
           vPoolWorldPos,
           pR,
           pViewXZ,
           pc1 * 0.14,
           1.0,
           0.5,
           uLampPositions,
           uLampColors,
           uLampCount
         );

         diffuseColor.rgb = mix(diffuseColor.rgb, poolBase, 0.90);
         vec3 poolGlow = poolBase * 0.65
           + vec3(0.24, 0.88, 0.98) * pCaustic * 0.42
           + vec3(0.18, 0.64, 0.72) * steamGlow * 0.14
           + vec3(0.55, 0.90, 1.00) * pRip * 0.38
           + pSky * (0.28 + 0.68 * pFres)
           + pLamps * 0.95;
         totalEmissiveRadiance += min(poolGlow, vec3(2.4));`
      );
  };
  poolMat.customProgramCacheKey = () => 'cuntis-thermal-pool-v2';

  return { riverMat, poolMat };
}

// ---------- 8. Geometry Builders & Spatial Helpers ----------

function createBucket() {
  return { pos: [], uv: [], col: [], idx: [] };
}

function finalizeBucket(bucket) {
  if (!bucket.pos.length || !bucket.idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
  geo.setIndex(bucket.idx);
  geo.computeVertexNormals();
  return geo;
}

function subdividePolyline(pts, maxSegLen) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxSegLen));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function pointToSegDistSq(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = clamp01(((px - ax) * abx + (pz - az) * abz) / lenSq);
  }
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function signedArea2D(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum * 0.5;
}

function pointInPolygon2D(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      (zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistToPolygonEdges(px, pz, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d2 = pointToSegDistSq(px, pz, a[0], a[1], b[0], b[1]);
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/**
 * Simple ear-clipping triangulator for 2D polygons (returns index triples).
 */
function triangulatePolygon2D(rawPts) {
  const pts = [];
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) {
      pts.push([p[0], p[1]]);
    }
  }
  if (
    pts.length > 2 &&
    Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.05
  ) {
    pts.pop();
  }
  if (pts.length < 3) return { pts, tris: [] };

  const ccw = signedArea2D(pts) > 0;
  const idxList = pts.map((_, i) => i);
  if (!ccw) idxList.reverse();

  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) =>
    cross(a, b, p) >= -1e-6 && cross(b, c, p) >= -1e-6 && cross(c, a, p) >= -1e-6;

  const tris = [];
  let guard = idxList.length * idxList.length + 16;
  while (idxList.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idxList.length; i++) {
      const iPrev = idxList[(i - 1 + idxList.length) % idxList.length];
      const iCurr = idxList[i];
      const iNext = idxList[(i + 1) % idxList.length];
      const a = pts[iPrev];
      const b = pts[iCurr];
      const c = pts[iNext];
      if (cross(a, b, c) <= 1e-6) continue;
      let contains = false;
      for (let j = 0; j < idxList.length; j++) {
        const k = idxList[j];
        if (k === iPrev || k === iCurr || k === iNext) continue;
        if (inTri(pts[k], a, b, c)) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        tris.push([iPrev, iCurr, iNext]);
        idxList.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (idxList.length === 3) {
    tris.push([idxList[0], idxList[1], idxList[2]]);
  }
  return { pts, tris };
}

function makePixelRingTexture(size = 32, rgb = [220, 240, 255], thickness = 2.0, softHalo = true) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = (size - 1) * 0.5;
  const outer = size * 0.44;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - half, y - half);
      const diff = Math.abs(dist - outer);
      let a = 0;
      if (diff <= thickness * 0.5) {
        a = 1.0;
      } else if (softHalo && diff <= thickness * 1.15) {
        a = 0.42;
      }
      // Subtle pixel breakup around ring for organic ripple feel
      if (a > 0 && hash2i(x, y, 907) < 0.14) a *= 0.6;
      const idx = (y * size + x) * 4;
      setRGBA(d, idx, rgb[0], rgb[1], rgb[2], Math.round(a * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  return makePixelTexture(canvas, { srgb: true, wrap: false });
}

function makePixelMistTexture(size = 32) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const ny = (y - half) / (half * 0.68);
      const dist = Math.hypot(nx, ny);
      const bayer = ((x & 1) * 2 + ((y & 1) ^ (x & 1))) * 0.25;
      const raw = clamp01(1.0 - dist);
      // Stepped pixel-dithered mist alpha
      const alpha = raw > 0.12 ? clamp01(Math.floor(raw * 4 + bayer * 0.5) * 0.22) : 0;
      const idx = (y * size + x) * 4;
      setRGBA(d, idx, 182, 214, 240, Math.round(alpha * 115));
    }
  }
  ctx.putImageData(img, 0, 0);
  return makePixelTexture(canvas, { srgb: true, wrap: false });
}

function computeTangents(sub) {
  const n = sub.length;
  const tangents = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = sub[Math.max(0, i - 1)];
    const next = sub[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    tangents[i] = [tx, tz];
  }
  return tangents;
}

// ---------- 9. Río Gallo Enhancements & isDeepRiver Collision ----------

export function buildRiverEnhancements({
  osmData,
  getGroundY,
  sharedUniforms,
  reflectionUniforms,
  envMap,
  riverbankMat,
  riverMat,
  bridgeSegments = [],
}) {
  const group = new THREE.Group();
  group.name = 'RioGalloEnhancements';

  const bankBucket = createBucket();
  const waterBucket = createBucket();
  const safeGroundY = typeof getGroundY === 'function' ? getGroundY : () => 0;

  let activeRiverMat = riverMat;
  if (!activeRiverMat) {
    activeRiverMat = createWaterMaterials(sharedUniforms, reflectionUniforms, envMap).riverMat;
  }

  let activeBankMat = riverbankMat;
  if (!activeBankMat) {
    const bankSet = buildRiverbankStoneSet();
    activeBankMat = new THREE.MeshStandardMaterial({
      ...bankSet,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.14,
      normalScale: new THREE.Vector2(1.15, 1.15),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }

  // Build fast bridge segment bounds for instant safe-crossing lookup
  const bridgeSegs = [];
  for (let i = 0; i < bridgeSegments.length; i++) {
    const s = bridgeSegments[i];
    if (!s || s.length < 5) continue;
    const [ax, az, bx, bz, hw] = s;
    const pad = hw + 0.45;
    bridgeSegs.push({
      ax,
      az,
      bx,
      bz,
      halfWidth: hw,
      minX: Math.min(ax, bx) - pad,
      maxX: Math.max(ax, bx) + pad,
      minZ: Math.min(az, bz) - pad,
      maxZ: Math.max(az, bz) + pad,
    });
  }

  const isOnBridge = (x, z, extra = 0.35) => {
    for (let i = 0; i < bridgeSegs.length; i++) {
      const s = bridgeSegs[i];
      if (x < s.minX - extra || x > s.maxX + extra || z < s.minZ - extra || z > s.maxZ + extra) {
        continue;
      }
      const lim = s.halfWidth + extra;
      if (pointToSegDistSq(x, z, s.ax, s.az, s.bx, s.bz) <= lim * lim) return true;
    }
    return false;
  };

  // Spatial waterway segment records & boulder placement candidates
  const riverSegs = [];
  const waterPolys = [];
  const boulderCandidates = [];
  const mistCandidates = [];
  const waterways = osmData?.waterways || [];

  for (const w of waterways) {
    const rawPts = w.pts;
    if (!rawPts || rawPts.length < 2) continue;
    const waterW = w.type === 'stream' ? 4.2 : 8.2;
    const halfW = waterW * 0.5;
    const bankHalfW = (waterW + 3.4) * 0.5;

    // Spatial segments for fast isDeepRiver()
    for (let i = 0; i < rawPts.length - 1; i++) {
      const a = rawPts[i];
      const b = rawPts[i + 1];
      const pad = halfW + 2.5;
      riverSegs.push({
        ax: a[0],
        az: a[1],
        bx: b[0],
        bz: b[1],
        halfW,
        minX: Math.min(a[0], b[0]) - pad,
        maxX: Math.max(a[0], b[0]) + pad,
        minZ: Math.min(a[1], b[1]) - pad,
        maxZ: Math.max(a[1], b[1]) + pad,
      });
    }

    const sub = subdividePolyline(rawPts, 5.5);
    const tangents = computeTangents(sub);
    let cumDist = 0;

    // 4-strip sculpted mossy embankment profile:
    // [outer shoulder, bank crest, wet shoreline, channel floor]
    const profileOffsets = [-1.0, -0.78, -0.58, 0.0, 0.58, 0.78, 1.0];
    const profileY = [-0.08, 0.34, 0.14, -0.18, 0.14, 0.34, -0.08];
    const profileCol = [
      [0.44, 0.50, 0.40],
      [0.62, 0.68, 0.56],
      [0.54, 0.58, 0.52],
      [0.24, 0.28, 0.26],
      [0.54, 0.58, 0.52],
      [0.62, 0.68, 0.56],
      [0.44, 0.50, 0.40],
    ];
    const bankBase = bankBucket.pos.length / 3;
    const pCount = profileOffsets.length;

    const waterBase = waterBucket.pos.length / 3;

    for (let i = 0; i < sub.length; i++) {
      const p = sub[i];
      if (i > 0) {
        cumDist += Math.hypot(p[0] - sub[i - 1][0], p[1] - sub[i - 1][1]);
      }
      const [tx, tz] = tangents[i];
      const nx = -tz;
      const nz = tx;
      const centerY = safeGroundY(p[0], p[1]);

      // Sculpted embankment vertices
      for (let k = 0; k < pCount; k++) {
        const off = profileOffsets[k] * bankHalfW;
        const bx = p[0] + nx * off;
        const bz = p[1] + nz * off;
        const gy = safeGroundY(bx, bz);
        // Keep crest above ground & shoreline dipping under water plane cleanly
        const by = Math.min(gy, centerY + 0.18) + profileY[k];
        bankBucket.pos.push(bx, by, bz);
        bankBucket.uv.push((profileOffsets[k] * 0.5 + 0.5) * 3.0, cumDist / 4.2);
        const c = profileCol[k];
        bankBucket.col.push(c[0], c[1], c[2]);
      }

      // Water ribbon vertices (3 columns: left bank u=0, mid u=0.5, right bank u=1)
      const wy = centerY + 0.08;
      const wOffs = [-halfW, 0, halfW];
      const wUs = [0.0, 0.5, 1.0];
      for (let k = 0; k < 3; k++) {
        const wx = p[0] + nx * wOffs[k];
        const wz = p[1] + nz * wOffs[k];
        waterBucket.pos.push(wx, wy, wz);
        waterBucket.uv.push(wUs[k], cumDist / 7.5);
        waterBucket.col.push(0.92, 0.96, 1.0);
      }

      // Collect boulder & mist candidates inside playable zone
      if (Math.hypot(p[0], p[1]) < 480) {
        boulderCandidates.push({
          x: p[0],
          z: p[1],
          nx,
          nz,
          tx,
          tz,
          halfW,
          wy,
          onBridgeNear: isOnBridge(p[0], p[1], 4.5),
        });
        if (i % 2 === 0) {
          mistCandidates.push({ x: p[0], y: wy + 0.55, z: p[1], tx, tz, halfW });
        }
      }
    }

    for (let i = 0; i < sub.length - 1; i++) {
      // Bank quads
      for (let k = 0; k < pCount - 1; k++) {
        const a = bankBase + i * pCount + k;
        const b = a + 1;
        const c = a + pCount;
        const d = c + 1;
        bankBucket.idx.push(a, c, b, b, c, d);
      }
      // Water ribbon quads (upward facing +Y)
      for (let k = 0; k < 2; k++) {
        const a = waterBase + i * 3 + k;
        const b = a + 1;
        const c = a + 3;
        const d = c + 1;
        waterBucket.idx.push(a, c, b, b, c, d);
      }
    }
  }

  // Also include OSM kind === 'water' polygons with shoreline edge-foam UVs
  for (const area of osmData?.areas || []) {
    if (area.kind !== 'water' || !area.pts || area.pts.length < 3) continue;
    const { pts, tris } = triangulatePolygon2D(area.pts);
    if (!tris.length) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    waterPolys.push({ pts, minX, maxX, minZ, maxZ });

    for (const [ia, ib, ic] of tris) {
      const pa = pts[ia];
      const pb = pts[ib];
      const pc = pts[ic];
      const mx = (pa[0] + pb[0] + pc[0]) / 3;
      const mz = (pa[1] + pb[1] + pc[1]) / 3;
      const dMid = minDistToPolygonEdges(mx, mz, pts);
      const midU = clamp(dMid / 5.5, 0.08, 0.5);
      const baseIdx = waterBucket.pos.length / 3;

      const verts = [pa, pb, pc, [mx, mz]];
      const us = [0.02, 0.02, 0.02, midU];
      for (let v = 0; v < 4; v++) {
        const vx = verts[v][0];
        const vz = verts[v][1];
        waterBucket.pos.push(vx, safeGroundY(vx, vz) + 0.08, vz);
        waterBucket.uv.push(us[v], vz / 7.5);
        waterBucket.col.push(0.92, 0.96, 1.0);
      }
      waterBucket.idx.push(
        baseIdx, baseIdx + 1, baseIdx + 3,
        baseIdx + 1, baseIdx + 2, baseIdx + 3,
        baseIdx + 2, baseIdx, baseIdx + 3
      );
    }
  }

  const bankGeo = finalizeBucket(bankBucket);
  if (bankGeo) {
    const bankMesh = new THREE.Mesh(bankGeo, activeBankMat);
    bankMesh.name = 'RioGalloEmbankments';
    bankMesh.receiveShadow = true;
    group.add(bankMesh);
  }

  const waterGeo = finalizeBucket(waterBucket);
  if (waterGeo) {
    const waterMesh = new THREE.Mesh(waterGeo, activeRiverMat);
    waterMesh.name = 'RioGalloWater';
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // Mossy river boulders (~90 InstancedMesh low-poly faceted rocks) + whitewater foam rings
  const rand = mulberry32(1987);
  const boulderData = [];
  const TARGET_BOULDERS = 90;

  if (boulderCandidates.length > 0) {
    for (let attempt = 0; attempt < 260 && boulderData.length < TARGET_BOULDERS; attempt++) {
      const c = boulderCandidates[Math.floor(rand() * boulderCandidates.length)];
      if (c.onBridgeNear && rand() < 0.72) continue;

      const isShallowMid = rand() < 0.24;
      const side = rand() > 0.5 ? 1 : -1;
      const lat = isShallowMid
        ? (rand() - 0.5) * c.halfW * 1.1
        : side * (c.halfW * (0.72 + rand() * 0.62));
      const x = c.x + c.nx * lat + (rand() - 0.5) * 1.6;
      const z = c.z + c.nz * lat + (rand() - 0.5) * 1.6;

      if (isOnBridge(x, z, 2.2)) continue;

      const sx = 0.45 + rand() * 0.85;
      const sy = 0.28 + rand() * 0.46;
      const sz = 0.45 + rand() * 0.82;
      const y = c.wy + (isShallowMid ? -sy * 0.16 : sy * 0.08);

      boulderData.push({
        x,
        y,
        z,
        sx,
        sy,
        sz,
        rotY: rand() * Math.PI * 2,
        rotX: (rand() - 0.5) * 0.35,
        rotZ: (rand() - 0.5) * 0.35,
        tx: c.tx,
        tz: c.tz,
        wy: c.wy,
        isShallow: isShallowMid || Math.abs(lat) <= c.halfW * 1.02,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  let foamMesh = null;
  let foamRingMeta = [];
  let foamTex = null;

  if (boulderData.length > 0) {
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.08,
      flatShading: true,
    });
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, boulderData.length);
    rockMesh.name = 'RioGalloBoulders';
    rockMesh.castShadow = false;
    rockMesh.receiveShadow = true;

    for (let i = 0; i < boulderData.length; i++) {
      const b = boulderData[i];
      _tmpObj.position.set(b.x, b.y, b.z);
      _tmpObj.rotation.set(b.rotX, b.rotY, b.rotZ);
      _tmpObj.scale.set(b.sx, b.sy, b.sz);
      _tmpObj.updateMatrix();
      rockMesh.setMatrixAt(i, _tmpObj.matrix);

      // Alternate dark wet granite & mossy emerald-tinted boulders
      const mossRoll = rand();
      if (mossRoll > 0.60) {
        _tmpColor.setRGB(0.28 + rand() * 0.08, 0.42 + rand() * 0.12, 0.28 + rand() * 0.08);
      } else {
        const g = 0.28 + rand() * 0.18;
        _tmpColor.setRGB(g, g + 0.02, g + 0.04);
      }
      rockMesh.setColorAt(i, _tmpColor);

      if (b.isShallow) {
        foamRingMeta.push({
          x: b.x,
          y: b.wy + 0.06,
          z: b.z,
          baseScale: Math.max(b.sx, b.sz) * 2.55,
          tx: b.tx,
          tz: b.tz,
          phase: b.phase,
        });
      }
    }
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    group.add(rockMesh);

    if (foamRingMeta.length > 0) {
      foamTex = makePixelRingTexture(32, [216, 238, 255], 2.6, true);
      const foamGeo = new THREE.PlaneGeometry(1, 1);
      foamGeo.rotateX(-Math.PI / 2);
      const foamMat = new THREE.MeshBasicMaterial({
        map: foamTex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      foamMesh = new THREE.InstancedMesh(foamGeo, foamMat, foamRingMeta.length);
      foamMesh.name = 'RioGalloFoamRings';
      for (let i = 0; i < foamRingMeta.length; i++) {
        const f = foamRingMeta[i];
        _tmpObj.position.set(f.x, f.y, f.z);
        _tmpObj.rotation.set(0, 0, 0);
        _tmpObj.scale.set(f.baseScale, 1, f.baseScale);
        _tmpObj.updateMatrix();
        foamMesh.setMatrixAt(i, _tmpObj.matrix);
      }
      foamMesh.instanceMatrix.needsUpdate = true;
      group.add(foamMesh);
    }
  }

  // Drifting river thermal mist wisps (~32 lightweight additive planes)
  const mistSprites = [];
  const TARGET_MIST = 32;
  if (mistCandidates.length > 0) {
    const mistTex = makePixelMistTexture(32);
    const mistGeo = new THREE.PlaneGeometry(1, 1);
    const bridgeBias = mistCandidates.filter((m) => isOnBridge(m.x, m.z, 18.0));

    for (let i = 0; i < TARGET_MIST; i++) {
      const pool = bridgeBias.length > 0 && i < 12 ? bridgeBias : mistCandidates;
      const src = pool[Math.floor(rand() * pool.length)];
      const mistMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: i % 3 === 0 ? 0xaad6f0 : 0xd2e8ff,
        transparent: true,
        opacity: 0.14 + rand() * 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(mistGeo, mistMat);
      mesh.rotation.x = -Math.PI * 0.36;
      const baseScaleX = 4.6 + rand() * 4.4;
      const baseScaleY = 2.6 + rand() * 2.4;
      const ox = src.x + (rand() - 0.5) * src.halfW * 1.1;
      const oz = src.z + (rand() - 0.5) * src.halfW * 1.1;
      mesh.position.set(ox, src.y + 0.1 + rand() * 0.8, oz);
      mesh.scale.set(baseScaleX, baseScaleY, 1);
      group.add(mesh);

      mistSprites.push({
        mesh,
        mat: mistMat,
        originX: ox,
        originY: mesh.position.y,
        originZ: oz,
        tx: src.tx,
        tz: src.tz,
        speed: 0.55 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
        baseOpacity: mistMat.opacity,
        baseScaleX,
        baseScaleY,
      });
    }
  }

  let localTime = 0;

  function update(dt = 0, elapsed) {
    localTime = typeof elapsed === 'number' ? elapsed : localTime + (dt || 0);

    if (foamMesh && foamRingMeta.length > 0) {
      for (let i = 0; i < foamRingMeta.length; i++) {
        const f = foamRingMeta[i];
        const pulse = 0.88 + Math.sin(localTime * 2.4 + f.phase) * 0.18;
        const shift = ((localTime * 0.6 + f.phase) % 1.0) * 0.22;
        _tmpObj.position.set(f.x + f.tx * shift, f.y, f.z + f.tz * shift);
        _tmpObj.rotation.set(0, f.phase + localTime * 0.25, 0);
        const s = f.baseScale * pulse;
        _tmpObj.scale.set(s, 1, s * 1.12);
        _tmpObj.updateMatrix();
        foamMesh.setMatrixAt(i, _tmpObj.matrix);
      }
      foamMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < mistSprites.length; i++) {
      const m = mistSprites[i];
      const cycle = ((localTime * 0.08 * m.speed + m.phase / (Math.PI * 2)) % 1.0 + 1.0) % 1.0;
      const drift = (cycle - 0.5) * 14.0;
      const bob = Math.sin(localTime * 0.9 + m.phase) * 0.28;
      m.mesh.position.set(m.originX + m.tx * drift, m.originY + bob, m.originZ + m.tz * drift);
      const fade = Math.sin(cycle * Math.PI);
      m.mat.opacity = m.baseOpacity * (0.25 + 0.75 * fade);
      const sMod = 0.9 + 0.2 * fade;
      m.mesh.scale.set(m.baseScaleX * sMod, m.baseScaleY * sMod, 1);
    }
  }

  /**
   * Returns true if (x, z) falls inside the deep channel of Río Gallo (or a water polygon)
   * AND is NOT protected by any road/footway/bridge crossing segment.
   */
  function isDeepRiver(x, z, radius = 0.5) {
    // 1. Always allow crossing on bridges, roads, and footways
    if (isOnBridge(x, z, 0.35)) return false;

    // 2. Check river/stream centerline segments
    for (let i = 0; i < riverSegs.length; i++) {
      const s = riverSegs[i];
      if (x < s.minX - radius || x > s.maxX + radius || z < s.minZ - radius || z > s.maxZ + radius) {
        continue;
      }
      const deepHalf = Math.max(0.25, s.halfW - 0.35 + radius);
      if (pointToSegDistSq(x, z, s.ax, s.az, s.bx, s.bz) < deepHalf * deepHalf) {
        return true;
      }
    }

    // 3. Check OSM water area polygons
    for (let i = 0; i < waterPolys.length; i++) {
      const p = waterPolys[i];
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      if (pointInPolygon2D(x, z, p.pts)) {
        return true;
      }
    }

    return false;
  }

  return { group, update, isDeepRiver };
}

// ---------- 10. Pooled Expanding Pixel Footstep Ripples ----------

export function createFootstepRippleSystem(scene) {
  const POOL_SIZE = 24;
  const ringTex = makePixelRingTexture(24, [255, 255, 255], 2.0, false);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);

  const slots = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: 0x9fd8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
    slots.push({ mesh, mat, age: 0, maxAge: 0.72, active: false });
  }

  let cursor = 0;

  function spawn(x, y, z, colorHex = 0x9fd8ff) {
    const s = slots[cursor];
    cursor = (cursor + 1) % POOL_SIZE;
    s.active = true;
    s.age = 0;
    s.maxAge = 0.68;
    s.mat.color.setHex(colorHex);
    s.mat.opacity = 0.74;
    s.mesh.position.set(x, y + 0.045, z);
    s.mesh.scale.set(0.24, 1, 0.24);
    s.mesh.visible = true;
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = slots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.age / s.maxAge;
      const scale = 0.24 + p * 1.62;
      s.mesh.scale.set(scale, 1, scale);
      s.mat.opacity = (1.0 - p) * (1.0 - p) * 0.74;
    }
  }

  function dispose() {
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = slots[i];
      scene.remove(s.mesh);
      s.mat.dispose();
    }
    geo.dispose();
    ringTex.dispose();
  }

  return { spawn, update, dispose };
}
