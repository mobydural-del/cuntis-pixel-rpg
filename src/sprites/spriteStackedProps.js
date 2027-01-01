import * as THREE from 'three';

/**
 * Genuine pseudo-3D Sprite-Stacked Pixel Art Props for Cuntis HD-2D Pixel RPG.
 *
 * Each prop is built from 8–16 horizontal Canvas 2D pixel-art slices stacked vertically
 * with NearestFilter, generateMipmaps = false, SRGBColorSpace, crisp 1px dark outer
 * outlines (#14121d), alphaTest = 0.5 (zero sorting glitches!), and NO castShadow on
 * stacked slices for crisp 60 FPS on Intel HD Graphics 5500.
 *
 * Repeated props (trees, benches, hórreos, planters, bollards, trashbins) are batched
 * via InstancedMesh per slice so draw calls stay minimal even with ~240 sprite-stacked props!
 */

const OUTLINE_COLOR = '#14121d';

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

function createGrid(w, h) {
  return { w, h, data: new Array(w * h).fill(null) };
}

function setPx(g, x, y, col) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= g.w || iy < 0 || iy >= g.h) return;
  g.data[iy * g.w + ix] = col;
}

function getPx(g, x, y) {
  if (x < 0 || x >= g.w || y < 0 || y >= g.h) return null;
  return g.data[y * g.w + x];
}

function fillRect(g, x0, y0, x1, y1, col) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPx(g, x, y, col);
    }
  }
}

function fillEllipse(g, cx, cy, rx, ry, col) {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) setPx(g, x, y, col);
    }
  }
}

function fillCircle(g, cx, cy, r, col) {
  fillEllipse(g, cx, cy, r, r, col);
}

function addOutline(g, outlineCol = OUTLINE_COLOR) {
  const copy = g.data.slice();
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (copy[y * g.w + x] !== null) continue;
      const n =
        (y > 0 && copy[(y - 1) * g.w + x] !== null) ||
        (y < g.h - 1 && copy[(y + 1) * g.w + x] !== null) ||
        (x > 0 && copy[y * g.w + (x - 1)] !== null) ||
        (x < g.w - 1 && copy[y * g.w + (x + 1)] !== null);
      if (n) g.data[y * g.w + x] = outlineCol;
    }
  }
}

function gridToCanvas(g) {
  const canvas = document.createElement('canvas');
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const c = g.data[y * g.w + x];
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

function gridToTexture(g) {
  const tex = new THREE.CanvasTexture(gridToCanvas(g));
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture() {
  const s = 16;
  const g = createGrid(s, s);
  fillCircle(g, 7.5, 7.5, 6.2, 'rgba(10,12,18,0.42)');
  fillCircle(g, 7.5, 7.5, 4.4, 'rgba(8,10,16,0.52)');
  const tex = gridToTexture(g);
  return tex;
}

function createSplashRingTexture() {
  const s = 16;
  const g = createGrid(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d >= 5.2 && d <= 6.6) {
        setPx(g, x, y, ((x + y) & 1) === 0 ? '#d8ffff' : '#7ef7f2');
      } else if (d >= 2.8 && d <= 3.7) {
        setPx(g, x, y, '#a8fffb');
      } else if (d <= 1.2) {
        setPx(g, x, y, '#ffffff');
      }
    }
  }
  return gridToTexture(g);
}

function createWaterShimmerTexture() {
  const s = 26;
  const g = createGrid(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = x - 12.5;
      const dy = y - 12.5;
      const d = Math.hypot(dx, dy);
      if (d >= 3.8 && d <= 7.8) {
        const ang = Math.atan2(dy, dx);
        const h = ((x * 29 + y * 13) & 15);
        if (h === 0 || (d > 6.3 && d < 7.2 && Math.sin(ang * 6) > 0.35)) {
          setPx(g, x, y, '#e6ffff');
        } else if (h < 4 || Math.sin(d * 2.4 + ang * 2) > 0.55) {
          setPx(g, x, y, '#84f7f2');
        } else if (h < 9) {
          setPx(g, x, y, '#32c7c2');
        }
      }
    }
  }
  return gridToTexture(g);
}

function createWaterGlintRingTexture() {
  const s = 24;
  const g = createGrid(s, s);
  const pts = [
    [11, 5], [16, 7], [18, 12], [15, 17],
    [9, 18], [5, 14], [6, 8], [13, 6],
    [17, 10], [12, 18], [7, 16], [8, 6],
  ];
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i];
    setPx(g, px, py, i % 3 === 0 ? '#ffffff' : '#b8fffa');
    if (i % 4 === 0) {
      setPx(g, px + 1, py, '#7ef7f2');
      setPx(g, px, py + 1, '#7ef7f2');
    }
  }
  return gridToTexture(g);
}

function createWaterJetTexture() {
  const g = createGrid(4, 12);
  for (let y = 0; y < 12; y++) {
    const isDrop = y % 3 === 0;
    setPx(g, 1, y, isDrop ? '#e6ffff' : '#7ef7f2');
    setPx(g, 2, y, y % 4 === 1 ? '#ffffff' : '#4adcd6');
    if (y % 4 === 2) setPx(g, 0, y, '#8ffaf5');
    if (y % 4 === 0) setPx(g, 3, y, '#8ffaf5');
  }
  const tex = gridToTexture(g);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildParabolicJetGeometry() {
  // Crossed thin curved ribbon arching cleanly from spout (0, 1.56, 0.72) to basin (0, 0.87, 1.03)
  const segs = 7;
  const positions = [];
  const uvs = [];
  const indices = [];
  const p0 = new THREE.Vector3(0, 1.58, 0.70);
  const p1 = new THREE.Vector3(0, 1.50, 0.96);
  const p2 = new THREE.Vector3(0, 0.87, 1.03);
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  const pts = curve.getPoints(segs);

  let vertBase = 0;
  for (const mode of [0, 1]) {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = pts[i];
      const hw = 0.052 + t * 0.042;
      if (mode === 0) {
        // Vertical ribbon facing sideways
        positions.push(p.x - hw, p.y, p.z, p.x + hw, p.y, p.z);
      } else {
        // Perpendicular ribbon for volume from every camera orbit
        const tang = curve.getTangent(t);
        const ny = -tang.z * hw;
        const nz = tang.y * hw;
        positions.push(p.x, p.y - ny, p.z - nz, p.x, p.y + ny, p.z + nz);
      }
      uvs.push(0, 1 - t, 1, 1 - t);
      if (i < segs) {
        const a = vertBase + i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    vertBase += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Pixel-Art Slice Builders for All 11 Variants ----------

/**
 * 1. Galician Hórreo (14 slices, 28×18 px)
 * Granite pillars (pés) with mushroom-cap tornarratos, wooden slatted chamber,
 * terracotta pitched roof, end stone crosses!
 */
function buildHorreoSlice(i) {
  const g = createGrid(28, 18);
  const stoneDk = '#66635c';
  const stoneMd = '#8f8b82';
  const stoneHi = '#b3afa4';
  const woodDk = '#4a2e1a';
  const woodMd = '#7c5130';
  const woodHi = '#a36e45';
  const roofDk = '#7d3922';
  const roofMd = '#b85c38';
  const roofHi = '#d47952';

  const pillarXs = [5, 13, 21];
  const pillarYs = [5, 12];

  if (i <= 2) {
    // 6 granite pillars (pés)
    for (const px of pillarXs) {
      for (const py of pillarYs) {
        fillRect(g, px, py - 1, px + 1, py, i === 0 ? stoneDk : stoneMd);
        setPx(g, px, py - 1, stoneHi);
      }
    }
    if (i === 0) {
      // Low stepped granite sill stones connecting pillars
      fillRect(g, 4, 4, 23, 5, stoneDk);
      fillRect(g, 4, 11, 23, 12, stoneDk);
    }
  } else if (i === 3) {
    // Iconic circular granite tornarratos (rat-guard caps) atop each pillar
    for (const px of pillarXs) {
      for (const py of pillarYs) {
        fillRect(g, px - 1, py - 2, px + 2, py + 1, stoneMd);
        fillRect(g, px, py - 1, px + 1, py, stoneHi);
      }
    }
  } else if (i === 4 || i === 5) {
    // Granite floor frame (grade)
    fillRect(g, 3, 4, 24, 13, i === 4 ? stoneDk : stoneMd);
    fillRect(g, 4, 5, 23, 12, i === 4 ? stoneMd : stoneHi);
  } else if (i >= 6 && i <= 9) {
    // Wooden slatted granary chamber (cámara) with vertical ventilation gaps
    fillRect(g, 4, 5, 23, 12, woodDk);
    for (let x = 5; x <= 22; x++) {
      const isSlat = x % 2 === 1;
      setPx(g, x, 5, isSlat ? woodMd : woodDk);
      setPx(g, x, 12, isSlat ? woodHi : woodDk);
    }
    for (let y = 6; y <= 11; y++) {
      setPx(g, 4, y, woodMd);
      setPx(g, 23, y, i === 7 || i === 8 ? '#2b1a0e' : woodMd); // small gable door
    }
    // Granite corner quoins
    fillRect(g, 4, 5, 5, 6, stoneMd);
    fillRect(g, 22, 5, 23, 6, stoneMd);
    fillRect(g, 4, 11, 5, 12, stoneMd);
    fillRect(g, 22, 11, 23, 12, stoneMd);
    if (i === 9) {
      // Eave timber cornice
      fillRect(g, 3, 4, 24, 13, woodDk);
      fillRect(g, 4, 5, 23, 12, woodMd);
    }
  } else if (i >= 10 && i <= 12) {
    // Pitched terracotta gable roof shrinking along Y
    const shrink = i - 10;
    const y0 = 3 + shrink * 2;
    const y1 = 14 - shrink * 2;
    for (let y = y0; y <= y1; y++) {
      for (let x = 2; x <= 25; x++) {
        const isRidgeRib = x % 2 === 0;
        const sideHi = y < 9 ? (isRidgeRib ? roofHi : roofMd) : (isRidgeRib ? roofMd : roofDk);
        setPx(g, x, y, sideHi);
      }
    }
    // Stone gable coping on both ends
    fillRect(g, 2, y0, 3, y1, stoneMd);
    fillRect(g, 24, y0, 25, y1, stoneMd);
  } else if (i === 13) {
    // Ridge tiles + two iconic end stone crosses (pináculos / cruces)
    fillRect(g, 3, 8, 24, 9, roofHi);
    fillRect(g, 2, 7, 3, 10, stoneHi);
    fillRect(g, 24, 7, 25, 10, stoneHi);
    setPx(g, 2, 8, '#f0ebe0');
    setPx(g, 25, 8, '#f0ebe0');
    setPx(g, 3, 6, stoneHi);
    setPx(g, 24, 6, stoneHi);
    setPx(g, 3, 11, stoneHi);
    setPx(g, 24, 11, stoneHi);
  }

  addOutline(g);
  return g;
}

/**
 * 2. Galician Cruceiro (16 slices, 20×20 px)
 * Stepped stone pedestal, octagonal shaft, carved capital & cross!
 */
function buildCruceiroSlice(i) {
  const g = createGrid(20, 20);
  const stDk = '#64625c';
  const stMd = '#8e8a80';
  const stHi = '#b8b3a8';
  const moss = '#547345';

  if (i === 0) {
    fillRect(g, 4, 4, 15, 15, stDk);
    fillRect(g, 5, 5, 14, 14, stMd);
    setPx(g, 4, 4, moss);
    setPx(g, 15, 14, moss);
  } else if (i === 1) {
    fillRect(g, 5, 5, 14, 14, stDk);
    fillRect(g, 6, 6, 13, 13, stMd);
    setPx(g, 6, 13, moss);
  } else if (i === 2) {
    fillRect(g, 6, 6, 13, 13, stMd);
    fillRect(g, 7, 7, 12, 12, stHi);
  } else if (i === 3 || i === 4) {
    fillRect(g, 7, 7, 12, 12, i === 3 ? stDk : stMd);
    fillRect(g, 8, 8, 11, 11, stHi);
  } else if (i >= 5 && i <= 10) {
    // Slender octagonal granite shaft (fuste)
    fillRect(g, 8, 8, 11, 11, stMd);
    setPx(g, 8, 8, null);
    setPx(g, 11, 8, null);
    setPx(g, 8, 11, null);
    setPx(g, 11, 11, null);
    setPx(g, 9, 9, stHi);
    setPx(g, 10, 10, i % 2 === 0 ? stDk : stMd);
  } else if (i === 11) {
    // Flared sculpted capital (capitel)
    fillRect(g, 7, 7, 12, 12, stMd);
    fillRect(g, 8, 8, 11, 11, stHi);
    setPx(g, 7, 7, stDk);
    setPx(g, 12, 7, stDk);
    setPx(g, 7, 12, stDk);
    setPx(g, 12, 12, stDk);
  } else if (i === 12 || i === 14) {
    fillRect(g, 9, 9, 10, 10, stHi);
    setPx(g, 10, 10, stMd);
  } else if (i === 13) {
    // Cross arms extending across X
    fillRect(g, 5, 9, 14, 10, stMd);
    fillRect(g, 6, 9, 13, 9, stHi);
    fillRect(g, 9, 8, 10, 11, stHi);
  } else if (i === 15) {
    // Top finial
    fillRect(g, 9, 9, 10, 10, '#d9d4c8');
  }

  addOutline(g);
  return g;
}

/**
 * 3. Fonte dos Catro Canos (12 slices, 26×26 px)
 * Octagonal granite basin with luminous turquoise water + central pillar & 4 bronze spouts!
 */
function buildFonteSlice(i) {
  const g = createGrid(26, 26);
  const stDk = '#5c5a55';
  const stMd = '#87837a';
  const stHi = '#b5b0a4';
  const wDeep = '#1a7578';
  const wMid = '#32c7c2';
  const wHi = '#84f7f2';
  const bronze = '#b5843c';

  if (i === 0) {
    fillCircle(g, 12.5, 12.5, 10.6, stDk);
    fillCircle(g, 12.5, 12.5, 9.5, stMd);
  } else if (i === 1 || i === 2) {
    // Octagonal granite basin wall & deep turquoise water
    fillCircle(g, 12.5, 12.5, 9.4, stMd);
    fillCircle(g, 12.5, 12.5, 8.0, i === 1 ? wDeep : wMid);
    if (i === 2) {
      fillCircle(g, 12.5, 12.5, 6.2, wDeep);
      // 4 bright splash ripples aligned with the 4 spouts
      setPx(g, 12, 7, wHi); setPx(g, 13, 7, wHi);
      setPx(g, 12, 18, wHi); setPx(g, 13, 18, wHi);
      setPx(g, 7, 12, wHi); setPx(g, 7, 13, wHi);
      setPx(g, 18, 12, wHi); setPx(g, 18, 13, wHi);
    }
    fillRect(g, 10, 10, 15, 15, stDk);
  } else if (i === 3) {
    // Basin granite lip + water edge shimmer
    fillCircle(g, 12.5, 12.5, 9.6, stHi);
    fillCircle(g, 12.5, 12.5, 7.8, wMid);
    fillCircle(g, 12.5, 12.5, 6.4, null);
    // Re-draw central stone pedestal inside empty center
    fillRect(g, 10, 10, 15, 15, stMd);
    fillRect(g, 11, 11, 14, 14, stHi);
    // Thin water sheen ring pixels
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      setPx(g, 12.5 + Math.cos(ang) * 7.0, 12.5 + Math.sin(ang) * 7.0, a % 2 === 0 ? wHi : wMid);
    }
  } else if (i >= 4 && i <= 8) {
    // Central carved granite column
    const r = i === 4 ? 3.2 : 2.3;
    fillCircle(g, 12.5, 12.5, r, i === 4 ? stDk : stMd);
    fillRect(g, 11, 11, 14, 14, stHi);
    if (i === 6) {
      // 4 iconic bronze spouts ("catro canos") facing N, S, E, W
      fillRect(g, 12, 8, 13, 10, bronze);
      fillRect(g, 12, 15, 13, 17, bronze);
      fillRect(g, 8, 12, 10, 13, bronze);
      fillRect(g, 15, 12, 17, 13, bronze);
      setPx(g, 12, 7, wHi);
      setPx(g, 13, 18, wHi);
      setPx(g, 7, 12, wHi);
      setPx(g, 18, 13, wHi);
    }
  } else if (i === 9) {
    // Cornice ledge
    fillRect(g, 9, 9, 16, 16, stMd);
    fillRect(g, 10, 10, 15, 15, stHi);
  } else if (i === 10) {
    fillCircle(g, 12.5, 12.5, 2.5, stHi);
  } else if (i === 11) {
    // Decorative top finial sphere
    fillRect(g, 11, 11, 14, 14, '#cfc9bc');
    setPx(g, 12, 11, '#f2ede0');
  }

  addOutline(g);
  return g;
}

/**
 * 4. Monumento aos Canteiros (14 slices, 22×22 px)
 * Stepped granite plinth + sculpted Galician stonemason with mallet & boina!
 */
function buildCanteirosSlice(i) {
  const g = createGrid(22, 22);
  const stDk = '#5f5d57';
  const stMd = '#8d897f';
  const stHi = '#bab5aa';
  const scMd = '#aba69a';
  const scHi = '#d6d1c6';
  const plaque = '#383024';

  if (i === 0) {
    fillRect(g, 4, 4, 17, 17, stDk);
    fillRect(g, 5, 5, 16, 16, stMd);
  } else if (i === 1) {
    fillRect(g, 5, 5, 16, 16, stMd);
    fillRect(g, 6, 6, 15, 15, stHi);
  } else if (i === 2) {
    fillRect(g, 6, 6, 15, 15, stDk);
    fillRect(g, 7, 7, 14, 14, stMd);
  } else if (i >= 3 && i <= 6) {
    // Tapered pedestal shaft + front plaque on slice 4-5
    fillRect(g, 7, 7, 14, 14, stMd);
    fillRect(g, 8, 8, 13, 13, stHi);
    if (i === 4 || i === 5) {
      fillRect(g, 9, 14, 12, 14, plaque);
      setPx(g, 10, 14, '#c7a454');
    }
  } else if (i === 7 || i === 8) {
    // Wide stance sculpted granite boots/legs of the canteiro
    fillRect(g, 8, 9, 10, 12, scMd);
    fillRect(g, 12, 9, 14, 12, scMd);
    setPx(g, 9, 10, scHi);
    setPx(g, 13, 10, scHi);
  } else if (i === 9 || i === 10) {
    // Torso, stonemason apron & chisel block in front
    fillRect(g, 8, 8, 13, 12, scMd);
    fillRect(g, 9, 9, 12, 11, scHi);
    if (i === 10) {
      // Sculpted granite block being carved
      fillRect(g, 10, 13, 13, 15, stHi);
    }
  } else if (i === 11) {
    // Broad shoulders & raised right arm holding mallet (maceta)
    fillRect(g, 7, 9, 14, 12, scMd);
    fillRect(g, 8, 9, 13, 11, scHi);
    fillRect(g, 14, 11, 16, 13, '#7e7a70'); // mallet head
  } else if (i === 12) {
    // Head
    fillRect(g, 9, 9, 12, 12, scHi);
    setPx(g, 10, 12, scMd);
  } else if (i === 13) {
    // Traditional Galician boina (beret cap)
    fillEllipse(g, 10.5, 10.5, 2.5, 2.1, '#5e5a53');
    setPx(g, 10, 10, '#858077');
  }

  addOutline(g);
  return g;
}

/**
 * 5. Galician Pine — Piñeiro (14 slices, 22×22 px)
 * Textured bark trunk + scalloped conical forest-green boughs!
 */
function buildPineSlice(i) {
  const g = createGrid(22, 22);
  const barkDk = '#3b2619';
  const barkMd = '#5e3d28';
  const pineSh = '#183326';
  const pineDk = '#234a34';
  const pineMd = '#356b43';
  const pineHi = '#549154';

  if (i <= 3) {
    const r = i === 0 ? 2.6 : 1.7;
    fillCircle(g, 10.5, 10.5, r, barkDk);
    fillCircle(g, 10.2, 10.2, Math.max(0.8, r - 0.6), barkMd);
    if (i === 0) {
      setPx(g, 8, 10, '#446338');
      setPx(g, 13, 11, '#446338');
    }
  } else {
    // Two-tiered scalloped conifer radii
    const radii = [0, 0, 0, 0, 8.2, 7.3, 6.1, 7.0, 6.0, 4.9, 5.2, 4.0, 2.6, 1.3];
    const r = radii[i];
    const lobes = i < 10 ? 7 : 5;
    const phase = i * 0.63;

    for (let y = 0; y < 22; y++) {
      for (let x = 0; x < 22; x++) {
        const dx = x - 10.5;
        const dy = y - 10.5;
        const d = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const scalloped = r * (0.84 + 0.18 * Math.sin(ang * lobes + phase));
        if (d <= scalloped) {
          const sun = (-dx * 0.6 - dy * 0.8) / Math.max(1, r);
          const edge = d / Math.max(1, scalloped);
          let col = pineMd;
          if (i % 3 === 1 && edge < 0.72) col = pineSh;
          else if (sun > 0.35 && edge > 0.45) col = pineHi;
          else if (sun < -0.25 || edge < 0.35) col = pineDk;
          setPx(g, x, y, col);
        }
      }
    }
    // Trunk peek inside lower bough slices
    if (i <= 6) {
      fillRect(g, 10, 10, 11, 11, barkDk);
    }
  }

  addOutline(g);
  return g;
}

/**
 * 6. Galician Eucalyptus — Eucalipto (15 slices, 22×22 px)
 * Tall pale peeling bark trunk + airy blue-green asymmetric pixel crown!
 */
function buildEucalyptusSlice(i) {
  const g = createGrid(22, 22);
  const barkDk = '#6d5e4e';
  const barkMd = '#a69e8e';
  const barkHi = '#cfc9bc';
  const lfSh = '#24454a';
  const lfDk = '#326063';
  const lfMd = '#49827c';
  const lfHi = '#72ab98';

  if (i <= 6) {
    // Tall pale eucalyptus trunk with peeling strips
    const r = i === 0 ? 2.2 : i <= 2 ? 1.5 : 1.25;
    fillCircle(g, 10.5, 10.5, r, barkMd);
    setPx(g, 10, 10, barkHi);
    if (i % 2 === 1) setPx(g, 11, 11, barkDk);
    if (i === 5) setPx(g, 9, 10, barkDk);
  } else {
    // Airy clustered blue-green canopy lobes (with sky gaps!)
    const clustersBySlice = {
      7: [
        [7.5, 8.5, 3.0],
        [13.5, 12.0, 2.8],
      ],
      8: [
        [7.0, 9.0, 3.8],
        [13.8, 12.5, 3.6],
        [11.5, 6.5, 2.7],
      ],
      9: [
        [6.8, 11.5, 3.7],
        [14.2, 8.8, 3.8],
        [11.2, 14.5, 3.2],
      ],
      10: [
        [10.2, 7.2, 4.1],
        [14.5, 12.2, 3.5],
        [7.2, 13.0, 3.2],
      ],
      11: [
        [8.5, 8.5, 3.8],
        [13.5, 10.8, 3.6],
        [10.5, 14.2, 2.8],
      ],
      12: [
        [10.5, 9.8, 4.2],
        [13.6, 13.2, 2.4],
      ],
      13: [
        [9.8, 9.5, 3.4],
        [12.8, 10.8, 2.4],
      ],
      14: [[10.5, 10.0, 2.3]],
    };

    const clusters = clustersBySlice[i] || [];
    for (const [cx, cy, r] of clusters) {
      for (let y = 0; y < 22; y++) {
        for (let x = 0; x < 22; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const d = Math.hypot(dx, dy);
          if (d <= r) {
            const hash = ((x * 37 + y * 17 + i * 29) & 7);
            if (d > r - 0.7 && hash === 0) continue; // airy leaf edge holes
            const sun = (-dx - dy) / Math.max(1, r);
            let col = lfMd;
            if (sun > 0.45) col = lfHi;
            else if (sun < -0.45) col = lfSh;
            else if (hash < 2) col = lfDk;
            setPx(g, x, y, col);
          }
        }
      }
    }
    if (i <= 9) {
      setPx(g, 10, 10, barkMd);
      setPx(g, 11, 10, barkDk);
    }
  }

  addOutline(g);
  return g;
}

/**
 * 7. Wrought-iron & timber park bench (8 slices, 20×10 px)
 */
function buildBenchSlice(i) {
  const g = createGrid(20, 10);
  const iron = '#262d38';
  const ironHi = '#434d5e';
  const woodDk = '#57361e';
  const woodMd = '#8a5932';
  const woodHi = '#b37a49';

  if (i <= 2) {
    // 3 wrought-iron side/center legs
    for (const lx of [3, 16]) {
      fillRect(g, lx, 2, lx, 7, iron);
      if (i === 0) setPx(g, lx, 2, ironHi);
    }
    if (i === 1) {
      fillRect(g, 4, 4, 15, 4, iron); // lower stretcher bar
    }
  } else if (i === 3) {
    // Timber seat slats + iron armrests
    fillRect(g, 2, 3, 17, 7, woodDk);
    fillRect(g, 3, 3, 16, 3, woodHi);
    fillRect(g, 3, 5, 16, 5, woodMd);
    fillRect(g, 3, 7, 16, 7, woodHi);
    fillRect(g, 2, 3, 2, 7, ironHi);
    fillRect(g, 17, 3, 17, 7, ironHi);
  } else if (i === 4 || i === 5) {
    // Iron armrests + rising timber backrest slats along rear (y = 2)
    fillRect(g, 2, 2, 2, 6, iron);
    fillRect(g, 17, 2, 17, 6, iron);
    fillRect(g, 3, 2, 16, 2, i === 4 ? woodDk : woodMd);
    setPx(g, 9, 2, ironHi);
    setPx(g, 10, 2, ironHi);
  } else if (i === 6) {
    fillRect(g, 3, 2, 16, 2, woodMd);
    setPx(g, 2, 2, ironHi);
    setPx(g, 17, 2, ironHi);
  } else if (i === 7) {
    // Top timber rail
    fillRect(g, 2, 2, 17, 2, woodHi);
  }

  addOutline(g);
  return g;
}

/**
 * 8. Barbería de Paco rotating Barber Pole (12 slices, 12×12 px)
 */
function buildBarberPoleSlice(i) {
  const g = createGrid(12, 12);
  const iron = '#2c3340';
  const chrome = '#cdd6e3';
  const chromeHi = '#f2f6fa';
  const red = '#e03a48';
  const white = '#f5f2eb';
  const blue = '#2b6ee0';

  if (i === 0) {
    fillCircle(g, 5.5, 5.5, 3.6, iron);
    fillCircle(g, 5.5, 5.5, 2.2, '#495366');
  } else if (i === 1 || i === 10) {
    // Lower/upper chrome collars
    fillCircle(g, 5.5, 5.5, 3.1, chrome);
    fillCircle(g, 5.2, 5.2, 1.8, chromeHi);
  } else if (i >= 2 && i <= 9) {
    // Diagonal spiral red / white / blue cylinder — rotating the mesh around Y animates the swirl!
    const phase = (i - 2) * 0.785; // 45 deg helical twist per slice
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const dx = x - 5.5;
        const dy = y - 5.5;
        if (dx * dx + dy * dy <= 7.2) {
          let ang = Math.atan2(dy, dx) + phase;
          ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const sector = Math.floor((ang / (Math.PI * 2)) * 4);
          const col = sector === 0 ? red : sector === 2 ? blue : white;
          setPx(g, x, y, col);
        }
      }
    }
  } else if (i === 11) {
    // Glowing red glass finial globe
    fillCircle(g, 5.5, 5.5, 2.8, '#ff5964');
    setPx(g, 5, 4, '#ffd4d8');
  }

  addOutline(g);
  return g;
}

/**
 * 9. Carved Granite Flower Trough — Xardineira (8 slices, 18×12 px)
 * Carved granite basin with soil, green foliage, and red/gold Galician flowers!
 */
function buildPlanterSlice(i) {
  const g = createGrid(18, 12);
  const stDk = '#5b5852';
  const stMd = '#8f8b82';
  const stHi = '#b5b0a4';
  const stTop = '#cfc9bc';
  const soilDk = '#3b281c';
  const soilMd = '#573b27';
  const leafSh = '#1e4226';
  const leafDk = '#2d6134';
  const leafMd = '#488c44';
  const leafHi = '#6fb858';
  const redDk = '#a8222a';
  const redMd = '#de3c3c';
  const redHi = '#ff7266';
  const goldDk = '#c28c19';
  const goldMd = '#ebb62d';
  const goldHi = '#ffe675';

  if (i === 0) {
    // Stepped granite feet / plinth
    fillRect(g, 2, 2, 15, 9, stDk);
    fillRect(g, 3, 3, 14, 8, stMd);
  } else if (i === 1) {
    // Solid carved trough lower wall
    fillRect(g, 1, 2, 16, 9, stDk);
    fillRect(g, 2, 2, 15, 9, stMd);
    fillRect(g, 4, 2, 13, 2, stDk);
    fillRect(g, 4, 9, 13, 9, stDk);
  } else if (i === 2) {
    // Mid trough with recessed masonry panel molding
    fillRect(g, 1, 2, 16, 9, stMd);
    fillRect(g, 2, 3, 15, 8, stDk);
    fillRect(g, 3, 4, 14, 7, soilDk);
    fillRect(g, 4, 2, 13, 2, stHi);
    fillRect(g, 4, 9, 13, 9, stHi);
    setPx(g, 1, 5, stHi);
    setPx(g, 16, 6, stHi);
  } else if (i === 3) {
    // Upper stone walls + rich dark soil bed
    fillRect(g, 1, 2, 16, 9, stMd);
    fillRect(g, 2, 3, 15, 8, soilDk);
    for (let x = 3; x <= 14; x++) {
      for (let y = 4; y <= 7; y++) {
        setPx(g, x, y, ((x + y) & 1) === 0 ? soilMd : soilDk);
      }
    }
    setPx(g, 5, 5, leafSh);
    setPx(g, 12, 6, leafSh);
  } else if (i === 4) {
    // Carved projecting stone lip rim + sprouting foliage
    fillRect(g, 1, 1, 16, 10, stHi);
    fillRect(g, 2, 2, 15, 9, stTop);
    fillRect(g, 3, 3, 14, 8, soilMd);
    fillRect(g, 3, 3, 6, 6, leafDk);
    fillRect(g, 7, 4, 11, 8, leafSh);
    fillRect(g, 11, 3, 14, 7, leafDk);
    setPx(g, 5, 5, leafMd);
    setPx(g, 13, 5, leafMd);
  } else if (i === 5) {
    // Lush overflowing foliage base
    fillRect(g, 2, 2, 15, 9, leafSh);
    fillRect(g, 3, 2, 14, 8, leafDk);
    for (let x = 3; x <= 14; x++) {
      for (let y = 3; y <= 8; y++) {
        const h = (x * 7 + y * 13) & 3;
        if (h === 0) setPx(g, x, y, leafHi);
        else if (h < 3) setPx(g, x, y, leafMd);
      }
    }
    // Lower tucked buds
    setPx(g, 4, 8, redDk);
    setPx(g, 9, 3, goldDk);
    setPx(g, 13, 8, redDk);
  } else if (i === 6) {
    // Dense bushy crown bursting with red & gold Galician blooms
    fillEllipse(g, 5.0, 5.5, 3.2, 2.8, leafDk);
    fillEllipse(g, 9.0, 5.8, 3.4, 2.9, leafMd);
    fillEllipse(g, 12.8, 5.3, 3.1, 2.7, leafDk);
    // Red camellia/geranium clusters
    fillRect(g, 3, 4, 4, 5, redMd); setPx(g, 3, 4, redHi);
    fillRect(g, 10, 6, 11, 7, redMd); setPx(g, 11, 6, redHi);
    setPx(g, 14, 4, redDk);
    // Gold toxo/marigold clusters
    fillRect(g, 6, 6, 7, 7, goldMd); setPx(g, 6, 6, goldHi);
    fillRect(g, 8, 3, 9, 4, goldMd); setPx(g, 8, 3, goldHi);
    fillRect(g, 12, 4, 13, 5, goldMd); setPx(g, 13, 4, goldHi);
  } else if (i === 7) {
    // Crisp top blossom petals & bright green leaf tips
    setPx(g, 4, 4, redHi); setPx(g, 5, 5, redMd);
    setPx(g, 7, 6, goldHi); setPx(g, 6, 7, goldMd);
    setPx(g, 8, 3, goldHi); setPx(g, 9, 4, '#fff2b0');
    setPx(g, 11, 6, redHi); setPx(g, 10, 7, redMd);
    setPx(g, 13, 4, goldHi); setPx(g, 14, 5, goldMd);
    setPx(g, 5, 3, leafHi); setPx(g, 12, 7, leafHi);
    setPx(g, 8, 6, leafMd); setPx(g, 10, 4, leafHi);
  }

  addOutline(g);
  return g;
}

/**
 * 10. Traditional Cuntis Carved Granite Bollard — Bolardo de Granito (8 slices, 10×10 px)
 */
function buildBollardSlice(i) {
  const g = createGrid(10, 10);
  const stDk = '#57544e';
  const stMd = '#87837a';
  const stHi = '#b2ada1';
  const stTop = '#d9d4c7';
  const groove = '#4a4741';

  if (i === 0) {
    // Chamfered granite foot
    fillRect(g, 2, 2, 7, 7, stDk);
    setPx(g, 2, 2, null); setPx(g, 7, 2, null);
    setPx(g, 2, 7, null); setPx(g, 7, 7, null);
    fillRect(g, 3, 3, 6, 6, stMd);
  } else if (i === 1 || i === 2) {
    fillCircle(g, 4.5, 4.5, 2.5, stMd);
    setPx(g, 3, 3, stHi);
    setPx(g, 4, 3, stHi);
    setPx(g, 6, 6, stDk);
  } else if (i === 3 || i === 4) {
    fillCircle(g, 4.5, 4.5, 2.3, stMd);
    setPx(g, 3, 3, stHi);
    setPx(g, 5, 6, stDk);
    if (i === 4) setPx(g, 4, 3, stHi);
  } else if (i === 5) {
    // Decorative recessed neck groove
    fillCircle(g, 4.5, 4.5, 1.9, groove);
    setPx(g, 4, 4, stMd);
    setPx(g, 5, 4, stHi);
  } else if (i === 6) {
    // Chamfered stone shoulder
    fillCircle(g, 4.5, 4.5, 2.2, stHi);
    setPx(g, 6, 6, stMd);
    setPx(g, 3, 3, stTop);
  } else if (i === 7) {
    // Carved dome cap
    fillCircle(g, 4.5, 4.5, 1.4, stTop);
    setPx(g, 4, 4, '#ede8dc');
  }

  addOutline(g);
  return g;
}

/**
 * 11. Vintage Dark-Green & Cast-Iron Litter Bin — Papeleira (8 slices, 10×10 px)
 */
function buildTrashbinSlice(i) {
  const g = createGrid(10, 10);
  const ironDk = '#1d2228';
  const ironMd = '#37404c';
  const ironHi = '#5b6678';
  const grnDk = '#1b382a';
  const grnMd = '#2d5e43';
  const grnHi = '#488a63';
  const inner = '#14171c';
  const gold = '#deb24b';

  if (i === 0) {
    fillCircle(g, 4.5, 4.5, 2.6, ironDk);
    fillCircle(g, 4.5, 4.5, 1.6, ironMd);
  } else if (i === 1) {
    fillCircle(g, 4.5, 4.5, 1.4, ironMd);
    setPx(g, 4, 4, ironHi);
  } else if (i === 2) {
    fillCircle(g, 4.5, 4.5, 2.6, grnDk);
    fillCircle(g, 4.5, 4.5, 1.8, grnMd);
    setPx(g, 2, 4, ironMd);
    setPx(g, 7, 4, ironMd);
  } else if (i >= 3 && i <= 5) {
    fillCircle(g, 4.5, 4.5, 2.8, grnMd);
    setPx(g, 3, 3, grnHi);
    setPx(g, 4, 3, grnHi);
    setPx(g, 6, 6, grnDk);
    // Cast-iron vertical straps
    setPx(g, 2, 4, ironMd); setPx(g, 7, 4, ironMd);
    setPx(g, 4, 2, ironMd); setPx(g, 5, 2, ironMd);
    setPx(g, 4, 7, ironMd); setPx(g, 5, 7, ironMd);
    if (i === 4) {
      // Tiny municipal crest badge on front face
      setPx(g, 4, 7, gold);
      setPx(g, 5, 7, gold);
    }
  } else if (i === 6) {
    // Open rim collar with dark interior well
    fillCircle(g, 4.5, 4.5, 2.9, ironMd);
    fillCircle(g, 4.5, 4.5, 1.9, inner);
    setPx(g, 2, 3, ironHi);
    setPx(g, 3, 2, ironHi);
    setPx(g, 6, 2, ironHi);
  } else if (i === 7) {
    // Hooded rain cover over rear half
    fillRect(g, 2, 2, 7, 5, grnDk);
    fillRect(g, 3, 2, 6, 4, grnMd);
    fillRect(g, 3, 3, 5, 3, grnHi);
    setPx(g, 4, 2, ironHi);
    setPx(g, 5, 2, ironHi);
  }

  addOutline(g);
  return g;
}

const VARIANT_SPECS = {
  horreo: {
    sliceCount: 14,
    planeW: 3.8,
    planeL: 2.45,
    yMin: 0.08,
    yMax: 3.45,
    shadowScale: 2.3,
    builder: buildHorreoSlice,
  },
  cruceiro: {
    sliceCount: 16,
    planeW: 2.3,
    planeL: 2.3,
    yMin: 0.08,
    yMax: 4.85,
    shadowScale: 1.5,
    builder: buildCruceiroSlice,
  },
  fonte: {
    sliceCount: 12,
    planeW: 4.2,
    planeL: 4.2,
    yMin: 0.08,
    yMax: 2.95,
    shadowScale: 2.4,
    builder: buildFonteSlice,
  },
  canteiros: {
    sliceCount: 14,
    planeW: 2.9,
    planeL: 2.9,
    yMin: 0.08,
    yMax: 4.15,
    shadowScale: 1.7,
    builder: buildCanteirosSlice,
  },
  pine_stack: {
    sliceCount: 14,
    planeW: 4.1,
    planeL: 4.1,
    yMin: 0.08,
    yMax: 6.5,
    shadowScale: 2.1,
    builder: buildPineSlice,
  },
  eucalyptus_stack: {
    sliceCount: 15,
    planeW: 4.0,
    planeL: 4.0,
    yMin: 0.08,
    yMax: 7.9,
    shadowScale: 1.85,
    builder: buildEucalyptusSlice,
  },
  bench_stack: {
    sliceCount: 8,
    planeW: 2.2,
    planeL: 1.1,
    yMin: 0.06,
    yMax: 0.98,
    shadowScale: 1.2,
    builder: buildBenchSlice,
  },
  barber_pole_stack: {
    sliceCount: 12,
    planeW: 0.85,
    planeL: 0.85,
    yMin: 0.06,
    yMax: 2.35,
    shadowScale: 0.55,
    builder: buildBarberPoleSlice,
  },
  planter_stack: {
    sliceCount: 8,
    planeW: 1.45,
    planeL: 0.95,
    yMin: 0.06,
    yMax: 0.92,
    shadowScale: 1.05,
    builder: buildPlanterSlice,
  },
  bollard_stack: {
    sliceCount: 8,
    planeW: 0.52,
    planeL: 0.52,
    yMin: 0.06,
    yMax: 0.92,
    shadowScale: 0.48,
    builder: buildBollardSlice,
  },
  trashbin_stack: {
    sliceCount: 8,
    planeW: 0.56,
    planeL: 0.56,
    yMin: 0.06,
    yMax: 0.96,
    shadowScale: 0.50,
    builder: buildTrashbinSlice,
  },
};

// ---------- Shared Asset Cache (textures, materials, geometries) ----------

let sharedCache = null;
let cacheRefCount = 0;

function acquireSharedAssets() {
  if (sharedCache) {
    cacheRefCount += 1;
    return sharedCache;
  }

  const variants = {};
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  for (const [name, spec] of Object.entries(VARIANT_SPECS)) {
    const geo = new THREE.PlaneGeometry(spec.planeW, spec.planeL);
    geo.rotateX(-Math.PI / 2);

    const textures = [];
    const materials = [];
    const yStep = (spec.yMax - spec.yMin) / Math.max(1, spec.sliceCount - 1);

    for (let i = 0; i < spec.sliceCount; i++) {
      const grid = spec.builder(i);
      const tex = gridToTexture(grid);
      const t = spec.sliceCount > 1 ? i / (spec.sliceCount - 1) : 1;
      // Smooth vertical Ambient Occlusion: gently darkened bottom 25% rising smoothly 0.78 -> 1.00
      let ao = t < 0.25
        ? 0.78 + (t / 0.25) * 0.12
        : 0.90 + ((t - 0.25) / 0.75) * 0.10;
      if (name === 'fonte' && (i === 1 || i === 2 || i === 3)) {
        ao = Math.max(0.88, ao);
      } else if (name === 'barber_pole_stack' && i >= 2) {
        ao = Math.max(0.86, ao);
      }

      const matOpts = {
        map: tex,
        color: new THREE.Color(ao, ao, ao),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: name === 'barber_pole_stack' ? 0.45 : 0.88,
        metalness: name === 'barber_pole_stack' ? 0.18 : 0.04,
      };
      // Subtle turquoise glow inside Fonte dos Catro Canos water slices
      if (name === 'fonte' && (i === 1 || i === 2 || i === 3)) {
        matOpts.emissive = new THREE.Color('#1a7070');
        matOpts.emissiveIntensity = 0.55;
      }
      // Subtle lit glass on barber pole striped cylinder & finial
      if (name === 'barber_pole_stack' && i >= 2) {
        matOpts.emissive = new THREE.Color(i === 11 ? '#701820' : '#242936');
        matOpts.emissiveIntensity = i === 11 ? 0.75 : 0.25;
      }

      const mat = new THREE.MeshStandardMaterial(matOpts);
      textures.push(tex);
      materials.push(mat);
    }

    variants[name] = { spec, geo, yStep, textures, materials };
  }

  sharedCache = { variants, shadowGeo, shadowTex, shadowMat };
  cacheRefCount = 1;
  return sharedCache;
}

function releaseSharedAssets() {
  cacheRefCount -= 1;
  if (cacheRefCount > 0 || !sharedCache) return;
  for (const v of Object.values(sharedCache.variants)) {
    v.geo.dispose();
    v.materials.forEach((m) => m.dispose());
    v.textures.forEach((t) => t.dispose());
  }
  sharedCache.shadowGeo.dispose();
  sharedCache.shadowMat.dispose();
  sharedCache.shadowTex.dispose();
  sharedCache = null;
  cacheRefCount = 0;
}

// ---------- Spatial helpers: road & waterway clearance + safe spiral placement ----------

function distSqToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function buildSegmentList(polylines, padFn) {
  const segs = [];
  for (const item of polylines || []) {
    const pts = item?.pts;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const pad = padFn ? padFn(item) : 3.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      // Ignore far-away segments beyond world radius
      if (Math.min(Math.abs(a[0]), Math.abs(b[0])) > 330 && Math.min(Math.abs(a[1]), Math.abs(b[1])) > 330) {
        continue;
      }
      segs.push({
        ax: a[0],
        az: a[1],
        bx: b[0],
        bz: b[1],
        minX: Math.min(a[0], b[0]) - pad,
        maxX: Math.max(a[0], b[0]) + pad,
        minZ: Math.min(a[1], b[1]) - pad,
        maxZ: Math.max(a[1], b[1]) + pad,
        pad,
      });
    }
  }
  return segs;
}

function isNearSegments(x, z, segs, extraMargin = 0) {
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (
      x < s.minX - extraMargin ||
      x > s.maxX + extraMargin ||
      z < s.minZ - extraMargin ||
      z > s.maxZ + extraMargin
    ) {
      continue;
    }
    const r = s.pad + extraMargin;
    if (distSqToSegment(x, z, s.ax, s.az, s.bx, s.bz) < r * r) return true;
  }
  return false;
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const zi = pts[i][1];
    const xj = pts[j][0];
    const zj = pts[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function roadHalfWidth(road) {
  switch (road?.type) {
    case 'trunk':
    case 'primary':
      return 5.0;
    case 'secondary':
    case 'tertiary':
      return 4.2;
    case 'residential':
    case 'unclassified':
      return 3.4;
    case 'living_street':
    case 'pedestrian':
      return 3.2;
    default:
      return 2.4;
  }
}

/**
 * Builds a single standalone sprite-stacked THREE.Group (for hero monuments & spinning pole)
 * with tri-step sub-slices (0, 0.33, 0.66) so there are zero horizontal gaps even at low tilt.
 */
function buildSinglePropGroup(assets, variantName, name, withShadow = true, dynamicSlices = null) {
  const v = assets.variants[variantName];
  const g = new THREE.Group();
  g.name = name;

  const slices = [];
  const sliceEntries = [];
  const subSteps = [0, 0.33, 0.66];
  for (let i = 0; i < v.spec.sliceCount; i++) {
    for (const sub of subSteps) {
      if (sub > 0 && i === v.spec.sliceCount - 1) continue;
      const baseY = v.spec.yMin + (i + sub) * v.yStep;
      const m = new THREE.Mesh(v.geo, v.materials[i]);
      m.position.y = baseY;
      m.castShadow = false;
      m.receiveShadow = false;
      g.add(m);
      slices.push(m);
      sliceEntries.push({ mesh: m, sliceIdx: i, sub });
      if (dynamicSlices) {
        dynamicSlices.push({ mesh: m, baseY, yMin: v.spec.yMin, isOffset: false });
      }
    }
  }

  if (withShadow) {
    const sh = new THREE.Mesh(assets.shadowGeo, assets.shadowMat);
    sh.position.y = 0.05;
    sh.scale.set(v.spec.shadowScale, v.spec.shadowScale, 1);
    sh.castShadow = false;
    sh.receiveShadow = false;
    g.add(sh);
  }

  return { group: g, slices, sliceEntries };
}

/**
 * Batches multiple instances of a sprite-stacked variant into N InstancedMeshes
 * (1 per horizontal slice) + 1 contact-shadow InstancedMesh. Zero castShadow.
 */
function buildInstancedPropGroup(assets, variantName, transforms, groupName, dynamicSlices = null, doubleDensity = false) {
  const g = new THREE.Group();
  g.name = groupName;
  if (!transforms || transforms.length === 0) return g;

  const v = assets.variants[variantName];
  const count = transforms.length;
  const dummy = new THREE.Object3D();

  // Contact shadow disc batch
  const shadowIM = new THREE.InstancedMesh(assets.shadowGeo, assets.shadowMat, count);
  shadowIM.castShadow = false;
  shadowIM.receiveShadow = false;
  for (let i = 0; i < count; i++) {
    const tr = transforms[i];
    const s = tr.s ?? 1;
    dummy.position.set(tr.x, tr.y + 0.06, tr.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(v.spec.shadowScale * s, v.spec.shadowScale * s, 1);
    dummy.updateMatrix();
    shadowIM.setMatrixAt(i, dummy.matrix);
  }
  shadowIM.instanceMatrix.needsUpdate = true;
  g.add(shadowIM);

  // One InstancedMesh per slice plane (+ optional half-step fill for hero instanced props)
  const subSteps = doubleDensity ? [0, 0.5] : [0];
  for (let sIdx = 0; sIdx < v.spec.sliceCount; sIdx++) {
    for (const sub of subSteps) {
      if (sub > 0 && sIdx === v.spec.sliceCount - 1) continue;
      const im = new THREE.InstancedMesh(v.geo, v.materials[sIdx], count);
      im.castShadow = false;
      im.receiveShadow = false;
      const baseSliceY = v.spec.yMin + (sIdx + sub) * v.yStep;

      for (let i = 0; i < count; i++) {
        const tr = transforms[i];
        const s = tr.s ?? 1;
        const sy = tr.sy ?? s;
        dummy.position.set(tr.x, tr.y + baseSliceY * sy, tr.z);
        dummy.rotation.set(0, tr.yaw ?? 0, 0);
        dummy.scale.set(s, sy, s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      g.add(im);
      if (dynamicSlices) {
        dynamicSlices.push({ mesh: im, baseY: baseSliceY, yMin: v.spec.yMin, isOffset: true });
      }
    }
  }

  return g;
}

export function createSpriteStackedProps(
  scene,
  {
    osmData,
    landmarks = {},
    getGroundY,
    isBlocked,
    registerCircleCollider,
    registerBoxCollider,
  } = {}
) {
  const assets = acquireSharedAssets();
  const group = new THREE.Group();
  group.name = 'SpriteStackedProps';
  if (scene) scene.add(group);

  const safeGroundY = typeof getGroundY === 'function' ? getGroundY : () => 0;
  const safeIsBlocked = typeof isBlocked === 'function' ? isBlocked : () => false;
  const dynamicSlices = [];
  const colliders = [];

  function addCircleCollider(x, z, r, tag) {
    colliders.push({ kind: 'circle', x, z, r, tag });
    if (typeof registerCircleCollider === 'function') {
      registerCircleCollider(x, z, r, tag);
    }
  }

  function addBoxCollider(x, z, halfW, halfD, yaw, tag) {
    colliders.push({ kind: 'box', x, z, halfW, halfD, yaw, tag });
    if (typeof registerBoxCollider === 'function') {
      registerBoxCollider(x, z, halfW, halfD, yaw, tag);
    }
  }

  const roadSegs = buildSegmentList(osmData?.roads, roadHalfWidth);
  const riverSegs = buildSegmentList(osmData?.waterways, () => 6.0);

  const plaza = landmarks?.plaza || { x: 10, z: -2 };
  const concello = landmarks?.concello || { x: -8, z: 0.5 };
  const ig = landmarks?.iglesia || { x: -27, z: -6 };
  const termas = landmarks?.termas || { x: -116, z: -36 };
  const bp = landmarks?.barberia_paco || { x: 36, z: -18 };
  const puente = landmarks?.puente || { x: -153.95, z: -138.4 };

  const doorwayGuards = Object.values(landmarks)
    .filter((lm) => lm && typeof lm.x === 'number' && typeof lm.z === 'number')
    .map((lm) => ({ x: lm.x, z: lm.z }));

  const occupiedProps = [];

  function isClearOfProps(x, z, minSep) {
    for (let i = 0; i < occupiedProps.length; i++) {
      if (Math.hypot(x - occupiedProps[i].x, z - occupiedProps[i].z) < minSep + occupiedProps[i].r) {
        return false;
      }
    }
    return true;
  }

  function isClearOfDoorways(x, z, minDist = 3.4) {
    for (let i = 0; i < doorwayGuards.length; i++) {
      if (Math.hypot(x - doorwayGuards[i].x, z - doorwayGuards[i].z) < minDist) return false;
    }
    return true;
  }

  function findSafeSpot(targetX, targetZ, radius, opts = {}) {
    const checkRoads = opts.checkRoads !== false;
    const checkRiver = opts.checkRiver !== false;
    const checkDoors = opts.checkDoors !== false;
    const minPlazaDist = opts.minPlazaDist ?? 0;
    const roadMargin = opts.roadMargin ?? radius * 0.45;
    const maxSearch = opts.maxSearch ?? 16;

    const ok = (x, z) => {
      if (safeIsBlocked(x, z, radius)) return false;
      if (checkRiver && isNearSegments(x, z, riverSegs, 0.5)) return false;
      if (checkRoads && isNearSegments(x, z, roadSegs, roadMargin)) return false;
      if (minPlazaDist > 0 && Math.hypot(x - plaza.x, z - plaza.z) < minPlazaDist) return false;
      if (checkDoors && !isClearOfDoorways(x, z, opts.doorDist ?? 3.4)) return false;
      if (!isClearOfProps(x, z, radius)) return false;
      return true;
    };

    if (ok(targetX, targetZ)) return { x: targetX, z: targetZ };
    for (let r = 1.0; r <= maxSearch; r += 1.2) {
      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const tx = targetX + Math.cos(a) * r;
        const tz = targetZ + Math.sin(a) * r;
        if (ok(tx, tz)) return { x: tx, z: tz };
      }
    }
    return null;
  }

  // ---------- 1. Fonte dos Catro Canos (exact GPS: -42.2, -130.5) ----------
  const fontePos =
    findSafeSpot(-42.2, -130.5, 1.8, { checkRoads: false, maxSearch: 12 }) || {
      x: -42.2,
      z: -130.5,
    };
  const fonteObj = buildSinglePropGroup(assets, 'fonte', 'FonteCatroCanos', true, dynamicSlices);
  fonteObj.group.position.set(fontePos.x, safeGroundY(fontePos.x, fontePos.z), fontePos.z);
  group.add(fonteObj.group);
  occupiedProps.push({ x: fontePos.x, z: fontePos.z, r: 2.6 });
  addCircleCollider(fontePos.x, fontePos.z, 1.90, 'fonte');

  // Animated turquoise parabolic water jets, concentric pixel-art splash rings & shimmering water surface
  const jetGeo = buildParabolicJetGeometry();
  const jetTex = createWaterJetTexture();
  const splashGeo = new THREE.PlaneGeometry(0.92, 0.92);
  splashGeo.rotateX(-Math.PI / 2);
  const splashTex = createSplashRingTexture();
  const shimmerGeo = new THREE.PlaneGeometry(3.25, 3.25);
  shimmerGeo.rotateX(-Math.PI / 2);
  const shimmerTex = createWaterShimmerTexture();
  const glintGeo = new THREE.PlaneGeometry(2.85, 2.85);
  glintGeo.rotateX(-Math.PI / 2);
  const glintTex = createWaterGlintRingTexture();

  const fonteWaterGroup = new THREE.Group();
  fonteWaterGroup.name = 'FonteWaterFX';
  fonteObj.group.add(fonteWaterGroup);

  const shimmerMat = new THREE.MeshBasicMaterial({
    map: shimmerTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shimmerDisc = new THREE.Mesh(shimmerGeo, shimmerMat);
  shimmerDisc.position.y = 0.872;
  shimmerDisc.castShadow = false;
  shimmerDisc.receiveShadow = false;
  fonteWaterGroup.add(shimmerDisc);

  const glintMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glintDisc = new THREE.Mesh(glintGeo, glintMat);
  glintDisc.position.y = 0.878;
  glintDisc.castShadow = false;
  glintDisc.receiveShadow = false;
  fonteWaterGroup.add(glintDisc);

  const fonteJets = [];
  const fonteSplashes = [];
  const spoutDirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  for (let i = 0; i < spoutDirs.length; i++) {
    const [dx, dz] = spoutDirs[i];
    const pivot = new THREE.Group();
    pivot.rotation.y = Math.atan2(dx, dz);

    const jMat = new THREE.MeshBasicMaterial({
      map: jetTex,
      color: 0xb0fffb,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const jet = new THREE.Mesh(jetGeo, jMat);
    jet.castShadow = false;
    jet.receiveShadow = false;
    pivot.add(jet);

    const sMat = new THREE.MeshBasicMaterial({
      map: splashTex,
      color: 0xd0fffe,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const splash = new THREE.Mesh(splashGeo, sMat);
    splash.position.set(0, 0.888, 1.03);
    splash.castShadow = false;
    splash.receiveShadow = false;
    pivot.add(splash);

    fonteWaterGroup.add(pivot);
    fonteJets.push({ mesh: jet, mat: jMat, phase: i * 1.15 });
    fonteSplashes.push({ mesh: splash, mat: sMat, phase: i * 0.27 });
  }

  // ---------- 2. Monumento aos Canteiros (exact GPS: -44.3, 19.4) ----------
  const canteirosPos =
    findSafeSpot(-44.3, 19.4, 1.4, { checkRoads: false, maxSearch: 12 }) || {
      x: -44.3,
      z: 19.4,
    };
  const canteirosObj = buildSinglePropGroup(assets, 'canteiros', 'MonumentoCanteiros', true, dynamicSlices);
  canteirosObj.group.position.set(
    canteirosPos.x,
    safeGroundY(canteirosPos.x, canteirosPos.z),
    canteirosPos.z
  );
  group.add(canteirosObj.group);
  occupiedProps.push({ x: canteirosPos.x, z: canteirosPos.z, r: 2.0 });
  addBoxCollider(canteirosPos.x, canteirosPos.z, 1.18, 1.18, 0, 'canteiros');

  // ---------- 3. Galician Cruceiro right beside Igrexa de Santa María ----------
  const cruceiroPos =
    findSafeSpot(ig.x - 4.4, ig.z + 3.2, 1.1, { checkRoads: true, maxSearch: 14 }) ||
    findSafeSpot(ig.x - 3.6, ig.z + 2.6, 0.9, { checkRoads: false, maxSearch: 10 }) || {
      x: ig.x - 4.4,
      z: ig.z + 3.2,
    };
  const cruceiroObj = buildSinglePropGroup(assets, 'cruceiro', 'CruceiroSantaMaria', true, dynamicSlices);
  cruceiroObj.group.position.set(
    cruceiroPos.x,
    safeGroundY(cruceiroPos.x, cruceiroPos.z),
    cruceiroPos.z
  );
  group.add(cruceiroObj.group);
  occupiedProps.push({ x: cruceiroPos.x, z: cruceiroPos.z, r: 1.5 });
  addBoxCollider(cruceiroPos.x, cruceiroPos.z, 0.88, 0.88, 0, 'cruceiro');

  // ---------- 4. 4 Galician Hórreos (near Igrexa, Río Gallo & rural edges) ----------
  const horreoTargets = [
    { x: ig.x - 10, z: ig.z - 12, yaw: 0.2 }, // Near Igrexa de Santa María
    { x: -124, z: -76, yaw: 0.65 }, // East bank overlooking Río Gallo
    { x: -118, z: -158, yaw: -0.3 }, // Near Ponte do Río Gallo & Lotería
    { x: 56, z: -8, yaw: 1.35 }, // Rural eastern edge near Termas
  ];
  const horreoTransforms = [];
  for (const ht of horreoTargets) {
    const p = findSafeSpot(ht.x, ht.z, 2.0, { checkRoads: true, maxSearch: 26 });
    if (p) {
      const s = 1.0;
      horreoTransforms.push({ x: p.x, y: safeGroundY(p.x, p.z), z: p.z, yaw: ht.yaw, s });
      occupiedProps.push({ x: p.x, z: p.z, r: 2.5 });
      addBoxCollider(p.x, p.z, 1.75 * s, 1.05 * s, ht.yaw, 'horreo');
    }
  }
  const horreosGroup = buildInstancedPropGroup(assets, 'horreo', horreoTransforms, 'GalicianHorreos', dynamicSlices, true);
  group.add(horreosGroup);

  // ---------- 5. 6 Sprite-Stacked Benches around Praza da Constitución & Termas ----------
  const benchTargets = [
    { x: plaza.x - 3.6, z: plaza.z - 4.4, yaw: 0.0 },
    { x: plaza.x + 4.4, z: plaza.z - 4.2, yaw: -0.25 },
    { x: plaza.x - 3.4, z: plaza.z + 3.8, yaw: Math.PI },
    { x: plaza.x + 4.2, z: plaza.z + 3.4, yaw: Math.PI - 0.2 },
    { x: termas.x - 4.6, z: termas.z + 2.8, yaw: 0.6 },
    { x: termas.x + 4.2, z: termas.z + 2.6, yaw: -0.6 },
  ];
  const benchTransforms = [];
  for (const bt of benchTargets) {
    const p = findSafeSpot(bt.x, bt.z, 0.9, {
      checkRoads: false,
      checkDoors: true,
      doorDist: 2.6,
      minPlazaDist: 2.8,
      maxSearch: 8,
    });
    if (p) {
      const s = 1.0;
      benchTransforms.push({ x: p.x, y: safeGroundY(p.x, p.z), z: p.z, yaw: bt.yaw, s });
      occupiedProps.push({ x: p.x, z: p.z, r: 1.1 });
      addBoxCollider(p.x, p.z, 1.02 * s, 0.46 * s, bt.yaw, 'bench');
    }
  }
  const benchesGroup = buildInstancedPropGroup(assets, 'bench_stack', benchTransforms, 'PrazaBenches', dynamicSlices, true);
  group.add(benchesGroup);

  // ---------- 6. Rotating Sprite-Stacked Barber Pole outside Barbería de Paco ----------
  const polePos = { x: bp.x + 1.55, z: bp.z + 0.55 };
  const barberPoleObj = buildSinglePropGroup(assets, 'barber_pole_stack', 'BarberPolePaco', true, dynamicSlices);
  barberPoleObj.group.position.set(polePos.x, safeGroundY(polePos.x, polePos.z), polePos.z);
  group.add(barberPoleObj.group);
  // Rotate ALL tri-step sub-slices of the spiral cylinder (slice indices 2..9) while base, collars & finial stay crisp
  const barberSpinSlices = barberPoleObj.sliceEntries
    .filter((e) => e.sliceIdx >= 2 && e.sliceIdx <= 9)
    .map((e) => e.mesh);
  occupiedProps.push({ x: polePos.x, z: polePos.z, r: 0.6 });
  addCircleCollider(polePos.x, polePos.z, 0.36, 'barber_pole');

  // ---------- 7. Urban Furniture (*Mobiliario Urbano*): Planters, Bollards, Trashbins ----------
  // A. Carved Granite Flower Troughs (planter_stack, target ~8–10 instances)
  const planterCandidates = [
    // Praza da Constitución borders
    { x: plaza.x - 5.4, z: plaza.z - 4.2, yaw: 0.0 },
    { x: plaza.x + 6.2, z: plaza.z - 4.0, yaw: -0.1 },
    { x: plaza.x - 5.2, z: plaza.z + 4.0, yaw: 0.05 },
    { x: plaza.x + 6.0, z: plaza.z + 3.6, yaw: 0.0 },
    // Casa do Concello facade flanks
    { x: concello.x - 4.6, z: concello.z + 4.2, yaw: 0.0 },
    { x: concello.x + 4.6, z: concello.z + 4.0, yaw: 0.0 },
    { x: concello.x - 5.8, z: concello.z - 3.6, yaw: Math.PI * 0.5 },
    // Igrexa de Santa María
    { x: ig.x + 4.4, z: ig.z + 4.0, yaw: 0.15 },
    { x: ig.x - 4.0, z: ig.z - 4.5, yaw: -0.2 },
    // Termas de Cuntis terrace
    { x: termas.x - 6.8, z: termas.z + 3.6, yaw: 0.4 },
    { x: termas.x + 6.4, z: termas.z + 3.4, yaw: -0.4 },
    { x: termas.x + 0.2, z: termas.z + 6.2, yaw: 0.0 },
    // Fallbacks near Praza outer corners
    { x: plaza.x + 7.4, z: plaza.z - 0.2, yaw: Math.PI * 0.5 },
    { x: plaza.x - 6.8, z: plaza.z + 0.2, yaw: Math.PI * 0.5 },
    { x: plaza.x + 0.8, z: plaza.z + 6.2, yaw: 0.0 },
  ];
  const planterTransforms = [];
  const TARGET_PLANTERS = 10;
  for (const pt of planterCandidates) {
    if (planterTransforms.length >= TARGET_PLANTERS) break;
    const p = findSafeSpot(pt.x, pt.z, 0.82, {
      checkRoads: true,
      roadMargin: 0.35,
      checkDoors: true,
      doorDist: 3.4,
      minPlazaDist: 2.8,
      maxSearch: 8,
    });
    if (p) {
      const s = 1.0;
      planterTransforms.push({ x: p.x, y: safeGroundY(p.x, p.z), z: p.z, yaw: pt.yaw, s });
      occupiedProps.push({ x: p.x, z: p.z, r: 0.9 });
      addBoxCollider(p.x, p.z, 0.68 * s, 0.44 * s, pt.yaw, 'planter');
    }
  }
  group.add(buildInstancedPropGroup(assets, 'planter_stack', planterTransforms, 'GranitePlanters', dynamicSlices, true));

  // B. Traditional Carved Granite Street Bollards (bollard_stack, target ~12–16 instances)
  const bollardCandidates = [
    // Pedestrian border of Praza da Constitución
    { x: plaza.x - 4.8, z: plaza.z - 6.4 },
    { x: plaza.x - 2.2, z: plaza.z - 6.4 },
    { x: plaza.x + 0.4, z: plaza.z - 6.4 },
    { x: plaza.x + 3.0, z: plaza.z - 6.4 },
    { x: plaza.x + 5.6, z: plaza.z - 6.2 },
    { x: plaza.x - 4.6, z: plaza.z + 6.0 },
    { x: plaza.x - 1.8, z: plaza.z + 6.0 },
    { x: plaza.x + 1.0, z: plaza.z + 6.0 },
    { x: plaza.x + 3.8, z: plaza.z + 5.8 },
    // Termas de Cuntis walkway border
    { x: termas.x - 7.8, z: termas.z + 0.8 },
    { x: termas.x - 6.2, z: termas.z - 1.2 },
    { x: termas.x + 5.8, z: termas.z + 0.4 },
    { x: termas.x + 7.4, z: termas.z + 2.2 },
    { x: termas.x - 3.6, z: termas.z + 6.4 },
    { x: termas.x + 3.6, z: termas.z + 6.4 },
    // Ponte do Río Gallo approach
    { x: puente.x + 5.2, z: puente.z - 3.4 },
    { x: puente.x + 5.4, z: puente.z + 3.2 },
    { x: puente.x + 8.0, z: puente.z - 3.2 },
    { x: puente.x + 8.2, z: puente.z + 3.0 },
    { x: puente.x - 5.2, z: puente.z - 3.2 },
    { x: puente.x - 5.4, z: puente.z + 3.2 },
    { x: puente.x + 10.6, z: puente.z - 3.0 },
    { x: puente.x + 10.8, z: puente.z + 2.8 },
    // Extra plaza perimeter fallbacks
    { x: concello.x + 6.2, z: concello.z + 3.8 },
    { x: concello.x + 6.2, z: concello.z - 3.4 },
  ];
  const bollardTransforms = [];
  const TARGET_BOLLARDS = 16;
  for (const bt of bollardCandidates) {
    if (bollardTransforms.length >= TARGET_BOLLARDS) break;
    const p = findSafeSpot(bt.x, bt.z, 0.42, {
      checkRoads: true,
      roadMargin: 0.15,
      checkDoors: true,
      doorDist: 3.4,
      minPlazaDist: 2.8,
      maxSearch: 7,
    });
    if (p) {
      const s = 1.0;
      bollardTransforms.push({ x: p.x, y: safeGroundY(p.x, p.z), z: p.z, yaw: 0, s });
      occupiedProps.push({ x: p.x, z: p.z, r: 0.55 });
      addCircleCollider(p.x, p.z, 0.28 * s, 'bollard');
    }
  }
  group.add(buildInstancedPropGroup(assets, 'bollard_stack', bollardTransforms, 'GraniteBollards', dynamicSlices, true));

  // C. Vintage Cast-Iron & Dark-Green Litter Bins (trashbin_stack, target ~6–8 instances)
  const trashbinCandidates = [];
  // Neatly paired beside each placed bench
  for (const b of benchTransforms) {
    const sideX = Math.cos(b.yaw) * 1.62;
    const sideZ = -Math.sin(b.yaw) * 1.62;
    trashbinCandidates.push({ x: b.x + sideX, z: b.z + sideZ, yaw: b.yaw });
  }
  // Extra plaza & landmark corner spots
  trashbinCandidates.push(
    { x: plaza.x + 7.2, z: plaza.z + 5.0, yaw: 0.0 },
    { x: plaza.x - 6.8, z: plaza.z - 5.2, yaw: Math.PI },
    { x: concello.x + 5.4, z: concello.z + 5.4, yaw: 0.0 },
    { x: ig.x + 5.2, z: ig.z + 1.8, yaw: -Math.PI * 0.5 },
    { x: puente.x + 6.4, z: puente.z + 4.4, yaw: 0.0 },
    { x: termas.x + 5.2, z: termas.z + 5.2, yaw: -0.4 }
  );
  const trashbinTransforms = [];
  const TARGET_TRASHBINS = 8;
  for (const tt of trashbinCandidates) {
    if (trashbinTransforms.length >= TARGET_TRASHBINS) break;
    const p = findSafeSpot(tt.x, tt.z, 0.48, {
      checkRoads: true,
      roadMargin: 0.2,
      checkDoors: true,
      doorDist: 3.4,
      minPlazaDist: 2.8,
      maxSearch: 7,
    });
    if (p) {
      const s = 1.0;
      trashbinTransforms.push({ x: p.x, y: safeGroundY(p.x, p.z), z: p.z, yaw: tt.yaw, s });
      occupiedProps.push({ x: p.x, z: p.z, r: 0.62 });
      addCircleCollider(p.x, p.z, 0.30 * s, 'trashbin');
    }
  }
  group.add(buildInstancedPropGroup(assets, 'trashbin_stack', trashbinTransforms, 'MunicipalTrashbins', dynamicSlices, true));

  // ---------- 8. 210 Sprite-Stacked Pines & Eucalyptus across Cuntis (100% sprite-stacked, zero polygonal cones) ----------
  const rng = mulberry32(4242);
  const pineTransforms = [];
  const eucTransforms = [];
  const TARGET_TOTAL_TREES = 210;

  const tryAddTree = (x, z, forceKind = null) => {
    if (pineTransforms.length + eucTransforms.length >= TARGET_TOTAL_TREES) return false;
    if (Math.hypot(x, z) > 445) return false;
    if (safeIsBlocked(x, z, 1.8)) return false;
    if (isNearSegments(x, z, riverSegs, 1.2)) return false;
    if (isNearSegments(x, z, roadSegs, 1.9)) return false;
    if (!isClearOfDoorways(x, z, 4.5)) return false;
    if (!isClearOfProps(x, z, 3.2)) return false;

    const kind = forceKind || (rng() < 0.56 ? 'pine' : 'euc');
    const s = 0.86 + rng() * 0.42;
    const sy = s * (0.92 + rng() * 0.24);
    const tr = {
      x,
      y: safeGroundY(x, z),
      z,
      yaw: rng() * Math.PI * 2,
      s,
      sy,
    };
    if (kind === 'pine') pineTransforms.push(tr);
    else eucTransforms.push(tr);
    occupiedProps.push({ x, z, r: 2.3 });
    // TRUNK-ONLY circle collider so Brais walks naturally under branches!
    addCircleCollider(x, z, 0.44 * s, 'tree_trunk');
    return true;
  };

  // A. Praza da Constitución & Praza da Feira edges
  for (let i = 0; i < 40 && pineTransforms.length + eucTransforms.length < 14; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 11 + rng() * 14;
    tryAddTree(plaza.x + Math.cos(ang) * rad, plaza.z + Math.sin(ang) * rad, rng() < 0.7 ? 'pine' : 'euc');
  }

  // B. OSM Parks, recreation grounds, grass & meadows
  const greenAreas = (osmData?.areas || []).filter((a) =>
    ['park', 'grass', 'recreation_ground', 'playground', 'farmland'].includes(a?.kind)
  );
  for (let pass = 0; pass < 3 && pineTransforms.length + eucTransforms.length < 44; pass++) {
    for (const area of greenAreas) {
      const pts = area?.pts;
      if (!Array.isArray(pts) || pts.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of pts) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1];
        if (p[1] > maxZ) maxZ = p[1];
      }
      if (Math.hypot((minX + maxX) * 0.5, (minZ + maxZ) * 0.5) > 290) continue;

      for (let tries = 0; tries < 10; tries++) {
        const tx = minX + rng() * (maxX - minX);
        const tz = minZ + rng() * (maxZ - minZ);
        if (pointInPoly(tx, tz, pts)) {
          if (tryAddTree(tx, tz)) break;
        }
      }
    }
  }

  // C. Río Gallo riverbanks (lush Galician pines & tall eucalyptus lining the water!)
  for (let i = 0; i < riverSegs.length && pineTransforms.length + eucTransforms.length < TARGET_TOTAL_TREES; i++) {
    const s = riverSegs[i];
    const segLen = Math.hypot(s.bx - s.ax, s.bz - s.az);
    if (segLen < 1) continue;
    const nx = -(s.bz - s.az) / segLen;
    const nz = (s.bx - s.ax) / segLen;
    const samples = Math.min(3, Math.max(1, Math.floor(segLen / 18)));
    for (let k = 0; k < samples; k++) {
      const t = rng();
      const side = rng() < 0.5 ? -1 : 1;
      const dist = 8.5 + rng() * 14;
      tryAddTree(
        s.ax + (s.bx - s.ax) * t + nx * side * dist,
        s.az + (s.bz - s.az) * t + nz * side * dist,
        rng() < 0.52 ? 'euc' : 'pine'
      );
    }
  }

  // D. Outer town green scatter across full 1km Cuntis map
  for (let i = 0; i < 820 && pineTransforms.length + eucTransforms.length < TARGET_TOTAL_TREES; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 32 + rng() * 405;
    tryAddTree(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }

  group.add(buildInstancedPropGroup(assets, 'pine_stack', pineTransforms, 'StackedPines', dynamicSlices, true));
  group.add(buildInstancedPropGroup(assets, 'eucalyptus_stack', eucTransforms, 'StackedEucalyptus', dynamicSlices, true));

  // ---------- Lifecycle Methods ----------
  let disposed = false;
  let lastStackScale = 1.0;

  function update(dt, elapsed, camera = null, focusPos = null) {
    if (disposed || !group.visible) return;
    const t = typeof elapsed === 'number' ? elapsed : 0;

    // Spin all tri-step spiral slices of the red/white/blue barber pole outside Barbería de Paco!
    const spinSpeed = 3.2;
    for (let i = 0; i < barberSpinSlices.length; i++) {
      barberSpinSlices[i].rotation.y = t * spinSpeed;
    }

    // Animated Fonte dos Catro Canos water jets, concentric splash rings & sparkling surface
    jetTex.offset.y = -(t * 2.3) % 1;
    shimmerDisc.rotation.y = t * 0.26;
    shimmerMat.opacity = 0.48 + 0.16 * Math.sin(t * 2.4);
    glintDisc.rotation.y = -t * 0.19;
    glintMat.opacity = 0.55 + 0.28 * Math.sin(t * 4.1 + 0.8);

    for (let i = 0; i < fonteJets.length; i++) {
      const fj = fonteJets[i];
      const wave = 0.5 + 0.5 * Math.sin(t * 8.4 + fj.phase);
      fj.mat.opacity = 0.68 + wave * 0.24;
    }
    for (let i = 0; i < fonteSplashes.length; i++) {
      const sp = fonteSplashes[i];
      const p = (t * 1.45 + sp.phase) % 1.0;
      const sc = 0.40 + p * 0.78;
      sp.mesh.scale.set(sc, 1, sc);
      sp.mat.opacity = Math.sin(p * Math.PI) * 0.85;
    }

    // Keep true volumetric sprite-stack height (0.95..1.06) — never pancaked/squashed!
    if (camera?.position && focusPos) {
      const dx = camera.position.x - focusPos.x;
      const dy = Math.max(0.5, camera.position.y - focusPos.y);
      const dz = camera.position.z - focusPos.z;
      const dist = Math.hypot(dx, dy, dz);
      const pitchSin = Math.max(0.15, Math.min(1.0, dy / Math.max(1, dist)));
      const distFactor = Math.max(0, Math.min(1, (dist - 10) / 34));
      const blend = Math.max(0, Math.min(1, Math.max((pitchSin - 0.25) / 0.50, distFactor * 0.75)));
      const targetScale = 0.95 + 0.11 * blend;
      if (Math.abs(targetScale - lastStackScale) > 0.003) {
        lastStackScale = targetScale;
        for (let i = 0; i < dynamicSlices.length; i++) {
          const rec = dynamicSlices[i];
          if (rec.isOffset) {
            rec.mesh.position.y = (targetScale - 1.0) * (rec.baseY - rec.yMin);
          } else {
            rec.mesh.position.y = rec.yMin + (rec.baseY - rec.yMin) * targetScale;
          }
        }
        // Keep Fonte water FX anchored seamlessly to the bronze spouts & water basin surface
        const fonteYMin = assets.variants.fonte.spec.yMin;
        const spoutScale = (0.08 + (1.58 - fonteYMin) * targetScale) / 1.58;
        fonteWaterGroup.scale.y = spoutScale;
      }
    }

    void dt;
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const fj of fonteJets) fj.mat.dispose();
    for (const sp of fonteSplashes) sp.mat.dispose();
    shimmerMat.dispose();
    glintMat.dispose();
    jetGeo.dispose();
    jetTex.dispose();
    splashGeo.dispose();
    splashTex.dispose();
    shimmerGeo.dispose();
    shimmerTex.dispose();
    glintGeo.dispose();
    glintTex.dispose();
    if (group.parent) group.parent.remove(group);
    group.clear();
    releaseSharedAssets();
  }

  return { group, update, setVisible, dispose, colliders };
}
