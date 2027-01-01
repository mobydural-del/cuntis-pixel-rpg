import * as THREE from 'three';

/**
 * Pseudo-3D Sprite-Stacked Cars driving along real OpenStreetMap streets of Cuntis.
 * Pure Canvas 2D pixel-art slice generator (strict 24x42 grid, zero anti-aliasing,
 * crisp dark outer outline per slice, NearestFilter + SRGBColorSpace).
 *
 * Local coordinate convention per car:
 *   +Z = forward (front bumper / headlights)
 *   -Z = rear (rear bumper / taillights)
 *   +X = driver side (left in LHD Spain/Galicia)
 *   -X = passenger side (right-hand curb side)
 *
 * Because PlaneGeometry(2.0, 3.6) is rotated -PI/2 around X and textures have flipY=true:
 *   canvas px = 0..23 -> local x = -1.0..+1.0
 *   canvas py = 0     -> local z = -1.8 (REAR)
 *   canvas py = 41    -> local z = +1.8 (FRONT)
 */

const SLICE_W = 24;
const SLICE_H = 42;
const SLICE_COUNT = 14;
const SLICE_Y_MIN = 0.08;
const SLICE_Y_MAX = 1.52;
const SLICE_STEP = (SLICE_Y_MAX - SLICE_Y_MIN) / (SLICE_COUNT - 1);

const PLANE_W = 2.0;
const PLANE_L = 3.6;

const TRAFFIC_RADIUS = 430;
const MIN_ROAD_LENGTH = 35;
const TARGET_CAR_COUNT = 20;
const RIGHT_LANE_OFFSET = 1.25;
const BRAKE_DISTANCE = 6.5;
const CAR_FOLLOW_DISTANCE = 7.4;

const ALLOWED_ROAD_TYPES = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'residential',
  'unclassified',
]);

// Match road widths and vertical offsets from src/world/cuntisWorld.js
const ROAD_META = {
  trunk: { width: 7.4, yOff: 0.09, minSpeed: 6.2, maxSpeed: 7.6, weight: 3 },
  primary: { width: 6.8, yOff: 0.09, minSpeed: 5.5, maxSpeed: 6.8, weight: 3 },
  secondary: { width: 6.4, yOff: 0.09, minSpeed: 5.0, maxSpeed: 6.2, weight: 2 },
  tertiary: { width: 6.0, yOff: 0.09, minSpeed: 4.5, maxSpeed: 5.8, weight: 2 },
  residential: { width: 4.5, yOff: 0.08, minSpeed: 3.3, maxSpeed: 4.5, weight: 1 },
  unclassified: { width: 4.2, yOff: 0.08, minSpeed: 3.1, maxSpeed: 4.2, weight: 1 },
};

const OUTLINE_COLOR = '#14121d';

const CAR_VARIANTS = ['c15_van', 'red_hatch', 'blue_sedan', 'taxi_cuntis'];

const VARIANT_CONFIG = {
  c15_van: {
    label: 'Furgoneta blanca gallega',
    frontZ: pxToZ(39),
    rearZ: pxToZ(3),
    headlightX: 0.46,
    headlightY: 0.56,
    taillightX: 0.58,
    taillightY: 0.56,
    hasRoofSign: false,
    speedMul: 0.94,
  },
  red_hatch: {
    label: 'Hatchback rojo',
    frontZ: pxToZ(37),
    rearZ: pxToZ(5),
    headlightX: 0.46,
    headlightY: 0.54,
    taillightX: 0.54,
    taillightY: 0.56,
    hasRoofSign: false,
    speedMul: 1.08,
  },
  blue_sedan: {
    label: 'Sedán azul gallego',
    frontZ: pxToZ(39),
    rearZ: pxToZ(3),
    headlightX: 0.46,
    headlightY: 0.54,
    taillightX: 0.50,
    taillightY: 0.56,
    hasRoofSign: false,
    speedMul: 1.02,
  },
  taxi_cuntis: {
    label: 'Taxi de Cuntis',
    frontZ: pxToZ(39),
    rearZ: pxToZ(3),
    headlightX: 0.46,
    headlightY: 0.54,
    taillightX: 0.50,
    taillightY: 0.56,
    hasRoofSign: true,
    speedMul: 1.04,
  },
};

function pxToZ(py) {
  return -PLANE_L * 0.5 + (py / SLICE_H) * PLANE_L;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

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

function shortestAngleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---------- Pixel Grid Drawing Helpers (zero anti-aliasing) ----------

function createGrid() {
  return new Array(SLICE_W * SLICE_H).fill(null);
}

function setPx(grid, x, y, col) {
  if (x < 0 || x >= SLICE_W || y < 0 || y >= SLICE_H) return;
  grid[y * SLICE_W + x] = col;
}

function getPx(grid, x, y) {
  if (x < 0 || x >= SLICE_W || y < 0 || y >= SLICE_H) return null;
  return grid[y * SLICE_W + x];
}

function fillRect(grid, x0, y0, x1, y1, col) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPx(grid, x, y, col);
    }
  }
}

function fillRoundedRect(grid, x0, y0, x1, y1, col, cutCorner = 1) {
  fillRect(grid, x0, y0, x1, y1, col);
  if (cutCorner >= 1) {
    setPx(grid, x0, y0, null);
    setPx(grid, x1, y0, null);
    setPx(grid, x0, y1, null);
    setPx(grid, x1, y1, null);
  }
  if (cutCorner >= 2) {
    setPx(grid, x0 + 1, y0, null);
    setPx(grid, x1 - 1, y0, null);
    setPx(grid, x0, y0 + 1, null);
    setPx(grid, x1, y0 + 1, null);
    setPx(grid, x0 + 1, y1, null);
    setPx(grid, x1 - 1, y1, null);
    setPx(grid, x0, y1 - 1, null);
    setPx(grid, x1, y1 - 1, null);
  }
}

function fillRectBorder(grid, x0, y0, x1, y1, col) {
  fillRect(grid, x0, y0, x1, y0, col);
  fillRect(grid, x0, y1, x1, y1, col);
  fillRect(grid, x0, y0, x0, y1, col);
  fillRect(grid, x1, y0, x1, y1, col);
}

function drawWheels(grid, sliceIdx, rearY0, rearY1, frontY0, frontY1, rimColor) {
  const tire = '#1d1f26';
  const tireHi = '#2c303a';
  const rim = rimColor || '#b7bdc7';
  const colL = 3;
  const colR = 20;

  if (sliceIdx === 0) {
    fillRect(grid, colL, rearY0 + 1, colL + 1, rearY1 - 1, tire);
    fillRect(grid, colR - 1, rearY0 + 1, colR, rearY1 - 1, tire);
    fillRect(grid, colL, frontY0 + 1, colL + 1, frontY1 - 1, tire);
    fillRect(grid, colR - 1, frontY0 + 1, colR, frontY1 - 1, tire);
  } else if (sliceIdx === 1) {
    fillRect(grid, colL, rearY0, colL + 1, rearY1, tire);
    fillRect(grid, colR - 1, rearY0, colR, rearY1, tire);
    fillRect(grid, colL, frontY0, colL + 1, frontY1, tire);
    fillRect(grid, colR - 1, frontY0, colR, frontY1, tire);
    // Steel/alloy rim face
    fillRect(grid, colL, rearY0 + 1, colL, rearY1 - 1, rim);
    fillRect(grid, colR, rearY0 + 1, colR, rearY1 - 1, rim);
    fillRect(grid, colL, frontY0 + 1, colL, frontY1 - 1, rim);
    fillRect(grid, colR, frontY0 + 1, colR, frontY1 - 1, rim);
  } else if (sliceIdx === 2) {
    fillRect(grid, colL, rearY0, colL + 1, rearY1, tireHi);
    fillRect(grid, colR - 1, rearY0, colR, rearY1, tireHi);
    fillRect(grid, colL, frontY0, colL + 1, frontY1, tireHi);
    fillRect(grid, colR - 1, frontY0, colR, frontY1, tireHi);
    fillRect(grid, colL, rearY0 + 2, colL, rearY1 - 2, rim);
    fillRect(grid, colR, rearY0 + 2, colR, rearY1 - 2, rim);
    fillRect(grid, colL, frontY0 + 2, colL, frontY1 - 2, rim);
    fillRect(grid, colR, frontY0 + 2, colR, frontY1 - 2, rim);
  } else if (sliceIdx === 3) {
    fillRect(grid, colL + 1, rearY0 + 1, colL + 1, rearY1 - 1, tire);
    fillRect(grid, colR - 1, rearY0 + 1, colR - 1, rearY1 - 1, tire);
    fillRect(grid, colL + 1, frontY0 + 1, colL + 1, frontY1 - 1, tire);
    fillRect(grid, colR - 1, frontY0 + 1, colR - 1, frontY1 - 1, tire);
  }
}

function drawMirrors(grid, y, color, glassColor = '#6f8ea8') {
  fillRect(grid, 2, y, 3, y + 1, color);
  setPx(grid, 2, y, glassColor);
  fillRect(grid, 20, y, 21, y + 1, color);
  setPx(grid, 21, y, glassColor);
}

/**
 * Adds a crisp 1px dark outer pixel outline around all filled pixels on the slice.
 * Leaves interior holes transparent only where surrounded cleanly outside the outline.
 */
function applyOutline(grid, outlineColor = OUTLINE_COLOR) {
  const out = grid.slice();
  for (let y = 0; y < SLICE_H; y++) {
    for (let x = 0; x < SLICE_W; x++) {
      if (grid[y * SLICE_W + x] !== null) continue;
      const n =
        getPx(grid, x - 1, y) !== null ||
        getPx(grid, x + 1, y) !== null ||
        getPx(grid, x, y - 1) !== null ||
        getPx(grid, x, y + 1) !== null;
      if (n) out[y * SLICE_W + x] = outlineColor;
    }
  }
  return out;
}

// ---------- 4 Authentic Galician Vehicle Slice Generators ----------

function buildC15VanSlice(s) {
  const g = createGrid();
  const whiteTop = '#f3f1e9';
  const whiteHi = '#e6e3d8';
  const white = '#d4d0c3';
  const whiteSh = '#b0ab9e';
  const whiteDk = '#87837a';
  const plastic = '#2f323b';
  const plasticHi = '#434854';
  const glass = '#567896';
  const glassHi = '#84a8c4';
  const glassDk = '#273a4f';
  const rackDark = '#414652';
  const rackSteel = '#7c8494';
  const rope = '#a87d46';
  const lamp = '#fff1c4';
  const tail = '#e32b2b';
  const amber = '#e8902a';
  const plate = '#eef0f2';
  const under = '#1a1b22';

  if (s === 0) {
    fillRoundedRect(g, 5, 5, 18, 36, under, 1);
    drawWheels(g, s, 6, 12, 28, 34, '#a6acb8');
  } else if (s === 1) {
    fillRoundedRect(g, 4, 4, 19, 37, '#272930', 1);
    fillRect(g, 5, 5, 18, 36, whiteDk);
    // Mudflaps behind wheels
    fillRect(g, 3, 5, 4, 5, plastic);
    fillRect(g, 19, 5, 20, 5, plastic);
    fillRect(g, 3, 27, 4, 27, plastic);
    fillRect(g, 19, 27, 20, 27, plastic);
    // Exhaust pipe
    setPx(g, 7, 3, '#636875');
    drawWheels(g, s, 6, 12, 28, 34, '#adb4bf');
  } else if (s === 2) {
    fillRoundedRect(g, 4, 3, 19, 38, whiteSh, 1);
    fillRect(g, 4, 3, 19, 4, plastic);
    fillRect(g, 4, 37, 19, 38, plastic);
    drawWheels(g, s, 6, 12, 28, 34, '#b8bec9');
  } else if (s === 3) {
    fillRoundedRect(g, 4, 3, 19, 38, white, 1);
    fillRect(g, 4, 3, 19, 4, plasticHi);
    fillRect(g, 4, 37, 19, 38, plasticHi);
    // Side protective black rub strips
    fillRect(g, 4, 13, 4, 27, plastic);
    fillRect(g, 19, 13, 19, 27, plastic);
    // Front orange indicators & rear bumper caps
    setPx(g, 5, 38, amber);
    setPx(g, 18, 38, amber);
    fillRect(g, 11, 3, 12, 3, whiteDk);
    drawWheels(g, s, 6, 12, 28, 34, '#b8bec9');
  } else if (s === 4) {
    fillRoundedRect(g, 4, 3, 19, 38, white, 1);
    fillRect(g, 5, 4, 18, 36, whiteHi);
    // Boxy rear cargo double-door seam & plate
    fillRect(g, 11, 3, 11, 3, whiteDk);
    fillRect(g, 9, 3, 14, 3, plate);
    setPx(g, 9, 3, '#2d5ca8'); // EU plate stripe
    // Taillights
    fillRect(g, 4, 3, 5, 3, tail);
    fillRect(g, 18, 3, 19, 3, tail);
    // Grille & headlights
    fillRect(g, 8, 38, 15, 38, '#23262e');
    fillRect(g, 11, 38, 12, 38, '#9aa2b0'); // chevron badge glint
    fillRect(g, 5, 38, 7, 38, lamp);
    fillRect(g, 16, 38, 18, 38, lamp);
    // Side rubbing trim
    fillRect(g, 4, 14, 4, 26, plastic);
    fillRect(g, 19, 14, 19, 26, plastic);
  } else if (s === 5) {
    fillRoundedRect(g, 4, 3, 19, 37, whiteHi, 1);
    fillRect(g, 5, 4, 18, 27, white);
    // Rear double-door vertical seam + handle
    setPx(g, 11, 3, whiteDk);
    setPx(g, 12, 3, '#3c404a');
    // Taillights top row
    fillRect(g, 4, 3, 5, 3, tail);
    fillRect(g, 18, 3, 19, 3, tail);
    // Door handles + fuel cap
    fillRect(g, 4, 22, 4, 23, plastic);
    fillRect(g, 19, 22, 19, 23, plastic);
    fillRect(g, 4, 11, 4, 12, whiteDk);
    // Headlights upper + subtle hood edge
    fillRect(g, 5, 37, 7, 37, lamp);
    fillRect(g, 16, 37, 18, 37, lamp);
    fillRect(g, 8, 37, 15, 37, '#343844');
  } else if (s === 6) {
    fillRoundedRect(g, 4, 3, 19, 37, whiteHi, 1);
    // Subtle Galician blue-gray work-van stripe along cargo flanks
    fillRect(g, 4, 5, 4, 19, '#55758c');
    fillRect(g, 19, 5, 19, 19, '#55758c');
    // Hood creases & front lip
    fillRect(g, 5, 29, 18, 36, whiteTop);
    fillRect(g, 6, 30, 6, 35, white);
    fillRect(g, 17, 30, 17, 35, white);
    // Cargo rear edge & seam
    setPx(g, 11, 3, whiteDk);
    fillRect(g, 5, 3, 6, 3, whiteSh);
    fillRect(g, 17, 3, 18, 3, whiteSh);
  } else if (s === 7) {
    // Solid tall cargo box rear + top of hood
    fillRect(g, 4, 3, 19, 27, whiteHi);
    fillRect(g, 5, 4, 18, 26, whiteTop);
    // Hood top tapering slightly
    fillRoundedRect(g, 5, 27, 18, 35, whiteTop, 1);
    // Wiper cowl vent
    fillRect(g, 6, 27, 17, 27, '#292d36');
    setPx(g, 8, 28, '#1a1c22');
    setPx(g, 14, 28, '#1a1c22');
    setPx(g, 11, 3, whiteDk);
    // Slight step-up rib behind cab
    fillRect(g, 4, 19, 19, 19, whiteSh);
  } else if (s === 8) {
    // Cab lower greenhouse + boxy cargo body
    fillRect(g, 4, 3, 19, 19, whiteHi);
    fillRect(g, 5, 4, 18, 18, white);
    fillRect(g, 4, 19, 19, 27, whiteHi);
    // Side cab windows
    fillRect(g, 4, 20, 4, 25, glass);
    fillRect(g, 19, 20, 19, 25, glass);
    // Windshield base
    fillRect(g, 5, 25, 18, 27, glassDk);
    fillRect(g, 6, 26, 17, 26, glass);
    fillRect(g, 8, 26, 11, 26, glassHi);
    // Rear double-door lower window sill
    fillRect(g, 6, 3, 10, 3, glassDk);
    fillRect(g, 13, 3, 17, 3, glassDk);
    drawMirrors(g, 24, plastic);
  } else if (s === 9) {
    // Mid greenhouse + rear cargo door windows
    fillRect(g, 4, 3, 19, 19, whiteHi);
    fillRect(g, 5, 4, 18, 18, whiteTop);
    // Side corrugated ribs
    fillRect(g, 4, 6, 4, 17, whiteSh);
    fillRect(g, 19, 6, 19, 17, whiteSh);
    // Rear double-door windows
    fillRect(g, 6, 3, 10, 3, glass);
    fillRect(g, 13, 3, 17, 3, glass);
    setPx(g, 8, 3, glassHi);
    setPx(g, 15, 3, glassHi);
    // Cab pillars & glass
    fillRect(g, 5, 19, 18, 26, glassDk);
    fillRect(g, 6, 20, 17, 25, glass);
    fillRect(g, 8, 21, 12, 24, glassHi);
    // A-pillars & B-pillar bulkhead
    fillRect(g, 4, 19, 5, 20, whiteHi);
    fillRect(g, 18, 19, 19, 20, whiteHi);
    fillRect(g, 5, 25, 5, 26, whiteHi);
    fillRect(g, 18, 25, 18, 26, whiteHi);
  } else if (s === 10) {
    // Upper boxy cargo + upper cab glass
    fillRect(g, 4, 3, 19, 19, whiteHi);
    fillRect(g, 5, 4, 18, 18, whiteTop);
    // Rear glass top trim
    fillRect(g, 6, 3, 10, 3, glassDk);
    fillRect(g, 13, 3, 17, 3, glassDk);
    // Sloped windshield top
    fillRoundedRect(g, 5, 19, 18, 25, whiteHi, 1);
    fillRect(g, 6, 20, 17, 24, glassDk);
    fillRect(g, 7, 22, 16, 24, glass);
    fillRect(g, 9, 23, 13, 24, glassHi);
  } else if (s === 11) {
    // Tall boxy C15 cargo roof step-up + cab roof frame
    fillRect(g, 4, 3, 19, 19, whiteTop);
    fillRect(g, 5, 4, 18, 18, whiteHi);
    // Drip rails
    fillRect(g, 4, 4, 4, 18, whiteSh);
    fillRect(g, 19, 4, 19, 18, whiteSh);
    // Cab roof sloping forward
    fillRoundedRect(g, 5, 19, 18, 24, whiteHi, 1);
    fillRect(g, 6, 20, 17, 23, whiteTop);
  } else if (s === 12) {
    // Full corrugated white van roof
    fillRoundedRect(g, 5, 4, 18, 19, whiteTop, 1);
    for (let x = 7; x <= 16; x += 3) {
      fillRect(g, x, 5, x, 18, white);
    }
    fillRoundedRect(g, 6, 19, 17, 22, whiteTop, 1);
    // Roof rack stanchion mounts
    setPx(g, 6, 7, rackDark);
    setPx(g, 17, 7, rackDark);
    setPx(g, 6, 12, rackDark);
    setPx(g, 17, 12, rackDark);
    setPx(g, 6, 17, rackDark);
    setPx(g, 17, 17, rackDark);
  } else if (s === 13) {
    // Iconic metal roof rack (baca gallega) with crossbars & coiled rope/wood slats
    fillRectBorder(g, 6, 6, 17, 18, rackDark);
    fillRect(g, 7, 7, 16, 7, rackSteel);
    fillRect(g, 7, 12, 16, 12, rackSteel);
    fillRect(g, 7, 17, 16, 17, rackSteel);
    // Longitudinal light timber/ladder slat accent
    fillRect(g, 9, 8, 10, 16, rope);
    setPx(g, 9, 10, '#c99b59');
    setPx(g, 10, 14, '#c99b59');
    // Tiny cab radio antenna
    setPx(g, 11, 21, rackDark);
  }

  return applyOutline(g);
}

function buildRedHatchSlice(s) {
  const g = createGrid();
  const redTop = '#f05a4a';
  const redHi = '#dc3a31';
  const red = '#bf2626';
  const redSh = '#8a1924';
  const redDk = '#57121f';
  const trim = '#282933';
  const glass = '#567a99';
  const glassHi = '#8ab4d4';
  const glassDk = '#23344a';
  const lamp = '#fff1c4';
  const tail = '#ff2b2b';
  const amber = '#f0942e';
  const plate = '#edf0f2';

  if (s === 0) {
    fillRoundedRect(g, 5, 7, 18, 34, '#1a1922', 1);
    drawWheels(g, s, 8, 13, 27, 32, '#c8ced9');
  } else if (s === 1) {
    fillRoundedRect(g, 4, 6, 19, 35, redDk, 1);
    fillRect(g, 5, 7, 18, 34, redSh);
    drawWheels(g, s, 8, 13, 27, 32, '#cfd5e0');
  } else if (s === 2) {
    fillRoundedRect(g, 4, 5, 19, 36, redSh, 2);
    fillRect(g, 5, 6, 18, 35, red);
    // Lower black front air intake & rear diffuser
    fillRect(g, 8, 36, 15, 36, trim);
    fillRect(g, 7, 5, 16, 5, trim);
    drawWheels(g, s, 8, 13, 27, 32, '#d6dce6');
  } else if (s === 3) {
    fillRoundedRect(g, 4, 5, 19, 36, red, 2);
    fillRect(g, 5, 6, 18, 35, redHi);
    fillRect(g, 4, 15, 4, 25, trim);
    fillRect(g, 19, 15, 19, 25, trim);
    // Rear & front plates
    fillRect(g, 9, 5, 14, 5, plate);
    fillRect(g, 9, 36, 14, 36, plate);
    drawWheels(g, s, 8, 13, 27, 32, '#d6dce6');
  } else if (s === 4) {
    fillRoundedRect(g, 4, 5, 19, 36, redHi, 2);
    fillRect(g, 5, 7, 18, 34, red);
    // Front swept headlights + grille
    fillRect(g, 5, 35, 7, 36, lamp);
    fillRect(g, 16, 35, 18, 36, lamp);
    setPx(g, 5, 35, amber);
    setPx(g, 18, 35, amber);
    fillRect(g, 8, 36, 15, 36, '#1f222b');
    // Rear hatchback taillights
    fillRect(g, 4, 5, 6, 6, tail);
    fillRect(g, 17, 5, 19, 6, tail);
  } else if (s === 5) {
    fillRoundedRect(g, 4, 6, 19, 35, redHi, 2);
    fillRect(g, 5, 7, 18, 34, redTop);
    // Upper headlights & taillights
    fillRect(g, 5, 35, 7, 35, lamp);
    fillRect(g, 16, 35, 18, 35, lamp);
    fillRect(g, 4, 6, 6, 6, tail);
    fillRect(g, 17, 6, 19, 6, tail);
    // Door handles
    setPx(g, 4, 21, trim);
    setPx(g, 19, 21, trim);
  } else if (s === 6) {
    fillRoundedRect(g, 4, 6, 19, 34, redHi, 2);
    // Hood contour
    fillRect(g, 6, 27, 17, 33, redTop);
    setPx(g, 8, 33, red);
    setPx(g, 15, 33, red);
    // Beltline
    fillRect(g, 5, 7, 18, 26, red);
    fillRect(g, 6, 6, 17, 6, redSh);
  } else if (s === 7) {
    fillRoundedRect(g, 5, 7, 18, 33, redTop, 2);
    fillRect(g, 6, 27, 17, 32, redHi);
    // Rear hatch glass base
    fillRect(g, 6, 7, 17, 8, glassDk);
    // Cowl wipers
    fillRect(g, 6, 27, 17, 27, trim);
  } else if (s === 8) {
    fillRoundedRect(g, 5, 8, 18, 27, redHi, 1);
    // Wrap-around dark glass greenhouse
    fillRect(g, 5, 9, 18, 25, glassDk);
    fillRect(g, 6, 10, 17, 24, glass);
    fillRect(g, 8, 22, 12, 24, glassHi);
    // Rear hatch glass & wiper
    fillRect(g, 7, 8, 16, 9, glass);
    setPx(g, 12, 8, trim);
    // A/B/C pillars
    setPx(g, 5, 17, trim);
    setPx(g, 18, 17, trim);
    setPx(g, 5, 8, redHi);
    setPx(g, 18, 8, redHi);
    drawMirrors(g, 24, redHi);
  } else if (s === 9) {
    fillRoundedRect(g, 5, 9, 18, 25, redHi, 1);
    fillRect(g, 6, 10, 17, 24, glassDk);
    fillRect(g, 7, 11, 16, 23, glass);
    fillRect(g, 9, 20, 13, 22, glassHi);
    setPx(g, 6, 17, trim);
    setPx(g, 17, 17, trim);
    setPx(g, 8, 11, glassHi);
  } else if (s === 10) {
    fillRoundedRect(g, 6, 10, 17, 23, redHi, 1);
    fillRect(g, 7, 11, 16, 22, glassDk);
    fillRect(g, 8, 13, 15, 21, glass);
    fillRect(g, 9, 19, 13, 20, glassHi);
    // Subtle dark hatch spoiler lip
    fillRect(g, 7, 10, 16, 10, redTop);
  } else if (s === 11) {
    fillRoundedRect(g, 6, 10, 17, 22, redTop, 1);
    fillRect(g, 7, 11, 16, 21, redHi);
    // High-mounted rear brake strip
    fillRect(g, 10, 10, 13, 10, tail);
  } else if (s === 12) {
    fillRoundedRect(g, 7, 11, 16, 21, redTop, 1);
    fillRect(g, 8, 12, 15, 20, '#f47262');
    // Subtle sheen band
    fillRect(g, 9, 14, 14, 14, '#fa9889');
  } else if (s === 13) {
    fillRoundedRect(g, 8, 12, 15, 19, redTop, 1);
    // Small black roof antenna base
    fillRect(g, 11, 12, 12, 13, trim);
  }

  return applyOutline(g);
}

function buildBlueSedanSlice(s) {
  const g = createGrid();
  const blueTop = '#7b99bd';
  const blueHi = '#5b7aa3';
  const blue = '#3e5a80';
  const blueSh = '#293e5c';
  const blueDk = '#1b2840';
  const chrome = '#c9d4e0';
  const trim = '#202633';
  const glass = '#4e708f';
  const glassHi = '#84a9c9';
  const glassDk = '#1f2e42';
  const lamp = '#fff1c4';
  const tail = '#eb2f2f';
  const amber = '#e8902a';
  const plate = '#edf0f2';

  if (s === 0) {
    fillRoundedRect(g, 5, 5, 18, 36, '#151924', 1);
    drawWheels(g, s, 7, 12, 28, 33, '#c4cbd6');
  } else if (s === 1) {
    fillRoundedRect(g, 4, 4, 19, 37, blueDk, 1);
    fillRect(g, 5, 5, 18, 36, blueSh);
    drawWheels(g, s, 7, 12, 28, 33, '#cbd2de');
  } else if (s === 2) {
    fillRoundedRect(g, 4, 3, 19, 38, blueSh, 2);
    fillRect(g, 5, 4, 18, 37, blue);
    fillRect(g, 7, 3, 16, 3, trim);
    fillRect(g, 7, 38, 16, 38, trim);
    drawWheels(g, s, 7, 12, 28, 33, '#d4dbe6');
  } else if (s === 3) {
    fillRoundedRect(g, 4, 3, 19, 38, blue, 2);
    fillRect(g, 5, 4, 18, 37, blueHi);
    // Chrome bumper strips
    fillRect(g, 5, 3, 18, 3, chrome);
    fillRect(g, 5, 38, 18, 38, chrome);
    fillRect(g, 9, 3, 14, 3, plate);
    fillRect(g, 9, 38, 14, 38, plate);
    drawWheels(g, s, 7, 12, 28, 33, '#d4dbe6');
  } else if (s === 4) {
    fillRoundedRect(g, 4, 3, 19, 38, blueHi, 2);
    fillRect(g, 5, 4, 18, 37, blue);
    // Classic side chrome molding
    fillRect(g, 4, 13, 4, 27, chrome);
    fillRect(g, 19, 13, 19, 27, chrome);
    // Headlights + slatted chrome grille
    fillRect(g, 5, 37, 7, 38, lamp);
    fillRect(g, 16, 37, 18, 38, lamp);
    setPx(g, 5, 37, amber);
    setPx(g, 18, 37, amber);
    fillRect(g, 8, 38, 15, 38, '#1e2430');
    fillRect(g, 9, 38, 14, 38, chrome);
    // Wide sedan taillights
    fillRect(g, 4, 3, 7, 4, tail);
    fillRect(g, 16, 3, 19, 4, tail);
  } else if (s === 5) {
    fillRoundedRect(g, 4, 3, 19, 37, blueHi, 2);
    fillRect(g, 5, 4, 18, 36, blueTop);
    fillRect(g, 5, 37, 7, 37, lamp);
    fillRect(g, 16, 37, 18, 37, lamp);
    fillRect(g, 4, 3, 6, 3, tail);
    fillRect(g, 17, 3, 19, 3, tail);
    // Four door handles
    setPx(g, 4, 15, chrome);
    setPx(g, 4, 22, chrome);
    setPx(g, 19, 15, chrome);
    setPx(g, 19, 22, chrome);
  } else if (s === 6) {
    // Full 3-box beltline: flat rear trunk + cabin + long hood
    fillRoundedRect(g, 4, 3, 19, 37, blueTop, 2);
    fillRect(g, 5, 4, 18, 10, blueHi); // trunk deck panel
    fillRect(g, 5, 27, 18, 36, blueHi); // hood panel
    fillRect(g, 6, 28, 6, 35, blue);
    fillRect(g, 17, 28, 17, 35, blue);
    // Trunk lip chrome bar
    fillRect(g, 7, 3, 16, 3, chrome);
  } else if (s === 7) {
    // Trunk deck clearly visible behind cabin + hood cowl
    fillRoundedRect(g, 5, 4, 18, 35, blueTop, 2);
    fillRect(g, 6, 5, 17, 11, blueHi);
    fillRect(g, 6, 26, 17, 34, blueHi);
    // Cowl
    fillRect(g, 6, 26, 17, 26, trim);
    // Window frame chrome sill
    fillRect(g, 5, 11, 18, 11, chrome);
  } else if (s === 8) {
    // Classic 3-box cabin begins (leaves trunk protruding at y=4..9!)
    fillRoundedRect(g, 5, 10, 18, 26, blueHi, 1);
    fillRect(g, 5, 11, 18, 25, glassDk);
    fillRect(g, 6, 12, 17, 24, glass);
    // Chrome surround on side windows
    fillRect(g, 5, 12, 5, 24, chrome);
    fillRect(g, 18, 12, 18, 24, chrome);
    // B-pillars
    setPx(g, 5, 18, trim);
    setPx(g, 18, 18, trim);
    // Sky reflections
    fillRect(g, 8, 22, 12, 24, glassHi);
    fillRect(g, 9, 12, 14, 13, glassHi);
    drawMirrors(g, 24, blueHi);
  } else if (s === 9) {
    fillRoundedRect(g, 5, 11, 18, 25, blueHi, 1);
    fillRect(g, 6, 12, 17, 24, glassDk);
    fillRect(g, 7, 13, 16, 23, glass);
    fillRect(g, 8, 20, 13, 22, glassHi);
    setPx(g, 6, 18, trim);
    setPx(g, 17, 18, trim);
  } else if (s === 10) {
    fillRoundedRect(g, 6, 12, 17, 24, blueHi, 1);
    fillRect(g, 7, 13, 16, 23, glassDk);
    fillRect(g, 8, 14, 15, 22, glass);
    fillRect(g, 9, 20, 13, 21, glassHi);
  } else if (s === 11) {
    fillRoundedRect(g, 6, 13, 17, 23, blueTop, 1);
    fillRect(g, 7, 14, 16, 22, blueHi);
  } else if (s === 12) {
    fillRoundedRect(g, 7, 14, 16, 22, blueTop, 1);
    // Tinted glass sunroof accent
    fillRect(g, 9, 17, 14, 20, glassDk);
    fillRect(g, 10, 18, 12, 19, glassHi);
  } else if (s === 13) {
    fillRoundedRect(g, 8, 15, 15, 21, '#98b4d6', 1);
    fillRect(g, 9, 16, 14, 16, blueTop);
    // Small roof antenna
    setPx(g, 11, 15, trim);
  }

  return applyOutline(g);
}

function buildTaxiCuntisSlice(s) {
  const g = createGrid();
  const whiteTop = '#f7f8f5';
  const whiteHi = '#e8ebe8';
  const white = '#d4d9dc';
  const whiteSh = '#aeb6bd';
  const whiteDk = '#7d8894';
  const stripe = '#2a7d5d'; // Classic Galician emerald municipal band
  const stripeHi = '#43a37c';
  const trim = '#262b33';
  const glass = '#547896';
  const glassHi = '#8ab4d4';
  const glassDk = '#223347';
  const lamp = '#fff1c4';
  const tail = '#eb2d2d';
  const amber = '#f0942e';
  const signAmber = '#ffd264';
  const signGreen = '#52f09a';
  const plate = '#eef2f5';

  if (s === 0) {
    fillRoundedRect(g, 5, 5, 18, 36, '#1a1b22', 1);
    drawWheels(g, s, 7, 12, 28, 33, '#c8ced9');
  } else if (s === 1) {
    fillRoundedRect(g, 4, 4, 19, 37, whiteDk, 1);
    fillRect(g, 5, 5, 18, 36, whiteSh);
    drawWheels(g, s, 7, 12, 28, 33, '#d0d7e2');
  } else if (s === 2) {
    fillRoundedRect(g, 4, 3, 19, 38, whiteSh, 2);
    fillRect(g, 5, 4, 18, 37, white);
    fillRect(g, 6, 3, 17, 3, trim);
    fillRect(g, 6, 38, 17, 38, trim);
    drawWheels(g, s, 7, 12, 28, 33, '#d8dee8');
  } else if (s === 3) {
    fillRoundedRect(g, 4, 3, 19, 38, white, 2);
    fillRect(g, 5, 4, 18, 37, whiteHi);
    fillRect(g, 9, 3, 14, 3, plate);
    fillRect(g, 9, 38, 14, 38, plate);
    // Side emerald stripe base
    fillRect(g, 4, 13, 4, 27, stripe);
    fillRect(g, 19, 13, 19, 27, stripe);
    drawWheels(g, s, 7, 12, 28, 33, '#d8dee8');
  } else if (s === 4) {
    fillRoundedRect(g, 4, 3, 19, 38, whiteHi, 2);
    fillRect(g, 5, 4, 18, 37, white);
    // Municipal stripe with tiny checkered taxi badge pixels
    for (let y = 14; y <= 26; y++) {
      const c = y >= 22 && y <= 24 ? (y % 2 === 0 ? '#1b1d24' : '#f7f8f5') : stripe;
      setPx(g, 4, y, c);
      setPx(g, 19, y, c);
    }
    fillRect(g, 5, 37, 7, 38, lamp);
    fillRect(g, 16, 37, 18, 38, lamp);
    setPx(g, 5, 37, amber);
    setPx(g, 18, 37, amber);
    fillRect(g, 8, 38, 15, 38, '#232833');
    fillRect(g, 4, 3, 7, 4, tail);
    fillRect(g, 16, 3, 19, 4, tail);
  } else if (s === 5) {
    fillRoundedRect(g, 4, 3, 19, 37, whiteHi, 2);
    fillRect(g, 5, 4, 18, 36, whiteTop);
    fillRect(g, 4, 13, 4, 27, stripeHi);
    fillRect(g, 19, 13, 19, 27, stripeHi);
    fillRect(g, 5, 37, 7, 37, lamp);
    fillRect(g, 16, 37, 18, 37, lamp);
    fillRect(g, 4, 3, 6, 3, tail);
    fillRect(g, 17, 3, 19, 3, tail);
  } else if (s === 6) {
    fillRoundedRect(g, 4, 3, 19, 37, whiteTop, 2);
    fillRect(g, 5, 4, 18, 10, whiteHi);
    fillRect(g, 5, 27, 18, 36, whiteHi);
    // Subtle hood diagonal municipal stripe accents
    setPx(g, 6, 35, stripe);
    setPx(g, 17, 35, stripe);
    fillRect(g, 8, 3, 15, 3, stripe);
  } else if (s === 7) {
    fillRoundedRect(g, 5, 4, 18, 35, whiteTop, 2);
    fillRect(g, 6, 5, 17, 10, whiteHi);
    fillRect(g, 6, 26, 17, 34, whiteHi);
    fillRect(g, 6, 26, 17, 26, trim);
  } else if (s === 8) {
    fillRoundedRect(g, 5, 9, 18, 26, whiteHi, 1);
    fillRect(g, 5, 10, 18, 25, glassDk);
    fillRect(g, 6, 11, 17, 24, glass);
    fillRect(g, 8, 22, 12, 24, glassHi);
    setPx(g, 5, 18, trim);
    setPx(g, 18, 18, trim);
    drawMirrors(g, 24, whiteHi);
  } else if (s === 9) {
    fillRoundedRect(g, 5, 10, 18, 25, whiteHi, 1);
    fillRect(g, 6, 11, 17, 24, glassDk);
    fillRect(g, 7, 12, 16, 23, glass);
    fillRect(g, 9, 20, 13, 22, glassHi);
    setPx(g, 6, 18, trim);
    setPx(g, 17, 18, trim);
  } else if (s === 10) {
    fillRoundedRect(g, 6, 11, 17, 24, whiteHi, 1);
    fillRect(g, 7, 12, 16, 23, glassDk);
    fillRect(g, 8, 14, 15, 22, glass);
    fillRect(g, 9, 20, 13, 21, glassHi);
  } else if (s === 11) {
    fillRoundedRect(g, 6, 12, 17, 23, whiteTop, 1);
    fillRect(g, 7, 13, 16, 22, whiteHi);
  } else if (s === 12) {
    fillRoundedRect(g, 7, 13, 16, 22, whiteTop, 1);
    // Subtle green stripe across center roof forward edge + mount base
    fillRect(g, 8, 19, 15, 20, trim);
    fillRect(g, 9, 19, 14, 20, '#3a424d');
  } else if (s === 13) {
    // Classic glowing TAXI roof sign box (amber + green free light!)
    fillRect(g, 8, 18, 15, 21, trim);
    fillRect(g, 9, 19, 13, 20, signAmber);
    fillRect(g, 14, 19, 14, 20, signGreen);
    setPx(g, 10, 19, '#fff7d4');
    setPx(g, 12, 20, '#fff7d4');
  }

  return applyOutline(g);
}

const SLICE_BUILDERS = {
  c15_van: buildC15VanSlice,
  red_hatch: buildRedHatchSlice,
  blue_sedan: buildBlueSedanSlice,
  taxi_cuntis: buildTaxiCuntisSlice,
};

// ---------- Texture & Material Cache (refcounted across traffic systems) ----------

let sharedCache = null;

function createSliceTextureFromGrid(grid) {
  let tex;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = SLICE_W;
    canvas.height = SLICE_H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SLICE_W, SLICE_H);
    for (let y = 0; y < SLICE_H; y++) {
      for (let x = 0; x < SLICE_W; x++) {
        const col = grid[y * SLICE_W + x];
        if (col !== null) {
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    tex = new THREE.CanvasTexture(canvas);
  } else {
    // Headless Node fallback with identical pixel data
    const data = new Uint8Array(SLICE_W * SLICE_H * 4);
    for (let y = 0; y < SLICE_H; y++) {
      for (let x = 0; x < SLICE_W; x++) {
        const col = grid[y * SLICE_W + x];
        if (col !== null) {
          const [r, g, b] = hexToRgb(col);
          const idx = (y * SLICE_W + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
    tex = new THREE.DataTexture(data, SLICE_W, SLICE_H, THREE.RGBAFormat);
    tex.flipY = true;
  }

  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createHeadlightGlowTexture() {
  const size = 32;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);

    // Dual warm pixel-stepped headlight beams reaching forward (+Z -> bottom of canvas y=31)
    for (let y = 0; y < size; y++) {
      const t = y / (size - 1); // 0 = near bumper, 1 = far ahead
      const fade = Math.pow(1 - t, 1.45);
      const halfSpread = 0.24 + t * 0.24;
      for (let x = 0; x < size; x++) {
        const nx = (x + 0.5) / size - 0.5;
        const leftBeam = Math.exp(-Math.pow((nx + (0.16 + t * 0.08)) / (halfSpread * 0.65), 2));
        const rightBeam = Math.exp(-Math.pow((nx - (0.16 + t * 0.08)) / (halfSpread * 0.65), 2));
        const val = clamp((leftBeam + rightBeam) * fade, 0, 1);
        // Quantized steps for subtle retro pixel-art warmth
        const q = Math.floor(val * 6) / 6;
        if (q > 0.05) {
          ctx.fillStyle = `rgba(255, 232, 172, ${(q * 0.72).toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const data = new Uint8Array(size * size * 4);
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.flipY = true;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture() {
  const w = 16;
  const h = 24;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const ny = (y + 0.5) / h - 0.5;
      for (let x = 0; x < w; x++) {
        const nx = (x + 0.5) / w - 0.5;
        const d = Math.hypot(nx / 0.44, ny / 0.46);
        if (d < 1.0) {
          const a = d < 0.72 ? 0.55 : 0.28;
          ctx.fillStyle = `rgba(10, 12, 22, ${a})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const data = new Uint8Array(w * h * 4);
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function acquireSharedAssets() {
  if (sharedCache) {
    sharedCache.refs += 1;
    return sharedCache;
  }

  const sliceGeo = new THREE.PlaneGeometry(PLANE_W, PLANE_L);
  sliceGeo.rotateX(-Math.PI / 2);

  const lampQuadGeo = new THREE.PlaneGeometry(0.28, 0.14);
  const tailQuadGeo = new THREE.PlaneGeometry(0.28, 0.12);
  const roofSignGeo = new THREE.PlaneGeometry(0.50, 0.16);

  const glowGeo = new THREE.PlaneGeometry(2.7, 4.4);
  glowGeo.rotateX(-Math.PI / 2);

  const shadowGeo = new THREE.PlaneGeometry(1.9, 3.3);
  shadowGeo.rotateX(-Math.PI / 2);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff1c4,
    emissive: 0xfff1c4,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.0,
    toneMapped: false,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b2b,
    emissive: 0xff2b2b,
    emissiveIntensity: 2.3,
    roughness: 0.2,
    metalness: 0.0,
    toneMapped: false,
  });

  const taillightBrakeMat = new THREE.MeshStandardMaterial({
    color: 0xff2b2b,
    emissive: 0xff2b2b,
    emissiveIntensity: 3.8,
    roughness: 0.2,
    metalness: 0.0,
    toneMapped: false,
  });

  const taxiSignMat = new THREE.MeshStandardMaterial({
    color: 0xffd264,
    emissive: 0xffd264,
    emissiveIntensity: 2.1,
    roughness: 0.25,
    metalness: 0.0,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

  const glowTex = createHeadlightGlowTexture();
  const glowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const variantTextures = {};
  const variantMaterials = {};

  for (const variant of CAR_VARIANTS) {
    const builder = SLICE_BUILDERS[variant];
    const texArr = [];
    const matArr = [];
    for (let s = 0; s < SLICE_COUNT; s++) {
      const grid = builder(s);
      const tex = createSliceTextureFromGrid(grid);
      const t = SLICE_COUNT > 1 ? s / (SLICE_COUNT - 1) : 1;
      // Subtle vertical Ambient Occlusion: 0.80 at bottom tires/chassis rising smoothly to 1.05 on roof
      const ao = 0.80 + t * 0.25;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(ao, ao, ao),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.55,
        metalness: 0.15,
      });
      texArr.push(tex);
      matArr.push(mat);
    }
    variantTextures[variant] = texArr;
    variantMaterials[variant] = matArr;
  }

  sharedCache = {
    refs: 1,
    sliceGeo,
    lampQuadGeo,
    tailQuadGeo,
    roofSignGeo,
    glowGeo,
    shadowGeo,
    headlightMat,
    taillightMat,
    taillightBrakeMat,
    taxiSignMat,
    glowTex,
    glowMat,
    shadowTex,
    shadowMat,
    variantTextures,
    variantMaterials,
  };
  return sharedCache;
}

function releaseSharedAssets() {
  if (!sharedCache) return;
  sharedCache.refs -= 1;
  if (sharedCache.refs > 0) return;

  sharedCache.sliceGeo.dispose();
  sharedCache.lampQuadGeo.dispose();
  sharedCache.tailQuadGeo.dispose();
  sharedCache.roofSignGeo.dispose();
  sharedCache.glowGeo.dispose();
  sharedCache.shadowGeo.dispose();
  sharedCache.headlightMat.dispose();
  sharedCache.taillightMat.dispose();
  sharedCache.taillightBrakeMat.dispose();
  sharedCache.taxiSignMat.dispose();
  sharedCache.glowTex.dispose();
  sharedCache.glowMat.dispose();
  sharedCache.shadowTex.dispose();
  sharedCache.shadowMat.dispose();

  for (const variant of CAR_VARIANTS) {
    for (const tex of sharedCache.variantTextures[variant]) tex.dispose();
    for (const mat of sharedCache.variantMaterials[variant]) mat.dispose();
  }
  sharedCache = null;
}

// ---------- Road Clipping & Polyline Sampling ----------

function clipPolylineToCircle(pts, radius) {
  const runs = [];
  let cur = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const inside = Math.hypot(p[0], p[1]) <= radius;

    if (i > 0) {
      const a = pts[i - 1];
      const b = p;
      const aIn = Math.hypot(a[0], a[1]) <= radius;

      if (aIn !== inside) {
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const A = dx * dx + dz * dz;
        if (A > 1e-8) {
          const B = 2 * (a[0] * dx + a[1] * dz);
          const C = a[0] * a[0] + a[1] * a[1] - radius * radius;
          const disc = Math.max(0, B * B - 4 * A * C);
          const sq = Math.sqrt(disc);
          const t1 = (-B - sq) / (2 * A);
          const t2 = (-B + sq) / (2 * A);
          const t = aIn ? t2 : t1;
          if (t >= 0 && t <= 1) {
            const hit = [a[0] + dx * t, a[1] + dz * t];
            if (aIn) {
              cur.push(hit);
              if (cur.length >= 2) runs.push(cur);
              cur = [];
            } else {
              cur = [hit];
            }
          }
        }
      }
    }

    if (inside) {
      if (
        cur.length === 0 ||
        Math.hypot(p[0] - cur[cur.length - 1][0], p[1] - cur[cur.length - 1][1]) > 0.05
      ) {
        cur.push([p[0], p[1]]);
      }
    }
  }

  if (cur.length >= 2) runs.push(cur);
  return runs;
}

function buildRoadTrack(pts, road) {
  const cumLen = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cumLen.push(total);
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  const isLoop = pts.length >= 4 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 3.0;
  const meta = ROAD_META[road.type] || ROAD_META.residential;
  const yOff = road.bridge === 'yes' ? 0.28 : meta.yOff;
  const laneOffset = Math.min(RIGHT_LANE_OFFSET, meta.width * 0.42);

  return {
    name: road.name || road.type,
    type: road.type,
    pts,
    cumLen,
    totalLen: total,
    isLoop,
    yOff,
    laneOffset,
    meta,
  };
}

function extractDriveableRoads(osmData) {
  const roads = osmData?.roads || [];
  const tracks = [];

  for (const road of roads) {
    if (!ALLOWED_ROAD_TYPES.has(road.type)) continue;
    if (!Array.isArray(road.pts) || road.pts.length < 2) continue;
    for (const run of clipPolylineToCircle(road.pts, TRAFFIC_RADIUS)) {
      const track = buildRoadTrack(run, road);
      if (track.totalLen >= MIN_ROAD_LENGTH) {
        tracks.push(track);
      }
    }
  }

  // Prioritize main arterial streets and longer stretches
  tracks.sort((a, b) => {
    const scoreA = a.totalLen * (0.75 + a.meta.weight * 0.25);
    const scoreB = b.totalLen * (0.75 + b.meta.weight * 0.25);
    return scoreB - scoreA;
  });

  return tracks;
}

function samplePolylinePoint(track, s) {
  const { pts, cumLen, totalLen, isLoop } = track;
  let dist = s;
  if (isLoop) {
    dist = ((s % totalLen) + totalLen) % totalLen;
  } else {
    dist = clamp(s, 0, totalLen);
  }

  let lo = 0;
  let hi = cumLen.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] <= dist) lo = mid;
    else hi = mid;
  }

  const segLen = Math.max(1e-6, cumLen[hi] - cumLen[lo]);
  const t = clamp((dist - cumLen[lo]) / segLen, 0, 1);
  const a = pts[lo];
  const b = pts[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function sampleTrackPose(track, s, travelDir) {
  const pos = samplePolylinePoint(track, s);
  const probe = 1.9;
  const pBack = samplePolylinePoint(track, s - probe * travelDir);
  const pAhead = samplePolylinePoint(track, s + probe * travelDir);
  let dx = pAhead[0] - pBack[0];
  let dz = pAhead[1] - pBack[1];
  const len = Math.hypot(dx, dz);
  if (len > 1e-5) {
    dx /= len;
    dz /= len;
  } else {
    const p0 = track.pts[0];
    const p1 = track.pts[1];
    const sl = Math.max(1e-5, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
    dx = ((p1[0] - p0[0]) / sl) * travelDir;
    dz = ((p1[1] - p0[1]) / sl) * travelDir;
  }
  return { x: pos[0], z: pos[1], dirX: dx, dirZ: dz };
}

function allocateSpawnSlots(tracks, count, rng) {
  if (tracks.length === 0) return [];
  const slots = [];
  const assignedPerTrack = new Array(tracks.length).fill(0);

  // Allow long arterial roads to carry up to 2–3 staggered cars, shorter ones 1 car first
  const maxPerTrack = tracks.map((t) =>
    t.totalLen >= 240 ? 3 : t.totalLen >= 100 ? 2 : 1
  );

  let pass = 0;
  while (slots.length < count && pass < 10) {
    let addedInPass = false;
    for (let i = 0; i < tracks.length && slots.length < count; i++) {
      const cap = pass === 0 ? 1 : maxPerTrack[i];
      if (assignedPerTrack[i] < cap) {
        assignedPerTrack[i] += 1;
        slots.push({ trackIndex: i, track: tracks[i], slotInTrack: assignedPerTrack[i] - 1 });
        addedInPass = true;
      }
    }
    if (!addedInPass) {
      // Fallback if fewer than target tracks exist even with capacity caps
      const idx = slots.length % tracks.length;
      assignedPerTrack[idx] += 1;
      slots.push({ trackIndex: idx, track: tracks[idx], slotInTrack: assignedPerTrack[idx] - 1 });
    }
    pass += 1;
  }

  // Spread cars evenly within each assigned track and alternate travel direction
  for (const slot of slots) {
    const n = assignedPerTrack[slot.trackIndex];
    const margin = Math.min(4.0, slot.track.totalLen * 0.1);
    const usable = Math.max(1, slot.track.totalLen - margin * 2);
    const frac = (slot.slotInTrack + 0.5) / n;
    const jitter = (rng() - 0.5) * Math.min(0.14, 0.4 / n) * usable;
    slot.startDist = clamp(margin + frac * usable + jitter, margin, slot.track.totalLen - margin);
    slot.direction = slot.slotInTrack % 2 === 0 ? (rng() < 0.5 ? 1 : -1) : -1;
    if (n >= 2) {
      slot.direction = slot.slotInTrack % 2 === 0 ? 1 : -1;
    }
  }

  return slots;
}

// ---------- Car Assembly ----------

function buildCarGroup(variant, assets, index) {
  const cfg = VARIANT_CONFIG[variant];
  const carGroup = new THREE.Group();
  carGroup.name = `SpriteCar_${variant}_${index}`;
  carGroup.rotation.order = 'YXZ';

  // Soft contact shadow directly underneath car body
  const shadow = new THREE.Mesh(assets.shadowGeo, assets.shadowMat);
  shadow.position.set(0, 0.025, 0);
  shadow.renderOrder = 1;
  carGroup.add(shadow);

  // 14 stacked horizontal pixel-art slices + tri-step sub-slices (0, 0.33, 0.66) using shared mats/geo
  const sliceMats = assets.variantMaterials[variant];
  const slices = [];
  const subSteps = [0, 0.33, 0.66];
  for (let s = 0; s < SLICE_COUNT; s++) {
    for (const sub of subSteps) {
      if (sub > 0 && s === SLICE_COUNT - 1) continue;
      const mesh = new THREE.Mesh(assets.sliceGeo, sliceMats[s]);
      mesh.position.y = SLICE_Y_MIN + (s + sub) * SLICE_STEP;
      mesh.castShadow = false;
      mesh.receiveShadow = sub === 0;
      slices.push(mesh);
      carGroup.add(mesh);
    }
  }

  // Glowing emissive front headlight quads (0xfff1c4, toneMapped: false)
  const hlLeft = new THREE.Mesh(assets.lampQuadGeo, assets.headlightMat);
  hlLeft.position.set(cfg.headlightX, cfg.headlightY, cfg.frontZ + 0.025);
  carGroup.add(hlLeft);

  const hlRight = new THREE.Mesh(assets.lampQuadGeo, assets.headlightMat);
  hlRight.position.set(-cfg.headlightX, cfg.headlightY, cfg.frontZ + 0.025);
  carGroup.add(hlRight);

  // Glowing emissive rear taillight quads (0xff2b2b, toneMapped: false)
  const tlLeft = new THREE.Mesh(assets.tailQuadGeo, assets.taillightMat);
  tlLeft.position.set(cfg.taillightX, cfg.taillightY, cfg.rearZ - 0.025);
  tlLeft.rotation.y = Math.PI;
  carGroup.add(tlLeft);

  const tlRight = new THREE.Mesh(assets.tailQuadGeo, assets.taillightMat);
  tlRight.position.set(-cfg.taillightX, cfg.taillightY, cfg.rearZ - 0.025);
  tlRight.rotation.y = Math.PI;
  carGroup.add(tlRight);

  // Subtle warm ground headlight beam glow plane ahead of the car
  const glow = new THREE.Mesh(assets.glowGeo, assets.glowMat);
  glow.position.set(0, 0.045, cfg.frontZ + 2.15);
  glow.renderOrder = 2;
  carGroup.add(glow);

  // Optional glowing roof sign box for Cuntis local taxi
  if (cfg.hasRoofSign) {
    const sign = new THREE.Mesh(assets.roofSignGeo, assets.taxiSignMat);
    sign.position.set(0, SLICE_Y_MAX + 0.05, pxToZ(19.5));
    carGroup.add(sign);
  }

  return { carGroup, slices, taillights: [tlLeft, tlRight], glow };
}

// ---------- Public Factory ----------

/**
 * Creates 20 pseudo-3D sprite-stacked cars driving smoothly along real Cuntis OSM streets.
 *
 * @param {THREE.Scene} scene
 * @param {Object} osmData - Parsed contents of public/data/cuntis_osm.json
 * @param {(x: number, z: number) => number} getGroundY
 * @returns {{
 *   group: THREE.Group,
 *   cars: Array<Object>,
 *   update: (dt: number, elapsed?: number, playerPos?: {x:number,y?:number,z:number}|null) => void,
 *   setVisible: (visible: boolean) => void,
 *   dispose: () => void,
 * }}
 */
export function createSpriteStackedTraffic(scene, osmData, getGroundY) {
  const sampleGroundY = typeof getGroundY === 'function' ? getGroundY : () => 0;
  const assets = acquireSharedAssets();
  const group = new THREE.Group();
  group.name = 'SpriteStackedTraffic';
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const rng = mulberry32(0xc0715202);
  const tracks = extractDriveableRoads(osmData);
  const slots = allocateSpawnSlots(tracks, TARGET_CAR_COUNT, rng);

  // Balanced authentic Galician fleet: 6 C15 vans, 5 red hatches, 5 blue sedans, 4 taxis
  const fleetOrder = [
    'c15_van',
    'red_hatch',
    'taxi_cuntis',
    'blue_sedan',
    'c15_van',
    'red_hatch',
    'blue_sedan',
    'taxi_cuntis',
    'c15_van',
    'red_hatch',
    'blue_sedan',
    'c15_van',
    'red_hatch',
    'taxi_cuntis',
    'blue_sedan',
    'c15_van',
    'red_hatch',
    'taxi_cuntis',
    'blue_sedan',
    'c15_van',
  ];

  const cars = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const variant = fleetOrder[i % fleetOrder.length];
    const cfg = VARIANT_CONFIG[variant];
    const track = slot.track;

    const { carGroup, slices, taillights, glow } = buildCarGroup(variant, assets, i);
    group.add(carGroup);

    const baseSpeed =
      track.meta.minSpeed + rng() * (track.meta.maxSpeed - track.meta.minSpeed);
    const cruiseSpeed = baseSpeed * cfg.speedMul;

    const initPoseCanon = sampleTrackPose(track, slot.startDist, 1);
    const initDirX = initPoseCanon.dirX * slot.direction;
    const initDirZ = initPoseCanon.dirZ * slot.direction;
    const initSignedLane = slot.direction * track.laneOffset;
    const canonRightX = -initPoseCanon.dirZ;
    const canonRightZ = initPoseCanon.dirX;
    const wx = initPoseCanon.x + canonRightX * initSignedLane;
    const wz = initPoseCanon.z + canonRightZ * initSignedLane;
    const wy = sampleGroundY(wx, wz);

    const yAhead = sampleGroundY(wx + initDirX * 1.6, wz + initDirZ * 1.6);
    const yBehind = sampleGroundY(wx - initDirX * 1.6, wz - initDirZ * 1.6);
    const initPitch = -Math.atan(clamp((yAhead - yBehind) / 3.2, -0.35, 0.35));
    const initYaw = Math.atan2(initDirX, initDirZ);

    carGroup.position.set(wx, wy + track.yOff, wz);
    carGroup.rotation.set(initPitch, initYaw, 0, 'YXZ');

    cars.push({
      id: i,
      variant,
      label: cfg.label,
      roadName: track.name,
      roadType: track.type,
      track,
      group: carGroup,
      slices,
      taillights,
      glow,
      distance: slot.startDist,
      direction: slot.direction,
      cruiseSpeed,
      speed: cruiseSpeed,
      laneOffset: track.laneOffset,
      signedLane: initSignedLane,
      yaw: initYaw,
      pitch: initPitch,
      isBraking: false,
      stoppedForPlayer: false,
      bobPhase: rng() * Math.PI * 2,
      worldPos: new THREE.Vector3(wx, wy + track.yOff, wz),
      fwd: new THREE.Vector2(initDirX, initDirZ),
    });
  }

  let disposed = false;

  function update(dt, elapsed = 0, playerPos = null, camera = null) {
    if (disposed || !group.visible) return;
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const camPos = camera?.position || null;
    if (safeDt <= 0) return;

    const hasPlayer =
      playerPos !== null &&
      playerPos !== undefined &&
      Number.isFinite(playerPos.x) &&
      Number.isFinite(playerPos.z);

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const track = car.track;

      // 1. Check if player is within 6.5m in front of the car
      let blockedByPlayer = false;
      if (hasPlayer) {
        const dx = playerPos.x - car.worldPos.x;
        const dz = playerPos.z - car.worldPos.z;
        const dy = Number.isFinite(playerPos.y) ? Math.abs(playerPos.y - car.worldPos.y) : 0;
        if (dy < 4.5) {
          const fwdDist = dx * car.fwd.x + dz * car.fwd.y;
          const latDist = Math.abs(-dx * car.fwd.y + dz * car.fwd.x);
          if (fwdDist > -0.9 && fwdDist < BRAKE_DISTANCE && latDist < 2.35) {
            blockedByPlayer = true;
          }
        }
      }

      // 2. Check for another car stopped/slow directly ahead in same lane
      let blockedByCar = false;
      if (!blockedByPlayer) {
        for (let j = 0; j < cars.length; j++) {
          if (i === j) continue;
          const other = cars[j];
          const dx = other.worldPos.x - car.worldPos.x;
          const dz = other.worldPos.z - car.worldPos.z;
          const fwdDist = dx * car.fwd.x + dz * car.fwd.y;
          const latDist = Math.abs(-dx * car.fwd.y + dz * car.fwd.x);
          const sameHeading = car.fwd.x * other.fwd.x + car.fwd.y * other.fwd.y > 0.45;
          if (sameHeading && fwdDist > 0.5 && fwdDist < CAR_FOLLOW_DISTANCE && latDist < 1.75) {
            blockedByCar = true;
            break;
          }
        }
      }

      // 3. Smooth braking / acceleration response
      const endMargin = Math.min(2.6, track.totalLen * 0.08);
      const nearEnd =
        !track.isLoop &&
        ((car.direction > 0 && car.distance >= track.totalLen - endMargin - 4.0) ||
          (car.direction < 0 && car.distance <= endMargin + 4.0));

      let targetSpeed = car.cruiseSpeed;
      if (blockedByPlayer || blockedByCar) {
        targetSpeed = 0;
      } else if (nearEnd) {
        targetSpeed = car.cruiseSpeed * 0.42;
      }

      const accel = targetSpeed < car.speed ? 10.5 : 3.2;
      if (car.speed < targetSpeed) {
        car.speed = Math.min(targetSpeed, car.speed + accel * safeDt);
      } else {
        car.speed = Math.max(targetSpeed, car.speed - accel * safeDt);
      }

      car.stoppedForPlayer = blockedByPlayer;
      const nowBraking = blockedByPlayer || blockedByCar || (nearEnd && car.speed > targetSpeed + 0.2);
      if (nowBraking !== car.isBraking) {
        car.isBraking = nowBraking;
        const tMat = nowBraking ? assets.taillightBrakeMat : assets.taillightMat;
        car.taillights[0].material = tMat;
        car.taillights[1].material = tMat;
      }

      // 4. Advance along real road polyline
      car.distance += car.direction * car.speed * safeDt;
      if (track.isLoop) {
        car.distance = ((car.distance % track.totalLen) + track.totalLen) % track.totalLen;
      } else if (car.distance >= track.totalLen - endMargin) {
        car.distance = track.totalLen - endMargin;
        car.direction = -1;
      } else if (car.distance <= endMargin) {
        car.distance = endMargin;
        car.direction = 1;
      }

      // 5. Sample smoothed road tangent, smoothly steered right-hand lane offset, and terrain elevation
      const poseCanon = sampleTrackPose(track, car.distance, 1);
      const dirX = poseCanon.dirX * car.direction;
      const dirZ = poseCanon.dirZ * car.direction;
      const targetSignedLane = car.direction * track.laneOffset;
      car.signedLane += (targetSignedLane - car.signedLane) * (1 - Math.exp(-4.5 * safeDt));

      const canonRightX = -poseCanon.dirZ;
      const canonRightZ = poseCanon.dirX;
      const wx = poseCanon.x + canonRightX * car.signedLane;
      const wz = poseCanon.z + canonRightZ * car.signedLane;
      const wy = sampleGroundY(wx, wz);

      // Smoothly align yaw to road direction and pitch to terrain slope
      const targetYaw = Math.atan2(dirX, dirZ);
      const yawStep = 1 - Math.exp(-5.2 * safeDt);
      car.yaw += shortestAngleDiff(car.yaw, targetYaw) * yawStep;

      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      car.fwd.set(fx, fz);

      const yAhead = sampleGroundY(wx + fx * 1.6, wz + fz * 1.6);
      const yBehind = sampleGroundY(wx - fx * 1.6, wz - fz * 1.6);
      const slope = clamp((yAhead - yBehind) / 3.2, -0.35, 0.35);
      const brakeDive = car.isBraking && car.speed > 0.35 ? 0.032 : 0;
      const targetPitch = -Math.atan(slope) + brakeDive;
      car.pitch += (targetPitch - car.pitch) * (1 - Math.exp(-6.5 * safeDt));

      // Subtle engine/road suspension micro-bob
      const speedNorm = clamp(car.speed / Math.max(0.5, car.cruiseSpeed), 0, 1);
      const bobAmp = car.variant === 'c15_van' ? 0.011 : 0.007;
      const bobFreq = car.variant === 'c15_van' ? 16 : 12;
      const bobY = Math.sin(elapsed * bobFreq + car.bobPhase) * bobAmp * (0.25 + speedNorm * 0.75);

      car.worldPos.set(wx, wy + track.yOff, wz);
      car.group.position.set(wx, wy + track.yOff + bobY, wz);
      car.group.rotation.set(car.pitch, car.yaw, 0, 'YXZ');

      // Keep chunky, solid 3D car volume (0.96..1.06) across all camera angles & distances
      if (camPos) {
        const dx = camPos.x - wx;
        const dy = Math.max(0.5, camPos.y - (wy + track.yOff));
        const dz = camPos.z - wz;
        const dist = Math.hypot(dx, dy, dz);
        const pitchSin = clamp(dy / Math.max(1, dist), 0.15, 1.0);
        const distFactor = clamp((dist - 10) / 30, 0, 1);
        const blend = clamp(Math.max((pitchSin - 0.28) / 0.45, distFactor * 0.75), 0, 1);
        car.group.scale.y = 0.96 + 0.10 * blend;
      } else {
        car.group.scale.y = 1.0;
      }
    }
  }

  function isBlockedByCar(x, z, radius = 0.55) {
    if (disposed || !group.visible) return false;
    const halfW = 0.95;
    const halfL = 1.75;
    const rSq = radius * radius;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const dx = x - car.worldPos.x;
      const dz = z - car.worldPos.z;
      const localFwd = dx * car.fwd.x + dz * car.fwd.y;
      const localLat = -dx * car.fwd.y + dz * car.fwd.x;
      const clampedFwd = clamp(localFwd, -halfL, halfL);
      const clampedLat = clamp(localLat, -halfW, halfW);
      const df = localFwd - clampedFwd;
      const dl = localLat - clampedLat;
      if (df * df + dl * dl < rSq) return true;
    }
    return false;
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group.parent) {
      group.parent.remove(group);
    }
    group.clear();
    cars.length = 0;
    releaseSharedAssets();
  }

  return { group, cars, update, isBlockedByCar, setVisible, dispose };
}

/**
 * Utility exported for tooling/debugging: generates the raw 24x42 pixel grid
 * of one slice (0..13) for any variant without requiring WebGL/DOM.
 */
export function getCarSlicePixelGrid(variant, sliceIndex) {
  const builder = SLICE_BUILDERS[variant];
  if (!builder) throw new Error(`Unknown car variant: ${variant}`);
  return builder(clamp(Math.floor(sliceIndex), 0, SLICE_COUNT - 1));
}
