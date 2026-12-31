// 16-bit Pixel Art Fullscreen Map Overlay for Cuntis ("Mapa da Vila de Cuntis").
// Pre-renders all 1,313 real Catastro building polygons, 141 OSM roads, bridges,
// Río Gallo waterways, and OSM parks/meadows onto a crisp 420×320 pixel canvas,
// then overlays live animated markers (Brais, NPCs, cars, folklore enemies,
// enterable shops & monuments) with 3 zoom levels and fast travel.

const BASE_W = 420;
const BASE_H = 320;
const STYLE_ID = 'cuntis-pixel-map-styles';

const ZOOM_LEVELS = [
  { scale: 1, label: '1× Vila enteira' },
  { scale: 2, label: '2× Centro' },
  { scale: 3, label: '3× Detalle' },
];

// Accurate Catastro roofType palettes (base, NW highlight, SE shadow)
const ROOF_PALETTES = {
  roofTile: { base: '#b85c3c', hi: '#d67854', lo: '#823b26', moss: false },
  roofTileBright: { base: '#d17142', hi: '#eb915c', lo: '#964928', moss: false },
  roofTileAged: { base: '#874b37', hi: '#a36149', lo: '#592e20', moss: false },
  roofTileMossy: { base: '#805c3b', hi: '#9c754d', lo: '#4e3722', moss: true },
  galicianSlate: { base: '#586980', hi: '#788ba6', lo: '#384454', moss: false },
  roofZinc: { base: '#82909e', hi: '#a7b6c4', lo: '#54606d', moss: false },
};

const AREA_COLORS = {
  park: '#284a31',
  grass: '#26452e',
  recreation_ground: '#2d5235',
  playground: '#345938',
  pitch: '#31613b',
  sports_centre: '#2e4a38',
  farmland: '#334728',
  cemetery: '#2c3633',
  bandstand: '#595043',
  residential: '#252f2b',
  water: '#3481c4',
  swimming_pool: '#42b8d6',
};

// 9 enterable buildings & shops with distinct pixel icons and Galician labels
const ENTERABLE_META = [
  { id: 'concello', label: 'Concello', short: 'Concello', color: '#f2cf66', icon: 'hall', priority: 10 },
  { id: 'iglesia', label: 'Igrexa', short: 'Igrexa', color: '#f4efe6', icon: 'cross', priority: 9 },
  { id: 'termas', label: 'Termas', short: 'Termas', color: '#46ebe0', icon: 'wave', priority: 10 },
  { id: 'loteria', label: 'A Meiga da Burga', short: 'A Meiga', color: '#58a8ff', icon: 'star', priority: 8 },
  { id: 'barberia_paco', label: 'Barbería Paco', short: 'Barbería', color: '#ff6b6b', icon: 'barber', priority: 7 },
  { id: 'taberna', label: 'Taberna', short: 'Taberna', color: '#ffb347', icon: 'mug', priority: 8 },
  { id: 'mercamas', label: 'Mercamas', short: 'Mercamas', color: '#5ce07f', icon: 'shop', priority: 8 },
  { id: 'valenciano', label: 'O Valenciano', short: 'O Valenciano', color: '#ff8a42', icon: 'flame', priority: 7 },
  { id: 'reboredo', label: 'Reboredo', short: 'Reboredo', color: '#e6ad5e', icon: 'boot', priority: 7 },
];

// Real Cuntis monuments (exact GPS-converted world coordinates)
const MONUMENTS = [
  { id: 'fonte', label: 'Fonte Catro Canos', short: 'Fonte Catro Canos', x: -42.3, z: -130.51, color: '#61f0e8', icon: 'fountain' },
  { id: 'canteiros', label: 'Monumento Canteiros', short: 'Canteiros', x: -44.3, z: 19.4, color: '#d4cfc3', icon: 'statue' },
  { id: 'puente', label: 'Ponte Río Gallo', short: 'Ponte Gallo', x: -153.95, z: -138.4, color: '#79c8ff', icon: 'bridge' },
];

// Normalized 4×4 Bayer matrix for crisp 16-bit background dithering
const BAYER_4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hash2i(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (n ^ (n >>> 16)) >>> 0;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function extractPos(entry) {
  if (!entry) return null;
  if (entry.worldPos && typeof entry.worldPos.x === 'number') {
    return { x: entry.worldPos.x, z: entry.worldPos.z };
  }
  if (entry.sprite?.mesh?.position) {
    const p = entry.sprite.mesh.position;
    return { x: p.x, z: p.z };
  }
  if (entry.group?.position) {
    const p = entry.group.position;
    return { x: p.x, z: p.z };
  }
  if (entry.pos && typeof entry.pos.x === 'number') {
    return { x: entry.pos.x, z: entry.pos.z };
  }
  if (typeof entry.x === 'number' && typeof entry.z === 'number') {
    return { x: entry.x, z: entry.z };
  }
  return null;
}

function dirToAngle(dir) {
  if (typeof dir === 'number' && Number.isFinite(dir)) return dir;
  switch (dir) {
    case 'up':
    case 'north':
      return -Math.PI / 2;
    case 'down':
    case 'south':
      return Math.PI / 2;
    case 'left':
    case 'west':
      return Math.PI;
    case 'right':
    case 'east':
    default:
      return 0;
  }
}

function drawMiniIcon(ctx, icon, cx, cy, color, scale = 1) {
  const s = Math.max(1, Math.round(scale));
  const px = (dx, dy, c = color) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(cx + dx * s), Math.round(cy + dy * s), s, s);
  };
  const rect = (x0, y0, w, h, c = color) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(cx + x0 * s), Math.round(cy + y0 * s), Math.round(w * s), Math.round(h * s));
  };

  // Crisp dark backing halo
  rect(-4, -4, 9, 9, '#0f131b');
  rect(-3, -3, 7, 7, '#1b2230');

  switch (icon) {
    case 'hall': // Concello pediment
      rect(-3, -1, 7, 4, '#2b2416');
      rect(-3, -2, 7, 1, color);
      px(0, -3, '#fff0b8');
      rect(-2, -1, 1, 3, color);
      rect(0, -1, 1, 3, color);
      rect(2, -1, 1, 3, color);
      rect(-3, 2, 7, 1, '#c7a246');
      break;
    case 'cross': // Igrexa
      rect(-1, -3, 3, 7, '#2a2a33');
      rect(0, -3, 1, 7, color);
      rect(-2, -1, 5, 1, color);
      px(0, -2, '#fff9ec');
      break;
    case 'wave': // Termas
      rect(-3, -3, 7, 7, '#143336');
      rect(-2, -2, 5, 1, '#a6fff8');
      px(-2, 0, color); px(-1, -1, color); px(0, 0, color); px(1, -1, color); px(2, 0, color);
      px(-2, 2, color); px(-1, 1, color); px(0, 2, color); px(1, 1, color); px(2, 2, color);
      break;
    case 'star': // Lotería A Meiga da Burga
      rect(-3, -3, 7, 7, '#162442');
      px(0, -3, '#b8dcff');
      rect(-1, -2, 3, 5, color);
      rect(-2, -1, 5, 3, color);
      px(0, 0, '#ffffff');
      break;
    case 'barber': // Barbería Paco pole stripes
      rect(-1, -3, 3, 7, '#f5f2eb');
      rect(-1, -3, 3, 1, '#b8c4d4');
      rect(-1, 3, 3, 1, '#b8c4d4');
      px(-1, -2, '#e33b49'); px(0, -1, '#e33b49'); px(1, 0, '#e33b49');
      px(-1, 1, '#2b6ee0'); px(0, 2, '#2b6ee0'); px(1, -2, '#2b6ee0');
      break;
    case 'mug': // Taberna
      rect(-2, -2, 4, 5, color);
      rect(-2, -2, 4, 1, '#fff1cf');
      px(2, -1, color); px(2, 1, color); px(3, 0, color);
      rect(-1, 0, 2, 2, '#c97822');
      break;
    case 'shop': // Mercamas basket
      rect(-3, 0, 7, 3, color);
      rect(-2, 1, 5, 1, '#b9ffd0');
      px(-2, -1, '#e6f5eb'); px(-1, -2, '#e6f5eb'); px(0, -2, '#e6f5eb'); px(1, -2, '#e6f5eb'); px(2, -1, '#e6f5eb');
      break;
    case 'flame': // O Valenciano
      px(0, -3, '#fff0b3');
      rect(-1, -2, 3, 3, color);
      rect(-2, 0, 5, 2, '#d9532b');
      rect(-1, 2, 3, 1, '#ffcf6b');
      px(0, 1, '#fff0b3');
      break;
    case 'boot': // Reboredo
      rect(-2, -3, 3, 4, color);
      rect(-2, 1, 6, 2, color);
      rect(-2, 2, 6, 1, '#5e3c1b');
      px(-1, -2, '#ffd796');
      break;
    case 'fountain': // Fonte dos Catro Canos
      rect(-3, -3, 7, 7, '#1b2b36');
      rect(-2, 0, 5, 2, '#4ce8df');
      rect(-3, 2, 7, 1, '#a6a095');
      rect(0, -2, 1, 4, '#c7c1b6');
      px(-1, -1, '#7cf7f0'); px(1, -1, '#7cf7f0');
      px(0, -3, '#a6fffb');
      break;
    case 'statue': // Monumento aos Canteiros
      rect(-3, 2, 7, 1, '#9c968b');
      rect(-2, 0, 5, 2, '#b8b2a6');
      rect(-1, -3, 3, 3, color);
      px(0, -3, '#f0ebe1');
      px(2, -2, '#7d8594');
      break;
    case 'bridge': // Ponte Río Gallo
      rect(-3, -2, 7, 5, '#1d4873');
      rect(-3, -1, 7, 2, '#b0a48e');
      rect(-3, -2, 7, 1, '#5c5346');
      rect(-3, 1, 7, 1, '#5c5346');
      rect(-2, 2, 5, 1, '#52b8ff');
      break;
    default:
      rect(-2, -2, 5, 5, color);
  }
}

function createLegendSwatchDataUrl(icon, color) {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 18;
  c.height = 18;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawMiniIcon(ctx, icon, 9, 9, color, 2);
  return c.toDataURL();
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .cuntis-map-backdrop {
      position: absolute;
      inset: 0;
      z-index: 800;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 14px;
      background: rgba(8, 11, 18, 0.80);
      font-family: ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', 'Courier New', monospace;
      color: #f3efe4;
      pointer-events: auto;
      user-select: none;
      -webkit-font-smoothing: none;
    }

    .cuntis-map-backdrop.is-open {
      display: flex;
    }

    .cuntis-map-frame {
      display: flex;
      flex-direction: column;
      max-width: min(1060px, 98vw);
      max-height: min(740px, 95vh);
      width: 100%;
      background: #141923;
      border: 3px solid #d6b26d;
      box-shadow:
        inset 0 0 0 2px #141923,
        inset 0 0 0 5px #8d6e35,
        inset 0 0 0 7px #141923,
        0 0 0 3px #090c12,
        0 20px 56px rgba(0, 0, 0, 0.82);
      padding: 12px;
      gap: 10px;
    }

    .cuntis-map-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding: 6px 10px;
      background: #1b2231;
      border: 2px solid #3c485e;
      box-shadow: inset 0 1px 0 #5b6d8a;
    }

    .cuntis-map-title-wrap {
      display: flex;
      align-items: baseline;
      gap: 10px;
      flex-wrap: wrap;
    }

    .cuntis-map-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.09em;
      color: #f2d48f;
      text-shadow: 2px 2px 0 #0b0e14;
      text-transform: uppercase;
    }

    .cuntis-map-subtitle {
      font-size: 11px;
      color: #9eb0c9;
      letter-spacing: 0.04em;
    }

    .cuntis-map-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .cuntis-map-btn {
      appearance: none;
      cursor: pointer;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #e9e3d5;
      background: #1e2636;
      border: 2px solid #48566e;
      padding: 4px 8px;
      box-shadow: inset 0 1px 0 #667896, 0 2px 0 #0c1018;
      transition: background 80ms steps(2), border-color 80ms steps(2), color 80ms steps(2);
    }

    .cuntis-map-btn:hover {
      background: #2b364d;
      border-color: #d6b26d;
      color: #fff2c6;
    }

    .cuntis-map-btn:active {
      transform: translateY(1px);
      box-shadow: none;
    }

    .cuntis-map-btn.is-active {
      background: #3d311a;
      border-color: #f2d48f;
      color: #ffe399;
      box-shadow: inset 0 0 0 1px #8c6b2d, 0 2px 0 #0c1018;
    }

    .cuntis-map-btn.is-close {
      background: #3a1f28;
      border-color: #b85b68;
      color: #ffd6dc;
    }

    .cuntis-map-btn.is-close:hover {
      background: #522937;
      border-color: #f08a96;
      color: #ffffff;
    }

    .cuntis-map-body {
      display: flex;
      gap: 10px;
      min-height: 0;
      flex: 1 1 auto;
    }

    .cuntis-map-canvas-wrap {
      position: relative;
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0d121a;
      border: 2px solid #d6b26d;
      box-shadow: inset 0 0 0 2px #0b0f17, inset 0 0 0 4px #3c485e;
      overflow: hidden;
      cursor: crosshair;
    }

    .cuntis-map-canvas-wrap.is-dragging {
      cursor: grabbing;
    }

    .cuntis-map-canvas {
      display: block;
      width: 100%;
      height: auto;
      max-height: calc(95vh - 155px);
      aspect-ratio: 420 / 320;
      image-rendering: -moz-crisp-edges;
      image-rendering: -webkit-crisp-edges;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }

    .cuntis-map-status {
      position: absolute;
      left: 8px;
      bottom: 8px;
      padding: 3px 7px;
      background: rgba(16, 21, 31, 0.9);
      border: 1px solid #d6b26d;
      color: #f2d48f;
      font-size: 11px;
      pointer-events: none;
    }

    .cuntis-map-sidebar {
      width: 240px;
      flex: 0 0 240px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: #181f2c;
      border: 2px solid #3c485e;
      box-shadow: inset 0 0 0 2px #121722;
      padding: 8px;
      overflow-y: auto;
      max-height: calc(95vh - 140px);
    }

    .cuntis-map-sec-title {
      margin: 0;
      padding-bottom: 4px;
      border-bottom: 2px solid #354157;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #d6b26d;
      text-transform: uppercase;
    }

    .cuntis-map-travel-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .cuntis-map-travel-item {
      display: flex;
      align-items: center;
      gap: 7px;
      width: 100%;
      text-align: left;
      cursor: pointer;
      font-family: inherit;
      font-size: 11.5px;
      color: #f2eee2;
      background: #1d2535;
      border: 2px solid #334056;
      padding: 4px 6px;
      transition: background 80ms steps(2), border-color 80ms steps(2);
    }

    .cuntis-map-travel-item:hover,
    .cuntis-map-travel-item.is-hovered {
      background: #2b354b;
      border-color: #d6b26d;
      color: #fff3c9;
    }

    .cuntis-map-travel-item.is-here {
      background: #283629;
      border-color: #7ee098;
    }

    .cuntis-map-swatch {
      width: 18px;
      height: 18px;
      flex: 0 0 18px;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }

    .cuntis-map-travel-tag {
      margin-left: auto;
      font-size: 9px;
      color: #9cb0cc;
      text-transform: uppercase;
    }

    .cuntis-map-key-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 10.5px;
      color: #c5cedd;
    }

    .cuntis-map-key-row {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .cuntis-map-dot {
      width: 10px;
      height: 10px;
      flex: 0 0 10px;
      border: 1px solid #0b0e14;
      box-sizing: border-box;
    }

    .cuntis-map-dot.is-arrow {
      background: #ffd452;
      clip-path: polygon(50% 0%, 100% 90%, 50% 68%, 0% 90%);
      border: none;
    }

    .cuntis-map-dot.is-npc {
      background: #5cf287;
      border-radius: 50%;
    }

    .cuntis-map-dot.is-car {
      background: linear-gradient(90deg, #f2f5f7 50%, #f04c4c 50%);
    }

    .cuntis-map-dot.is-enemy {
      background: #c266ff;
      border-radius: 50%;
    }

    .cuntis-map-hint {
      margin-top: auto;
      padding: 6px;
      background: #121722;
      border: 1px solid #2e394d;
      color: #9aa7bd;
      font-size: 10px;
      line-height: 1.4;
    }

    .cuntis-map-stats {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #8f9eb5;
      padding: 0 2px;
    }

    @media (max-width: 760px) {
      .cuntis-map-body {
        flex-direction: column;
      }
      .cuntis-map-sidebar {
        width: 100%;
        flex: 0 0 auto;
        max-height: 210px;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Computes exact aspect-preserved projection fitting all Catastro buildings inside 420×320.
 */
function computeProjection(buildingsData, osmData) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const buildings = buildingsData?.buildings || [];
  for (let i = 0; i < buildings.length; i++) {
    const pts = buildings[i]?.pts;
    if (!Array.isArray(pts)) continue;
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      if (!p || typeof p[0] !== 'number' || typeof p[1] !== 'number') continue;
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
  }

  if (!Number.isFinite(minX)) {
    minX = -710;
    maxX = 560;
    minZ = -540;
    maxZ = 545;
  }

  // Also ensure core monuments are always visible
  for (const m of MONUMENTS) {
    if (m.x < minX) minX = m.x;
    if (m.x > maxX) maxX = m.x;
    if (m.z < minZ) minZ = m.z;
    if (m.z > maxZ) maxZ = m.z;
  }

  const pad = 28;
  minX -= pad;
  maxX += pad;
  minZ -= pad;
  maxZ += pad;

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const targetAspect = BASE_W / BASE_H;

  let viewWorldW = spanX;
  let viewWorldH = spanZ;
  if (spanX / spanZ > targetAspect) {
    viewWorldH = spanX / targetAspect;
  } else {
    viewWorldW = spanZ * targetAspect;
  }

  const pxPerMeter = BASE_W / viewWorldW;
  const worldMinX = centerX - viewWorldW * 0.5;
  const worldMinZ = centerZ - viewWorldH * 0.5;

  // Center of historic Cuntis (for default 2× focus if playerPos missing)
  const townCenter = { x: -25, z: -85 };

  // Keep reference to osmData so future tweaks can inspect bounds
  void osmData;

  return {
    pxPerMeter,
    worldMinX,
    worldMinZ,
    viewWorldW,
    viewWorldH,
    townCenter,
    worldToBase(wx, wz) {
      return {
        x: (wx - worldMinX) * pxPerMeter,
        y: (wz - worldMinZ) * pxPerMeter,
      };
    },
    baseToWorld(bx, by) {
      return {
        x: worldMinX + bx / pxPerMeter,
        z: worldMinZ + by / pxPerMeter,
      };
    },
  };
}

function tracePolyPath(ctx, pts, proj) {
  if (!pts || pts.length < 3) return false;
  ctx.moveTo(
    Math.round((pts[0][0] - proj.worldMinX) * proj.pxPerMeter),
    Math.round((pts[0][1] - proj.worldMinZ) * proj.pxPerMeter)
  );
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(
      Math.round((pts[i][0] - proj.worldMinX) * proj.pxPerMeter),
      Math.round((pts[i][1] - proj.worldMinZ) * proj.pxPerMeter)
    );
  }
  ctx.closePath();
  return true;
}

function tracePolyline(ctx, pts, proj) {
  if (!pts || pts.length < 2) return false;
  ctx.beginPath();
  // Clip far outlier vertices softly by keeping inside a wide virtual box
  const clampCoord = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const bx = (wx) => clampCoord(Math.round((wx - proj.worldMinX) * proj.pxPerMeter), -240, BASE_W + 240);
  const by = (wz) => clampCoord(Math.round((wz - proj.worldMinZ) * proj.pxPerMeter), -240, BASE_H + 240);
  ctx.moveTo(bx(pts[0][0]), by(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(bx(pts[i][0]), by(pts[i][1]));
  }
  return true;
}

/**
 * Crisp 16-bit building rasterizer:
 * Draws all 1,313 real Catastro roof polygons onto an offscreen canvas,
 * snaps alpha edges to pure hard pixels, adds 1px dark outlines, 1px NW sunlit bevel,
 * 1px SE drop shadow, and authentic moss speckles on `roofTileMossy`.
 */
function buildRoofLayerCanvas(buildings, proj) {
  const layer = document.createElement('canvas');
  layer.width = BASE_W;
  layer.height = BASE_H;
  const ctx = layer.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;

  // Paint all 1,313 roofs into raw color buffer
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (!b?.pts || b.pts.length < 3) continue;
    const key = ROOF_PALETTES[b.roofType] ? b.roofType : 'roofTile';
    const pal = ROOF_PALETTES[key];
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    tracePolyPath(ctx, b.pts, proj);
    if (Array.isArray(b.holes)) {
      for (let h = 0; h < b.holes.length; h++) {
        tracePolyPath(ctx, b.holes[h], proj);
      }
    }
    ctx.fill('evenodd');
  }

  const src = ctx.getImageData(0, 0, BASE_W, BASE_H);
  const sData = src.data;
  const solid = new Uint8Array(BASE_W * BASE_H);

  // Build hard binary mask (zero blurry anti-aliased edges)
  for (let i = 0; i < BASE_W * BASE_H; i++) {
    const a = sData[i * 4 + 3];
    if (a >= 92) {
      solid[i] = 1;
      sData[i * 4 + 3] = 255;
    } else {
      sData[i * 4 + 3] = 0;
    }
  }

  // Match mossy pixels so we add subtle Galician green tile moss specks
  const mossyRgb = hexToRgb(ROOF_PALETTES.roofTileMossy.base);

  const out = ctx.createImageData(BASE_W, BASE_H);
  const oData = out.data;

  for (let y = 0; y < BASE_H; y++) {
    for (let x = 0; x < BASE_W; x++) {
      const idx = y * BASE_W + x;
      const p4 = idx * 4;

      if (solid[idx]) {
        const up = y > 0 ? solid[idx - BASE_W] : 0;
        const dn = y < BASE_H - 1 ? solid[idx + BASE_W] : 0;
        const lt = x > 0 ? solid[idx - 1] : 0;
        const rt = x < BASE_W - 1 ? solid[idx + 1] : 0;

        let r = sData[p4];
        let g = sData[p4 + 1];
        let b = sData[p4 + 2];

        const isOuterEdge = !up || !dn || !lt || !rt;
        const isNwEdge = (!up || !lt) && !(!dn && !rt);
        const isSeEdge = !dn || !rt;

        if (isOuterEdge && isSeEdge) {
          // Dark crisp lower-right roof rim
          r = Math.max(18, Math.round(r * 0.42));
          g = Math.max(14, Math.round(g * 0.42));
          b = Math.max(18, Math.round(b * 0.45));
        } else if (isNwEdge) {
          // Sunlit NW terracotta/slate highlight
          r = Math.min(255, Math.round(r * 1.18 + 14));
          g = Math.min(255, Math.round(g * 1.18 + 12));
          b = Math.min(255, Math.round(b * 1.16 + 10));
        } else {
          // Subtle tile-course texture line
          const h = hash2i(x, y) & 7;
          if ((y & 1) === 0 && h === 0) {
            r = Math.max(0, r - 12);
            g = Math.max(0, g - 10);
            b = Math.max(0, b - 8);
          }
          // Moss speckles on Galician mossy tile roofs
          if (
            Math.abs(r - mossyRgb[0]) < 16 &&
            Math.abs(g - mossyRgb[1]) < 16 &&
            Math.abs(b - mossyRgb[2]) < 16 &&
            (hash2i(x + 17, y + 31) & 3) === 0
          ) {
            r = 78;
            g = 112;
            b = 62;
          }
        }

        oData[p4] = r;
        oData[p4 + 1] = g;
        oData[p4 + 2] = b;
        oData[p4 + 3] = 255;
      } else {
        // 1px dark pixel outline around every building silhouette + faint SE drop shadow
        const nUp = y > 0 ? solid[idx - BASE_W] : 0;
        const nDn = y < BASE_H - 1 ? solid[idx + BASE_W] : 0;
        const nLt = x > 0 ? solid[idx - 1] : 0;
        const nRt = x < BASE_W - 1 ? solid[idx + 1] : 0;
        const nNW = y > 0 && x > 0 ? solid[idx - BASE_W - 1] : 0;

        if (nUp || nDn || nLt || nRt) {
          oData[p4] = 20;
          oData[p4 + 1] = 17;
          oData[p4 + 2] = 24;
          oData[p4 + 3] = 230;
        } else if (nNW) {
          oData[p4] = 10;
          oData[p4 + 1] = 12;
          oData[p4 + 2] = 18;
          oData[p4 + 3] = 125;
        }
      }
    }
  }

  ctx.putImageData(out, 0, 0);
  return layer;
}

/**
 * Generates the static 420×320 pixel-art base map of Cuntis once at initialization.
 */
function buildBaseMapCanvas(buildingsData, osmData, proj) {
  const canvas = document.createElement('canvas');
  canvas.width = BASE_W;
  canvas.height = BASE_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // 1. Dithered dark Galician countryside base
  const bgImg = ctx.createImageData(BASE_W, BASE_H);
  const bg = bgImg.data;
  const cCenter = proj.worldToBase(-20, -40);
  for (let y = 0; y < BASE_H; y++) {
    for (let x = 0; x < BASE_W; x++) {
      const idx = (y * BASE_W + x) * 4;
      const dist = Math.hypot((x - cCenter.x) / (BASE_W * 0.55), (y - cCenter.y) / (BASE_H * 0.6));
      const bayer = BAYER_4[((y & 3) << 2) | (x & 3)];
      const grain = ((hash2i(x, y) & 15) / 15) * 0.08;
      const t = clamp(dist * 0.85 + grain + (bayer - 0.5) * 0.25, 0, 1);

      let r, g, b;
      if (t < 0.36) {
        r = 35; g = 49; b = 39; // Warm valley green near town
      } else if (t < 0.7) {
        r = 28; g = 41; b = 33; // Muted Galician moss
      } else {
        r = 21; g = 31; b = 27; // Outer forest hills
      }
      bg[idx] = r;
      bg[idx + 1] = g;
      bg[idx + 2] = b;
      bg[idx + 3] = 255;
    }
  }
  ctx.putImageData(bgImg, 0, 0);

  // 2. OSM Areas (parks, meadows, farmland, sports pitches, residential ground)
  const areas = osmData?.areas || [];
  const areaOrder = [
    'residential',
    'farmland',
    'sports_centre',
    'recreation_ground',
    'grass',
    'park',
    'playground',
    'pitch',
    'cemetery',
    'bandstand',
  ];
  const areasByKind = new Map();
  for (const a of areas) {
    const k = a?.kind || 'grass';
    if (!areasByKind.has(k)) areasByKind.set(k, []);
    areasByKind.get(k).push(a);
  }

  for (const kind of areaOrder) {
    const list = areasByKind.get(kind);
    if (!list) continue;
    ctx.fillStyle = AREA_COLORS[kind] || '#2a4a31';
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a?.pts || a.pts.length < 3) continue;
      ctx.beginPath();
      tracePolyPath(ctx, a.pts, proj);
      ctx.fill();

      // Crisp darker edge for parks/pitches
      if (kind === 'park' || kind === 'pitch' || kind === 'playground') {
        ctx.strokeStyle = kind === 'pitch' ? '#4a8554' : '#1b3322';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // Subtle meadow stipple dots across green parks
  for (const kind of ['park', 'recreation_ground', 'grass']) {
    const list = areasByKind.get(kind);
    if (!list) continue;
    ctx.save();
    ctx.beginPath();
    for (const a of list) {
      if (a?.pts?.length >= 3) tracePolyPath(ctx, a.pts, proj);
    }
    ctx.clip();
    ctx.fillStyle = '#386342';
    for (let y = 0; y < BASE_H; y += 3) {
      for (let x = (y % 6); x < BASE_W; x += 5) {
        if ((hash2i(x, y) & 3) === 0) ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  }

  // 3. Río Gallo & waterways + water/pool areas
  const waterways = osmData?.waterways || [];
  const waterAreas = [
    ...(areasByKind.get('water') || []),
    ...(areasByKind.get('swimming_pool') || []),
  ];

  // Outer riverbank shadow
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const w of waterways) {
    if (!tracePolyline(ctx, w?.pts, proj)) continue;
    ctx.strokeStyle = '#1b3f66';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  // Luminous Galician river blue
  for (const w of waterways) {
    if (!tracePolyline(ctx, w?.pts, proj)) continue;
    ctx.strokeStyle = '#368fd6';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Lighter central current line
  for (const w of waterways) {
    if (!tracePolyline(ctx, w?.pts, proj)) continue;
    ctx.strokeStyle = '#6ec2fa';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  for (const a of waterAreas) {
    if (!a?.pts || a.pts.length < 3) continue;
    ctx.fillStyle = AREA_COLORS[a.kind] || '#3481c4';
    ctx.beginPath();
    tracePolyPath(ctx, a.pts, proj);
    ctx.fill();
    ctx.strokeStyle = '#7ad5ff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 4. All 141 real OSM roads (painter's order: minor -> major -> cobble -> bridges)
  const roads = osmData?.roads || [];
  const nonBridges = [];
  const bridges = [];
  for (const r of roads) {
    if (!r?.pts || r.pts.length < 2) continue;
    if (r.bridge && r.bridge !== 'no') bridges.push(r);
    else nonBridges.push(r);
  }

  const roadWeight = (r) => {
    switch (r.type) {
      case 'trunk':
      case 'primary':
        return 4;
      case 'secondary':
      case 'tertiary':
        return 3;
      case 'residential':
      case 'unclassified':
        return 2;
      case 'living_street':
      case 'pedestrian':
        return 2;
      default:
        return 1;
    }
  };
  nonBridges.sort((a, b) => roadWeight(a) - roadWeight(b));

  const drawRoadPass = (r, isBridge) => {
    if (!tracePolyline(ctx, r.pts, proj)) return;
    const isCobble =
      r.type === 'pedestrian' ||
      r.type === 'living_street' ||
      r.type === 'footway' ||
      r.type === 'path' ||
      r.type === 'cycleway' ||
      r.surface === 'cobble' ||
      r.surface === 'cobblestone' ||
      r.surface === 'paving_stones';

    if (isBridge) {
      ctx.strokeStyle = '#1b1615';
      ctx.lineWidth = Math.max(4, roadWeight(r) + 3);
      ctx.stroke();
      ctx.strokeStyle = '#b0a38e';
      ctx.lineWidth = Math.max(2, roadWeight(r) + 1);
      ctx.stroke();
      return;
    }

    if (isCobble) {
      const w = r.type === 'pedestrian' || r.type === 'living_street' ? 2.6 : 1.5;
      ctx.strokeStyle = '#5e584f';
      ctx.lineWidth = w + 1;
      ctx.stroke();
      ctx.strokeStyle = '#9c9486';
      ctx.lineWidth = w;
      ctx.stroke();
    } else if (r.type === 'trunk' || r.type === 'primary') {
      ctx.strokeStyle = '#242933';
      ctx.lineWidth = 4.8;
      ctx.stroke();
      ctx.strokeStyle = '#4c5566';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      // Subtle center road highlight
      ctx.strokeStyle = '#737f94';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else if (r.type === 'tertiary' || r.type === 'secondary') {
      ctx.strokeStyle = '#242933';
      ctx.lineWidth = 3.6;
      ctx.stroke();
      ctx.strokeStyle = '#485161';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (r.type === 'residential' || r.type === 'unclassified') {
      ctx.strokeStyle = '#272c36';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = '#424a59';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#39404d';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  };

  for (const r of nonBridges) drawRoadPass(r, false);
  for (const r of bridges) drawRoadPass(r, true);

  // Subtle Plaza stone floor around Praza da Constitución
  const plazaB = proj.worldToBase(0, -2);
  ctx.fillStyle = '#8b8375';
  ctx.fillRect(Math.round(plazaB.x - 4), Math.round(plazaB.y - 3), 8, 6);
  ctx.fillStyle = '#b0a694';
  ctx.fillRect(Math.round(plazaB.x - 3), Math.round(plazaB.y - 2), 6, 4);

  // 5. All 1,313 real Catastro buildings (crisp pixel roofs with dark outlines)
  const buildings = buildingsData?.buildings || [];
  const roofLayer = buildRoofLayerCanvas(buildings, proj);
  ctx.drawImage(roofLayer, 0, 0);

  // 6. Faint retro cartographic pixel grid
  ctx.fillStyle = 'rgba(214, 178, 109, 0.09)';
  for (let x = 32; x < BASE_W; x += 32) {
    for (let y = 0; y < BASE_H; y += 4) ctx.fillRect(x, y, 1, 1);
  }
  for (let y = 32; y < BASE_H; y += 32) {
    for (let x = 0; x < BASE_W; x += 4) ctx.fillRect(x, y, 1, 1);
  }

  // Subtle inner gold map border tick frame
  ctx.strokeStyle = 'rgba(214, 178, 109, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, BASE_W - 1, BASE_H - 1);

  return canvas;
}

/**
 * Draws crisp Galician pixel pill label with collision avoidance against already placed rects.
 */
function drawLabelBox(ctx, text, anchorX, anchorY, color, placedRects, opts = {}) {
  const fontSize = opts.fontSize || 9;
  ctx.font = `bold ${fontSize}px ui-monospace, 'Cascadia Mono', 'Courier New', monospace`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const textW = Math.ceil(ctx.measureText(text).width);
  const padX = 3;
  const w = textW + padX * 2;
  const h = fontSize + 3;

  // Candidate offsets around the marker icon
  const candidates = opts.offsets || [
    [0, -10],
    [8, -2],
    [-w - 8, -2],
    [0, 10],
    [9, -11],
    [-w - 9, -11],
    [9, 10],
    [-w - 9, 10],
    [14, -18],
    [-w - 14, -18],
    [14, 16],
    [-w - 14, 16],
  ];

  let chosenX = null;
  let chosenY = null;

  for (let i = 0; i < candidates.length; i++) {
    const [ox, oy] = candidates[i];
    const rx = clamp(Math.round(anchorX + (ox === 0 ? -w * 0.5 : ox)), 3, BASE_W - w - 3);
    const ry = clamp(Math.round(anchorY + oy - h * 0.5), 3, BASE_H - h - 3);

    let collides = false;
    for (let j = 0; j < placedRects.length; j++) {
      const pr = placedRects[j];
      if (rx < pr.x + pr.w + 1 && rx + w + 1 > pr.x && ry < pr.y + pr.h + 1 && ry + h + 1 > pr.y) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      chosenX = rx;
      chosenY = ry;
      break;
    }
  }

  if (chosenX === null) {
    if (!opts.force) return;
    chosenX = clamp(Math.round(anchorX - w * 0.5), 3, BASE_W - w - 3);
    chosenY = clamp(Math.round(anchorY - 12), 3, BASE_H - h - 3);
  }

  // Thin leader line if displaced significantly from marker
  const cx = chosenX + w * 0.5;
  const cy = chosenY + h * 0.5;
  if (Math.hypot(cx - anchorX, cy - anchorY) > 13) {
    ctx.strokeStyle = 'rgba(240, 232, 210, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(anchorX), Math.round(anchorY));
    ctx.lineTo(Math.round(clamp(anchorX, chosenX, chosenX + w)), Math.round(clamp(anchorY, chosenY, chosenY + h)));
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(15, 19, 28, 0.92)';
  ctx.fillRect(chosenX, chosenY, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(chosenX + 0.5, chosenY + 0.5, w - 1, h - 1);

  ctx.fillStyle = '#090c12';
  ctx.fillText(text, chosenX + padX + 1, chosenY + h * 0.5 + 1);
  ctx.fillStyle = '#f8f4e8';
  ctx.fillText(text, chosenX + padX, chosenY + h * 0.5);

  placedRects.push({ x: chosenX, y: chosenY, w, h });
}

function drawCompassRose(ctx) {
  const cx = BASE_W - 22;
  const cy = 22;
  ctx.fillStyle = 'rgba(16, 21, 31, 0.88)';
  ctx.fillRect(cx - 16, cy - 16, 32, 32);
  ctx.strokeStyle = '#d6b26d';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 15.5, cy - 15.5, 31, 31);

  // Cardinal spikes
  ctx.fillStyle = '#f2d48f';
  ctx.fillRect(cx, cy - 8, 1, 7);
  ctx.fillStyle = '#9aa8bd';
  ctx.fillRect(cx, cy + 2, 1, 6);
  ctx.fillRect(cx - 8, cy, 7, 1);
  ctx.fillRect(cx + 2, cy, 7, 1);
  ctx.fillStyle = '#ffd452';
  ctx.fillRect(cx - 1, cy - 1, 3, 3);

  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe599';
  ctx.fillText('N', cx + 0.5, cy - 11);
  ctx.fillStyle = '#a8b6cc';
  ctx.fillText('S', cx + 0.5, cy + 12);
  ctx.fillText('L', cx + 12, cy + 0.5);
  ctx.fillText('O', cx - 11, cy + 0.5);
}

function drawScaleBar(ctx, proj, zoomScale) {
  const meters = zoomScale >= 3 ? 50 : zoomScale === 2 ? 100 : 200;
  const pxLen = Math.max(20, Math.round(meters * proj.pxPerMeter * zoomScale));
  const x0 = 8;
  const y0 = BASE_H - 13;

  ctx.fillStyle = 'rgba(16, 21, 31, 0.88)';
  ctx.fillRect(x0 - 3, y0 - 11, pxLen + 8, 19);
  ctx.strokeStyle = '#48566e';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 2.5, y0 - 10.5, pxLen + 7, 18);

  ctx.fillStyle = '#f2d48f';
  ctx.fillRect(x0, y0, pxLen, 2);
  ctx.fillRect(x0, y0 - 3, 1, 6);
  ctx.fillRect(x0 + pxLen - 1, y0 - 3, 1, 6);

  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#f3efe4';
  ctx.fillText(`${meters} m`, x0 + 2, y0 - 2);
}

/**
 * Draws blinking golden directional arrow for Brais.
 */
function drawBraisArrow(ctx, x, y, angle, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 9.0);
  const ringR = 5 + pulse * 4;

  // Expanding pulsing golden ring
  ctx.save();
  ctx.strokeStyle = `rgba(255, 218, 102, ${0.35 + pulse * 0.55})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(Math.round(x), Math.round(y), Math.round(ringR), 0, Math.PI * 2);
  ctx.stroke();

  // Oriented arrow polygon
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);

  // Dark crisp outline arrow
  ctx.fillStyle = '#120d06';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();

  // Blinking gold core arrow
  ctx.fillStyle = pulse > 0.45 ? '#ffe785' : '#f2ae38';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();

  // Bright tip sparkle
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(3, -1, 2, 2);
  ctx.restore();
}

export function createPixelMap({
  buildingsData,
  osmData,
  landmarks = {},
  onFastTravel,
  onClose,
} = {}) {
  injectStyles();

  const proj = computeProjection(buildingsData, osmData);
  const baseCanvas = buildBaseMapCanvas(buildingsData, osmData, proj);
  const buildingCount = buildingsData?.buildings?.length || 0;
  const roadCount = osmData?.roads?.length || 0;

  // Resolve exact world coordinates for the 9 enterables (fallback to defaults)
  const fallbackCoords = {
    concello: { x: -8, z: 0.5 },
    iglesia: { x: -27, z: -6 },
    taberna: { x: 16, z: -6 },
    termas: { x: 36, z: -34 },
    barberia_paco: { x: 32, z: -16 },
    loteria: { x: -66.8, z: -148.0 },
    reboredo: { x: 5.8, z: -164.0 },
    valenciano: { x: -28.4, z: -238.0 },
    mercamas: { x: -17.8, z: -262.0 },
  };

  const enterables = ENTERABLE_META.map((meta) => {
    const lm = landmarks?.[meta.id] || fallbackCoords[meta.id] || { x: 0, z: 0 };
    return {
      ...meta,
      x: lm.x,
      z: lm.z,
      basePt: proj.worldToBase(lm.x, lm.z),
    };
  });

  const monuments = MONUMENTS.map((m) => {
    const lm = m.id === 'puente' && landmarks?.puente ? landmarks.puente : m;
    return {
      ...m,
      x: lm.x,
      z: lm.z,
      basePt: proj.worldToBase(lm.x, lm.z),
    };
  });

  // River sparkle sampling along waterways for subtle living water animation
  const riverSparkles = [];
  for (const w of osmData?.waterways || []) {
    const pts = w?.pts || [];
    for (let i = 0; i < pts.length; i += 2) {
      const bp = proj.worldToBase(pts[i][0], pts[i][1]);
      if (bp.x >= 0 && bp.x < BASE_W && bp.y >= 0 && bp.y < BASE_H) {
        riverSparkles.push({ x: bp.x, y: bp.y, phase: (i * 0.9 + bp.x * 0.13) % (Math.PI * 2) });
      }
    }
  }

  // State
  let opened = false;
  let disposed = false;
  let rafId = 0;
  let zoomIdx = 0; // 0: 1× Vila enteira, 1: 2× Centro, 2: 3× Detalle
  let panOffsetX = 0; // extra user drag offset in base pixels
  let panOffsetY = 0;
  let hoveredId = null;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartPanX = 0;
  let dragStartPanY = 0;
  let dragMoved = false;

  let liveState = {
    playerPos: { x: 0, z: -2 },
    playerDir: 'down',
    outdoorNpcs: [],
    cars: [],
    enemies: [],
    activeInteriorId: null,
  };

  // Current computed camera view rectangle in base-map pixels
  let viewRect = { sx: 0, sy: 0, sw: BASE_W, sh: BASE_H, scale: 1 };

  // ---------- Build DOM Overlay ----------
  const backdrop = document.createElement('div');
  backdrop.className = 'cuntis-map-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Mapa da Vila de Cuntis');

  const frame = document.createElement('div');
  frame.className = 'cuntis-map-frame';

  // Header
  const header = document.createElement('div');
  header.className = 'cuntis-map-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'cuntis-map-title-wrap';
  const titleEl = document.createElement('h2');
  titleEl.className = 'cuntis-map-title';
  titleEl.textContent = 'MAPA DA VILA DE CUNTIS';
  const subEl = document.createElement('span');
  subEl.className = 'cuntis-map-subtitle';
  subEl.textContent = `${buildingCount} edificios · ${roadCount} vías · Río Gallo`;
  titleWrap.append(titleEl, subEl);

  const controls = document.createElement('div');
  controls.className = 'cuntis-map-controls';

  const zoomButtons = ZOOM_LEVELS.map((zl, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cuntis-map-btn' + (idx === 0 ? ' is-active' : '');
    btn.textContent = zl.label;
    btn.addEventListener('click', () => setZoom(idx));
    controls.appendChild(btn);
    return btn;
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cuntis-map-btn is-close';
  closeBtn.textContent = '[Pechar (M / Esc)]';
  closeBtn.addEventListener('click', () => close());
  controls.appendChild(closeBtn);

  header.append(titleWrap, controls);

  // Body (Canvas + Sidebar Legend)
  const body = document.createElement('div');
  body.className = 'cuntis-map-body';

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'cuntis-map-canvas-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'cuntis-map-canvas';
  canvas.width = BASE_W;
  canvas.height = BASE_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const statusBadge = document.createElement('div');
  statusBadge.className = 'cuntis-map-status';
  statusBadge.textContent = 'Roda do rato: zoom · Preme un lugar para viaxar';

  canvasWrap.append(canvas, statusBadge);

  // Sidebar Legend (`Lenda`)
  const sidebar = document.createElement('aside');
  sidebar.className = 'cuntis-map-sidebar';

  const travelTitle = document.createElement('h3');
  travelTitle.className = 'cuntis-map-sec-title';
  travelTitle.textContent = 'LENDA · VIAXE RÁPIDA';

  const travelList = document.createElement('div');
  travelList.className = 'cuntis-map-travel-list';

  const travelBtnById = new Map();
  for (const ent of enterables) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'cuntis-map-travel-item';
    item.title = `Viaxar ata ${ent.label}`;

    const sw = document.createElement('img');
    sw.className = 'cuntis-map-swatch';
    sw.src = createLegendSwatchDataUrl(ent.icon, ent.color);
    sw.alt = '';

    const lbl = document.createElement('span');
    lbl.textContent = ent.label;

    const tag = document.createElement('span');
    tag.className = 'cuntis-map-travel-tag';
    tag.textContent = 'Ir';

    item.append(sw, lbl, tag);
    item.addEventListener('mouseenter', () => {
      hoveredId = ent.id;
    });
    item.addEventListener('mouseleave', () => {
      if (hoveredId === ent.id) hoveredId = null;
    });
    item.addEventListener('click', () => triggerFastTravel(ent.id));

    travelList.appendChild(item);
    travelBtnById.set(ent.id, { btn: item, tag });
  }

  // Monuments legend
  const monTitle = document.createElement('h3');
  monTitle.className = 'cuntis-map-sec-title';
  monTitle.textContent = 'MONUMENTOS REAIS';

  const monList = document.createElement('div');
  monList.className = 'cuntis-map-key-list';
  for (const m of monuments) {
    const row = document.createElement('div');
    row.className = 'cuntis-map-key-row';
    const sw = document.createElement('img');
    sw.className = 'cuntis-map-swatch';
    sw.src = createLegendSwatchDataUrl(m.icon, m.color);
    sw.alt = '';
    const txt = document.createElement('span');
    txt.textContent = m.label;
    row.append(sw, txt);
    monList.appendChild(row);
  }

  // Live actors legend
  const keyTitle = document.createElement('h3');
  keyTitle.className = 'cuntis-map-sec-title';
  keyTitle.textContent = 'EN VIVO';

  const keyList = document.createElement('div');
  keyList.className = 'cuntis-map-key-list';
  const liveLegendItems = [
    { cls: 'is-arrow', text: 'Brais (ti)' },
    { cls: 'is-npc', text: 'Veciños (Paco, Maruxa, Carmela)' },
    { cls: 'is-car', text: 'Coches polas rúas' },
    { cls: 'is-enemy', text: 'Trasnos e Meigas' },
  ];
  for (const li of liveLegendItems) {
    const row = document.createElement('div');
    row.className = 'cuntis-map-key-row';
    const dot = document.createElement('span');
    dot.className = `cuntis-map-dot ${li.cls}`;
    const txt = document.createElement('span');
    txt.textContent = li.text;
    row.append(dot, txt);
    keyList.appendChild(row);
  }

  const hint = document.createElement('div');
  hint.className = 'cuntis-map-hint';
  hint.innerHTML =
    '<strong>Controis:</strong> preme calquera icona ou nome da lenda para viaxar ao intre. Roda do rato para facer zoom (1× / 2× / 3×) e arrastra cando estea ampliado.';

  const statsEl = document.createElement('div');
  statsEl.className = 'cuntis-map-stats';
  statsEl.innerHTML = `<span>Catastro real</span><span>OSM · Galicia</span>`;

  sidebar.append(travelTitle, travelList, monTitle, monList, keyTitle, keyList, hint, statsEl);
  body.append(canvasWrap, sidebar);
  frame.append(header, body);
  backdrop.appendChild(frame);
  (document.getElementById('stage-16-9') || document.body).appendChild(backdrop);

  function setZoom(idx) {
    const clamped = clamp(idx, 0, ZOOM_LEVELS.length - 1);
    if (clamped !== zoomIdx) {
      zoomIdx = clamped;
      panOffsetX = 0;
      panOffsetY = 0;
    }
    zoomButtons.forEach((b, i) => {
      b.classList.toggle('is-active', i === zoomIdx);
    });
    if (opened) renderFrame(performance.now() * 0.001);
  }

  function triggerFastTravel(landmarkId) {
    close();
    if (typeof onFastTravel === 'function') {
      onFastTravel(landmarkId);
    }
  }

  function updateViewRect() {
    const scale = ZOOM_LEVELS[zoomIdx].scale;
    const sw = BASE_W / scale;
    const sh = BASE_H / scale;

    if (scale === 1) {
      viewRect = { sx: 0, sy: 0, sw: BASE_W, sh: BASE_H, scale: 1 };
      return;
    }

    // Center smoothly on Brais when zoomed in (or inside active interior building!)
    let focusPos = extractPos(liveState.playerPos);
    if (liveState.activeInteriorId) {
      const ent = enterables.find((e) => e.id === liveState.activeInteriorId);
      if (ent) focusPos = { x: ent.x, z: ent.z };
    }
    const focusBase = focusPos
      ? proj.worldToBase(focusPos.x, focusPos.z)
      : proj.worldToBase(proj.townCenter.x, proj.townCenter.z);

    let sx = focusBase.x - sw * 0.5 + panOffsetX;
    let sy = focusBase.y - sh * 0.5 + panOffsetY;
    sx = clamp(sx, 0, BASE_W - sw);
    sy = clamp(sy, 0, BASE_H - sh);
    // Keep panOffset bounded so dragging doesn't drift off-edge
    panOffsetX = sx - (focusBase.x - sw * 0.5);
    panOffsetY = sy - (focusBase.y - sh * 0.5);

    viewRect = { sx, sy, sw, sh, scale };
  }

  function baseToScreen(bx, by) {
    return {
      x: (bx - viewRect.sx) * viewRect.scale,
      y: (by - viewRect.sy) * viewRect.scale,
    };
  }

  function clientToCanvasPx(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * BASE_W,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * BASE_H,
    };
  }

  function findHoveredEnterable(cx, cy) {
    let best = null;
    let bestDist = 13;
    for (const ent of enterables) {
      const sp = baseToScreen(ent.basePt.x, ent.basePt.y);
      const d = Math.hypot(cx - sp.x, cy - sp.y);
      if (d < bestDist) {
        bestDist = d;
        best = ent;
      }
    }
    return best;
  }

  function renderFrame(timeSec) {
    if (disposed) return;
    updateViewRect();

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0d121a';
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    // Draw zoomed crisp pixel slice of the pre-rendered Cuntis base map
    ctx.drawImage(
      baseCanvas,
      viewRect.sx,
      viewRect.sy,
      viewRect.sw,
      viewRect.sh,
      0,
      0,
      BASE_W,
      BASE_H
    );

    // Subtle animated shimmer pixels along Río Gallo
    for (let i = 0; i < riverSparkles.length; i++) {
      const rs = riverSparkles[i];
      const sp = baseToScreen(rs.x, rs.y);
      if (sp.x < 0 || sp.x > BASE_W || sp.y < 0 || sp.y > BASE_H) continue;
      if (Math.sin(timeSec * 2.8 + rs.phase) > 0.62) {
        ctx.fillStyle = '#b8ebff';
        ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 1, 1);
      }
    }

    const placedRects = [];
    // Reserve compass rose and scale bar corners so labels avoid them
    placedRects.push({ x: BASE_W - 42, y: 0, w: 42, h: 42 });
    placedRects.push({ x: 0, y: BASE_H - 28, w: 96, h: 28 });

    // Highlight active interior building status
    const activeId = liveState.activeInteriorId || null;
    for (const [id, entry] of travelBtnById.entries()) {
      const isHere = id === activeId;
      entry.btn.classList.toggle('is-here', isHere);
      entry.btn.classList.toggle('is-hovered', id === hoveredId);
      entry.tag.textContent = isHere ? 'Aquí' : 'Ir';
    }

    // 1. Sprite-Stacked Cars along roads (tiny crisp moving white/red/yellow/blue dots)
    const cars = liveState.cars || [];
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const pos = extractPos(car);
      if (!pos) continue;
      const bp = proj.worldToBase(pos.x, pos.z);
      const sp = baseToScreen(bp.x, bp.y);
      if (sp.x < -6 || sp.x > BASE_W + 6 || sp.y < -6 || sp.y > BASE_H + 6) continue;

      let col = '#f4f6f9'; // c15_van white
      if (car.variant === 'red_hatch') col = '#f04c4c';
      else if (car.variant === 'blue_sedan') col = '#5ca6ff';
      else if (car.variant === 'taxi_cuntis') col = '#ffd84f';

      const sx = Math.round(sp.x);
      const sy = Math.round(sp.y);
      const dotSize = viewRect.scale >= 3 ? 3 : 2;
      ctx.fillStyle = '#0e1118';
      ctx.fillRect(sx - 1, sy - 1, dotSize + 2, dotSize + 2);
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, dotSize, dotSize);
      if (car.isBraking) {
        ctx.fillStyle = '#ff3344';
        ctx.fillRect(sx, sy + dotSize, 1, 1);
      }
    }

    // 2. Wandering NPCs (green pixel dots)
    const npcs = liveState.outdoorNpcs || [];
    const npcLabelsToDraw = [];
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const pos = extractPos(npc);
      if (!pos) continue;
      const bp = proj.worldToBase(pos.x, pos.z);
      const sp = baseToScreen(bp.x, bp.y);
      if (sp.x < -6 || sp.x > BASE_W + 6 || sp.y < -6 || sp.y > BASE_H + 6) continue;

      const sx = Math.round(sp.x);
      const sy = Math.round(sp.y);
      const r = viewRect.scale >= 3 ? 3 : 2;
      ctx.fillStyle = '#0b1f12';
      ctx.fillRect(sx - r, sy - r, r * 2 + 1, r * 2 + 1);
      ctx.fillStyle = '#5cf287';
      ctx.fillRect(sx - r + 1, sy - r + 1, r * 2 - 1, r * 2 - 1);

      if (viewRect.scale >= 2 && npc.name) {
        const lower = npc.name.toLowerCase();
        if (lower.includes('paco') || lower.includes('maruxa') || lower.includes('carmela')) {
          npcLabelsToDraw.push({ name: npc.name, x: sp.x, y: sp.y });
        }
      }
    }

    // 3. Roaming Folklore Enemies (pulsing violet dots)
    const enemies = liveState.enemies || [];
    const enemyPulse = 0.5 + 0.5 * Math.sin(timeSec * 6.4);
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en?.alive === false) continue;
      const pos = extractPos(en);
      if (!pos) continue;
      const bp = proj.worldToBase(pos.x, pos.z);
      const sp = baseToScreen(bp.x, bp.y);
      if (sp.x < -8 || sp.x > BASE_W + 8 || sp.y < -8 || sp.y > BASE_H + 8) continue;

      const sx = Math.round(sp.x);
      const sy = Math.round(sp.y);
      ctx.strokeStyle = `rgba(216, 128, 255, ${0.3 + enemyPulse * 0.55})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 4 + (enemyPulse > 0.5 ? -1 : 0), sy - 4 + (enemyPulse > 0.5 ? -1 : 0), 9 + (enemyPulse > 0.5 ? 2 : 0), 9 + (enemyPulse > 0.5 ? 2 : 0));
      ctx.fillStyle = '#1b0d26';
      ctx.fillRect(sx - 3, sy - 3, 7, 7);
      ctx.fillStyle = enemyPulse > 0.5 ? '#ebadff' : '#a84ef0';
      ctx.fillRect(sx - 2, sy - 2, 5, 5);
    }

    // 4. Real Cuntis Monuments (Fonte Catro Canos, Monumento Canteiros, Ponte Río Gallo)
    for (const m of monuments) {
      const sp = baseToScreen(m.basePt.x, m.basePt.y);
      if (sp.x < -12 || sp.x > BASE_W + 12 || sp.y < -12 || sp.y > BASE_H + 12) continue;
      drawMiniIcon(ctx, m.icon, sp.x, sp.y, m.color, 1);
      if (viewRect.scale >= 2 || m.id === 'puente' || m.id === 'fonte') {
        drawLabelBox(ctx, m.short, sp.x, sp.y, m.color, placedRects, {
          fontSize: 8,
          offsets: [
            [-40, -11],
            [9, 2],
            [0, 12],
            [0, -12],
          ],
        });
      }
    }

    // 5. 9 Enterable Buildings & Shops (icons first, then crisp Galician labels)
    const sortedEnterables = [...enterables].sort((a, b) => b.priority - a.priority);
    for (const ent of enterables) {
      const sp = baseToScreen(ent.basePt.x, ent.basePt.y);
      if (sp.x < -14 || sp.x > BASE_W + 14 || sp.y < -14 || sp.y > BASE_H + 14) continue;

      if (ent.id === activeId || ent.id === hoveredId) {
        const blink = Math.sin(timeSec * 8) > 0;
        ctx.strokeStyle = ent.id === activeId ? (blink ? '#7ee098' : '#d6ffdd') : '#ffe494';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(sp.x - 6), Math.round(sp.y - 6), 13, 13);
      }

      drawMiniIcon(ctx, ent.icon, sp.x, sp.y, ent.color, 1);
    }

    for (const ent of sortedEnterables) {
      const sp = baseToScreen(ent.basePt.x, ent.basePt.y);
      if (sp.x < -14 || sp.x > BASE_W + 14 || sp.y < -14 || sp.y > BASE_H + 14) continue;
      const useFull = viewRect.scale >= 2 || ent.id === hoveredId;
      drawLabelBox(
        ctx,
        useFull ? ent.label : ent.short,
        sp.x,
        sp.y,
        ent.id === hoveredId ? '#ffe599' : ent.color,
        placedRects,
        {
          fontSize: viewRect.scale >= 2 ? 9 : 8,
          force: ent.id === hoveredId || ent.id === activeId,
        }
      );
    }

    // NPC labels at zoom 2× / 3×
    for (const nl of npcLabelsToDraw) {
      drawLabelBox(ctx, nl.name, nl.x, nl.y, '#5cf287', placedRects, {
        fontSize: 8,
      });
    }

    // 6. Brais (blinking golden directional arrow)
    let braisWorld = extractPos(liveState.playerPos);
    if (activeId) {
      const ent = enterables.find((e) => e.id === activeId);
      if (ent) braisWorld = { x: ent.x, z: ent.z };
    }
    if (braisWorld) {
      const bp = proj.worldToBase(braisWorld.x, braisWorld.z);
      const sp = baseToScreen(bp.x, bp.y);
      drawBraisArrow(ctx, sp.x, sp.y, dirToAngle(liveState.playerDir), timeSec);
    }

    // 7. Crisp UI overlays inside map frame
    drawCompassRose(ctx);
    drawScaleBar(ctx, proj, viewRect.scale);

    // Status pill text
    if (hoveredId) {
      const ent = enterables.find((e) => e.id === hoveredId);
      statusBadge.textContent = ent ? `Preme para viaxar a: ${ent.label}` : '';
    } else if (activeId) {
      const ent = enterables.find((e) => e.id === activeId);
      statusBadge.textContent = `Dentro de: ${ent ? ent.label : activeId} · ${ZOOM_LEVELS[zoomIdx].label}`;
    } else {
      statusBadge.textContent = `${ZOOM_LEVELS[zoomIdx].label} · Roda do rato: zoom · Preme un lugar para viaxar`;
    }
  }

  function loop(ts) {
    if (!opened || disposed) {
      rafId = 0;
      return;
    }
    renderFrame(ts * 0.001);
    rafId = requestAnimationFrame(loop);
  }

  function open() {
    if (disposed || opened) return;
    opened = true;
    backdrop.classList.add('is-open');
    renderFrame(performance.now() * 0.001);
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function close() {
    if (!opened) return;
    opened = false;
    backdrop.classList.remove('is-open');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    isDragging = false;
    canvasWrap.classList.remove('is-dragging');
    hoveredId = null;
    if (typeof onClose === 'function') {
      onClose();
    }
  }

  function toggle() {
    if (opened) close();
    else open();
  }

  function isOpen() {
    return opened;
  }

  function updateLive({
    playerPos,
    playerDir,
    outdoorNpcs,
    cars,
    enemies,
    activeInteriorId,
  } = {}) {
    if (playerPos !== undefined) liveState.playerPos = playerPos;
    if (playerDir !== undefined) liveState.playerDir = playerDir;
    if (outdoorNpcs !== undefined) liveState.outdoorNpcs = outdoorNpcs;
    if (cars !== undefined) liveState.cars = cars;
    if (enemies !== undefined) liveState.enemies = enemies;
    if (activeInteriorId !== undefined) liveState.activeInteriorId = activeInteriorId;
  }

  // ---------- Input Handlers ----------
  function onWheel(e) {
    if (!opened) return;
    e.preventDefault();
    if (e.deltaY < 0) setZoom(zoomIdx + 1);
    else if (e.deltaY > 0) setZoom(zoomIdx - 1);
  }

  function onPointerDown(e) {
    if (!opened || e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartPanX = panOffsetX;
    dragStartPanY = panOffsetY;
    if (zoomIdx > 0) canvasWrap.classList.add('is-dragging');
  }

  function onPointerMove(e) {
    if (!opened) return;
    if (isDragging && zoomIdx > 0) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      const rect = canvas.getBoundingClientRect();
      const scaleToBase = viewRect.sw / Math.max(1, rect.width);
      panOffsetX = dragStartPanX - dx * scaleToBase;
      panOffsetY = dragStartPanY - dy * scaleToBase;
    }

    const pt = clientToCanvasPx(e.clientX, e.clientY);
    const hit = findHoveredEnterable(pt.x, pt.y);
    hoveredId = hit ? hit.id : null;
  }

  function onPointerUp(e) {
    if (!opened || !isDragging) return;
    isDragging = false;
    canvasWrap.classList.remove('is-dragging');
    if (dragMoved) return;

    const pt = clientToCanvasPx(e.clientX, e.clientY);
    const hit = findHoveredEnterable(pt.x, pt.y);
    if (hit) {
      triggerFastTravel(hit.id);
    }
  }

  function onBackdropClick(e) {
    if (e.target === backdrop) close();
  }

  function onKeyDown(e) {
    if (!opened) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      e.preventDefault();
      setZoom(zoomIdx + 1);
    } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      setZoom(zoomIdx - 1);
    }
  }

  canvasWrap.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  backdrop.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onKeyDown, true);

  function dispose() {
    if (disposed) return;
    disposed = true;
    opened = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    canvasWrap.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    backdrop.removeEventListener('click', onBackdropClick);
    window.removeEventListener('keydown', onKeyDown, true);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }

  return {
    open,
    close,
    toggle,
    isOpen,
    updateLive,
    dispose,
  };
}
