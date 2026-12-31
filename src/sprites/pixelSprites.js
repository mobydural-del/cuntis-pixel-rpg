import * as THREE from 'three';

/**
 * Pure Canvas 2D pixel-art sprite generator for O Segredo das Termas (Cuntis HD-2D RPG).
 * Strict integer pixel grid, zero anti-aliasing (alpha strictly 0 or 255),
 * hue-shifted Galician atmospheric palette, NearestFilter + SRGBColorSpace.
 */

const OUTLINE_DARK = '#161420';
const OUTLINE_WARM = '#21161b';
const OUTLINE_SPECTRAL = '#101829';

const DIR_MAP = {
  down: 0,
  south: 0,
  front: 0,
  left: 1,
  west: 1,
  right: 2,
  east: 2,
  up: 3,
  north: 3,
  back: 3,
};

// Shared harmonized Galician atmospheric color tokens (hue-shifted shadows & highlights)
const PAL = {
  skinHi: '#f5d2b3',
  skin: '#e0af8c',
  skinSh: '#b87d63',
  skinDk: '#8a5446',
  blush: '#d98a7c',
  eyeDark: '#1b1624',
  eyeWhite: '#f0ece1',

  // Brais — ochre raincoat investigator
  ochreHi: '#f2ca52',
  ochre: '#d49a2a',
  ochreSh: '#9c651c',
  ochreDk: '#693d16',
  hairBraisHi: '#6b4731',
  hairBrais: '#4a2e22',
  hairBraisSh: '#2e1b18',
  scarfHi: '#4a6b82',
  scarf: '#30485e',
  scarfSh: '#1d2d40',
  boot: '#2a2229',
  bootSh: '#18141c',
  bootHi: '#4c3e45',
  brassHi: '#fff0a6',
  brass: '#d9a441',
  brassSh: '#8f5e24',
  lanternCore: '#fff7cc',
  lanternGlow: '#ffb845',
  lanternRim: '#e06c24',
  satchel: '#6e4328',
  satchelSh: '#47281b',

  // Carmela — elderly neighbor
  silverHi: '#e3e4ea',
  silver: '#b8bcc9',
  silverSh: '#808496',
  shawlHi: '#4d465c',
  shawl: '#332d40',
  shawlSh: '#201c2b',
  kerchiefHi: '#8a4f66',
  kerchief: '#63354a',
  kerchiefSh: '#422234',
  creamTrim: '#dfd0b8',
  skirtCarmelaHi: '#3d595c',
  skirtCarmela: '#2a3f42',
  skirtCarmelaSh: '#1b282e',
  woodCane: '#734b2e',
  woodCaneSh: '#4a2c1c',

  // Xose — municipal secretary
  saltHi: '#d4d6de',
  salt: '#8b8e9e',
  saltSh: '#545669',
  shirtHi: '#f2efe6',
  shirt: '#d1cbbf',
  vestHi: '#40665c',
  vest: '#2b4a43',
  vestSh: '#1c3330',
  cravat: '#8c2f3b',
  trousersXose: '#2c2f3b',
  trousersXoseSh: '#1b1d26',
  glasses: '#a8dcf0',
  ledger: '#6b3328',
  ledgerSh: '#421d18',
  paper: '#ede3c7',

  // Padre Anton — parish priest
  antonHairHi: '#9b9da8',
  antonHair: '#686b7a',
  cassockHi: '#313347',
  cassock: '#1f2130',
  cassockSh: '#131521',
  goldHi: '#ffea80',
  gold: '#d6a431',
  goldSh: '#8f641e',
  collarWhite: '#f5f3ec',
  bookLeather: '#4a2a24',

  // Sabela — tavern keeper
  sabelaHairHi: '#874c33',
  sabelaHair: '#5c3124',
  sabelaHairSh: '#3a1d19',
  burgundyHi: '#ab3f50',
  burgundy: '#7d2638',
  burgundySh: '#521827',
  headscarfSabelaHi: '#e8c499',
  headscarfSabela: '#c99363',
  headscarfSabelaSh: '#945f3d',
  bodice: '#452b3b',
  bodiceSh: '#2b1a26',
  linenHi: '#f2e8d5',
  linen: '#cfbea3',
  mugWood: '#966136',
  mugWoodSh: '#5e391f',
  foam: '#fff6de',

  // Alba — thermal spa doctor
  albaHairHi: '#9c4c33',
  albaHair: '#6e3123',
  albaHairSh: '#421d17',
  tealHi: '#42ada8',
  teal: '#267d7d',
  tealSh: '#175257',
  tealDk: '#0f343d',
  tunicAlbaHi: '#e6e0d2',
  tunicAlba: '#bfb5a2',
  notebook: '#5c3b28',
  notePage: '#f7efd8',

  // Enemies
  redCapHi: '#eb5246',
  redCap: '#bf2c2c',
  redCapSh: '#801b25',
  mossHi: '#6b9453',
  moss: '#436939',
  mossSh: '#284228',
  impSkinHi: '#9cbf95',
  impSkin: '#6c8f6e',
  impSkinSh: '#425e49',
  rainDrop: '#9ce0ff',
  eyeYellow: '#ffe94d',
  eyeYellowCore: '#fffad1',

  mistHi: '#d4e2f0',
  mist: '#8ea8c4',
  mistSh: '#546b87',
  witchHi: '#5e4280',
  witch: '#3c2957',
  witchSh: '#24173b',
  emeraldHi: '#7dffb3',
  emerald: '#2ecc7a',
  emeraldSh: '#19784f',
  violetOrb: '#c47dff',
  violetOrbCore: '#f0d9ff',
  staffWood: '#5c4132',
  staffWoodSh: '#33221d',

  mouraGoldHi: '#ffe88a',
  mouraGold: '#d9aa3f',
  mouraGoldSh: '#94671f',
  aquaHi: '#a3fff5',
  aqua: '#38d9cf',
  aquaSh: '#1d8f94',
  aquaDk: '#134d5e',
  mouraSkinHi: '#e6faf7',
  mouraSkin: '#b8e0e0',
  mouraSkinSh: '#7db0b8',

  shroudHi: '#6b7d9e',
  shroud: '#414f6e',
  shroudSh: '#252f47',
  shroudDk: '#141a2b',
  boneHi: '#f0ead8',
  bone: '#c4baa3',
  boneSh: '#7d7365',
  spiritCyan: '#9cf7ff',
  spiritCyanCore: '#e8feff',
  candleFlame: '#ffe478',
  candleFlameCore: '#fffbe0',
  candleFlameRim: '#ff9033',

  // Paco o Barbeiro — white barber smock, dark trousers, mustache, steel scissors
  smockHi: '#f7f8fc',
  smock: '#dfe4ed',
  smockSh: '#adb6c7',
  smockDk: '#7d889c',
  trousersPacoHi: '#3f4557',
  trousersPaco: '#282c38',
  trousersPacoSh: '#181a24',
  pacoHairHi: '#595054',
  pacoHair: '#383033',
  pacoHairSh: '#211c1f',
  stripeRed: '#c93838',
  stripeBlue: '#2c5ca6',
  steelHi: '#edf5fc',
  steel: '#9fb0c4',
  steelSh: '#576578',

  // Tendero Manolo (Mercamas) — green grocer apron, plaid shirt, flat cap
  apronGreenHi: '#59a86b',
  apronGreen: '#317d47',
  apronGreenSh: '#1e5231',
  apronGreenDk: '#133622',
  plaidRed: '#b84239',
  plaidRedSh: '#7d2827',
  plaidCream: '#e8d8bd',
  capTweedHi: '#7d6852',
  capTweed: '#594838',
  capTweedSh: '#382c22',
  orangeProduce: '#eb862f',

  // Pepe (Mesón O Valenciano) — white tavern/chef apron, dark vest, red neck scarf
  valVestHi: '#3d3c4a',
  valVest: '#262530',
  valVestSh: '#181721',
  neckRedHi: '#e04f46',
  neckRed: '#ad2828',
  neckRedSh: '#73181e',
  pepeHairHi: '#735a4b',
  pepeHair: '#4d3a30',
  pepeHairSh: '#2e221d',

  // Tendera Rosa (Calzados Reboredo) — warm burgundy cardigan, light scarf, neat hair
  cardiganHi: '#ba4a5b',
  cardigan: '#8a2b3d',
  cardiganSh: '#5c1a29',
  cardiganDk: '#3d101d',
  rosaScarfHi: '#f7f1e3',
  rosaScarf: '#dfd2bc',
  rosaScarfSh: '#b8a58c',
  rosaHairHi: '#7a4d36',
  rosaHair: '#543222',
  rosaHairSh: '#361e16',

  // Maruxa (veciña) — navy raincoat, warm scarf, woven wicker basket
  navyHi: '#4a6899',
  navy: '#2c436b',
  navySh: '#1b2b4a',
  navyDk: '#121d33',
  maruxaScarfHi: '#d4a359',
  maruxaScarf: '#ab7635',
  maruxaScarfSh: '#784e21',
  wickerHi: '#d9a760',
  wicker: '#ad7a3e',
  wickerSh: '#754d24',
  maruxaHairHi: '#adb0bd',
  maruxaHair: '#7d8191',
  maruxaHairSh: '#505363',

  // Charo da Meiga da Burga (loteira) — official Loterías royal-blue blazer, white blouse, gold star brooch, golden décimo
  loteriaBlueHi: '#296ec4',
  loteriaBlue: '#174a8a',
  loteriaBlueSh: '#0f3263',
  loteriaBlueDk: '#091f40',
  blouseHi: '#ffffff',
  blouse: '#eef2f9',
  blouseSh: '#cad4e6',
  carmeHairHi: '#8c5338',
  carmeHair: '#5c3425',
  carmeHairSh: '#381e18',
  ticketGoldHi: '#fff3ad',
  ticketGold: '#f2c144',
  ticketGoldSh: '#ba8320',
  ticketRed: '#cf3838',
  smileLip: '#b05d56',

  // Chari — media melena moreno, soft terracotta cardigan/rain jacket, cream scarf, dark trousers
  chariHairHi: '#5e4238',
  chariHair: '#47312a',
  chariHairSh: '#2e1f1b',
  chariCoatHi: '#d47c63',
  chariCoat: '#b35c47',
  chariCoatSh: '#853c33',
  chariCoatDk: '#592626',
  chariScarfHi: '#faf4e6',
  chariScarf: '#e8dcc5',
  chariScarfSh: '#bfae93',
  chariTeeHi: '#6b7d8f',
  chariTee: '#4e5d6c',
  chariTrousersHi: '#424256',
  chariTrousers: '#2a2a38',
  chariTrousersSh: '#1a1a26',
  chariShoe: '#3a2621',

  // Suso — calvo con un pouco de pelo branco, warm olive-brown tweed jacket, light shirt, dark trousers
  skinShine: '#fce5cf',
  susoHairHi: '#f0f4f8',
  susoHair: '#dce2e8',
  susoHairSh: '#b4bec8',
  susoHairDk: '#8a95a3',
  tweedHi: '#9e8f65',
  tweed: '#786b49',
  tweedSh: '#544a32',
  tweedDk: '#383121',
  tweedFleck: '#8c7250',
  susoShirtHi: '#f5f2ea',
  susoShirt: '#dfd9cc',
  susoShirtSh: '#bfb7a6',
  susoTrousersHi: '#454b54',
  susoTrousers: '#2d3138',
  susoTrousersSh: '#1c1f26',
  susoShoe: '#36261d',
};

const sheetCache = new Map();
const portraitCache = new Map();
const enemySheetCache = new Map();
const enemyBattleUrlCache = new Map();
let shadowDiscTexCache = null;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

class PixelGrid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.color = new Array(w * h).fill(null);
    this.emissive = new Array(w * h).fill(null);
  }

  idx(x, y) {
    return y * this.w + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  px(x, y, hex, emissiveHex = null) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (!this.inBounds(ix, iy)) return;
    const i = this.idx(ix, iy);
    this.color[i] = hex;
    if (emissiveHex !== null) this.emissive[i] = emissiveHex;
  }

  glow(x, y, hex) {
    this.px(x, y, hex, hex);
  }

  clear(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (!this.inBounds(ix, iy)) return;
    const i = this.idx(ix, iy);
    this.color[i] = null;
    this.emissive[i] = null;
  }

  rect(x, y, w, h, hex, emissiveHex = null) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    for (let dy = 0; dy < Math.round(h); dy++) {
      for (let dx = 0; dx < Math.round(w); dx++) {
        this.px(x0 + dx, y0 + dy, hex, emissiveHex);
      }
    }
  }

  hline(x, y, len, hex, emissiveHex = null) {
    this.rect(x, y, len, 1, hex, emissiveHex);
  }

  vline(x, y, len, hex, emissiveHex = null) {
    this.rect(x, y, 1, len, hex, emissiveHex);
  }

  ellipse(cx, cy, rx, ry, hex, emissiveHex = null) {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) {
          this.px(x, y, hex, emissiveHex);
        }
      }
    }
  }

  line(x0, y0, x1, y1, hex, emissiveHex = null) {
    let ax = Math.round(x0);
    let ay = Math.round(y0);
    const bx = Math.round(x1);
    const by = Math.round(y1);
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1;
    const sy = ay < by ? 1 : -1;
    let err = dx - dy;
    while (true) {
      this.px(ax, ay, hex, emissiveHex);
      if (ax === bx && ay === by) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        ax += sx;
      }
      if (e2 < dx) {
        err += dx;
        ay += sy;
      }
    }
  }

  mirrorHorizontal() {
    const out = new PixelGrid(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const src = this.idx(x, y);
        const dst = this.idx(this.w - 1 - x, y);
        out.color[dst] = this.color[src];
        out.emissive[dst] = this.emissive[src];
      }
    }
    return out;
  }

  applyOutline(outlineHex = OUTLINE_DARK, padding = 1) {
    const add = [];
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let y = padding; y < this.h - padding; y++) {
      for (let x = padding; x < this.w - padding; x++) {
        if (this.color[this.idx(x, y)] !== null) continue;
        let touches = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (this.inBounds(nx, ny)) {
            const c = this.color[this.idx(nx, ny)];
            // Don't outline emissive-only aura flecks if flagged, otherwise solid outline
            if (c !== null && c !== this.emissive[this.idx(nx, ny)]) {
              touches = true;
              break;
            }
          }
        }
        if (touches) add.push([x, y]);
      }
    }
    for (const [x, y] of add) {
      this.color[this.idx(x, y)] = outlineHex;
    }
  }

  blitToImageData(colorData, emissiveData, dstX, dstY, sheetW) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = this.idx(x, y);
        const c = this.color[i];
        const o = ((dstY + y) * sheetW + (dstX + x)) * 4;
        if (c !== null) {
          const [r, g, b] = hexToRgb(c);
          colorData[o] = r;
          colorData[o + 1] = g;
          colorData[o + 2] = b;
          colorData[o + 3] = 255;
        }
        if (emissiveData) {
          const e = this.emissive[i];
          if (e !== null) {
            const [r, g, b] = hexToRgb(e);
            emissiveData[o] = r;
            emissiveData[o + 1] = g;
            emissiveData[o + 2] = b;
            emissiveData[o + 3] = 255;
          } else {
            emissiveData[o] = 0;
            emissiveData[o + 1] = 0;
            emissiveData[o + 2] = 0;
            emissiveData[o + 3] = 255;
          }
        }
      }
    }
  }
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function configurePixelTexture(tex, isSRGB = true) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getContactShadowTexture() {
  if (shadowDiscTexCache) return shadowDiscTexCache;
  const size = 24;
  const { canvas, ctx } = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const c = size / 2 - 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / (size * 0.48);
      const dy = (y - c) / (size * 0.48);
      const d = Math.sqrt(dx * dx + dy * dy);
      const o = (y * size + x) * 4;
      if (d <= 1.0) {
        // Stepped pixel rings for authentic HD-2D contact shadow
        let alpha = 0;
        if (d < 0.48) alpha = 150;
        else if (d < 0.74) alpha = 105;
        else if (d < 0.94 && ((x + y) % 2 === 0)) alpha = 55;
        img.data[o] = 10;
        img.data[o + 1] = 13;
        img.data[o + 2] = 22;
        img.data[o + 3] = alpha;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  shadowDiscTexCache = tex;
  return tex;
}

function addContactShadow(parentMesh, radius = 0.58) {
  const geo = new THREE.CircleGeometry(radius, 16);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.position.set(0, 0.025, 0);
  shadow.scale.set(1.0, 1.0, 0.72);
  shadow.renderOrder = -1;
  parentMesh.add(shadow);
  return shadow;
}

// ============================================================================
// CHARACTER SPRITE DRAWING (24×32 per frame, 4 cols × 4 rows = 96×128 sheet)
// ============================================================================

const CHAR_CONFIGS = {
  brais: {
    name: 'Brais',
    outline: OUTLINE_WARM,
    hairHi: PAL.hairBraisHi,
    hair: PAL.hairBrais,
    hairSh: PAL.hairBraisSh,
    longSkirt: false,
    drawHeadExtra(g, dir, bob) {
      // Messy windswept chestnut hair + raincoat collar hood in back
      const dy = bob;
      if (dir === 0) {
        g.hline(8, 4 + dy, 8, PAL.hairBraisHi);
        g.rect(7, 5 + dy, 10, 3, PAL.hairBrais);
        g.px(7, 6 + dy, PAL.hairBraisSh);
        g.px(16, 6 + dy, PAL.hairBraisSh);
        g.px(10, 7 + dy, PAL.hairBraisHi);
        g.px(8, 7 + dy, PAL.hairBrais);
        g.px(14, 7 + dy, PAL.hairBrais);
        g.px(15, 8 + dy, PAL.hairBraisSh);
        g.px(7, 8 + dy, PAL.hairBraisSh);
        // Little cowlick crest
        g.px(11, 3 + dy, PAL.hairBraisHi);
        g.px(12, 3 + dy, PAL.hairBrais);
        // Scarf collar
        g.rect(8, 13 + dy, 8, 2, PAL.scarf);
        g.hline(9, 13 + dy, 5, PAL.scarfHi);
        g.px(12, 15 + dy, PAL.scarfSh);
        g.px(13, 15 + dy, PAL.scarf);
        g.px(13, 16 + dy, PAL.scarfSh);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.hairBraisHi);
        g.rect(7, 5 + dy, 10, 6, PAL.hairBrais);
        g.rect(7, 9 + dy, 10, 2, PAL.hairBraisSh);
        g.px(11, 3 + dy, PAL.hairBraisHi);
        g.px(12, 3 + dy, PAL.hairBrais);
        g.hline(9, 5 + dy, 4, PAL.hairBraisHi);
        // Folded yellow raincoat hood across shoulders
        g.rect(7, 11 + dy, 10, 3, PAL.ochre);
        g.hline(8, 11 + dy, 8, PAL.ochreHi);
        g.hline(8, 13 + dy, 8, PAL.ochreSh);
      } else {
        // Left view base (right is mirrored)
        g.hline(9, 4 + dy, 6, PAL.hairBraisHi);
        g.rect(7, 5 + dy, 9, 3, PAL.hairBrais);
        g.rect(12, 8 + dy, 4, 3, PAL.hairBrais);
        g.rect(13, 9 + dy, 3, 2, PAL.hairBraisSh);
        g.px(11, 3 + dy, PAL.hairBraisHi);
        g.px(8, 7 + dy, PAL.hairBrais);
        // Scarf & back hood fold
        g.rect(8, 13 + dy, 8, 2, PAL.scarf);
        g.hline(9, 13 + dy, 5, PAL.scarfHi);
        g.rect(13, 12 + dy, 3, 2, PAL.ochreSh);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Yellow-ochre Galician oilskin raincoat/cloak (flared A-line)
        g.rect(7, 15 + dy, 10, 5, PAL.ochre);
        g.rect(6, 20 + dy, 12, 4, PAL.ochre);
        // Top-right light, left/bottom shadow
        g.vline(15, 15 + dy, 5, PAL.ochreHi);
        g.vline(16, 20 + dy, 3, PAL.ochreHi);
        g.hline(12, 15 + dy, 4, PAL.ochreHi);
        g.vline(7, 15 + dy, 5, PAL.ochreSh);
        g.vline(6, 20 + dy, 4, PAL.ochreSh);
        g.hline(6, 23 + dy, 12, PAL.ochreDk);
        g.hline(7, 22 + dy, 10, PAL.ochreSh);
        if (dir === 0) {
          // Center raincoat placket + brass buttons
          g.vline(11, 15 + dy, 9, PAL.ochreSh);
          g.px(12, 16 + dy, PAL.brassHi);
          g.px(12, 19 + dy, PAL.brass);
          g.px(12, 22 + dy, PAL.brass);
          // Crossbody satchel strap
          g.line(9, 15 + dy, 14, 21 + dy, PAL.satchel);
          g.rect(6, 20 + dy, 3, 3, PAL.satchel);
          g.px(6, 20 + dy, PAL.brass);
          // Arms
          g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.ochreSh);
          g.px(5, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
          // Right hand holds warm glowing brass lantern!
          const ly = 19 + dy + (swing < 0 ? 1 : 0);
          g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 3, PAL.ochre);
          g.px(18, ly, PAL.skinHi);
          g.px(18, ly + 1, PAL.brassHi);
          g.rect(17, ly + 2, 3, 3, PAL.brass);
          g.px(18, ly + 2, PAL.brassHi);
          g.glow(18, ly + 3, PAL.lanternCore);
          g.glow(19, ly + 3, PAL.lanternGlow);
          g.glow(17, ly + 3, PAL.lanternGlow);
          g.px(18, ly + 4, PAL.brassSh);
        } else {
          // Back view: rain cape pleat & dark leather satchel
          g.vline(11, 15 + dy, 8, PAL.ochreSh);
          g.vline(12, 15 + dy, 8, PAL.ochreHi);
          g.rect(14, 18 + dy, 4, 4, PAL.satchel);
          g.hline(14, 18 + dy, 4, PAL.satchelSh);
          g.px(15, 20 + dy, PAL.brass);
          // Lantern peeking on left side from back
          const ly = 19 + dy + (swing > 0 ? 1 : 0);
          g.rect(5, 16 + dy, 2, 3, PAL.ochreSh);
          g.glow(4, ly + 2, PAL.lanternGlow);
          g.glow(5, ly + 2, PAL.lanternCore);
          g.px(4, ly + 3, PAL.brassSh);
          g.px(5, ly + 3, PAL.brass);
        }
      } else {
        // Left-facing side profile (right mirrors)
        g.rect(8, 15 + dy, 8, 5, PAL.ochre);
        g.rect(7, 20 + dy, 10, 4, PAL.ochre);
        g.vline(14, 15 + dy, 5, PAL.ochreHi);
        g.vline(15, 20 + dy, 3, PAL.ochreHi);
        g.vline(7, 20 + dy, 4, PAL.ochreSh);
        g.hline(7, 23 + dy, 10, PAL.ochreDk);
        // Back satchel bump
        g.rect(15, 18 + dy, 2, 4, PAL.satchel);
        g.px(16, 19 + dy, PAL.brass);
        // Front arm swinging forward holding lantern
        const armX = 6 + (swing < 0 ? 1 : 0);
        g.rect(armX + 2, 16 + dy, 2, 3, PAL.ochreSh);
        g.px(armX + 1, 19 + dy, PAL.skin);
        g.px(armX + 1, 20 + dy, PAL.brassHi);
        g.rect(armX, 21 + dy, 3, 3, PAL.brass);
        g.glow(armX + 1, 22 + dy, PAL.lanternCore);
        g.glow(armX, 22 + dy, PAL.lanternGlow);
        g.px(armX + 1, 23 + dy, PAL.brassSh);
      }
    },
  },

  carmela: {
    name: 'Carmela',
    outline: OUTLINE_DARK,
    hairHi: PAL.silverHi,
    hair: PAL.silver,
    hairSh: PAL.silverSh,
    longSkirt: true,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Traditional Galician headscarf (pano) with cream floral dot
        g.hline(8, 4 + dy, 8, PAL.kerchiefHi);
        g.rect(7, 5 + dy, 10, 3, PAL.kerchief);
        g.rect(6, 7 + dy, 2, 5, PAL.kerchiefSh);
        g.rect(16, 7 + dy, 2, 5, PAL.kerchief);
        g.px(9, 5 + dy, PAL.creamTrim);
        g.px(14, 6 + dy, PAL.creamTrim);
        g.hline(8, 7 + dy, 8, PAL.silver);
        g.px(10, 7 + dy, PAL.silverHi);
        g.px(13, 7 + dy, PAL.silverHi);
        // Knot under chin
        g.rect(10, 12 + dy, 4, 2, PAL.kerchiefHi);
        g.px(11, 13 + dy, PAL.kerchiefSh);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.kerchiefHi);
        g.rect(7, 5 + dy, 10, 7, PAL.kerchief);
        g.rect(7, 10 + dy, 10, 2, PAL.kerchiefSh);
        g.px(10, 7 + dy, PAL.creamTrim);
        g.px(13, 8 + dy, PAL.creamTrim);
        g.px(11, 12 + dy, PAL.kerchiefSh);
        g.px(12, 12 + dy, PAL.kerchiefSh);
      } else {
        g.hline(9, 4 + dy, 6, PAL.kerchiefHi);
        g.rect(7, 5 + dy, 9, 3, PAL.kerchief);
        g.rect(12, 8 + dy, 5, 4, PAL.kerchief);
        g.rect(13, 10 + dy, 4, 2, PAL.kerchiefSh);
        g.px(12, 6 + dy, PAL.creamTrim);
        g.px(8, 7 + dy, PAL.silverHi);
        g.px(9, 12 + dy, PAL.kerchief);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Dark Galician wool shawl (manton) triangular silhouette + trim
        g.rect(6, 14 + dy, 12, 5, PAL.shawl);
        g.rect(5, 16 + dy, 14, 3, PAL.shawl);
        g.hline(7, 14 + dy, 10, PAL.shawlHi);
        g.hline(6, 18 + dy, 12, PAL.shawlSh);
        g.vline(5, 16 + dy, 3, PAL.shawlSh);
        g.vline(18, 16 + dy, 3, PAL.shawlHi);
        // Subtle shawl fringe pixels
        for (let x = 6; x <= 17; x += 2) {
          g.px(x, 19 + dy, PAL.creamTrim);
        }
        // Long warm wool skirt
        g.rect(7, 19 + dy, 10, 8, PAL.skirtCarmela);
        g.vline(15, 20 + dy, 7, PAL.skirtCarmelaHi);
        g.vline(7, 20 + dy, 7, PAL.skirtCarmelaSh);
        g.hline(7, 26 + dy, 10, PAL.skirtCarmelaSh);
        g.hline(8, 25 + dy, 8, PAL.creamTrim);
        if (dir === 0) {
          // Wooden walking cane on right hand
          g.px(17, 19 + dy, PAL.skin);
          g.hline(17, 20 + dy, 2, PAL.woodCane);
          g.vline(18, 20 + dy, 8, PAL.woodCane);
          g.vline(18, 24 + dy, 4, PAL.woodCaneSh);
        } else {
          // Rear shawl triangle fold
          g.px(11, 19 + dy, PAL.shawl);
          g.px(12, 19 + dy, PAL.shawl);
          g.px(11, 20 + dy, PAL.shawlSh);
          g.px(12, 20 + dy, PAL.shawlSh);
        }
      } else {
        g.rect(7, 14 + dy, 10, 5, PAL.shawl);
        g.hline(8, 14 + dy, 7, PAL.shawlHi);
        g.hline(7, 18 + dy, 10, PAL.shawlSh);
        g.px(9, 19 + dy, PAL.creamTrim);
        g.px(13, 19 + dy, PAL.creamTrim);
        g.rect(8, 19 + dy, 8, 8, PAL.skirtCarmela);
        g.vline(14, 20 + dy, 6, PAL.skirtCarmelaHi);
        g.hline(8, 25 + dy, 8, PAL.creamTrim);
        // Cane in front hand
        g.px(6, 19 + dy, PAL.skin);
        g.vline(6, 20 + dy, 8, PAL.woodCane);
        g.px(7, 20 + dy, PAL.woodCaneSh);
      }
    },
  },

  xose: {
    name: 'Secretario Xosé',
    outline: OUTLINE_DARK,
    hairHi: PAL.saltHi,
    hair: PAL.salt,
    hairSh: PAL.saltSh,
    longSkirt: false,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        g.hline(8, 4 + dy, 8, PAL.saltHi);
        g.rect(7, 5 + dy, 10, 2, PAL.salt);
        g.px(7, 7 + dy, PAL.saltSh);
        g.px(16, 7 + dy, PAL.saltSh);
        g.px(12, 4 + dy, PAL.saltSh); // Neat side part
        // Crisp spectacles glint
        g.hline(8, 9 + dy, 3, PAL.glasses);
        g.hline(13, 9 + dy, 3, PAL.glasses);
        g.px(11, 9 + dy, PAL.salt);
        g.px(9, 10 + dy, PAL.eyeDark);
        g.px(14, 10 + dy, PAL.eyeDark);
        // Neat collar & cravat
        g.rect(8, 13 + dy, 8, 2, PAL.shirtHi);
        g.rect(11, 13 + dy, 2, 3, PAL.cravat);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.saltHi);
        g.rect(7, 5 + dy, 10, 6, PAL.salt);
        g.rect(7, 9 + dy, 10, 2, PAL.saltSh);
        g.hline(8, 12 + dy, 8, PAL.shirt);
      } else {
        g.hline(9, 4 + dy, 6, PAL.saltHi);
        g.rect(8, 5 + dy, 8, 3, PAL.salt);
        g.rect(13, 7 + dy, 3, 4, PAL.saltSh);
        // Side glasses frame
        g.hline(8, 9 + dy, 3, PAL.glasses);
        g.px(9, 10 + dy, PAL.eyeDark);
        g.rect(8, 13 + dy, 7, 2, PAL.shirtHi);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // White shirt sleeves
        g.rect(6, 15 + dy, 2, 5, PAL.shirt);
        g.rect(16, 15 + dy, 2, 5, PAL.shirtHi);
        g.px(6, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.px(17, 20 + dy + (swing < 0 ? 1 : 0), PAL.skin);
        // Formal forest-slate municipal waistcoat
        g.rect(8, 15 + dy, 8, 8, PAL.vest);
        g.vline(15, 15 + dy, 7, PAL.vestHi);
        g.vline(8, 15 + dy, 8, PAL.vestSh);
        g.hline(8, 22 + dy, 8, PAL.vestSh);
        if (dir === 0) {
          g.px(11, 16 + dy, PAL.goldHi);
          g.px(11, 18 + dy, PAL.gold);
          g.px(11, 20 + dy, PAL.gold);
          // Pocket watch chain glint
          g.px(13, 20 + dy, PAL.goldHi);
          g.px(14, 19 + dy, PAL.gold);
          // Leather municipal ledger held on left side
          g.rect(4, 17 + dy, 4, 5, PAL.ledger);
          g.hline(5, 17 + dy, 2, PAL.paper);
          g.px(7, 19 + dy, PAL.goldHi);
          g.vline(4, 17 + dy, 5, PAL.ledgerSh);
        } else {
          // Neat waistcoat back cinch strap
          g.hline(9, 19 + dy, 6, PAL.vestSh);
          g.px(11, 19 + dy, PAL.brass);
          g.px(12, 19 + dy, PAL.brass);
        }
        // Dark trousers top
        g.rect(8, 23 + dy, 8, 2, PAL.trousersXose);
      } else {
        g.rect(8, 15 + dy, 8, 8, PAL.vest);
        g.vline(14, 15 + dy, 7, PAL.vestHi);
        g.rect(9, 16 + dy, 3, 4, PAL.shirt);
        g.rect(6, 18 + dy, 4, 4, PAL.ledger);
        g.px(7, 18 + dy, PAL.paper);
        g.px(8, 20 + dy, PAL.goldHi);
        g.rect(8, 23 + dy, 8, 2, PAL.trousersXose);
      }
    },
  },

  anton: {
    name: 'Padre Antón',
    outline: OUTLINE_DARK,
    hairHi: PAL.antonHairHi,
    hair: PAL.antonHair,
    hairSh: PAL.saltSh,
    longSkirt: true,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        g.hline(8, 4 + dy, 8, PAL.antonHairHi);
        g.rect(7, 5 + dy, 10, 2, PAL.antonHair);
        g.px(7, 7 + dy, PAL.saltSh);
        g.px(16, 7 + dy, PAL.saltSh);
        // White clerical collar
        g.rect(8, 13 + dy, 8, 2, PAL.cassock);
        g.rect(10, 13 + dy, 4, 2, PAL.collarWhite);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.antonHairHi);
        g.rect(7, 5 + dy, 10, 6, PAL.antonHair);
        g.rect(7, 9 + dy, 10, 2, PAL.saltSh);
        g.hline(9, 12 + dy, 6, PAL.collarWhite);
      } else {
        g.hline(9, 4 + dy, 6, PAL.antonHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.antonHair);
        g.rect(13, 7 + dy, 3, 4, PAL.saltSh);
        g.rect(8, 13 + dy, 7, 2, PAL.cassock);
        g.hline(8, 13 + dy, 3, PAL.collarWhite);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      if (dir === 0 || dir === 3) {
        // Long solemn dark cassock
        g.rect(6, 15 + dy, 12, 5, PAL.cassock);
        g.rect(7, 20 + dy, 10, 8, PAL.cassock);
        g.vline(16, 15 + dy, 5, PAL.cassockHi);
        g.vline(15, 20 + dy, 7, PAL.cassockHi);
        g.vline(6, 15 + dy, 5, PAL.cassockSh);
        g.vline(7, 20 + dy, 8, PAL.cassockSh);
        g.hline(7, 27 + dy, 10, PAL.cassockSh);
        // Subtle fabric sash
        g.hline(7, 20 + dy, 10, PAL.cassockSh);
        if (dir === 0) {
          // Luminous golden pectoral cross & chain
          g.px(9, 15 + dy, PAL.gold);
          g.px(14, 15 + dy, PAL.gold);
          g.px(10, 16 + dy, PAL.gold);
          g.px(13, 16 + dy, PAL.gold);
          g.glow(11, 17 + dy, PAL.goldHi);
          g.glow(12, 17 + dy, PAL.goldHi);
          g.glow(11, 18 + dy, PAL.gold);
          g.glow(12, 18 + dy, PAL.goldHi);
          g.px(10, 18 + dy, PAL.gold);
          g.px(13, 18 + dy, PAL.gold);
          g.glow(11, 19 + dy, PAL.goldHi);
          g.px(12, 19 + dy, PAL.goldSh);
          // Cassock buttons
          g.px(11, 22 + dy, PAL.cassockHi);
          g.px(11, 25 + dy, PAL.cassockHi);
          // Hands + leather prayer book
          g.px(6, 19 + dy, PAL.skin);
          g.rect(15, 18 + dy, 3, 4, PAL.bookLeather);
          g.px(16, 19 + dy, PAL.goldHi);
          g.px(17, 20 + dy, PAL.skin);
        } else {
          g.vline(11, 15 + dy, 12, PAL.cassockSh);
          g.vline(12, 15 + dy, 12, PAL.cassockHi);
        }
      } else {
        g.rect(7, 15 + dy, 10, 5, PAL.cassock);
        g.rect(8, 20 + dy, 8, 8, PAL.cassock);
        g.vline(15, 15 + dy, 5, PAL.cassockHi);
        g.vline(14, 20 + dy, 7, PAL.cassockHi);
        // Prayer book held forward + golden glint
        g.px(6, 19 + dy, PAL.skin);
        g.rect(5, 18 + dy, 2, 4, PAL.bookLeather);
        g.glow(6, 19 + dy, PAL.goldHi);
      }
    },
  },

  sabela: {
    name: 'Sabela',
    outline: OUTLINE_WARM,
    hairHi: PAL.sabelaHairHi,
    hair: PAL.sabelaHair,
    hairSh: PAL.sabelaHairSh,
    longSkirt: true,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Warm terracotta-cream tavern headscarf + chestnut bangs
        g.hline(8, 4 + dy, 8, PAL.headscarfSabelaHi);
        g.rect(7, 5 + dy, 10, 2, PAL.headscarfSabela);
        g.px(7, 6 + dy, PAL.headscarfSabelaSh);
        g.px(16, 6 + dy, PAL.headscarfSabelaSh);
        g.hline(8, 7 + dy, 8, PAL.sabelaHair);
        g.px(7, 8 + dy, PAL.sabelaHairSh);
        g.px(16, 8 + dy, PAL.sabelaHairSh);
        g.px(9, 7 + dy, PAL.sabelaHairHi);
        // Neckline
        g.rect(9, 13 + dy, 6, 2, PAL.linenHi);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.headscarfSabelaHi);
        g.rect(7, 5 + dy, 10, 4, PAL.headscarfSabela);
        // Chestnut hair bun & knot tails
        g.rect(9, 8 + dy, 6, 3, PAL.sabelaHair);
        g.hline(10, 8 + dy, 4, PAL.sabelaHairHi);
        g.px(10, 11 + dy, PAL.headscarfSabelaSh);
        g.px(13, 11 + dy, PAL.headscarfSabelaSh);
      } else {
        g.hline(9, 4 + dy, 6, PAL.headscarfSabelaHi);
        g.rect(8, 5 + dy, 8, 3, PAL.headscarfSabela);
        g.rect(14, 8 + dy, 3, 3, PAL.sabelaHair);
        g.px(16, 9 + dy, PAL.sabelaHairSh);
        g.px(8, 7 + dy, PAL.sabelaHairHi);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      if (dir === 0 || dir === 3) {
        // Rolled linen sleeves
        g.rect(5, 15 + dy, 2, 3, PAL.linenHi);
        g.rect(17, 15 + dy, 2, 3, PAL.linenHi);
        g.px(5, 18 + dy, PAL.skin);
        g.px(18, 18 + dy, PAL.skin);
        // Dark plum bodice & skirt
        g.rect(7, 15 + dy, 10, 5, PAL.bodice);
        g.rect(6, 20 + dy, 12, 8, PAL.bodiceSh);
        g.vline(16, 15 + dy, 5, PAL.burgundySh);
        g.hline(7, 19 + dy, 10, PAL.linen);
        if (dir === 0) {
          // Warm burgundy tavern apron with crisp ties & pocket
          g.rect(9, 15 + dy, 6, 4, PAL.burgundy);
          g.rect(8, 19 + dy, 8, 7, PAL.burgundy);
          g.vline(15, 19 + dy, 6, PAL.burgundyHi);
          g.vline(8, 19 + dy, 7, PAL.burgundySh);
          g.hline(8, 25 + dy, 8, PAL.burgundyHi);
          g.rect(12, 21 + dy, 3, 2, PAL.burgundySh);
          g.px(12, 21 + dy, PAL.linenHi);
          // Wooden foaming tavern tankard in right hand!
          g.rect(17, 18 + dy, 3, 4, PAL.mugWood);
          g.vline(17, 18 + dy, 4, PAL.mugWoodSh);
          g.hline(17, 17 + dy, 3, PAL.foam);
          g.px(18, 16 + dy, PAL.foam);
        } else {
          // Apron bow at back
          g.rect(9, 19 + dy, 6, 2, PAL.burgundy);
          g.px(10, 21 + dy, PAL.burgundySh);
          g.px(13, 21 + dy, PAL.burgundySh);
        }
      } else {
        g.rect(8, 15 + dy, 8, 5, PAL.bodice);
        g.rect(7, 20 + dy, 10, 8, PAL.bodiceSh);
        g.rect(7, 18 + dy, 5, 8, PAL.burgundy);
        g.hline(7, 25 + dy, 5, PAL.burgundyHi);
        g.rect(8, 15 + dy, 3, 3, PAL.linenHi);
        g.px(6, 18 + dy, PAL.skin);
        g.rect(4, 17 + dy, 3, 4, PAL.mugWood);
        g.hline(4, 16 + dy, 3, PAL.foam);
      }
    },
  },

  alba: {
    name: 'Médica Alba',
    outline: OUTLINE_DARK,
    hairHi: PAL.albaHairHi,
    hair: PAL.albaHair,
    hairSh: PAL.albaHairSh,
    longSkirt: false,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        g.hline(8, 4 + dy, 8, PAL.albaHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.albaHair);
        g.px(7, 8 + dy, PAL.albaHairSh);
        g.px(16, 8 + dy, PAL.albaHairSh);
        g.px(11, 6 + dy, PAL.albaHairHi);
        // High teal cloak collar & brass clasp
        g.rect(7, 13 + dy, 10, 2, PAL.teal);
        g.hline(8, 13 + dy, 8, PAL.tealHi);
        g.px(11, 14 + dy, PAL.goldHi);
        g.px(12, 14 + dy, PAL.gold);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.albaHairHi);
        g.rect(7, 5 + dy, 10, 6, PAL.albaHair);
        // Tied-back ponytail & teal ribbon
        g.rect(10, 10 + dy, 4, 2, PAL.tealHi);
        g.rect(10, 12 + dy, 4, 3, PAL.albaHairSh);
        g.hline(8, 13 + dy, 8, PAL.teal);
      } else {
        g.hline(9, 4 + dy, 6, PAL.albaHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.albaHair);
        g.rect(13, 8 + dy, 4, 4, PAL.albaHair);
        g.px(15, 9 + dy, PAL.tealHi);
        g.rect(8, 13 + dy, 8, 2, PAL.teal);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      if (dir === 0 || dir === 3) {
        // Cream medical tunic beneath sweeping teal Galician cloak
        g.rect(8, 15 + dy, 8, 8, PAL.tunicAlba);
        g.vline(13, 15 + dy, 7, PAL.tunicAlbaHi);
        // Sweeping sea-teal cloak shoulders & sides
        g.rect(6, 15 + dy, 4, 9, PAL.teal);
        g.rect(14, 15 + dy, 4, 9, PAL.teal);
        g.rect(5, 17 + dy, 2, 6, PAL.tealSh);
        g.rect(17, 17 + dy, 2, 6, PAL.tealHi);
        g.hline(6, 23 + dy, 12, PAL.tealDk);
        if (dir === 0) {
          g.vline(16, 15 + dy, 8, PAL.tealHi);
          g.vline(6, 15 + dy, 8, PAL.tealSh);
          // Belt
          g.hline(9, 20 + dy, 6, PAL.notebook);
          g.px(11, 20 + dy, PAL.goldHi);
          // Open parchment notebook held in front-left
          g.rect(15, 18 + dy, 4, 4, PAL.notebook);
          g.rect(16, 18 + dy, 2, 3, PAL.notePage);
          g.px(16, 19 + dy, PAL.tealSh);
        } else {
          // Full back of sea-teal cloak
          g.rect(6, 15 + dy, 12, 9, PAL.teal);
          g.vline(16, 15 + dy, 8, PAL.tealHi);
          g.vline(11, 16 + dy, 7, PAL.tealSh);
          g.vline(7, 15 + dy, 9, PAL.tealSh);
          g.hline(6, 23 + dy, 12, PAL.tealDk);
          g.hline(8, 15 + dy, 8, PAL.tealHi);
        }
      } else {
        g.rect(7, 15 + dy, 10, 9, PAL.teal);
        g.vline(15, 15 + dy, 8, PAL.tealHi);
        g.vline(7, 15 + dy, 8, PAL.tealSh);
        g.hline(7, 23 + dy, 10, PAL.tealDk);
        g.rect(8, 16 + dy, 3, 5, PAL.tunicAlbaHi);
        // Field notebook forward
        g.rect(5, 18 + dy, 3, 4, PAL.notebook);
        g.px(6, 19 + dy, PAL.notePage);
      }
    },
  },

  paco: {
    name: 'Paco o Barbeiro',
    outline: OUTLINE_DARK,
    hairHi: PAL.pacoHairHi,
    hair: PAL.pacoHair,
    hairSh: PAL.pacoHairSh,
    longSkirt: false,
    legColor: PAL.trousersPaco,
    legSh: PAL.trousersPacoSh,
    legHi: PAL.trousersPacoHi,
    shoeColor: PAL.bootSh,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Neat classic barber haircut with subtle silver temple flecks
        g.hline(8, 4 + dy, 8, PAL.pacoHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.pacoHair);
        g.px(11, 4 + dy, PAL.pacoHairSh);
        g.px(7, 7 + dy, PAL.salt);
        g.px(16, 7 + dy, PAL.salt);
        g.px(7, 8 + dy, PAL.pacoHairSh);
        g.px(16, 8 + dy, PAL.pacoHairSh);
        // Neat handlebar mustache
        g.hline(10, 11 + dy, 4, PAL.pacoHair);
        g.px(9, 11 + dy, PAL.pacoHairSh);
        g.px(14, 11 + dy, PAL.pacoHairSh);
        g.px(11, 11 + dy, PAL.pacoHairHi);
        // Crisp white collar with tiny red/blue barber bow tie
        g.rect(8, 13 + dy, 8, 2, PAL.smockHi);
        g.px(11, 14 + dy, PAL.stripeRed);
        g.px(12, 14 + dy, PAL.stripeBlue);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.pacoHairHi);
        g.rect(7, 5 + dy, 10, 6, PAL.pacoHair);
        g.rect(7, 9 + dy, 10, 2, PAL.pacoHairSh);
        g.px(7, 8 + dy, PAL.salt);
        g.px(16, 8 + dy, PAL.salt);
        g.hline(8, 12 + dy, 8, PAL.smock);
      } else {
        g.hline(9, 4 + dy, 6, PAL.pacoHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.pacoHair);
        g.rect(13, 7 + dy, 3, 4, PAL.pacoHairSh);
        g.px(12, 8 + dy, PAL.salt);
        // Side profile mustache
        g.hline(7, 11 + dy, 3, PAL.pacoHair);
        g.px(10, 11 + dy, PAL.pacoHairSh);
        g.rect(8, 13 + dy, 7, 2, PAL.smockHi);
        g.px(8, 14 + dy, PAL.stripeRed);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Classic white barber smock coat over dark trousers
        g.rect(7, 15 + dy, 10, 6, PAL.smock);
        g.rect(6, 21 + dy, 12, 4, PAL.smock);
        g.vline(16, 15 + dy, 6, PAL.smockHi);
        g.vline(17, 21 + dy, 3, PAL.smockHi);
        g.vline(7, 15 + dy, 6, PAL.smockSh);
        g.vline(6, 21 + dy, 4, PAL.smockSh);
        g.hline(6, 24 + dy, 12, PAL.smockDk);
        // Arms
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.smockSh);
        g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 3, PAL.smockHi);
        if (dir === 0) {
          // Side-button placket
          g.vline(11, 15 + dy, 10, PAL.smockSh);
          g.px(12, 16 + dy, PAL.steelSh);
          g.px(12, 19 + dy, PAL.steelSh);
          g.px(12, 22 + dy, PAL.steelSh);
          // Breast pocket with red-blue barber comb peek
          g.rect(13, 17 + dy, 3, 2, PAL.smockSh);
          g.px(13, 16 + dy, PAL.stripeRed);
          g.px(14, 16 + dy, PAL.stripeBlue);
          // Left hand holding a crisp comb
          const cy = 20 + dy + (swing > 0 ? 1 : 0);
          g.px(5, cy, PAL.skin);
          g.rect(3, cy - 1, 2, 4, PAL.stripeBlue);
          g.px(3, cy, PAL.steelHi);
          g.px(3, cy + 2, PAL.steelHi);
          // Right hand holding gleaming barber scissors
          const sy = 19 + dy + (swing < 0 ? 1 : 0);
          g.px(18, sy, PAL.skinHi);
          g.px(18, sy - 1, PAL.steelHi);
          g.px(19, sy - 2, PAL.steelHi);
          g.px(20, sy - 2, PAL.steel);
          g.px(19, sy, PAL.steel);
          g.px(20, sy + 1, PAL.steelSh);
          g.px(17, sy + 1, PAL.brass);
          g.px(18, sy + 2, PAL.brassSh);
        } else {
          // Crisp belted back seam on white smock
          g.hline(8, 20 + dy, 8, PAL.smockSh);
          g.px(11, 20 + dy, PAL.smockDk);
          g.px(12, 20 + dy, PAL.smockDk);
          g.px(5, 20 + dy, PAL.skin);
          g.px(18, 19 + dy, PAL.skin);
        }
      } else {
        g.rect(8, 15 + dy, 8, 6, PAL.smock);
        g.rect(7, 21 + dy, 10, 4, PAL.smock);
        g.vline(15, 15 + dy, 6, PAL.smockHi);
        g.vline(7, 21 + dy, 4, PAL.smockSh);
        g.hline(7, 24 + dy, 10, PAL.smockDk);
        const ax = 6 + (swing < 0 ? 1 : 0);
        g.rect(ax + 2, 16 + dy, 2, 3, PAL.smockSh);
        g.px(ax + 1, 19 + dy, PAL.skin);
        // Gleaming scissors pointing forward
        g.px(ax, 18 + dy, PAL.steelHi);
        g.px(ax - 1, 17 + dy, PAL.steelHi);
        g.px(ax, 19 + dy, PAL.steel);
        g.px(ax + 1, 20 + dy, PAL.brass);
      }
    },
  },

  manolo: {
    name: 'Tendero Manolo',
    outline: OUTLINE_WARM,
    hairHi: PAL.pepeHairHi,
    hair: PAL.pepeHair,
    hairSh: PAL.pepeHairSh,
    longSkirt: false,
    legColor: PAL.trousersXose,
    legSh: PAL.trousersXoseSh,
    shoeColor: PAL.boot,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Friendly tweed flat cap (boina/gorra plana)
        g.hline(8, 4 + dy, 8, PAL.capTweedHi);
        g.rect(6, 5 + dy, 12, 2, PAL.capTweed);
        g.hline(7, 7 + dy, 10, PAL.capTweedSh);
        g.px(11, 5 + dy, PAL.capTweedHi);
        g.px(7, 8 + dy, PAL.pepeHair);
        g.px(16, 8 + dy, PAL.pepeHairSh);
        // Plaid collar peeking at neck
        g.rect(8, 13 + dy, 8, 2, PAL.plaidRed);
        g.px(10, 13 + dy, PAL.plaidCream);
        g.px(13, 13 + dy, PAL.plaidCream);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.capTweedHi);
        g.rect(6, 5 + dy, 12, 3, PAL.capTweed);
        g.hline(7, 8 + dy, 10, PAL.capTweedSh);
        g.rect(8, 9 + dy, 8, 2, PAL.pepeHair);
        g.hline(8, 12 + dy, 8, PAL.plaidRed);
      } else {
        // Flat cap with forward visor brim
        g.hline(8, 4 + dy, 8, PAL.capTweedHi);
        g.rect(7, 5 + dy, 10, 2, PAL.capTweed);
        g.hline(5, 7 + dy, 7, PAL.capTweedSh);
        g.rect(12, 7 + dy, 4, 3, PAL.pepeHair);
        g.rect(8, 13 + dy, 7, 2, PAL.plaidRed);
        g.px(10, 13 + dy, PAL.plaidCream);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Warm red/cream plaid shirt base & rolled sleeves
        g.rect(6, 15 + dy, 12, 9, PAL.plaidRed);
        for (let py = 16; py <= 22; py += 2) {
          g.hline(6, py + dy, 12, PAL.plaidRedSh);
        }
        for (let px = 7; px <= 16; px += 3) {
          g.vline(px, 15 + dy, 8, PAL.plaidCream);
        }
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 3, PAL.plaidRed);
        g.px(5, 19 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 3, PAL.plaidRedSh);
        g.px(18, 19 + dy + (swing < 0 ? 1 : 0), PAL.skinHi);
        if (dir === 0) {
          // Green grocer apron over plaid shirt
          g.rect(9, 15 + dy, 6, 4, PAL.apronGreen);
          g.px(9, 15 + dy, PAL.plaidCream);
          g.px(14, 15 + dy, PAL.plaidCream);
          g.rect(7, 19 + dy, 10, 6, PAL.apronGreen);
          g.vline(16, 19 + dy, 5, PAL.apronGreenHi);
          g.vline(7, 19 + dy, 6, PAL.apronGreenSh);
          g.hline(7, 24 + dy, 10, PAL.apronGreenDk);
          g.rect(10, 20 + dy, 4, 2, PAL.apronGreenSh);
          g.px(11, 20 + dy, PAL.paper);
          // Fresh orange held in right hand
          g.px(18, 18 + dy + (swing < 0 ? 1 : 0), PAL.orangeProduce);
          g.px(19, 18 + dy + (swing < 0 ? 1 : 0), PAL.orangeProduce);
          g.px(18, 17 + dy + (swing < 0 ? 1 : 0), PAL.apronGreenHi);
        } else {
          // Green apron bow tie on back
          g.hline(8, 19 + dy, 8, PAL.apronGreen);
          g.px(11, 20 + dy, PAL.apronGreenSh);
          g.px(12, 20 + dy, PAL.apronGreenSh);
          g.px(10, 21 + dy, PAL.apronGreenHi);
          g.px(13, 21 + dy, PAL.apronGreenHi);
        }
      } else {
        g.rect(8, 15 + dy, 8, 9, PAL.plaidRed);
        g.hline(8, 17 + dy, 8, PAL.plaidCream);
        g.vline(11, 15 + dy, 8, PAL.plaidRedSh);
        g.rect(7, 18 + dy, 6, 7, PAL.apronGreen);
        g.vline(7, 18 + dy, 7, PAL.apronGreenHi);
        g.hline(7, 24 + dy, 6, PAL.apronGreenDk);
        g.px(6, 19 + dy, PAL.skin);
        g.px(5, 18 + dy, PAL.orangeProduce);
        g.px(5, 17 + dy, PAL.apronGreenHi);
      }
    },
  },

  valenciano: {
    name: 'Pepe (O Valenciano)',
    outline: OUTLINE_WARM,
    hairHi: PAL.pepeHairHi,
    hair: PAL.pepeHair,
    hairSh: PAL.pepeHairSh,
    longSkirt: false,
    legColor: PAL.trousersXose,
    legSh: PAL.trousersXoseSh,
    shoeColor: PAL.boot,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        g.hline(8, 4 + dy, 8, PAL.pepeHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.pepeHair);
        g.px(7, 7 + dy, PAL.pepeHairSh);
        g.px(16, 7 + dy, PAL.pepeHairSh);
        // Classic bright red tavern neck scarf
        g.rect(8, 13 + dy, 8, 2, PAL.neckRed);
        g.hline(9, 13 + dy, 6, PAL.neckRedHi);
        g.px(11, 15 + dy, PAL.neckRedHi);
        g.px(12, 15 + dy, PAL.neckRed);
        g.px(12, 16 + dy, PAL.neckRedSh);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.pepeHairHi);
        g.rect(7, 5 + dy, 10, 6, PAL.pepeHair);
        g.rect(7, 9 + dy, 10, 2, PAL.pepeHairSh);
        g.rect(8, 12 + dy, 8, 2, PAL.neckRed);
        g.px(11, 14 + dy, PAL.neckRedSh);
        g.px(12, 14 + dy, PAL.neckRedHi);
      } else {
        g.hline(9, 4 + dy, 6, PAL.pepeHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.pepeHair);
        g.rect(13, 7 + dy, 3, 4, PAL.pepeHairSh);
        g.rect(8, 13 + dy, 7, 2, PAL.neckRed);
        g.px(7, 14 + dy, PAL.neckRedHi);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Rolled white shirt sleeves
        g.rect(5, 15 + dy, 2, 4, PAL.linenHi);
        g.rect(17, 15 + dy, 2, 4, PAL.linen);
        g.px(5, 19 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.px(18, 19 + dy + (swing < 0 ? 1 : 0), PAL.skinHi);
        // Dark tavern vest
        g.rect(7, 15 + dy, 10, 5, PAL.valVest);
        g.vline(16, 15 + dy, 5, PAL.valVestHi);
        g.vline(7, 15 + dy, 5, PAL.valVestSh);
        if (dir === 0) {
          g.px(10, 16 + dy, PAL.brass);
          g.px(13, 16 + dy, PAL.brass);
          g.px(11, 18 + dy, PAL.brassHi);
          // Traditional white tavern/chef apron tied at waist
          g.rect(7, 19 + dy, 10, 7, PAL.smock);
          g.hline(7, 19 + dy, 10, PAL.smockHi);
          g.vline(16, 19 + dy, 6, PAL.smockHi);
          g.vline(7, 19 + dy, 7, PAL.smockSh);
          g.hline(7, 25 + dy, 10, PAL.smockDk);
          // Wooden ladle for caldo galego in right hand
          g.vline(18, 16 + dy, 6, PAL.woodCane);
          g.rect(17, 15 + dy, 3, 2, PAL.woodCaneSh);
          g.px(18, 15 + dy, PAL.woodCane);
          // Folded linen cloth over left forearm
          g.rect(5, 18 + dy, 2, 3, PAL.smockHi);
        } else {
          g.rect(7, 20 + dy, 10, 2, PAL.valVestSh);
          g.rect(9, 19 + dy, 6, 2, PAL.smock);
          g.px(10, 21 + dy, PAL.smockSh);
          g.px(13, 21 + dy, PAL.smockSh);
          g.rect(8, 22 + dy, 8, 3, PAL.valVest);
        }
      } else {
        g.rect(8, 15 + dy, 8, 5, PAL.valVest);
        g.rect(8, 16 + dy, 3, 3, PAL.linenHi);
        g.rect(7, 19 + dy, 10, 7, PAL.smock);
        g.vline(15, 19 + dy, 6, PAL.smockSh);
        g.hline(7, 25 + dy, 10, PAL.smockDk);
        // Ladle held forward
        g.px(6, 19 + dy, PAL.skin);
        g.vline(5, 15 + dy, 6, PAL.woodCane);
        g.px(4, 15 + dy, PAL.woodCaneSh);
      }
    },
  },

  rosa: {
    name: 'Tendera Rosa',
    outline: OUTLINE_WARM,
    hairHi: PAL.rosaHairHi,
    hair: PAL.rosaHair,
    hairSh: PAL.rosaHairSh,
    longSkirt: true,
    legColor: PAL.trousersPaco,
    legSh: PAL.trousersPacoSh,
    shoeColor: PAL.cardiganSh,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Neat smooth chestnut boutique hairstyle
        g.hline(8, 4 + dy, 8, PAL.rosaHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.rosaHair);
        g.rect(6, 7 + dy, 2, 4, PAL.rosaHairSh);
        g.rect(16, 7 + dy, 2, 4, PAL.rosaHair);
        g.px(10, 5 + dy, PAL.rosaHairHi);
        // Light cream silk scarf draped neatly
        g.rect(8, 13 + dy, 8, 2, PAL.rosaScarf);
        g.hline(9, 13 + dy, 6, PAL.rosaScarfHi);
        g.rect(10, 15 + dy, 2, 3, PAL.rosaScarfHi);
        g.px(12, 15 + dy, PAL.rosaScarfSh);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.rosaHairHi);
        g.rect(7, 5 + dy, 10, 6, PAL.rosaHair);
        // Neat low hair chignon bun
        g.rect(9, 9 + dy, 6, 3, PAL.rosaHairSh);
        g.hline(10, 9 + dy, 4, PAL.rosaHairHi);
        g.hline(8, 13 + dy, 8, PAL.rosaScarf);
      } else {
        g.hline(9, 4 + dy, 6, PAL.rosaHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.rosaHair);
        g.rect(13, 8 + dy, 4, 4, PAL.rosaHair);
        g.px(15, 10 + dy, PAL.rosaHairSh);
        g.rect(8, 13 + dy, 7, 2, PAL.rosaScarf);
        g.px(7, 15 + dy, PAL.rosaScarfHi);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      if (dir === 0 || dir === 3) {
        // Warm burgundy boutique cardigan over soft cream blouse
        g.rect(6, 15 + dy, 12, 8, PAL.cardigan);
        g.vline(17, 15 + dy, 7, PAL.cardiganHi);
        g.vline(6, 15 + dy, 8, PAL.cardiganSh);
        g.hline(6, 22 + dy, 12, PAL.cardiganDk);
        // Smart dark tailored skirt below cardigan
        g.rect(7, 23 + dy, 10, 5, PAL.trousersPaco);
        g.vline(16, 23 + dy, 4, PAL.trousersPacoHi);
        g.vline(7, 23 + dy, 5, PAL.trousersPacoSh);
        g.hline(7, 27 + dy, 10, PAL.trousersPacoSh);
        if (dir === 0) {
          g.rect(10, 15 + dy, 4, 7, PAL.rosaScarf);
          g.vline(12, 16 + dy, 5, PAL.rosaScarfHi);
          g.px(9, 18 + dy, PAL.goldHi);
          g.px(9, 20 + dy, PAL.gold);
          g.px(5, 19 + dy, PAL.skin);
          // Neat boutique cream shoebox held in right hand
          g.px(18, 19 + dy, PAL.skinHi);
          g.rect(16, 20 + dy, 4, 3, PAL.rosaScarfHi);
          g.hline(16, 20 + dy, 4, PAL.gold);
        } else {
          g.vline(11, 15 + dy, 7, PAL.cardiganSh);
          g.vline(12, 15 + dy, 7, PAL.cardiganHi);
        }
      } else {
        g.rect(7, 15 + dy, 10, 8, PAL.cardigan);
        g.vline(15, 15 + dy, 7, PAL.cardiganHi);
        g.vline(7, 15 + dy, 8, PAL.cardiganSh);
        g.rect(8, 23 + dy, 8, 5, PAL.trousersPaco);
        g.rect(7, 16 + dy, 2, 4, PAL.rosaScarfHi);
        g.rect(4, 19 + dy, 4, 3, PAL.rosaScarfHi);
        g.hline(4, 19 + dy, 4, PAL.gold);
      }
    },
  },

  maruxa: {
    name: 'Maruxa (veciña)',
    outline: OUTLINE_DARK,
    hairHi: PAL.maruxaHairHi,
    hair: PAL.maruxaHair,
    hairSh: PAL.maruxaHairSh,
    longSkirt: false,
    legColor: PAL.navyDk,
    legSh: PAL.bootSh,
    shoeColor: PAL.boot,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Warm ochre Galician headscarf peeking over silver hair
        g.hline(8, 4 + dy, 8, PAL.maruxaScarfHi);
        g.rect(7, 5 + dy, 10, 2, PAL.maruxaScarf);
        g.rect(6, 7 + dy, 2, 4, PAL.maruxaScarfSh);
        g.rect(16, 7 + dy, 2, 4, PAL.maruxaScarf);
        g.hline(8, 7 + dy, 8, PAL.maruxaHair);
        g.px(10, 7 + dy, PAL.maruxaHairHi);
        g.rect(10, 12 + dy, 4, 2, PAL.maruxaScarfHi);
        // Navy coat collar
        g.rect(7, 13 + dy, 10, 2, PAL.navy);
        g.hline(8, 13 + dy, 8, PAL.navyHi);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.maruxaScarfHi);
        g.rect(7, 5 + dy, 10, 6, PAL.maruxaScarf);
        g.rect(7, 9 + dy, 10, 2, PAL.maruxaScarfSh);
        g.hline(7, 12 + dy, 10, PAL.navyHi);
      } else {
        g.hline(9, 4 + dy, 6, PAL.maruxaScarfHi);
        g.rect(7, 5 + dy, 9, 3, PAL.maruxaScarf);
        g.rect(12, 8 + dy, 4, 4, PAL.maruxaScarfSh);
        g.px(8, 7 + dy, PAL.maruxaHairHi);
        g.rect(8, 13 + dy, 8, 2, PAL.navy);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Navy Galician raincoat (A-line silhouette)
        g.rect(7, 15 + dy, 10, 5, PAL.navy);
        g.rect(6, 20 + dy, 12, 5, PAL.navy);
        g.vline(16, 15 + dy, 5, PAL.navyHi);
        g.vline(17, 20 + dy, 4, PAL.navyHi);
        g.vline(7, 15 + dy, 5, PAL.navySh);
        g.vline(6, 20 + dy, 5, PAL.navySh);
        g.hline(6, 24 + dy, 12, PAL.navyDk);
        // Arms
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.navySh);
        g.px(5, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.rect(17, 16 + dy, 2, 3, PAL.navyHi);
        g.px(18, 19 + dy, PAL.skinHi);
        if (dir === 0) {
          // Coat placket + brass buttons
          g.vline(11, 15 + dy, 9, PAL.navySh);
          g.px(12, 16 + dy, PAL.goldHi);
          g.px(12, 19 + dy, PAL.gold);
          g.px(12, 22 + dy, PAL.gold);
          // Woven wicker basket on right arm with bread/cloth peeking out
          g.line(17, 18 + dy, 19, 18 + dy, PAL.wickerHi);
          g.px(16, 19 + dy, PAL.wickerSh);
          g.px(20, 19 + dy, PAL.wickerHi);
          g.hline(17, 19 + dy, 3, PAL.linenHi);
          g.rect(16, 20 + dy, 5, 4, PAL.wicker);
          g.hline(16, 21 + dy, 5, PAL.wickerSh);
          g.hline(16, 23 + dy, 5, PAL.wickerSh);
          g.px(17, 20 + dy, PAL.wickerHi);
          g.px(19, 20 + dy, PAL.wickerHi);
          g.px(18, 22 + dy, PAL.wickerHi);
        } else {
          g.vline(11, 15 + dy, 9, PAL.navySh);
          g.vline(12, 15 + dy, 9, PAL.navyHi);
          // Basket peeking on right side
          g.rect(18, 20 + dy, 3, 4, PAL.wicker);
          g.px(19, 21 + dy, PAL.wickerSh);
          g.px(19, 19 + dy, PAL.linenHi);
        }
      } else {
        g.rect(8, 15 + dy, 8, 5, PAL.navy);
        g.rect(7, 20 + dy, 10, 5, PAL.navy);
        g.vline(15, 15 + dy, 5, PAL.navyHi);
        g.vline(7, 20 + dy, 5, PAL.navySh);
        g.hline(7, 24 + dy, 10, PAL.navyDk);
        // Wicker basket carried forward
        g.px(7, 19 + dy, PAL.skin);
        g.hline(4, 18 + dy, 3, PAL.wickerHi);
        g.hline(4, 19 + dy, 3, PAL.linenHi);
        g.rect(3, 20 + dy, 5, 4, PAL.wicker);
        g.hline(3, 21 + dy, 5, PAL.wickerSh);
        g.hline(3, 23 + dy, 5, PAL.wickerSh);
        g.px(5, 22 + dy, PAL.wickerHi);
      }
    },
  },

  loteira: {
    name: 'Charo (A Meiga da Burga)',
    outline: OUTLINE_DARK,
    hairHi: PAL.carmeHairHi,
    hair: PAL.carmeHair,
    hairSh: PAL.carmeHairSh,
    longSkirt: true,
    legColor: PAL.loteriaBlueSh,
    legSh: PAL.loteriaBlueDk,
    shoeColor: PAL.loteriaBlueDk,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Warm wavy chestnut bob framing a friendly smiling face
        g.hline(8, 4 + dy, 8, PAL.carmeHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.carmeHair);
        g.rect(6, 7 + dy, 2, 5, PAL.carmeHairSh);
        g.rect(16, 7 + dy, 2, 5, PAL.carmeHair);
        g.px(10, 5 + dy, PAL.carmeHairHi);
        g.px(13, 6 + dy, PAL.carmeHairHi);
        g.px(7, 11 + dy, PAL.carmeHair);
        g.px(16, 11 + dy, PAL.carmeHairHi);
        // Warm smile + soft rosy cheeks
        g.hline(11, 11 + dy, 2, PAL.smileLip);
        g.px(10, 11 + dy, PAL.skinSh);
        g.px(13, 11 + dy, PAL.skinSh);
        // Crisp white blouse collar tucked under royal-blue blazer lapels
        g.rect(8, 13 + dy, 8, 2, PAL.blouseHi);
        g.px(8, 14 + dy, PAL.loteriaBlue);
        g.px(15, 14 + dy, PAL.loteriaBlueHi);
      } else if (dir === 3) {
        g.hline(8, 4 + dy, 8, PAL.carmeHairHi);
        g.rect(7, 5 + dy, 10, 7, PAL.carmeHair);
        g.rect(7, 10 + dy, 10, 2, PAL.carmeHairSh);
        g.hline(9, 6 + dy, 5, PAL.carmeHairHi);
        g.hline(8, 13 + dy, 8, PAL.loteriaBlue);
      } else {
        g.hline(9, 4 + dy, 6, PAL.carmeHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.carmeHair);
        g.rect(12, 8 + dy, 4, 4, PAL.carmeHair);
        g.rect(14, 9 + dy, 2, 3, PAL.carmeHairSh);
        g.px(8, 7 + dy, PAL.carmeHairHi);
        // Warm side smile dot
        g.px(8, 11 + dy, PAL.smileLip);
        g.rect(8, 13 + dy, 7, 2, PAL.blouseHi);
        g.px(11, 14 + dy, PAL.loteriaBlue);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Official Loterías royal-blue blazer (#174a8a) + tailored skirt
        g.rect(6, 15 + dy, 12, 8, PAL.loteriaBlue);
        g.vline(17, 15 + dy, 7, PAL.loteriaBlueHi);
        g.vline(6, 15 + dy, 8, PAL.loteriaBlueSh);
        g.hline(6, 22 + dy, 12, PAL.loteriaBlueDk);
        // Sleeves
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.loteriaBlueSh);
        g.px(5, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 3, PAL.loteriaBlueHi);
        // Tailored royal-blue skirt with gold pinstripe hem
        g.rect(7, 23 + dy, 10, 5, PAL.loteriaBlueSh);
        g.vline(16, 23 + dy, 4, PAL.loteriaBlue);
        g.vline(7, 23 + dy, 5, PAL.loteriaBlueDk);
        g.hline(7, 26 + dy, 10, PAL.ticketGoldSh);
        g.hline(7, 27 + dy, 10, PAL.loteriaBlueDk);
        if (dir === 0) {
          // Crisp white blouse V-front inside blazer
          g.rect(10, 15 + dy, 4, 6, PAL.blouse);
          g.vline(12, 15 + dy, 5, PAL.blouseHi);
          g.px(10, 20 + dy, PAL.blouseSh);
          g.px(13, 20 + dy, PAL.blouseSh);
          // Blazer lapels & golden button
          g.line(9, 15 + dy, 10, 18 + dy, PAL.loteriaBlueHi);
          g.line(14, 15 + dy, 13, 18 + dy, PAL.loteriaBlueHi);
          g.px(11, 21 + dy, PAL.ticketGoldHi);
          // Golden lucky star / witch-hat brooch on right lapel (viewer's right)
          g.glow(15, 16 + dy, PAL.ticketGoldHi);
          g.glow(14, 17 + dy, PAL.ticketGold);
          g.glow(15, 17 + dy, PAL.ticketGoldHi);
          g.glow(16, 17 + dy, PAL.ticketGold);
          // Right hand presenting a glowing golden lottery ticket (décimo)
          const ty = 17 + dy + (swing < 0 ? 1 : 0);
          g.px(17, ty + 2, PAL.skinHi);
          g.rect(18, ty, 4, 5, PAL.ticketGold);
          g.hline(18, ty, 4, PAL.ticketGoldHi);
          g.hline(18, ty + 4, 4, PAL.ticketGoldSh);
          g.rect(19, ty + 1, 2, 2, PAL.blouseHi);
          g.px(19, ty + 1, PAL.loteriaBlue);
          g.px(20, ty + 3, PAL.ticketRed);
          g.glow(21, ty, PAL.ticketGoldHi);
        } else {
          // Clean tailored blazer back seam & gold shoulder vent detail
          g.vline(11, 15 + dy, 7, PAL.loteriaBlueSh);
          g.vline(12, 15 + dy, 7, PAL.loteriaBlueHi);
          g.hline(8, 20 + dy, 8, PAL.loteriaBlueDk);
          g.px(11, 20 + dy, PAL.ticketGold);
          // Golden décimo peeking on side
          g.rect(18, 18 + dy, 3, 4, PAL.ticketGold);
          g.px(19, 19 + dy, PAL.blouseHi);
        }
      } else {
        // Side profile (left-facing base, right mirrors)
        g.rect(7, 15 + dy, 10, 8, PAL.loteriaBlue);
        g.vline(15, 15 + dy, 7, PAL.loteriaBlueHi);
        g.vline(7, 15 + dy, 8, PAL.loteriaBlueSh);
        g.hline(7, 22 + dy, 10, PAL.loteriaBlueDk);
        g.rect(8, 23 + dy, 8, 5, PAL.loteriaBlueSh);
        g.hline(8, 26 + dy, 8, PAL.ticketGoldSh);
        // White blouse edge & golden brooch gleam
        g.rect(7, 15 + dy, 2, 4, PAL.blouseHi);
        g.glow(9, 17 + dy, PAL.ticketGoldHi);
        // Holding golden décimo forward
        g.px(6, 19 + dy, PAL.skin);
        g.rect(3, 17 + dy, 4, 5, PAL.ticketGold);
        g.hline(3, 17 + dy, 4, PAL.ticketGoldHi);
        g.px(4, 18 + dy, PAL.loteriaBlue);
        g.px(5, 19 + dy, PAL.blouseHi);
        g.px(4, 20 + dy, PAL.ticketRed);
        g.glow(3, 17 + dy, PAL.ticketGoldHi);
      }
    },
  },

  chari: {
    name: 'Chari',
    outline: OUTLINE_WARM,
    hairHi: PAL.chariHairHi,
    hair: PAL.chariHair,
    hairSh: PAL.chariHairSh,
    longSkirt: false,
    legHi: PAL.chariTrousersHi,
    legColor: PAL.chariTrousers,
    legSh: PAL.chariTrousersSh,
    shoeColor: PAL.chariShoe,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Distinct shoulder-length dark brunette hair (media melena moreno) framing both sides
        g.hline(8, 4 + dy, 8, PAL.chariHairHi);
        g.rect(7, 5 + dy, 10, 3, PAL.chariHair);
        g.hline(9, 5 + dy, 5, PAL.chariHairHi);
        g.px(11, 5 + dy, PAL.chariHairSh); // Soft center-left part
        g.px(8, 7 + dy, PAL.chariHair);
        g.px(14, 7 + dy, PAL.chariHairHi);
        g.px(15, 7 + dy, PAL.chariHair);
        // Side locks cascading down past jaw to the shoulders (y=7..16)
        g.rect(6, 7 + dy, 2, 10, PAL.chariHairSh);
        g.rect(16, 7 + dy, 2, 10, PAL.chariHair);
        g.vline(5, 11 + dy, 5, PAL.chariHairSh);
        g.vline(18, 11 + dy, 5, PAL.chariHair);
        g.vline(17, 9 + dy, 6, PAL.chariHairHi);
        g.px(7, 15 + dy, PAL.chariHair);
        g.px(6, 16 + dy, PAL.chariHairSh);
        g.px(16, 15 + dy, PAL.chariHairHi);
        g.px(17, 16 + dy, PAL.chariHairSh);
        g.px(5, 16 + dy, PAL.chariHairSh);
        g.px(18, 16 + dy, PAL.chariHairSh);
        // Warm smile
        g.hline(11, 11 + dy, 2, PAL.smileLip);
        // Cozy cream scarf collar tucked between shoulder-length hair locks
        g.rect(8, 13 + dy, 8, 2, PAL.chariScarf);
        g.hline(9, 13 + dy, 6, PAL.chariScarfHi);
        g.hline(8, 14 + dy, 8, PAL.chariScarfSh);
      } else if (dir === 3) {
        // Back view: unmistakable full shoulder-length brunette curtain (y=4..17)
        g.hline(8, 4 + dy, 8, PAL.chariHairHi);
        g.rect(7, 5 + dy, 10, 11, PAL.chariHair);
        g.rect(6, 9 + dy, 12, 7, PAL.chariHair);
        g.vline(5, 12 + dy, 4, PAL.chariHairSh);
        g.vline(18, 12 + dy, 4, PAL.chariHair);
        g.hline(8, 6 + dy, 8, PAL.chariHairHi);
        g.hline(7, 11 + dy, 10, PAL.chariHairHi);
        g.rect(6, 14 + dy, 12, 2, PAL.chariHairSh);
        g.hline(6, 16 + dy, 3, PAL.chariHairSh);
        g.hline(10, 16 + dy, 4, PAL.chariHairSh);
        g.hline(15, 16 + dy, 3, PAL.chariHairSh);
        // Slight cream scarf peek at shoulder edges
        g.px(7, 13 + dy, PAL.chariScarf);
        g.px(16, 13 + dy, PAL.chariScarfHi);
      } else {
        // Side profile (left-facing base, right mirrors): media melena draping to shoulder
        g.hline(9, 4 + dy, 6, PAL.chariHairHi);
        g.rect(8, 5 + dy, 8, 3, PAL.chariHair);
        g.px(8, 7 + dy, PAL.chariHairHi);
        // Thin framing lock behind eye down to shoulder + full back curtain
        g.vline(11, 7 + dy, 8, PAL.chariHair);
        g.rect(12, 7 + dy, 4, 9, PAL.chariHair);
        g.vline(16, 9 + dy, 7, PAL.chariHair);
        g.rect(13, 12 + dy, 3, 4, PAL.chariHairSh);
        g.vline(14, 7 + dy, 5, PAL.chariHairHi);
        g.px(12, 16 + dy, PAL.chariHairSh);
        g.px(14, 16 + dy, PAL.chariHairSh);
        g.px(15, 16 + dy, PAL.chariHairSh);
        g.px(8, 11 + dy, PAL.smileLip);
        // Cream scarf peeking at front neck
        g.rect(8, 13 + dy, 4, 2, PAL.chariScarfHi);
        g.px(8, 14 + dy, PAL.chariScarfSh);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Soft terracotta everyday cardigan / cozy rain jacket
        g.rect(7, 15 + dy, 10, 6, PAL.chariCoat);
        g.rect(6, 20 + dy, 12, 5, PAL.chariCoat);
        g.vline(16, 15 + dy, 5, PAL.chariCoatHi);
        g.vline(17, 20 + dy, 4, PAL.chariCoatHi);
        g.vline(7, 15 + dy, 5, PAL.chariCoatSh);
        g.vline(6, 20 + dy, 5, PAL.chariCoatSh);
        g.hline(6, 24 + dy, 12, PAL.chariCoatDk);
        // Arms swinging gently
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.chariCoatSh);
        g.px(5, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 4, PAL.chariCoatHi);
        g.px(18, 20 + dy + (swing < 0 ? 1 : 0), PAL.skinHi);
        if (dir === 0) {
          // Inner slate-blue top peeking inside open cardigan
          g.rect(10, 15 + dy, 4, 9, PAL.chariTee);
          g.vline(12, 15 + dy, 8, PAL.chariTeeHi);
          // Cardigan edges + warm wooden buttons
          g.vline(9, 15 + dy, 9, PAL.chariCoatSh);
          g.vline(14, 15 + dy, 9, PAL.chariCoatHi);
          g.px(9, 18 + dy, PAL.chariScarfHi);
          g.px(9, 21 + dy, PAL.chariScarf);
          // Hanging cozy cream scarf tail on left chest
          g.rect(12, 15 + dy, 2, 5, PAL.chariScarf);
          g.vline(13, 15 + dy, 4, PAL.chariScarfHi);
          g.px(12, 20 + dy, PAL.chariScarfSh);
          g.px(13, 20 + dy, PAL.chariScarfHi);
          // Subtle coat pocket hems
          g.hline(7, 21 + dy, 2, PAL.chariCoatSh);
          g.hline(15, 21 + dy, 2, PAL.chariCoatSh);
        } else {
          // Clean back seam & waist belt tab
          g.vline(11, 16 + dy, 8, PAL.chariCoatSh);
          g.vline(12, 16 + dy, 8, PAL.chariCoatHi);
          g.hline(8, 20 + dy, 8, PAL.chariCoatDk);
          g.hline(9, 20 + dy, 6, PAL.chariCoatSh);
        }
      } else {
        // Side profile
        g.rect(8, 15 + dy, 8, 6, PAL.chariCoat);
        g.rect(7, 20 + dy, 10, 5, PAL.chariCoat);
        g.vline(15, 15 + dy, 5, PAL.chariCoatHi);
        g.vline(7, 20 + dy, 5, PAL.chariCoatSh);
        g.hline(7, 24 + dy, 10, PAL.chariCoatDk);
        // Cream scarf front drape
        g.rect(7, 15 + dy, 2, 4, PAL.chariScarf);
        g.px(7, 15 + dy, PAL.chariScarfHi);
        g.px(8, 19 + dy, PAL.chariScarfSh);
        // Swinging arm
        const ax = 10 + (swing < 0 ? 1 : swing > 0 ? -1 : 0);
        g.rect(ax, 17 + dy, 2, 4, PAL.chariCoatSh);
        g.px(ax, 21 + dy, PAL.skin);
      }
    },
  },

  suso: {
    name: 'Suso',
    outline: OUTLINE_DARK,
    hairHi: PAL.susoHairHi,
    hair: PAL.susoHair,
    hairSh: PAL.susoHairSh,
    longSkirt: false,
    legHi: PAL.susoTrousersHi,
    legColor: PAL.susoTrousers,
    legSh: PAL.susoTrousersSh,
    shoeColor: PAL.susoShoe,
    drawHeadExtra(g, dir, bob) {
      const dy = bob;
      if (dir === 0) {
        // Distinct shiny bald top of head (skin-tone dome!)
        g.hline(9, 4 + dy, 6, PAL.skinHi);
        g.rect(8, 5 + dy, 8, 2, PAL.skin);
        g.px(12, 5 + dy, PAL.skinShine);
        g.px(13, 5 + dy, PAL.skinShine);
        g.px(11, 4 + dy, PAL.skinShine);
        g.px(8, 5 + dy, PAL.skinSh);
        // Neat side tufts of white/silver hair (un pouco de pelo branco)
        g.rect(6, 8 + dy, 2, 3, PAL.susoHairSh);
        g.px(7, 8 + dy, PAL.susoHair);
        g.rect(16, 8 + dy, 2, 3, PAL.susoHair);
        g.px(16, 8 + dy, PAL.susoHairHi);
        g.px(17, 10 + dy, PAL.susoHairSh);
        // Friendly silver-white eyebrows above eyes (eyes at y=9..10)
        g.hline(8, 8 + dy, 3, PAL.susoHair);
        g.hline(13, 8 + dy, 3, PAL.susoHairHi);
        // Warm friendly smile
        g.hline(11, 11 + dy, 2, PAL.skinDk);
        // Light shirt collar peeking under tweed jacket
        g.rect(8, 13 + dy, 8, 2, PAL.susoShirtHi);
        g.px(8, 14 + dy, PAL.tweed);
        g.px(15, 14 + dy, PAL.tweedHi);
      } else if (dir === 3) {
        // Back view: unmistakable shiny bald dome over horseshoe white/silver fringe
        g.hline(9, 4 + dy, 6, PAL.skinHi);
        g.rect(8, 5 + dy, 8, 4, PAL.skin);
        g.px(12, 5 + dy, PAL.skinShine);
        g.px(13, 5 + dy, PAL.skinShine);
        g.vline(8, 6 + dy, 3, PAL.skinSh);
        // Neat white/silver fringe wrapping ear-to-ear around the back
        g.rect(6, 8 + dy, 2, 3, PAL.susoHairSh);
        g.rect(16, 8 + dy, 2, 3, PAL.susoHair);
        g.rect(7, 9 + dy, 10, 3, PAL.susoHair);
        g.hline(8, 9 + dy, 8, PAL.susoHairHi);
        g.hline(8, 11 + dy, 8, PAL.susoHairSh);
        g.px(7, 11 + dy, PAL.susoHairDk);
        g.px(16, 11 + dy, PAL.susoHairDk);
        g.hline(8, 13 + dy, 8, PAL.tweedSh);
      } else {
        // Side profile (left-facing base, right mirrors): bald forehead/crown + white back fringe
        g.hline(9, 4 + dy, 5, PAL.skinHi);
        g.rect(8, 5 + dy, 7, 2, PAL.skin);
        g.px(11, 5 + dy, PAL.skinShine);
        g.px(12, 5 + dy, PAL.skinShine);
        // Friendly silver eyebrow
        g.hline(8, 8 + dy, 2, PAL.susoHair);
        // Neat side/back fringe of white/silver hair behind temple & nape
        g.rect(12, 8 + dy, 4, 3, PAL.susoHair);
        g.px(11, 9 + dy, PAL.susoHairSh);
        g.px(13, 8 + dy, PAL.susoHairHi);
        g.rect(13, 10 + dy, 3, 2, PAL.susoHairSh);
        g.px(15, 9 + dy, PAL.susoHair);
        // Light collar under tweed jacket
        g.rect(8, 13 + dy, 7, 2, PAL.susoShirtHi);
        g.px(11, 14 + dy, PAL.tweed);
      }
    },
    drawBody(g, dir, frame, bob) {
      const dy = bob;
      const swing = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      if (dir === 0 || dir === 3) {
        // Friendly warm olive/brown tweed jacket
        g.rect(6, 15 + dy, 12, 9, PAL.tweed);
        g.vline(17, 15 + dy, 8, PAL.tweedHi);
        g.vline(6, 15 + dy, 9, PAL.tweedSh);
        g.hline(6, 23 + dy, 12, PAL.tweedDk);
        // Subtle tweed weave flecks
        g.px(8, 17 + dy, PAL.tweedFleck);
        g.px(15, 19 + dy, PAL.tweedFleck);
        g.px(8, 21 + dy, PAL.tweedHi);
        g.px(14, 22 + dy, PAL.tweedFleck);
        // Arms
        g.rect(5, 16 + dy + (swing > 0 ? 1 : 0), 2, 4, PAL.tweedSh);
        g.px(5, 20 + dy + (swing > 0 ? 1 : 0), PAL.skin);
        g.rect(17, 16 + dy + (swing < 0 ? 1 : 0), 2, 4, PAL.tweedHi);
        g.px(18, 20 + dy + (swing < 0 ? 1 : 0), PAL.skinHi);
        if (dir === 0) {
          // Light open-collar shirt inside jacket
          g.rect(10, 15 + dy, 4, 8, PAL.susoShirt);
          g.vline(12, 15 + dy, 7, PAL.susoShirtHi);
          g.px(11, 17 + dy, PAL.susoShirtSh);
          g.px(11, 20 + dy, PAL.susoShirtSh);
          // Tweed lapels & horn buttons
          g.line(9, 15 + dy, 10, 19 + dy, PAL.tweedHi);
          g.line(14, 15 + dy, 13, 19 + dy, PAL.tweedHi);
          g.px(10, 21 + dy, PAL.tweedDk);
          g.px(13, 21 + dy, PAL.tweedDk);
          // Light pocket square tucked into breast pocket
          g.hline(14, 17 + dy, 2, PAL.susoShirtHi);
          // Flap pockets
          g.hline(7, 21 + dy, 2, PAL.tweedDk);
          g.hline(15, 21 + dy, 2, PAL.tweedDk);
        } else {
          // Clean jacket back vent & shoulder seam
          g.vline(11, 15 + dy, 8, PAL.tweedSh);
          g.vline(12, 15 + dy, 8, PAL.tweedHi);
          g.px(10, 18 + dy, PAL.tweedFleck);
          g.px(14, 19 + dy, PAL.tweedFleck);
          g.hline(8, 21 + dy, 8, PAL.tweedDk);
        }
      } else {
        // Side profile
        g.rect(7, 15 + dy, 10, 9, PAL.tweed);
        g.vline(16, 15 + dy, 8, PAL.tweedHi);
        g.vline(7, 15 + dy, 9, PAL.tweedSh);
        g.hline(7, 23 + dy, 10, PAL.tweedDk);
        g.px(13, 18 + dy, PAL.tweedFleck);
        g.px(12, 21 + dy, PAL.tweedFleck);
        // Light shirt front edge
        g.rect(7, 15 + dy, 2, 5, PAL.susoShirtHi);
        // Swinging arm
        const ax = 10 + (swing < 0 ? 1 : swing > 0 ? -1 : 0);
        g.rect(ax, 17 + dy, 2, 4, PAL.tweedSh);
        g.px(ax, 21 + dy, PAL.skin);
      }
    },
  },
};

function drawCharacterFrame(cfg, dir, frame) {
  const g = new PixelGrid(24, 32);
  // Subtle vertical walk bob on stride frames (1 & 3)
  const bob = frame === 1 || frame === 3 ? 1 : 0;
  // Base left view then mirror for right (dir === 2)
  const effectiveDir = dir === 2 ? 1 : dir;

  // --- Head base ---
  if (effectiveDir === 0) {
    g.rect(8, 6 + bob, 8, 7, PAL.skin);
    g.hline(9, 12 + bob, 6, PAL.skinSh);
    g.vline(15, 7 + bob, 5, PAL.skinHi);
    g.px(9, 10 + bob, PAL.blush);
    g.px(14, 10 + bob, PAL.blush);
    // Crisp expressive eyes
    g.vline(9, 9 + bob, 2, PAL.eyeDark);
    g.vline(14, 9 + bob, 2, PAL.eyeDark);
    g.px(9, 9 + bob, PAL.eyeWhite);
    g.px(14, 9 + bob, PAL.eyeWhite);
  } else if (effectiveDir === 3) {
    g.rect(8, 6 + bob, 8, 6, PAL.skinSh);
  } else {
    g.rect(8, 6 + bob, 7, 7, PAL.skin);
    g.px(7, 9 + bob, PAL.skinHi); // Cute nose tip
    g.hline(9, 12 + bob, 5, PAL.skinSh);
    // Eye facing left
    g.vline(9, 9 + bob, 2, PAL.eyeDark);
    g.px(9, 9 + bob, PAL.eyeWhite);
    g.px(10, 10 + bob, PAL.blush);
  }

  // --- Boots / Legs (animated cleanly across 4 walk frames) ---
  const legCol = cfg.legColor || PAL.boot;
  const legSh = cfg.legSh || PAL.bootSh;
  const legHi = cfg.legHi || PAL.bootHi;
  const shoeCol = cfg.shoeColor || legSh;
  if (!cfg.longSkirt) {
    if (effectiveDir === 0 || effectiveDir === 3) {
      let lY = 25;
      let rY = 25;
      let lH = 5;
      let rH = 5;
      if (frame === 1) {
        lY = 24;
        lH = 4;
        rY = 25;
        rH = 5;
      } else if (frame === 3) {
        lY = 25;
        lH = 5;
        rY = 24;
        rH = 4;
      }
      g.rect(8, lY, 3, lH, legCol);
      g.rect(13, rY, 3, rH, legCol);
      g.hline(8, lY + lH - 1, 3, shoeCol);
      g.hline(13, rY + rH - 1, 3, shoeCol);
      g.px(14, rY + 1, legHi);
    } else {
      // Side stride spread
      const spread = frame === 1 ? 3 : frame === 3 ? -3 : 0;
      const fx = 10 + spread;
      const bx = 10 - spread;
      g.rect(bx, 25, 3, 5, legSh);
      g.rect(fx, 25, 4, 5, legCol);
      g.hline(fx, 29, 4, shoeCol);
      g.px(fx + 1, 26, legHi);
    }
  } else {
    // Peeking boots under long Galician skirt/cassock
    const shift = frame === 1 ? -1 : frame === 3 ? 1 : 0;
    g.rect(8 + (shift < 0 ? 0 : 1), 28, 3, 2, shoeCol);
    g.rect(13 - (shift > 0 ? 0 : 1), 28, 3, 2, legCol);
  }

  // --- Clothing, hair, props ---
  cfg.drawBody(g, effectiveDir, frame, bob);
  cfg.drawHeadExtra(g, effectiveDir, bob);

  const finalGrid = dir === 2 ? g.mirrorHorizontal() : g;
  finalGrid.applyOutline(cfg.outline, 1);
  return finalGrid;
}

function buildCharacterSheetData(characterKey) {
  const key = CHAR_CONFIGS[characterKey] ? characterKey : 'brais';
  if (sheetCache.has(key)) return sheetCache.get(key);

  const cfg = CHAR_CONFIGS[key];
  const sheetW = 96; // 4 frames * 24
  const sheetH = 128; // 4 dirs * 32
  const { canvas: colorCanvas, ctx: colorCtx } = makeCanvas(sheetW, sheetH);
  const { canvas: emCanvas, ctx: emCtx } = makeCanvas(sheetW, sheetH);

  const colorImg = colorCtx.createImageData(sheetW, sheetH);
  const emImg = emCtx.createImageData(sheetW, sheetH);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const frameGrid = drawCharacterFrame(cfg, row, col);
      frameGrid.blitToImageData(colorImg.data, emImg.data, col * 24, row * 32, sheetW);
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  emCtx.putImageData(emImg, 0, 0);

  // Check if any emissive pixel was actually painted
  let hasEmissive = false;
  for (let i = 0; i < emImg.data.length; i += 4) {
    if (emImg.data[i] || emImg.data[i + 1] || emImg.data[i + 2]) {
      hasEmissive = true;
      break;
    }
  }

  const entry = { key, colorCanvas, emCanvas, hasEmissive };
  sheetCache.set(key, entry);
  return entry;
}

// ============================================================================
// 48×48 PIXEL PORTRAITS (for HUD / Dialogue Boxes)
// ============================================================================

function buildPortraitUrl(characterKey) {
  const key = CHAR_CONFIGS[characterKey] ? characterKey : 'brais';
  if (portraitCache.has(key)) return portraitCache.get(key);

  const S = 48;
  const g = new PixelGrid(S, S);

  // Atmospheric twilight Galician portrait backdrop with subtle pixel dithering
  const bgThemes = {
    brais: ['#1d2838', '#2c3d52', '#d49a2a', '#694e2c'],
    carmela: ['#221e2b', '#383045', '#8a4f66', '#4a3f52'],
    xose: ['#192624', '#263b36', '#c9a457', '#40544d'],
    anton: ['#181c2e', '#262d47', '#d6a431', '#464d6e'],
    sabela: ['#29181d', '#42262a', '#d98c45', '#6e3439'],
    alba: ['#122629', '#1d3e42', '#42ada8', '#2d5c63'],
    paco: ['#1e2636', '#2e3c54', '#c93838', '#2c5ca6'],
    manolo: ['#16291d', '#244530', '#59a86b', '#7d5a34'],
    valenciano: ['#2a1a18', '#422924', '#d9a441', '#ad2828'],
    rosa: ['#291722', '#452436', '#dfd2bc', '#8a2b3d'],
    maruxa: ['#152033', '#233654', '#d4a359', '#4a6899'],
    loteira: ['#0c2345', '#153b73', '#ffcf4d', '#1d5ca8'],
    chari: ['#261921', '#3d2631', '#e09a7a', '#6e3a38'],
    suso: ['#1e211b', '#31362b', '#c9b47a', '#595238'],
  };
  const [bgDark, bgMid, frameGold, frameShade] = bgThemes[key];

  for (let y = 2; y < S - 2; y++) {
    for (let x = 2; x < S - 2; x++) {
      const grad = y / S;
      const dither = (x + y) % 2 === 0;
      g.px(x, y, grad + (dither ? 0.08 : -0.06) > 0.48 ? bgMid : bgDark);
    }
  }

  // Ornate brass-pixel inner border
  g.rect(0, 0, S, 2, frameShade);
  g.rect(0, S - 2, S, 2, frameShade);
  g.rect(0, 0, 2, S, frameShade);
  g.rect(S - 2, 0, 2, S, frameShade);
  g.hline(2, 2, S - 4, frameGold);
  g.hline(2, S - 3, S - 4, frameShade);
  g.vline(2, 2, S - 4, frameGold);
  g.vline(S - 3, 2, S - 4, frameShade);

  // Subtle top-right atmospheric halo
  for (let y = 4; y < 26; y++) {
    for (let x = 18; x < 44; x++) {
      const d = Math.hypot(x - 36, y - 10);
      if (d < 12 && (x + y) % 2 === 0) {
        g.px(x, y, bgMid);
      }
    }
  }

  // Foreground character bust (drawn directly on clean 48×48 grid)
  const fg = new PixelGrid(S, S);

  // Neck + base face oval
  fg.rect(19, 28, 10, 8, PAL.skinSh);
  fg.ellipse(24, 21, 9, 10, PAL.skin);
  // Warm top-right highlight & left shadow
  fg.ellipse(27, 19, 4, 5, PAL.skinHi);
  fg.vline(16, 17, 7, PAL.skinSh);
  fg.hline(19, 29, 10, PAL.skinSh);
  // Subtle nose & mouth
  fg.vline(24, 21, 3, PAL.skinSh);
  fg.px(25, 23, PAL.skinDk);
  fg.hline(22, 26, 4, PAL.skinDk);
  fg.px(20, 24, PAL.blush);
  fg.px(28, 24, PAL.blush);
  // Crisp anime/JRPG eyes
  fg.rect(18, 19, 4, 3, PAL.eyeWhite);
  fg.rect(26, 19, 4, 3, PAL.eyeWhite);
  fg.rect(19, 19, 2, 3, PAL.eyeDark);
  fg.rect(27, 19, 2, 3, PAL.eyeDark);
  fg.px(19, 19, PAL.eyeWhite);
  fg.px(27, 19, PAL.eyeWhite);
  fg.hline(18, 18, 4, PAL.eyeDark);
  fg.hline(26, 18, 4, PAL.eyeDark);

  if (key === 'brais') {
    // Shoulders: yellow-ochre raincoat + scarf + warm lantern glow on right corner
    fg.ellipse(24, 42, 16, 11, PAL.ochre);
    fg.ellipse(29, 41, 8, 9, PAL.ochreHi);
    fg.ellipse(15, 42, 6, 9, PAL.ochreSh);
    fg.rect(17, 31, 14, 5, PAL.scarf);
    fg.hline(18, 31, 11, PAL.scarfHi);
    fg.hline(17, 35, 14, PAL.scarfSh);
    fg.vline(23, 36, 10, PAL.ochreDk);
    fg.px(25, 38, PAL.brassHi);
    fg.px(25, 42, PAL.brass);
    // Hair
    fg.ellipse(24, 13, 11, 6, PAL.hairBrais);
    fg.ellipse(27, 11, 6, 3, PAL.hairBraisHi);
    fg.rect(13, 13, 4, 9, PAL.hairBraisSh);
    fg.rect(31, 13, 4, 9, PAL.hairBrais);
    fg.rect(16, 11, 5, 6, PAL.hairBrais);
    fg.rect(24, 10, 6, 6, PAL.hairBraisHi);
    fg.px(21, 7, PAL.hairBraisHi);
    fg.px(22, 6, PAL.hairBrais);
    // Tiny lantern glowing near right frame
    fg.rect(37, 31, 6, 9, PAL.brass);
    fg.rect(38, 33, 4, 5, PAL.lanternGlow);
    fg.rect(39, 34, 2, 3, PAL.lanternCore);
    fg.hline(37, 31, 6, PAL.brassHi);
  } else if (key === 'carmela') {
    fg.ellipse(24, 42, 17, 11, PAL.shawl);
    fg.ellipse(29, 41, 8, 8, PAL.shawlHi);
    fg.ellipse(15, 42, 6, 9, PAL.shawlSh);
    for (let x = 10; x < 39; x += 4) fg.px(x, 42, PAL.creamTrim);
    // Silver hair & Galician headscarf
    fg.ellipse(24, 13, 11, 7, PAL.kerchief);
    fg.ellipse(27, 10, 7, 3, PAL.kerchiefHi);
    fg.rect(12, 14, 5, 16, PAL.kerchiefSh);
    fg.rect(31, 14, 5, 16, PAL.kerchief);
    fg.rect(16, 28, 16, 5, PAL.kerchiefHi);
    fg.px(19, 10, PAL.creamTrim);
    fg.px(30, 12, PAL.creamTrim);
    fg.hline(17, 14, 14, PAL.silver);
    fg.hline(19, 14, 9, PAL.silverHi);
    // Kind glasses/wrinkles
    fg.px(17, 22, PAL.skinSh);
    fg.px(30, 22, PAL.skinSh);
  } else if (key === 'xose') {
    fg.ellipse(24, 42, 16, 11, PAL.vest);
    fg.ellipse(29, 41, 8, 8, PAL.vestHi);
    fg.rect(18, 30, 12, 9, PAL.shirtHi);
    fg.rect(22, 32, 4, 8, PAL.cravat);
    fg.rect(23, 39, 2, 7, PAL.vestSh);
    fg.px(25, 39, PAL.goldHi);
    fg.px(25, 43, PAL.gold);
    // Hair
    fg.ellipse(24, 13, 10, 6, PAL.salt);
    fg.ellipse(27, 11, 6, 3, PAL.saltHi);
    fg.rect(14, 13, 3, 7, PAL.saltSh);
    fg.rect(31, 13, 3, 7, PAL.salt);
    // Glasses rims
    fg.hline(17, 18, 6, PAL.glasses);
    fg.hline(17, 22, 6, PAL.glasses);
    fg.vline(17, 18, 5, PAL.glasses);
    fg.vline(22, 18, 5, PAL.glasses);
    fg.hline(25, 18, 6, PAL.glasses);
    fg.hline(25, 22, 6, PAL.glasses);
    fg.vline(25, 18, 5, PAL.glasses);
    fg.vline(30, 18, 5, PAL.glasses);
    fg.hline(23, 20, 2, PAL.glasses);
  } else if (key === 'anton') {
    fg.ellipse(24, 42, 16, 11, PAL.cassock);
    fg.ellipse(29, 41, 7, 8, PAL.cassockHi);
    fg.rect(19, 30, 10, 5, PAL.collarWhite);
    fg.rect(18, 32, 12, 3, PAL.cassock);
    fg.rect(21, 30, 6, 3, PAL.collarWhite);
    // Golden pectoral cross
    fg.line(18, 33, 23, 38, PAL.gold);
    fg.line(30, 33, 25, 38, PAL.gold);
    fg.rect(23, 38, 2, 7, PAL.goldHi);
    fg.rect(21, 40, 6, 2, PAL.gold);
    fg.px(23, 40, PAL.goldHi);
    // Gray hair
    fg.ellipse(24, 13, 10, 6, PAL.antonHair);
    fg.ellipse(27, 11, 6, 3, PAL.antonHairHi);
    fg.rect(14, 13, 3, 7, PAL.saltSh);
    fg.rect(31, 13, 3, 7, PAL.antonHair);
  } else if (key === 'sabela') {
    fg.ellipse(24, 42, 16, 11, PAL.bodice);
    fg.rect(18, 31, 12, 6, PAL.linenHi);
    fg.rect(18, 36, 12, 10, PAL.burgundy);
    fg.vline(29, 36, 9, PAL.burgundyHi);
    fg.vline(18, 36, 9, PAL.burgundySh);
    // Headscarf & chestnut curls
    fg.ellipse(24, 12, 11, 6, PAL.headscarfSabela);
    fg.ellipse(27, 10, 6, 3, PAL.headscarfSabelaHi);
    fg.rect(13, 13, 4, 10, PAL.sabelaHairSh);
    fg.rect(31, 13, 4, 10, PAL.sabelaHair);
    fg.hline(16, 14, 16, PAL.sabelaHair);
    fg.px(27, 14, PAL.sabelaHairHi);
    fg.px(20, 9, PAL.creamTrim);
    fg.px(29, 10, PAL.creamTrim);
  } else if (key === 'paco') {
    // Classic white barber smock + red/blue bow tie + mustache + scissors glint
    fg.ellipse(24, 42, 16, 11, PAL.smock);
    fg.ellipse(29, 41, 8, 9, PAL.smockHi);
    fg.ellipse(15, 42, 6, 9, PAL.smockSh);
    fg.rect(18, 30, 12, 5, PAL.smockHi);
    fg.rect(20, 32, 3, 2, PAL.stripeRed);
    fg.rect(25, 32, 3, 2, PAL.stripeBlue);
    fg.px(23, 33, PAL.smockHi);
    fg.px(24, 33, PAL.smockHi);
    fg.vline(23, 35, 11, PAL.smockSh);
    fg.px(25, 38, PAL.steelSh);
    fg.px(25, 42, PAL.steelSh);
    // Comb tucked in pocket
    fg.rect(30, 38, 5, 4, PAL.smockSh);
    fg.hline(30, 37, 2, PAL.stripeRed);
    fg.hline(33, 37, 2, PAL.stripeBlue);
    // Neat classic hair with silver flecks
    fg.ellipse(24, 13, 10, 6, PAL.pacoHair);
    fg.ellipse(27, 11, 6, 3, PAL.pacoHairHi);
    fg.rect(14, 13, 3, 8, PAL.pacoHairSh);
    fg.rect(31, 13, 3, 8, PAL.pacoHair);
    fg.px(14, 19, PAL.salt);
    fg.px(33, 19, PAL.salt);
    // Prominent neat handlebar mustache
    fg.hline(19, 25, 10, PAL.pacoHair);
    fg.hline(20, 24, 8, PAL.pacoHairHi);
    fg.px(18, 25, PAL.pacoHairSh);
    fg.px(29, 25, PAL.pacoHairSh);
    // Scissors corner motif
    fg.line(37, 32, 41, 38, PAL.steelHi);
    fg.line(41, 32, 37, 38, PAL.steel);
    fg.rect(36, 38, 3, 3, PAL.brass);
    fg.rect(40, 38, 3, 3, PAL.brassSh);
  } else if (key === 'manolo') {
    // Green grocer apron over plaid shirt + friendly flat cap
    fg.ellipse(24, 42, 16, 11, PAL.plaidRed);
    for (let px = 12; px < 37; px += 5) fg.vline(px, 34, 12, PAL.plaidCream);
    fg.hline(12, 38, 24, PAL.plaidRedSh);
    fg.rect(16, 34, 16, 13, PAL.apronGreen);
    fg.vline(31, 34, 12, PAL.apronGreenHi);
    fg.vline(16, 34, 12, PAL.apronGreenSh);
    fg.rect(18, 30, 3, 5, PAL.plaidCream);
    fg.rect(27, 30, 3, 5, PAL.plaidCream);
    // Friendly flat cap
    fg.ellipse(24, 13, 12, 5, PAL.capTweed);
    fg.ellipse(27, 11, 7, 3, PAL.capTweedHi);
    fg.rect(13, 15, 22, 3, PAL.capTweedSh);
    fg.rect(14, 16, 3, 6, PAL.pepeHair);
    fg.rect(31, 16, 3, 6, PAL.pepeHair);
  } else if (key === 'valenciano') {
    // Dark vest, white apron edge & vibrant red neck scarf
    fg.ellipse(24, 42, 16, 11, PAL.valVest);
    fg.ellipse(29, 41, 7, 8, PAL.valVestHi);
    fg.rect(18, 31, 12, 6, PAL.linenHi);
    fg.rect(17, 30, 14, 5, PAL.neckRed);
    fg.hline(18, 30, 12, PAL.neckRedHi);
    fg.rect(22, 35, 4, 4, PAL.neckRed);
    fg.px(23, 38, PAL.neckRedSh);
    fg.rect(18, 41, 12, 5, PAL.smockHi);
    fg.px(20, 38, PAL.brass);
    fg.px(27, 38, PAL.brass);
    // Wavy brown hair
    fg.ellipse(24, 13, 10, 6, PAL.pepeHair);
    fg.ellipse(27, 11, 6, 3, PAL.pepeHairHi);
    fg.rect(14, 13, 3, 8, PAL.pepeHairSh);
    fg.rect(31, 13, 3, 8, PAL.pepeHair);
  } else if (key === 'rosa') {
    // Warm burgundy boutique cardigan + light cream scarf + neat hair
    fg.ellipse(24, 42, 16, 11, PAL.cardigan);
    fg.ellipse(29, 41, 8, 8, PAL.cardiganHi);
    fg.ellipse(15, 42, 6, 9, PAL.cardiganSh);
    fg.rect(19, 32, 10, 14, PAL.rosaScarf);
    fg.rect(17, 30, 14, 5, PAL.rosaScarfHi);
    fg.hline(17, 34, 14, PAL.rosaScarfSh);
    fg.rect(20, 35, 4, 7, PAL.rosaScarfHi);
    fg.px(18, 39, PAL.goldHi);
    fg.px(18, 43, PAL.gold);
    // Neat chestnut hair
    fg.ellipse(24, 13, 11, 6, PAL.rosaHair);
    fg.ellipse(27, 11, 6, 3, PAL.rosaHairHi);
    fg.rect(13, 13, 4, 11, PAL.rosaHairSh);
    fg.rect(31, 13, 4, 11, PAL.rosaHair);
    fg.rect(16, 12, 6, 4, PAL.rosaHair);
    fg.rect(25, 11, 6, 4, PAL.rosaHairHi);
  } else if (key === 'maruxa') {
    // Navy raincoat + warm ochre Galician headscarf + wicker basket edge
    fg.ellipse(24, 42, 16, 11, PAL.navy);
    fg.ellipse(29, 41, 8, 8, PAL.navyHi);
    fg.ellipse(15, 42, 6, 9, PAL.navySh);
    fg.rect(17, 31, 14, 4, PAL.navyHi);
    fg.vline(23, 35, 11, PAL.navySh);
    fg.px(25, 38, PAL.goldHi);
    fg.px(25, 42, PAL.gold);
    // Warm amber headscarf framing silver hair
    fg.ellipse(24, 13, 11, 7, PAL.maruxaScarf);
    fg.ellipse(27, 10, 7, 3, PAL.maruxaScarfHi);
    fg.rect(12, 14, 5, 16, PAL.maruxaScarfSh);
    fg.rect(31, 14, 5, 16, PAL.maruxaScarf);
    fg.rect(16, 28, 16, 4, PAL.maruxaScarfHi);
    fg.hline(17, 14, 14, PAL.maruxaHair);
    fg.hline(19, 14, 9, PAL.maruxaHairHi);
    // Tiny woven basket corner motif
    fg.rect(35, 35, 8, 9, PAL.wicker);
    fg.hline(35, 37, 8, PAL.wickerSh);
    fg.hline(35, 40, 8, PAL.wickerSh);
    fg.hline(35, 43, 8, PAL.wickerSh);
    fg.hline(36, 34, 6, PAL.wickerHi);
  } else if (key === 'loteira') {
    // Official Loterías royal-blue blazer + crisp white blouse + witch-hat/star gold brooch + golden décimo
    fg.ellipse(24, 42, 16, 11, PAL.loteriaBlue);
    fg.ellipse(29, 41, 8, 8, PAL.loteriaBlueHi);
    fg.ellipse(15, 42, 6, 9, PAL.loteriaBlueSh);
    // Crisp white blouse V-front inside blazer
    fg.rect(19, 30, 10, 5, PAL.blouseHi);
    fg.rect(20, 35, 8, 10, PAL.blouse);
    fg.vline(24, 34, 11, PAL.blouseHi);
    fg.px(20, 39, PAL.blouseSh);
    fg.px(27, 39, PAL.blouseSh);
    // Blazer lapel V-framing
    fg.line(17, 31, 22, 43, PAL.loteriaBlueHi);
    fg.line(16, 32, 21, 44, PAL.loteriaBlueSh);
    fg.line(31, 31, 26, 43, PAL.loteriaBlueHi);
    fg.line(32, 32, 27, 44, PAL.loteriaBlueSh);
    fg.px(23, 44, PAL.ticketGoldHi);
    // Golden witch-hat / lucky star brooch on right lapel
    fg.px(30, 34, PAL.ticketGoldHi);
    fg.hline(29, 35, 3, PAL.ticketGold);
    fg.hline(28, 36, 5, PAL.ticketGoldHi);
    fg.px(30, 35, PAL.ticketGoldHi);
    fg.px(31, 37, PAL.ticketGoldSh);
    // Tiny sparkle near brooch
    fg.px(28, 33, PAL.ticketGoldHi);
    // Warm smiling expression
    fg.px(21, 25, PAL.smileLip);
    fg.hline(22, 26, 4, PAL.smileLip);
    fg.px(26, 25, PAL.smileLip);
    fg.px(19, 24, PAL.blush);
    fg.px(28, 24, PAL.blush);
    // Warm wavy chestnut hair framing face
    fg.ellipse(24, 13, 11, 6, PAL.carmeHair);
    fg.ellipse(27, 11, 6, 3, PAL.carmeHairHi);
    fg.rect(13, 13, 4, 13, PAL.carmeHairSh);
    fg.rect(31, 13, 4, 13, PAL.carmeHair);
    fg.rect(16, 11, 5, 5, PAL.carmeHair);
    fg.rect(25, 11, 6, 5, PAL.carmeHairHi);
    fg.px(13, 25, PAL.carmeHair);
    fg.px(33, 25, PAL.carmeHairHi);
    // Golden lottery ticket (décimo) peeking at bottom-right corner
    fg.rect(35, 31, 9, 13, PAL.ticketGold);
    fg.hline(35, 31, 9, PAL.ticketGoldHi);
    fg.hline(35, 43, 9, PAL.ticketGoldSh);
    fg.vline(43, 31, 13, PAL.ticketGoldSh);
    fg.rect(36, 33, 7, 3, PAL.loteriaBlue);
    fg.rect(36, 36, 7, 4, PAL.blouseHi);
    fg.px(37, 34, PAL.ticketGoldHi);
    fg.px(39, 34, PAL.ticketGoldHi);
    fg.px(41, 34, PAL.ticketGoldHi);
    fg.hline(37, 38, 5, PAL.loteriaBlue);
    fg.hline(37, 41, 5, PAL.ticketRed);
  } else if (key === 'chari') {
    // Cozy terracotta cardigan/rain jacket + cream scarf + dark slate inner tee
    fg.ellipse(24, 42, 16, 11, PAL.chariCoat);
    fg.ellipse(29, 41, 8, 9, PAL.chariCoatHi);
    fg.ellipse(15, 42, 6, 9, PAL.chariCoatSh);
    fg.rect(19, 34, 10, 12, PAL.chariTee);
    fg.vline(24, 34, 11, PAL.chariTeeHi);
    fg.line(18, 34, 20, 44, PAL.chariCoatSh);
    fg.line(30, 34, 28, 44, PAL.chariCoatHi);
    // Warm cream scarf wrapped snugly with loose hanging end
    fg.rect(16, 30, 16, 5, PAL.chariScarf);
    fg.hline(17, 30, 14, PAL.chariScarfHi);
    fg.hline(16, 34, 16, PAL.chariScarfSh);
    fg.rect(25, 34, 5, 10, PAL.chariScarf);
    fg.vline(29, 34, 9, PAL.chariScarfHi);
    fg.hline(25, 43, 5, PAL.chariScarfSh);
    fg.px(26, 44, PAL.chariScarfHi);
    fg.px(28, 44, PAL.chariScarfHi);
    // Gentle coat button
    fg.px(19, 39, PAL.chariScarfHi);
    fg.px(19, 43, PAL.chariScarf);
    // Warm friendly smile
    fg.px(21, 25, PAL.smileLip);
    fg.hline(22, 26, 4, PAL.smileLip);
    fg.px(26, 25, PAL.smileLip);
    // Distinct media melena moreno (#2e1f1b / #47312a / #5e4238) down to shoulders
    fg.ellipse(24, 11, 11, 5, PAL.chariHair);
    fg.ellipse(27, 9, 6, 3, PAL.chariHairHi);
    // Left shoulder-length framing cascade
    fg.rect(12, 12, 5, 22, PAL.chariHairSh);
    fg.rect(14, 13, 3, 20, PAL.chariHair);
    fg.rect(10, 26, 5, 9, PAL.chariHairSh);
    fg.hline(10, 35, 6, PAL.chariHairSh);
    // Right shoulder-length framing cascade
    fg.rect(31, 12, 5, 22, PAL.chariHair);
    fg.rect(31, 13, 2, 20, PAL.chariHairHi);
    fg.rect(33, 26, 5, 9, PAL.chariHair);
    fg.rect(35, 27, 3, 8, PAL.chariHairSh);
    fg.hline(32, 35, 6, PAL.chariHairSh);
    // Soft parted forehead bangs
    fg.rect(16, 11, 6, 5, PAL.chariHair);
    fg.rect(24, 10, 7, 5, PAL.chariHairHi);
    fg.vline(22, 9, 5, PAL.chariHairSh);
  } else if (key === 'suso') {
    // Friendly warm olive-brown tweed jacket + light open-collar shirt + pocket square
    fg.ellipse(24, 42, 16, 11, PAL.tweed);
    fg.ellipse(29, 41, 8, 9, PAL.tweedHi);
    fg.ellipse(15, 42, 6, 9, PAL.tweedSh);
    // Tweed weave flecks
    for (const [tx, ty] of [
      [13, 38],
      [16, 42],
      [31, 38],
      [34, 41],
      [11, 43],
      [29, 44],
    ]) {
      fg.px(tx, ty, PAL.tweedFleck);
    }
    // Crisp light shirt V-front & collar
    fg.rect(19, 30, 10, 6, PAL.susoShirtHi);
    fg.rect(20, 35, 8, 10, PAL.susoShirt);
    fg.vline(24, 34, 11, PAL.susoShirtHi);
    fg.px(23, 38, PAL.susoShirtSh);
    fg.px(23, 42, PAL.susoShirtSh);
    // Tweed jacket lapels & horn buttons
    fg.line(17, 31, 21, 43, PAL.tweedHi);
    fg.line(16, 32, 20, 44, PAL.tweedSh);
    fg.line(31, 31, 27, 43, PAL.tweedHi);
    fg.line(32, 32, 28, 44, PAL.tweedSh);
    fg.px(21, 43, PAL.tweedDk);
    fg.px(26, 43, PAL.tweedDk);
    // Folded cream pocket square
    fg.rect(30, 38, 5, 2, PAL.susoShirtHi);
    fg.hline(30, 40, 5, PAL.tweedDk);
    // Distinct shiny bald top of head (bare skin dome up to y=9, above eyes at y=18..21)
    fg.ellipse(24, 13, 9, 4, PAL.skin);
    fg.ellipse(27, 11, 5, 2, PAL.skinHi);
    fg.hline(25, 10, 4, PAL.skinShine);
    fg.hline(26, 11, 3, PAL.skinShine);
    fg.vline(16, 12, 5, PAL.skinSh);
    // Neat white/silver side hair fringe (un pouco de pelo branco) around ears & temples
    fg.rect(13, 16, 3, 9, PAL.susoHairSh);
    fg.rect(14, 17, 2, 6, PAL.susoHair);
    fg.px(14, 15, PAL.susoHair);
    fg.px(15, 24, PAL.susoHairDk);
    fg.rect(32, 16, 3, 9, PAL.susoHair);
    fg.rect(33, 17, 2, 6, PAL.susoHairHi);
    fg.px(33, 15, PAL.susoHairHi);
    fg.px(32, 24, PAL.susoHairSh);
    // Friendly silver-white eyebrows cleanly above eyes (eyes at y=18..21)
    fg.hline(17, 16, 5, PAL.susoHair);
    fg.hline(26, 16, 5, PAL.susoHairHi);
    // Warm friendly smile
    fg.px(21, 25, PAL.skinDk);
    fg.hline(22, 26, 4, PAL.skinDk);
    fg.px(26, 25, PAL.skinDk);
  } else {
    // Alba — sea-teal spa doctor cloak + cream tunic + brass clasp
    fg.ellipse(24, 42, 16, 11, PAL.teal);
    fg.ellipse(29, 41, 8, 8, PAL.tealHi);
    fg.ellipse(15, 42, 6, 9, PAL.tealSh);
    fg.rect(20, 32, 8, 14, PAL.tunicAlbaHi);
    fg.rect(17, 30, 14, 4, PAL.teal);
    fg.hline(18, 30, 12, PAL.tealHi);
    fg.rect(22, 33, 4, 3, PAL.gold);
    fg.px(23, 33, PAL.goldHi);
    // Auburn hair
    fg.ellipse(24, 13, 11, 6, PAL.albaHair);
    fg.ellipse(27, 11, 6, 3, PAL.albaHairHi);
    fg.rect(13, 13, 4, 14, PAL.albaHairSh);
    fg.rect(31, 13, 4, 14, PAL.albaHair);
    fg.rect(16, 12, 6, 5, PAL.albaHair);
    fg.rect(25, 11, 6, 5, PAL.albaHairHi);
  }

  fg.applyOutline(OUTLINE_DARK, 1);

  // Composite bust inside portrait frame (clip strictly inside border)
  for (let y = 3; y < S - 3; y++) {
    for (let x = 3; x < S - 3; x++) {
      const c = fg.color[fg.idx(x, y)];
      if (c !== null) g.px(x, y, c);
    }
  }

  const { canvas, ctx } = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  g.blitToImageData(img.data, null, 0, 0, S);
  ctx.putImageData(img, 0, 0);

  const url = canvas.toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}

// ============================================================================
// ENEMY SPRITE DRAWING (32×32 normal, 48×48 boss, 2 animated frames side-by-side)
// ============================================================================

function drawTrasnoFrame(frame) {
  const g = new PixelGrid(32, 32);
  const bob = frame === 1 ? -1 : 0;

  // Pointed red Galician cap (pucho) flopping slightly differently per frame
  const tipX = frame === 0 ? 22 : 24;
  g.line(13, 4 + bob, tipX, 7 + bob, PAL.redCapHi);
  g.line(14, 5 + bob, tipX - 1, 9 + bob, PAL.redCap);
  g.ellipse(15, 9 + bob, 6, 4, PAL.redCap);
  g.hline(12, 6 + bob, 6, PAL.redCapHi);
  g.hline(9, 12 + bob, 13, PAL.redCapSh);
  g.px(tipX, 8 + bob, PAL.redCapSh);

  // Mischievous imp ears & shadowy face
  g.rect(7, 13 + bob, 3, 2, PAL.impSkin);
  g.rect(22, 13 + bob, 3, 2, PAL.impSkinHi);
  g.ellipse(16, 15 + bob, 6, 4, PAL.impSkinSh);
  g.ellipse(16, 14 + bob, 5, 3, OUTLINE_DARK);

  // Glowing yellow eyes & grin
  g.glow(13, 14 + bob, PAL.eyeYellow);
  g.glow(14, 14 + bob, PAL.eyeYellowCore);
  g.glow(18, 14 + bob, PAL.eyeYellow);
  g.glow(19, 14 + bob, PAL.eyeYellowCore);
  g.px(14, 16 + bob, PAL.eyeYellow);
  g.px(15, 17 + bob, PAL.eyeYellow);
  g.px(16, 17 + bob, PAL.eyeYellow);
  g.px(17, 16 + bob, PAL.eyeYellow);

  // Tattered moss raincoat cloak
  g.rect(9, 18 + bob, 14, 6, PAL.moss);
  g.rect(7, 22 + bob, 18, 4, PAL.moss);
  g.vline(21, 18 + bob, 5, PAL.mossHi);
  g.vline(23, 22 + bob, 4, PAL.mossHi);
  g.vline(9, 18 + bob, 5, PAL.mossSh);
  // Tattered cloak hem
  for (let x = 7; x <= 23; x += 3) {
    g.px(x, 26 + bob + ((x + frame) % 2), PAL.mossSh);
  }
  g.px(11, 20 + bob, PAL.mossHi);
  g.px(18, 23 + bob, PAL.mossSh);

  // Imp feet
  g.rect(11, 27 + (frame === 1 ? 1 : 0), 3, 2, PAL.boot);
  g.rect(18, 27 + (frame === 0 ? 1 : 0), 3, 2, PAL.boot);

  // Mischievous claw holding a bright raindrop orb
  g.rect(23, 18 + bob, 3, 2, PAL.impSkin);
  g.glow(25, 15 + bob, PAL.rainDrop);
  g.glow(25, 16 + bob, PAL.rainDrop);
  g.glow(26, 16 + bob, PAL.spiritCyan);
  // Ambient falling rain pixels around the Trasno
  g.glow(6, 8 + frame * 3, PAL.rainDrop);
  g.glow(27, 20 - frame * 3, PAL.rainDrop);
  g.glow(5, 22 + frame * 2, PAL.rainDrop);

  g.applyOutline(OUTLINE_DARK, 1);
  return g;
}

function drawMeigaFrame(frame) {
  const g = new PixelGrid(32, 32);
  const hover = frame === 1 ? -1 : 0;

  // Swirling silver-blue mist base (bretema)
  g.ellipse(16, 26, 10, 3, PAL.mistSh);
  g.ellipse(15 + frame, 25, 8, 2, PAL.mist);
  g.hline(10 - frame, 27, 11, PAL.mistHi);
  g.px(6, 24 - frame, PAL.mistHi);
  g.px(25, 23 + frame, PAL.mist);

  // Tall hooded veil & deep violet robes
  g.ellipse(16, 11 + hover, 7, 7, PAL.witch);
  g.ellipse(18, 9 + hover, 3, 4, PAL.witchHi);
  g.rect(10, 12 + hover, 12, 13, PAL.witch);
  g.rect(8, 20 + hover, 16, 5, PAL.witchSh);
  g.vline(20, 12 + hover, 10, PAL.witchHi);
  g.vline(10, 12 + hover, 11, PAL.witchSh);
  // Flowing silver-mist veil strips
  g.vline(11, 14 + hover, 10, PAL.mist);
  g.vline(19, 14 + hover, 9, PAL.mistSh);
  // Shadowed face under veil
  g.rect(12, 11 + hover, 8, 5, OUTLINE_SPECTRAL);
  // Glowing emerald-violet witch eyes
  g.glow(14, 13 + hover, PAL.emeraldHi);
  g.glow(18, 13 + hover, PAL.violetOrb);

  // Gnarled wooden staff on right with glowing emerald-violet orb
  g.line(25, 9 + hover, 23, 25 + hover, PAL.staffWood);
  g.vline(24, 13 + hover, 6, PAL.staffWoodSh);
  // Staff claw & floating energy orb
  g.px(23, 8 + hover, PAL.staffWood);
  g.px(27, 8 + hover, PAL.staffWood);
  g.glow(25, 6 + hover, frame === 0 ? PAL.emeraldHi : PAL.violetOrbCore);
  g.glow(24, 7 + hover, frame === 0 ? PAL.emerald : PAL.violetOrb);
  g.glow(26, 7 + hover, frame === 0 ? PAL.violetOrb : PAL.emerald);
  g.glow(25, 7 + hover, PAL.spiritCyanCore);
  g.glow(25, 8 + hover, frame === 0 ? PAL.violetOrb : PAL.emeraldHi);

  // Left outstretched sleeve
  g.rect(7, 17 + hover, 4, 3, PAL.witch);
  g.px(6, 18 + hover, PAL.mistHi);

  g.applyOutline(OUTLINE_SPECTRAL, 1);
  return g;
}

function drawMouraFrame(frame) {
  const g = new PixelGrid(32, 32);
  const floatY = frame === 1 ? -1 : 0;

  // Concentric turquoise & gold water ripple rings below
  g.ellipse(16, 26, 11 + frame, 3, PAL.aquaSh);
  g.ellipse(16, 26, 8 - frame, 2, PAL.aqua);
  g.hline(10 + frame, 25, 12 - frame * 2, PAL.aquaHi);
  g.px(7, 27, PAL.mouraGoldHi);
  g.px(24, 27, PAL.mouraGoldHi);

  // Flowing golden hair fanning out behind
  g.ellipse(16, 13 + floatY, 9, 8, PAL.mouraGold);
  g.ellipse(20, 11 + floatY, 4, 5, PAL.mouraGoldHi);
  g.rect(8, 13 + floatY, 4, 11, PAL.mouraGoldSh);
  g.rect(20, 13 + floatY, 4, 11, PAL.mouraGold);

  // Ethereal turquoise silk gown flaring into water foam
  g.rect(11, 16 + floatY, 10, 9, PAL.aqua);
  g.rect(9, 21 + floatY, 14, 4, PAL.aquaHi);
  g.vline(20, 16 + floatY, 6, PAL.aquaHi);
  g.vline(11, 16 + floatY, 8, PAL.aquaSh);
  g.hline(12, 16 + floatY, 8, PAL.mouraGoldHi);
  g.vline(15, 17 + floatY, 7, PAL.aquaDk);
  g.glow(16, 17 + floatY, PAL.mouraGoldHi);

  // Pale river spirit face & golden crown/comb
  g.ellipse(16, 11 + floatY, 4, 4, PAL.mouraSkin);
  g.px(18, 10 + floatY, PAL.mouraSkinHi);
  g.glow(14, 11 + floatY, PAL.aquaHi);
  g.glow(18, 11 + floatY, PAL.aquaHi);
  // Golden diadem
  g.hline(13, 7 + floatY, 7, PAL.mouraGoldHi);
  g.glow(16, 6 + floatY, PAL.aquaHi);
  g.px(13, 6 + floatY, PAL.mouraGold);
  g.px(19, 6 + floatY, PAL.mouraGold);

  // Graceful floating water droplet wisps
  g.glow(7, 17 - frame * 2, PAL.aquaHi);
  g.glow(25, 16 + frame * 2, PAL.mouraGoldHi);
  g.glow(6, 12 + frame, PAL.aquaHi);

  g.applyOutline(OUTLINE_SPECTRAL, 1);
  return g;
}

function drawSantaCompanaFrame(frame) {
  // Final Boss: 48×48 imposing hooded spectral procession figure
  const g = new PixelGrid(48, 48);
  const floatY = frame === 1 ? -1 : 0;

  // Spectral mist pool & tatters beneath feet
  g.ellipse(24, 41, 14, 3, PAL.shroudDk);
  g.ellipse(24, 40, 11 + frame, 2, PAL.shroudSh);
  g.hline(15, 41, 18, PAL.spiritCyan);

  // Tall tattered hooded spectral cloak
  g.ellipse(24, 12 + floatY, 9, 8, PAL.shroud);
  g.ellipse(27, 10 + floatY, 4, 4, PAL.shroudHi);
  g.rect(14, 14 + floatY, 20, 18, PAL.shroud);
  g.rect(12, 26 + floatY, 24, 12, PAL.shroudSh);
  // Luminous cyan spectral rim light along right edge
  g.vline(33, 15 + floatY, 12, PAL.shroudHi);
  g.vline(35, 26 + floatY, 9, PAL.spiritCyan);
  g.vline(14, 14 + floatY, 18, PAL.shroudDk);
  // Deep hooded folds
  g.vline(19, 17 + floatY, 18, PAL.shroudDk);
  g.vline(28, 17 + floatY, 18, PAL.shroudDk);
  g.vline(24, 20 + floatY, 16, PAL.shroudHi);
  // Tattered bottom shroud tongues
  for (let x = 12; x <= 34; x += 4) {
    const len = 2 + ((x + frame * 2) % 3);
    g.vline(x, 38 + floatY, len, PAL.shroudDk);
    g.px(x + 1, 38 + floatY, PAL.shroud);
  }

  // Shadowed hood void & haunting pale-cyan eyes
  g.ellipse(24, 13 + floatY, 5, 5, OUTLINE_SPECTRAL);
  g.glow(21, 13 + floatY, PAL.spiritCyan);
  g.glow(22, 13 + floatY, PAL.spiritCyanCore);
  g.glow(26, 13 + floatY, PAL.spiritCyan);
  g.glow(27, 13 + floatY, PAL.spiritCyanCore);

  // Left skeletal hand gripping tall ancient Galician processional cross
  g.rect(8, 22 + floatY, 4, 3, PAL.bone);
  g.vline(9, 7 + floatY, 32, PAL.boneSh);
  g.vline(10, 7 + floatY, 32, PAL.boneHi);
  g.hline(4, 13 + floatY, 12, PAL.boneHi);
  g.hline(4, 14 + floatY, 12, PAL.bone);
  // Luminous silver-cyan cross emblem halo
  g.glow(9, 12 + floatY, PAL.spiritCyan);
  g.glow(10, 12 + floatY, PAL.spiritCyanCore);
  g.glow(9, 13 + floatY, PAL.spiritCyanCore);
  g.glow(10, 13 + floatY, PAL.spiritCyanCore);
  g.glow(7, 13 + floatY, PAL.spiritCyan);
  g.glow(12, 13 + floatY, PAL.spiritCyan);

  // Right skeletal hand holding glowing bone-candle (vela de osos)
  g.rect(35, 22 + floatY, 4, 3, PAL.bone);
  g.rect(37, 15 + floatY, 3, 9, PAL.bone);
  g.vline(39, 15 + floatY, 9, PAL.boneHi);
  // Candle melted wax drip
  g.px(36, 16 + floatY, PAL.boneHi);
  g.px(36, 17 + floatY, PAL.bone);
  // Glowing golden-amber bone-candle flame
  const fShift = frame === 1 ? -1 : 0;
  g.glow(38 + fShift, 10 + floatY, PAL.candleFlameRim);
  g.glow(38, 11 + floatY, PAL.candleFlame);
  g.glow(37, 12 + floatY, PAL.candleFlameRim);
  g.glow(39, 12 + floatY, PAL.candleFlameRim);
  g.glow(38, 12 + floatY, PAL.candleFlameCore);
  g.glow(38, 13 + floatY, PAL.candleFlame);
  g.glow(37, 13 + floatY, PAL.candleFlame);
  g.glow(39, 13 + floatY, PAL.candleFlame);
  g.glow(38, 14 + floatY, PAL.candleFlameRim);

  // Orbiting spectral soul wisps (ánimas)
  g.glow(5, 28 - frame * 2, PAL.spiritCyan);
  g.glow(6, 27 - frame * 2, PAL.spiritCyanCore);
  g.glow(42, 27 + frame * 2, PAL.candleFlame);
  g.glow(43, 28 + frame * 2, PAL.spiritCyan);
  g.glow(18, 4 + frame, PAL.spiritCyan);
  g.glow(31, 5 - frame, PAL.spiritCyan);

  g.applyOutline(OUTLINE_SPECTRAL, 1);
  return g;
}

const ENEMY_CONFIGS = {
  trasno: {
    size: 32,
    worldW: 1.5,
    worldH: 1.5,
    shadowR: 0.56,
    drawFrame: drawTrasnoFrame,
  },
  meiga: {
    size: 32,
    worldW: 1.85,
    worldH: 1.85,
    shadowR: 0.65,
    drawFrame: drawMeigaFrame,
  },
  moura: {
    size: 32,
    worldW: 1.85,
    worldH: 1.85,
    shadowR: 0.72,
    drawFrame: drawMouraFrame,
  },
  santa_compana: {
    size: 48,
    worldW: 2.85,
    worldH: 2.85,
    shadowR: 1.05,
    drawFrame: drawSantaCompanaFrame,
  },
};

function buildEnemySheetData(enemyKey) {
  const key = ENEMY_CONFIGS[enemyKey] ? enemyKey : 'trasno';
  if (enemySheetCache.has(key)) return enemySheetCache.get(key);

  const cfg = ENEMY_CONFIGS[key];
  const s = cfg.size;
  const sheetW = s * 2;
  const sheetH = s;
  const { canvas: colorCanvas, ctx: colorCtx } = makeCanvas(sheetW, sheetH);
  const { canvas: emCanvas, ctx: emCtx } = makeCanvas(sheetW, sheetH);

  const colorImg = colorCtx.createImageData(sheetW, sheetH);
  const emImg = emCtx.createImageData(sheetW, sheetH);

  const f0 = cfg.drawFrame(0);
  const f1 = cfg.drawFrame(1);
  f0.blitToImageData(colorImg.data, emImg.data, 0, 0, sheetW);
  f1.blitToImageData(colorImg.data, emImg.data, s, 0, sheetW);

  colorCtx.putImageData(colorImg, 0, 0);
  emCtx.putImageData(emImg, 0, 0);

  // Integer 4x scaled single-frame crisp battle UI image URL
  const scale = 4;
  const { canvas: bCanvas, ctx: bCtx } = makeCanvas(s * scale, s * scale);
  bCtx.imageSmoothingEnabled = false;
  bCtx.drawImage(colorCanvas, 0, 0, s, s, 0, 0, s * scale, s * scale);
  const battleImageUrl = bCanvas.toDataURL('image/png');
  enemyBattleUrlCache.set(key, battleImageUrl);

  const entry = { key, cfg, colorCanvas, emCanvas, battleImageUrl };
  enemySheetCache.set(key, entry);
  return entry;
}

// ============================================================================
// PUBLIC API
// ============================================================================

export function createCharacterSprite(characterKey = 'brais') {
  const sheet = buildCharacterSheetData(characterKey);
  const portraitUrl = buildPortraitUrl(sheet.key);

  const texture = configurePixelTexture(new THREE.CanvasTexture(sheet.colorCanvas), true);
  texture.repeat.set(1 / 4, 1 / 4);
  texture.offset.set(0, 1 - 1 / 4); // row 0 (down), col 0 (idle)

  let emTexture = null;
  if (sheet.hasEmissive) {
    emTexture = configurePixelTexture(new THREE.CanvasTexture(sheet.emCanvas), true);
    emTexture.repeat.set(1 / 4, 1 / 4);
    emTexture.offset.set(0, 1 - 1 / 4);
  }

  const geometry = new THREE.PlaneGeometry(1.5, 2.0);
  geometry.translate(0, 1.0, 0);

  const matOpts = {
    map: texture,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  };
  if (emTexture) {
    matOpts.emissive = new THREE.Color(0xffffff);
    matOpts.emissiveMap = emTexture;
    matOpts.emissiveIntensity = 1.6;
  }

  const material = new THREE.MeshStandardMaterial(matOpts);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.name = `char_${sheet.key}`;
  mesh.userData = { characterKey: sheet.key, isSprite: true };

  addContactShadow(mesh, 0.58);

  let currentRow = 0;
  let currentCol = 0;
  let animTime = 0;

  function setState(dir = 0, isMoving = false, dt = 0) {
    let row = 0;
    if (typeof dir === 'number') {
      row = Math.max(0, Math.min(3, Math.floor(dir)));
    } else if (typeof dir === 'string') {
      row = DIR_MAP[dir.toLowerCase()] ?? 0;
    }

    let col = 0;
    if (isMoving) {
      animTime += Math.max(0, dt || 0);
      col = Math.floor(animTime * 7.5) % 4;
    } else {
      animTime = 0;
      col = 0;
    }

    if (row !== currentRow || col !== currentCol) {
      currentRow = row;
      currentCol = col;
      const ox = col / 4;
      const oy = 1 - (row + 1) / 4;
      texture.offset.set(ox, oy);
      if (emTexture) emTexture.offset.set(ox, oy);
    }

    // Subtle warm lantern flicker for Brais
    if (emTexture && sheet.key === 'brais') {
      material.emissiveIntensity = 1.45 + Math.sin(performance.now() * 0.008) * 0.25;
    }
  }

  return {
    mesh,
    texture,
    portraitUrl,
    setState,
  };
}

export function createEnemySprite(enemyKey = 'trasno') {
  const sheet = buildEnemySheetData(enemyKey);
  const { cfg } = sheet;

  const texture = configurePixelTexture(new THREE.CanvasTexture(sheet.colorCanvas), true);
  texture.repeat.set(0.5, 1);
  texture.offset.set(0, 0);

  const emTexture = configurePixelTexture(new THREE.CanvasTexture(sheet.emCanvas), true);
  emTexture.repeat.set(0.5, 1);
  emTexture.offset.set(0, 0);

  const geometry = new THREE.PlaneGeometry(cfg.worldW, cfg.worldH);
  geometry.translate(0, cfg.worldH * 0.5, 0);

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: emTexture,
    emissiveIntensity: sheet.key === 'santa_compana' ? 1.85 : 1.5,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.name = `enemy_${sheet.key}`;
  mesh.userData = { enemyKey: sheet.key, isSprite: true };

  addContactShadow(mesh, cfg.shadowR);

  let animTime = 0;
  let currentFrame = 0;

  function update(dt = 0) {
    animTime += Math.max(0, dt || 0);
    const frame = Math.floor(animTime * 2.4) % 2;
    if (frame !== currentFrame) {
      currentFrame = frame;
      const ox = frame * 0.5;
      texture.offset.set(ox, 0);
      emTexture.offset.set(ox, 0);
    }
    const baseEm = sheet.key === 'santa_compana' ? 1.85 : 1.5;
    material.emissiveIntensity = baseEm + Math.sin(animTime * 4.5) * 0.25;
  }

  return {
    mesh,
    texture,
    battleImageUrl: sheet.battleImageUrl,
    update,
  };
}
