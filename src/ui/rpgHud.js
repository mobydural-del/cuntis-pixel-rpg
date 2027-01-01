// Authentic Pixel-Art JRPG HUD for "O Segredo das Termas — Cuntis HD-2D Pixel RPG"
// Mounts cleanly inside #rpg-ui with zero overlap over center gameplay.

import { ITEMS } from '../rpg/storyAndQuests.js';

function el(tag, className = '', attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (k === 'text') {
      node.textContent = v;
    } else if (k === 'type') {
      node.type = v;
    } else {
      node.setAttribute(k, String(v));
    }
  });
  return node;
}

// ============================================================================
// Crisp built-in fallback pixel art (portraits, enemies, items)
// Automatically replaced whenever caller supplies an image/canvas/dataURL.
// ============================================================================
const fallbackCache = new Map();

function makePixelCanvas(size, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  return canvas.toDataURL('image/png');
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function getFallbackPortrait(key = 'brais') {
  const cacheKey = `portrait:${key}`;
  if (fallbackCache.has(cacheKey)) return fallbackCache.get(cacheKey);

  const palettes = {
    brais: { bg: '#1c263b', hair: '#3b281c', skin: '#f0c8a0', cloak: '#2c5a63', accent: '#f2c75a' },
    carmela: { bg: '#272030', hair: '#c9ccd4', skin: '#eac29e', cloak: '#6b3342', accent: '#d6b26d' },
    xose: { bg: '#1d2730', hair: '#4a4e57', skin: '#ecc3a0', cloak: '#2d3b54', accent: '#b8c4d9' },
    sabela: { bg: '#2d1e1b', hair: '#6e321f', skin: '#f2caa3', cloak: '#8c3b2f', accent: '#f0c975' },
    anton: { bg: '#1f212e', hair: '#d7dbe3', skin: '#e8c19e', cloak: '#2b2d38', accent: '#f5d473' },
    alba: { bg: '#192a2e', hair: '#2e2420', skin: '#f1ccb0', cloak: '#cad6df', accent: '#5db8c9' },
  };
  const p = palettes[key] || palettes.brais;

  const url = makePixelCanvas(20, (c) => {
    px(c, 0, 0, 20, 20, p.bg);
    px(c, 1, 1, 18, 18, '#141a26');
    px(c, 2, 2, 16, 16, p.bg);
    // Cloak shoulders
    px(c, 3, 14, 14, 6, p.cloak);
    px(c, 6, 14, 8, 6, p.accent);
    if (key === 'anton') {
      px(c, 7, 14, 6, 2, '#f2f4f8');
      px(c, 9, 16, 2, 4, p.accent);
    } else if (key === 'brais') {
      px(c, 5, 13, 10, 7, p.cloak);
      px(c, 13, 12, 4, 6, p.accent); // brass lantern glint
      px(c, 14, 14, 2, 3, '#fff3b8');
    } else {
      px(c, 5, 14, 10, 6, p.cloak);
      px(c, 8, 14, 4, 2, p.accent);
    }
    // Neck & face
    px(c, 8, 12, 4, 3, '#d3a682');
    px(c, 6, 5, 8, 8, p.skin);
    px(c, 5, 6, 1, 5, p.skin);
    px(c, 14, 6, 1, 5, p.skin);
    // Hair / headwear
    px(c, 5, 3, 10, 3, p.hair);
    px(c, 5, 6, 1, 3, p.hair);
    px(c, 14, 6, 1, 3, p.hair);
    if (key === 'carmela' || key === 'sabela') {
      px(c, 4, 3, 12, 2, p.accent);
    }
    // Eyes & expression
    px(c, 7, 8, 2, 2, '#1c1d24');
    px(c, 11, 8, 2, 2, '#1c1d24');
    px(c, 7, 8, 1, 1, '#ffffff');
    px(c, 11, 8, 1, 1, '#ffffff');
    px(c, 8, 11, 4, 1, '#9e6253');
  });

  fallbackCache.set(cacheKey, url);
  return url;
}

function getFallbackEnemySprite(key = 'trasno') {
  const cacheKey = `enemy:${key}`;
  if (fallbackCache.has(cacheKey)) return fallbackCache.get(cacheKey);

  const url = makePixelCanvas(28, (c) => {
    if (key === 'santa_compana') {
      // Hooded spectral procession bearer with glowing candle
      px(c, 8, 3, 12, 5, '#463761');
      px(c, 6, 7, 16, 18, '#2b223d');
      px(c, 8, 9, 12, 16, '#181226');
      px(c, 10, 8, 8, 5, '#0b0814');
      // Glowing eyes
      px(c, 11, 10, 2, 1, '#b6f7ff');
      px(c, 15, 10, 2, 1, '#b6f7ff');
      // Pale shroud hem
      px(c, 6, 23, 3, 3, '#6e5c94');
      px(c, 12, 24, 4, 3, '#6e5c94');
      px(c, 19, 23, 3, 3, '#6e5c94');
      // Procession candle & flame
      px(c, 21, 12, 2, 9, '#ebe3cf');
      px(c, 20, 8, 4, 4, '#ffd966');
      px(c, 21, 6, 2, 3, '#fff7cc');
      px(c, 4, 11, 2, 6, '#e2e8f5');
      px(c, 2, 13, 6, 2, '#e2e8f5'); // wooden cross
    } else if (key === 'meiga') {
      // Mist witch with dark cloak & herbal glow
      px(c, 9, 2, 10, 4, '#1b2030');
      px(c, 6, 6, 16, 3, '#2e3852');
      px(c, 9, 9, 10, 7, '#a8b8c9');
      px(c, 11, 11, 2, 2, '#78ffba');
      px(c, 15, 11, 2, 2, '#78ffba');
      px(c, 7, 16, 14, 10, '#2a334a');
      px(c, 10, 17, 8, 9, '#495b7a');
      px(c, 20, 8, 2, 18, '#6e4e35');
      px(c, 19, 6, 4, 3, '#78ffba');
    } else if (key === 'moura') {
      // Spring spirit guardian with shimmering gold comb & water veil
      px(c, 8, 4, 12, 6, '#2a728a');
      px(c, 10, 3, 8, 2, '#f2cc6b');
      px(c, 9, 9, 10, 7, '#c2e6f0');
      px(c, 11, 11, 2, 2, '#1c4054');
      px(c, 15, 11, 2, 2, '#1c4054');
      px(c, 7, 16, 14, 9, '#3ca0bf');
      px(c, 6, 21, 16, 5, '#68d0eb');
      px(c, 20, 14, 3, 3, '#ffe078');
    } else {
      // Trasno do Río — red cap goblin sprite
      px(c, 9, 4, 10, 5, '#b8353b');
      px(c, 12, 2, 5, 3, '#d9484f');
      px(c, 8, 9, 12, 7, '#709e69');
      px(c, 6, 10, 2, 3, '#709e69');
      px(c, 20, 10, 2, 3, '#709e69');
      px(c, 10, 11, 2, 2, '#fff078');
      px(c, 16, 11, 2, 2, '#fff078');
      px(c, 8, 16, 12, 8, '#4f3a29');
      px(c, 9, 24, 4, 3, '#2d241c');
      px(c, 15, 24, 4, 3, '#2d241c');
    }
  });

  fallbackCache.set(cacheKey, url);
  return url;
}

function getFallbackItemIcon(itemId) {
  const cacheKey = `item:${itemId}`;
  if (fallbackCache.has(cacheKey)) return fallbackCache.get(cacheKey);

  const url = makePixelCanvas(16, (c) => {
    if (itemId === 'caldo') {
      px(c, 3, 8, 10, 5, '#9b5a34');
      px(c, 2, 7, 12, 2, '#d6b26d');
      px(c, 4, 7, 8, 2, '#7db856');
      px(c, 5, 4, 1, 2, '#e8eef5');
      px(c, 10, 3, 1, 3, '#e8eef5');
    } else if (itemId === 'agua_termal') {
      px(c, 6, 2, 4, 2, '#8c6239');
      px(c, 5, 4, 6, 2, '#c8e4f0');
      px(c, 4, 6, 8, 8, '#4da8c9');
      px(c, 5, 7, 2, 5, '#9ee6ff');
      px(c, 5, 13, 6, 1, '#266b85');
    } else if (itemId === 'sal_gruesa') {
      px(c, 4, 10, 8, 4, '#cfd9e8');
      px(c, 5, 6, 6, 4, '#eef4ff');
      px(c, 7, 4, 2, 2, '#ffffff');
      px(c, 2, 12, 2, 2, '#eef4ff');
      px(c, 12, 11, 2, 2, '#dce6f7');
    } else if (itemId === 'plano_mananciais') {
      px(c, 2, 3, 12, 10, '#dec58c');
      px(c, 3, 4, 10, 8, '#efe0b4');
      px(c, 4, 6, 8, 1, '#3e77a6');
      px(c, 5, 8, 5, 1, '#3e77a6');
      px(c, 10, 9, 2, 2, '#c44545');
    } else if (itemId === 'aceite_bendito') {
      px(c, 6, 2, 4, 2, '#d6b26d');
      px(c, 5, 4, 6, 2, '#ffe89c');
      px(c, 4, 6, 8, 8, '#e3ac34');
      px(c, 5, 7, 2, 5, '#fff4bd');
      px(c, 7, 9, 2, 2, '#fff9db');
    } else {
      px(c, 4, 4, 8, 8, '#d6b26d');
    }
  });

  fallbackCache.set(cacheKey, url);
  return url;
}

function mountVisualSource(container, source, altText = '') {
  container.innerHTML = '';
  if (!source) return;

  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    source.classList.add('pixel-art');
    container.appendChild(source);
    return;
  }
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    source.classList.add('pixel-art');
    if (altText) source.alt = altText;
    container.appendChild(source);
    return;
  }
  if (typeof source === 'string') {
    const img = document.createElement('img');
    img.src = source;
    img.alt = altText;
    img.className = 'pixel-art';
    img.draggable = false;
    container.appendChild(img);
  }
}

export function createRPGHUD(callbacks = {}) {
  const root = document.getElementById('rpg-ui') || (() => {
    const fallback = el('div', '', { id: 'rpg-ui' });
    document.body.appendChild(fallback);
    return fallback;
  })();

  root.innerHTML = '';

  const portraitRegistry = new Map();
  let heroPortraitSource = null;
  let currentMuted = false;
  let currentGold = 45;
  let toastTimer = null;

  // --- Pantalla de Título ---
  const titleOverlay = el('div', 'rpg-title-overlay');
  const titleCard = el('div', 'rpg-panel rpg-title-card');
  const titleEyebrow = el('div', 'rpg-title-eyebrow', { text: 'Cuntis · Galicia' });
  const titleMain = el('h1', 'rpg-title-main', { text: 'O Segredo das Termas' });
  const titleSub = el('div', 'rpg-title-sub', { text: 'Cuntis HD-2D Pixel RPG' });
  const titleDivider = el('div', 'rpg-title-divider');
  const titleRain = el('p', 'rpg-title-rain', {
    text: 'Baixo o orballo, as augas termais arrefriaron e as candeas vagan á beira do Río Gallo...',
  });
  const startBtn = el('button', 'rpg-btn rpg-btn-gold rpg-title-start', {
    type: 'button',
    text: 'Comezar Aventura',
    title: 'Comezar a partida (Enter / Espazo)',
  });
  const titleControls = el('div', 'rpg-title-controls', {
    text: 'WASD / Frechas: Moverse · E / Clic: Interactuar · I: Mochila · M: Son · C: Cámara',
  });
  titleCard.append(titleEyebrow, titleMain, titleSub, titleDivider, titleRain, startBtn, titleControls);
  titleOverlay.appendChild(titleCard);

  // --- Tarxeta do Heroe (Superior Esquerda) ---
  const heroCard = el('section', 'rpg-panel rpg-hero-card rpg-hidden');
  const heroPortraitFrame = el('div', 'rpg-portrait-frame');
  const heroMeta = el('div', 'rpg-hero-meta');
  const heroHeader = el('div', 'rpg-hero-header');
  const heroNameEl = el('span', 'rpg-hero-name', { text: 'Brais' });
  const heroBadgesEl = el('div', 'rpg-hero-badges');
  heroBadgesEl.style.display = 'flex';
  heroBadgesEl.style.alignItems = 'center';
  heroBadgesEl.style.gap = '4px';
  heroBadgesEl.style.flexShrink = '0';

  const heroGoldEl = el('span', 'rpg-hero-gold', {
    text: '45€',
    title: 'Moedas de Brais',
  });
  heroGoldEl.style.fontSize = '10px';
  heroGoldEl.style.fontWeight = '700';
  heroGoldEl.style.padding = '1px 5px';
  heroGoldEl.style.background = '#261e0f';
  heroGoldEl.style.border = '1px solid var(--rpg-gold)';
  heroGoldEl.style.color = 'var(--rpg-gold-bright)';
  heroGoldEl.style.fontVariantNumeric = 'tabular-nums';
  heroGoldEl.style.whiteSpace = 'nowrap';

  const heroLevelEl = el('span', 'rpg-hero-level', {
    text: 'NV 1',
    title: 'Nivel de Brais',
  });
  heroBadgesEl.append(heroGoldEl, heroLevelEl);
  heroHeader.append(heroNameEl, heroBadgesEl);

  const hpRow = el('div', 'rpg-bar-row');
  const hpTrack = el('div', 'rpg-bar-track rpg-bar-track--hp');
  const hpFill = el('div', 'rpg-bar-fill rpg-bar-fill--hp');
  const hpVal = el('span', 'rpg-bar-val', { text: '100/100' });
  hpTrack.appendChild(hpFill);
  hpRow.append(el('span', 'rpg-bar-label', { text: 'HP', title: 'Vida' }), hpTrack, hpVal);

  const lanRow = el('div', 'rpg-bar-row');
  const lanTrack = el('div', 'rpg-bar-track rpg-bar-track--lantern');
  const lanFill = el('div', 'rpg-bar-fill rpg-bar-fill--lantern');
  const lanVal = el('span', 'rpg-bar-val', { text: '60/60' });
  lanTrack.appendChild(lanFill);
  lanRow.append(el('span', 'rpg-bar-label', { text: 'LUZ', title: 'Luz do Farol' }), lanTrack, lanVal);

  const locationBadge = el('div', 'rpg-location-badge', { text: 'Praza da Constitución' });
  heroMeta.append(heroHeader, hpRow, lanRow, locationBadge);
  heroCard.append(heroPortraitFrame, heroMeta);

  // --- Tarxeta de Misión e Ferramentas (Superior Dereita) ---
  const questCard = el('section', 'rpg-panel rpg-quest-card rpg-hidden');
  const questTag = el('div', 'rpg-quest-tag', { text: 'Misión Activa' });
  const questTitle = el('div', 'rpg-quest-title', { text: 'O frío na Praza' });
  const questHint = el('div', 'rpg-quest-hint', { text: 'Fala con Dona Carmela na Praza da Constitución.' });
  const toolsRow = el('div', 'rpg-tools-row');
  const bagBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: 'Mochila',
    title: 'Abrir mochila (I)',
  });
  const mapBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: 'Mapa',
    title: 'Abrir mapa pixel art (M)',
  });
  const zoomOutBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: '−',
    title: 'Afastar cámara (- / roda)',
  });
  const zoomInBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: '+',
    title: 'Achegar cámara (+ / roda)',
  });
  const camBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: 'Cámara',
    title: 'Abrir controis de cámara (frechas / C / R)',
  });
  const audioBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: 'Son',
    title: 'Silenciar son (N)',
  });
  const fsBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: '⛶',
    title: 'Pantalla completa 16:9',
  });
  toolsRow.append(bagBtn, mapBtn, zoomOutBtn, zoomInBtn, camBtn, audioBtn, fsBtn);

  // Collapsible Camera Controls Drawer (Orbit, Tilt, FOV, Preset, Reset)
  const camDrawer = el('div', 'rpg-cam-drawer rpg-hidden');

  const rowOrbit = el('div', 'rpg-cam-row');
  const orbitVal = el('span', '', { text: 'Xiro: 0°' });
  const orbitBtns = el('div', 'rpg-cam-btns');
  const rotLeftBtn = el('button', 'rpg-btn', { type: 'button', text: '↺', title: 'Xirar esquerda (←)' });
  const rotRightBtn = el('button', 'rpg-btn', { type: 'button', text: '↻', title: 'Xirar dereita (→)' });
  orbitBtns.append(rotLeftBtn, rotRightBtn);
  rowOrbit.append(orbitVal, orbitBtns);

  const rowTilt = el('div', 'rpg-cam-row');
  const tiltVal = el('span', '', { text: 'Tilt: 35°' });
  const tiltBtns = el('div', 'rpg-cam-btns');
  const tiltDownBtn = el('button', 'rpg-btn', { type: 'button', text: '▼', title: 'Baixar cámara (↓)' });
  const tiltUpBtn = el('button', 'rpg-btn', { type: 'button', text: '▲', title: 'Subir cámara (↑)' });
  tiltBtns.append(tiltDownBtn, tiltUpBtn);
  rowTilt.append(tiltVal, tiltBtns);

  const rowFov = el('div', 'rpg-cam-row');
  const fovVal = el('span', '', { text: 'FOV: 38°' });
  const fovSlider = el('input', 'rpg-cam-slider');
  fovSlider.type = 'range';
  fovSlider.min = '24';
  fovSlider.max = '78';
  fovSlider.step = '1';
  fovSlider.value = '38';
  rowFov.append(fovVal, fovSlider);

  const rowCamActions = el('div', 'rpg-cam-row');
  const presetBtn = el('button', 'rpg-btn', { type: 'button', text: 'Modo (C)' });
  const resetCamBtn = el('button', 'rpg-btn', { type: 'button', text: 'Centrar (R)' });
  rowCamActions.append(presetBtn, resetCamBtn);

  const camHint = el('div', 'rpg-cam-hint', {
    text: 'WASD/Clic: mover · Frechas/Botón der.: rotar e tilt · Roda: zoom',
  });

  camDrawer.append(rowOrbit, rowTilt, rowFov, rowCamActions, camHint);
  questCard.append(questTag, questTitle, questHint, toolsRow, camDrawer);

  // --- Aviso temporal (Toast) ---
  const toastEl = el('div', 'rpg-panel rpg-toast rpg-hidden');

  // --- Pílula de Interacción (Inferior) ---
  const promptPill = el('button', 'rpg-panel rpg-prompt-pill rpg-hidden', {
    type: 'button',
    title: 'Interactuar (E / Clic)',
  });
  const promptKey = el('span', 'rpg-key-cap', { text: 'E' });
  const promptText = el('span', '', { text: '' });
  promptPill.append(promptKey, promptText);

  // --- Caixa de Diálogo JRPG (Inferior) ---
  const dialogueBox = el('section', 'rpg-panel rpg-dialogue-box rpg-hidden', {
    role: 'dialog',
    'aria-live': 'polite',
  });
  const dialogueSpeaker = el('div', 'rpg-dialogue-speaker', { text: '' });
  const dialogueInner = el('div', 'rpg-dialogue-inner');
  const dialoguePortrait = el('div', 'rpg-portrait-frame rpg-dialogue-portrait');
  const dialogueContent = el('div', 'rpg-dialogue-content');
  const dialogueTextEl = el('p', 'rpg-dialogue-text');
  const dialogueChoicesEl = el('div', 'rpg-dialogue-choices rpg-hidden');
  const dialogueFooter = el('div', 'rpg-dialogue-footer');
  const dialogueHint = el('span', '', { text: 'Espazo / Clic' });
  const dialogueArrow = el('span', 'rpg-dialogue-arrow', { text: '▼' });
  dialogueFooter.append(dialogueHint, dialogueArrow);
  dialogueContent.append(dialogueTextEl, dialogueChoicesEl, dialogueFooter);
  dialogueInner.append(dialoguePortrait, dialogueContent);
  dialogueBox.append(dialogueSpeaker, dialogueInner);

  // --- Modal da Mochila ---
  const invBackdrop = el('div', 'rpg-modal-backdrop rpg-hidden');
  const invModal = el('section', 'rpg-panel rpg-inventory-modal', {
    role: 'dialog',
    'aria-label': 'Mochila',
  });
  const invHeader = el('div', 'rpg-modal-header');
  const invTitle = el('h2', 'rpg-modal-title', { text: 'Mochila de Brais' });
  const invCloseBtn = el('button', 'rpg-btn', {
    type: 'button',
    text: 'Pechar',
    title: 'Pechar mochila (Esc)',
  });
  const invList = el('div', 'rpg-inventory-list');
  invHeader.append(invTitle, invCloseBtn);
  invModal.append(invHeader, invList);
  invBackdrop.appendChild(invModal);

  // --- Superposición de Combate ---
  const battleBackdrop = el('div', 'rpg-battle-backdrop rpg-hidden');
  const battleWindow = el('section', 'rpg-panel rpg-battle-window', {
    role: 'dialog',
    'aria-label': 'Combate',
  });
  const battleStage = el('div', 'rpg-battle-stage');
  const enemyHud = el('div', 'rpg-enemy-hud');
  const enemyTitleRow = el('div', 'rpg-enemy-title-row');
  const enemyNameEl = el('span', 'rpg-enemy-name', { text: '' });
  const enemyBossBadge = el('span', 'rpg-badge rpg-badge--boss rpg-hidden', { text: 'Xefe' });
  const enemyStunBadge = el('span', 'rpg-badge rpg-badge--stun rpg-hidden', { text: 'Atordado' });
  enemyTitleRow.append(enemyNameEl, enemyBossBadge, enemyStunBadge);

  const enemyBarRow = el('div', 'rpg-bar-row');
  const enemyTrack = el('div', 'rpg-bar-track');
  const enemyFill = el('div', 'rpg-bar-fill rpg-bar-fill--enemy');
  const enemyHpVal = el('span', 'rpg-bar-val', { text: '0/0' });
  enemyTrack.appendChild(enemyFill);
  enemyBarRow.append(el('span', 'rpg-bar-label', { text: 'HP', title: 'Vida do inimigo' }), enemyTrack, enemyHpVal);
  enemyHud.append(enemyTitleRow, enemyBarRow);

  const enemySpriteWrap = el('div', 'rpg-enemy-sprite-wrap');
  const enemySpriteBox = el('div', 'rpg-enemy-sprite');
  enemySpriteWrap.appendChild(enemySpriteBox);
  battleStage.append(enemyHud, enemySpriteWrap);

  const battleHeroStrip = el('div', 'rpg-battle-hero-strip');
  const battleHeroId = el('div', 'rpg-battle-hero-id');
  const battleHeroName = el('span', '', { text: 'Brais NV 1' });
  const battleOilBadge = el('span', 'rpg-badge rpg-badge--oil rpg-hidden', { text: 'Aceite ×1.5' });
  const battleGuardBadge = el('span', 'rpg-badge rpg-badge--guard rpg-hidden', { text: 'Garda' });
  battleHeroId.append(battleHeroName, battleOilBadge, battleGuardBadge);

  const bHpRow = el('div', 'rpg-bar-row');
  const bHpTrack = el('div', 'rpg-bar-track rpg-bar-track--hp');
  const bHpFill = el('div', 'rpg-bar-fill rpg-bar-fill--hp');
  const bHpVal = el('span', 'rpg-bar-val', { text: '100/100' });
  bHpTrack.appendChild(bHpFill);
  bHpRow.append(el('span', 'rpg-bar-label', { text: 'HP', title: 'Vida' }), bHpTrack, bHpVal);

  const bLanRow = el('div', 'rpg-bar-row');
  const bLanTrack = el('div', 'rpg-bar-track rpg-bar-track--lantern');
  const bLanFill = el('div', 'rpg-bar-fill rpg-bar-fill--lantern');
  const bLanVal = el('span', 'rpg-bar-val', { text: '60/60' });
  bLanTrack.appendChild(bLanFill);
  bLanRow.append(el('span', 'rpg-bar-label', { text: 'LUZ', title: 'Luz do Farol' }), bLanTrack, bLanVal);
  battleHeroStrip.append(battleHeroId, bHpRow, bLanRow);

  const battleLog = el('div', 'rpg-battle-log');

  const battleCmds = el('div', 'rpg-battle-commands');
  const cmdAttack = el('button', 'rpg-btn', {
    type: 'button',
    title: 'Atacar (1)',
  });
  cmdAttack.append(el('span', '', { text: '1 · Atacar' }), el('span', 'rpg-cmd-sub', { text: 'Golpe físico' }));
  const cmdLantern = el('button', 'rpg-btn rpg-btn-lantern', {
    type: 'button',
    title: 'Luz do Farol (2)',
  });
  const cmdLanternSub = el('span', 'rpg-cmd-sub', { text: '12 Luz' });
  cmdLantern.append(el('span', '', { text: '2 · Luz do Farol' }), cmdLanternSub);
  const cmdBag = el('button', 'rpg-btn', {
    type: 'button',
    title: 'Abrir mochila de combate (3)',
  });
  cmdBag.append(el('span', '', { text: '3 · Mochila' }), el('span', 'rpg-cmd-sub', { text: 'Obxectos' }));
  const cmdDefend = el('button', 'rpg-btn', {
    type: 'button',
    title: 'Defenderse e recargar Luz (4)',
  });
  cmdDefend.append(el('span', '', { text: '4 · Defender' }), el('span', 'rpg-cmd-sub', { text: '+10 Luz' }));
  battleCmds.append(cmdAttack, cmdLantern, cmdBag, cmdDefend);

  const battleItemsBar = el('div', 'rpg-battle-items rpg-hidden');
  const battleContinueRow = el('div', 'rpg-battle-continue rpg-hidden');
  const battleContinueBtn = el('button', 'rpg-btn rpg-btn-gold', {
    type: 'button',
    text: 'Continuar',
    title: 'Continuar (Enter / Espazo)',
  });
  battleContinueRow.appendChild(battleContinueBtn);

  battleWindow.append(
    battleStage,
    battleHeroStrip,
    battleLog,
    battleCmds,
    battleItemsBar,
    battleContinueRow
  );
  battleBackdrop.appendChild(battleWindow);

  root.append(
    heroCard,
    questCard,
    toastEl,
    promptPill,
    dialogueBox,
    invBackdrop,
    battleBackdrop,
    titleOverlay
  );

  // ==========================================================================
  // Estado Interno
  // ==========================================================================
  let dialogueState = null;
  let typewriterTimer = null;
  let typewriterDone = false;
  let currentFullText = '';
  let currentCharIdx = 0;
  let dialogueOpenedAt = 0;

  let invOpen = false;
  let invOnUse = null;
  let lastInvSource = null;

  let battleOpen = false;
  let battleItemMenuOpen = false;
  let latestBattleSnapshot = null;
  let battleActionHandler = null;
  let promptVisibleWanted = false;

  // Initialize hero portrait immediately with crisp fallback
  mountVisualSource(heroPortraitFrame, getFallbackPortrait('brais'), 'Brais');

  function syncPromptVisibility() {
    const blocked =
      !titleOverlay.classList.contains('rpg-hidden') ||
      Boolean(dialogueState) ||
      invOpen ||
      battleOpen;
    promptPill.classList.toggle('rpg-hidden', blocked || !promptVisibleWanted);
  }

  function showTitle() {
    titleOverlay.classList.remove('rpg-hidden');
    heroCard.classList.add('rpg-hidden');
    questCard.classList.add('rpg-hidden');
    syncPromptVisibility();
  }

  function hideTitle() {
    titleOverlay.classList.add('rpg-hidden');
    heroCard.classList.remove('rpg-hidden');
    questCard.classList.remove('rpg-hidden');
    syncPromptVisibility();
  }

  function setHeroPortrait(source) {
    heroPortraitSource = source;
    portraitRegistry.set('brais', source);
    mountVisualSource(heroPortraitFrame, source || getFallbackPortrait('brais'), 'Brais');
  }

  function setMuted(muted) {
    currentMuted = Boolean(muted);
    audioBtn.textContent = currentMuted ? 'Son: NON' : 'Son';
    audioBtn.title = currentMuted ? 'Activar son (N)' : 'Silenciar son (N)';
    audioBtn.classList.toggle('is-muted', currentMuted);
  }

  function updateHeroStats(stats, gold) {
    if (!stats) return;
    const hero = stats.hero ? stats.hero : stats;
    const maxHp = Math.max(1, hero.maxHp ?? 100);
    const hp = Math.max(0, Math.min(maxHp, hero.hp ?? maxHp));
    const maxLan = Math.max(1, hero.maxLantern ?? 60);
    const lan = Math.max(0, Math.min(maxLan, hero.lantern ?? maxLan));

    const resolvedGold =
      gold !== undefined && gold !== null
        ? gold
        : stats.gold !== undefined && stats.gold !== null
          ? stats.gold
          : hero.gold !== undefined && hero.gold !== null
            ? hero.gold
            : currentGold;
    currentGold = Math.max(0, Math.floor(Number(resolvedGold) || 0));

    heroNameEl.textContent = hero.name || 'Brais';
    heroGoldEl.textContent = `${currentGold}€`;
    heroLevelEl.textContent = `NV ${hero.level ?? 1}`;
    hpFill.style.width = `${Math.round((hp / maxHp) * 100)}%`;
    hpVal.textContent = `${hp}/${maxHp}`;
    lanFill.style.width = `${Math.round((lan / maxLan) * 100)}%`;
    lanVal.textContent = `${lan}/${maxLan}`;

    if (stats.location) {
      setLocation(stats.location);
    }
  }

  function setLocation(label) {
    if (!label) return;
    locationBadge.textContent = String(label);
  }

  function setQuest(questInfoOrTitle, maybeHint = '') {
    if (!questInfoOrTitle) return;
    if (typeof questInfoOrTitle === 'string') {
      questTitle.textContent = questInfoOrTitle;
      questTitle.classList.remove('is-complete');
      questHint.textContent = maybeHint || '';
      return;
    }
    questTitle.textContent = questInfoOrTitle.title || 'Misión';
    questTitle.classList.toggle('is-complete', Boolean(questInfoOrTitle.completed));
    questHint.textContent = questInfoOrTitle.objective || questInfoOrTitle.hint || '';
  }

  function setPrompt(promptOrNull) {
    if (!promptOrNull) {
      promptVisibleWanted = false;
      syncPromptVisibility();
      return;
    }
    if (typeof promptOrNull === 'string') {
      const m = promptOrNull.match(/^\[([^\]]+)\]\s*(?:\/\s*Clic\s*[—-]\s*)?(.*)$/i);
      if (m) {
        promptKey.textContent = m[1];
        promptText.textContent = `/ Clic — ${m[2]}`;
      } else {
        promptKey.textContent = 'E';
        promptText.textContent = promptOrNull;
      }
    } else {
      promptKey.textContent = promptOrNull.key || 'E';
      promptText.textContent = promptOrNull.label || promptOrNull.text || '';
    }
    promptVisibleWanted = true;
    syncPromptVisibility();
  }

  function showToast(message, durationMs = 2800, variant = 'default') {
    if (!message) return;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = message;
    toastEl.classList.remove('rpg-hidden', 'rpg-toast--heal', 'rpg-toast--warn');
    if (variant === 'heal') toastEl.classList.add('rpg-toast--heal');
    if (variant === 'warn') toastEl.classList.add('rpg-toast--warn');

    toastTimer = setTimeout(() => {
      toastEl.classList.add('rpg-hidden');
      toastTimer = null;
    }, durationMs);
  }

  // --- Diálogo ---
  function stopTypewriter() {
    if (typewriterTimer !== null) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
  }

  function finishDialogue(choiceResult) {
    if (!dialogueState) return;
    stopTypewriter();
    const { dialogue, gameState, onComplete } = dialogueState;
    dialogueState = null;
    dialogueBox.classList.add('rpg-hidden');
    dialogueChoicesEl.innerHTML = '';
    dialogueChoicesEl.classList.add('rpg-hidden');
    syncPromptVisibility();

    let completionResult = null;
    if (typeof dialogue.onComplete === 'function' && gameState) {
      completionResult = dialogue.onComplete(gameState);
    } else if (typeof dialogue.onComplete === 'function' && !gameState) {
      completionResult = dialogue.onComplete();
    }

    const merged = {
      ...(completionResult || {}),
      ...(choiceResult || {}),
    };
    if (typeof onComplete === 'function') {
      onComplete(merged);
    }
    callbacks.onDialogueClose?.(merged);
  }

  function renderCurrentPage() {
    if (!dialogueState) return;
    stopTypewriter();

    const page = dialogueState.dialogue.pages[dialogueState.pageIndex];
    if (!page) {
      finishDialogue();
      return;
    }

    currentFullText = page.text || '';
    currentCharIdx = 0;
    typewriterDone = false;
    dialogueTextEl.textContent = '';
    dialogueChoicesEl.innerHTML = '';
    dialogueChoicesEl.classList.add('rpg-hidden');
    dialogueFooter.classList.remove('rpg-hidden');

    typewriterTimer = setInterval(() => {
      currentCharIdx += 1;
      dialogueTextEl.textContent = currentFullText.slice(0, currentCharIdx);
      if (currentCharIdx % 4 === 1) {
        callbacks.onPlayBlip?.();
      }
      if (currentCharIdx >= currentFullText.length) {
        revealChoicesOrPrompt();
      }
    }, 20);
  }

  function revealChoicesOrPrompt() {
    stopTypewriter();
    typewriterDone = true;
    dialogueTextEl.textContent = currentFullText;

    if (!dialogueState) return;
    const page = dialogueState.dialogue.pages[dialogueState.pageIndex];
    if (page?.choices && page.choices.length > 0) {
      dialogueChoicesEl.innerHTML = '';
      dialogueChoicesEl.classList.remove('rpg-hidden');
      dialogueFooter.classList.add('rpg-hidden');
      page.choices.forEach((choice, idx) => {
        const btn = el('button', idx === 0 ? 'rpg-btn rpg-btn-gold' : 'rpg-btn', {
          type: 'button',
          text: choice.label,
        });
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          callbacks.onPlayBlip?.();
          const res = typeof choice.onSelect === 'function' ? choice.onSelect(dialogueState?.gameState) : null;
          if (typeof choice.nextPage === 'number') {
            dialogueState.pageIndex = choice.nextPage;
            renderCurrentPage();
          } else {
            finishDialogue(res);
          }
        });
        dialogueChoicesEl.appendChild(btn);
      });
    } else {
      dialogueFooter.classList.remove('rpg-hidden');
      const isLast = dialogueState.pageIndex >= dialogueState.dialogue.pages.length - 1;
      dialogueHint.textContent = isLast ? 'Pechar' : 'Espazo / Clic';
    }
  }

  function advanceDialogue() {
    if (!dialogueState) return;
    if (performance.now() - dialogueOpenedAt < 120) return;

    const page = dialogueState.dialogue.pages[dialogueState.pageIndex];
    if (!typewriterDone) {
      revealChoicesOrPrompt();
      return;
    }
    if (page?.choices && page.choices.length > 0) {
      return;
    }
    callbacks.onPlayBlip?.();
    callbacks.onDialogueAdvance?.(dialogueState.pageIndex);

    if (dialogueState.pageIndex < dialogueState.dialogue.pages.length - 1) {
      dialogueState.pageIndex += 1;
      renderCurrentPage();
    } else {
      finishDialogue();
    }
  }

  function showDialogue(dialogue, stateOrCb, maybeCb) {
    if (!dialogue || !Array.isArray(dialogue.pages) || dialogue.pages.length === 0) return;

    let gameState = null;
    let onComplete = null;
    if (typeof stateOrCb === 'function') {
      onComplete = stateOrCb;
    } else {
      gameState = stateOrCb || null;
      onComplete = typeof maybeCb === 'function' ? maybeCb : null;
    }

    dialogueState = {
      dialogue,
      gameState,
      onComplete,
      pageIndex: 0,
    };
    dialogueOpenedAt = performance.now();
    dialogueSpeaker.textContent = dialogue.speaker || 'Veciño';

    const portraitSrc =
      dialogue.portrait ||
      portraitRegistry.get(dialogue.portraitKey) ||
      (dialogue.portraitKey === 'brais' ? heroPortraitSource : null) ||
      getFallbackPortrait(dialogue.portraitKey || 'carmela');
    mountVisualSource(dialoguePortrait, portraitSrc, dialogue.speaker || 'Retrato');

    dialogueBox.classList.remove('rpg-hidden');
    syncPromptVisibility();
    renderCurrentPage();
  }

  // --- Mochila ---
  function normalizeInventoryEntries(source) {
    if (!source) return [];
    const invMap = source.inventory && typeof source.inventory === 'object' ? source.inventory : source;
    if (Array.isArray(invMap)) {
      return invMap
        .map((entry) => ({
          id: entry.id || entry.itemId,
          count: entry.count ?? entry.qty ?? 0,
          item: ITEMS[entry.id || entry.itemId] || entry,
        }))
        .filter((e) => e.id && e.count > 0);
    }
    return Object.entries(invMap)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({
        id,
        count,
        item: ITEMS[id] || { id, name: id, desc: '', category: 'consumable', usableInField: false },
      }));
  }

  function renderInventory(source) {
    const entries = normalizeInventoryEntries(source);
    invList.innerHTML = '';

    if (entries.length === 0) {
      invList.appendChild(el('div', 'rpg-inventory-empty', { text: 'A túa mochila está baleira por agora.' }));
      return;
    }

    entries.forEach(({ id, count, item }) => {
      const row = el('div', 'rpg-inventory-row');
      const iconBox = el('div', 'rpg-item-icon');
      mountVisualSource(iconBox, item.icon || getFallbackItemIcon(id), item.name || id);

      const info = el('div');
      const nameRow = el('div', 'rpg-item-name');
      nameRow.appendChild(el('span', '', { text: item.name || id }));
      nameRow.appendChild(el('span', 'rpg-item-count', { text: `×${count}` }));
      info.appendChild(nameRow);
      info.appendChild(el('div', 'rpg-item-desc', { text: item.desc || '' }));

      let actionNode;
      if (item.category === 'key') {
        actionNode = el('span', 'rpg-key-tag', { text: 'Clave' });
      } else if (item.category === 'relic') {
        actionNode = el('span', 'rpg-key-tag', { text: 'Reliquia' });
      } else if (item.usableInField) {
        const useBtn = el('button', 'rpg-btn rpg-btn-gold', {
          type: 'button',
          text: 'Usar',
          title: `Usar ${item.name || id}`,
        });
        useBtn.addEventListener('click', () => {
          callbacks.onPlayBlip?.();
          if (typeof invOnUse === 'function') {
            invOnUse(id);
          } else {
            callbacks.onUseItem?.(id);
          }
          const refreshed =
            typeof callbacks.getInventory === 'function' ? callbacks.getInventory() : lastInvSource;
          if (refreshed) renderInventory(refreshed);
        });
        actionNode = useBtn;
      } else {
        actionNode = el('span', 'rpg-key-tag', { text: 'Combate' });
      }

      row.append(iconBox, info, actionNode);
      invList.appendChild(row);
    });
  }

  function openInventory(stateOrInventory, onUse) {
    if (battleOpen) return;
    invOpen = true;
    invOnUse = typeof onUse === 'function' ? onUse : null;
    lastInvSource = stateOrInventory || callbacks.getInventory?.() || {};
    renderInventory(lastInvSource);
    invBackdrop.classList.remove('rpg-hidden');
    syncPromptVisibility();
  }

  function closeInventory() {
    if (!invOpen) return;
    invOpen = false;
    invOnUse = null;
    invBackdrop.classList.add('rpg-hidden');
    syncPromptVisibility();
  }

  // --- Superposición de Combate ---
  function triggerBattleAction(action, payload) {
    if (typeof battleActionHandler === 'function') {
      battleActionHandler(action, payload);
      return;
    }
    if (action === 'continue' && typeof callbacks.onBattleContinue === 'function') {
      callbacks.onBattleContinue();
      return;
    }
    callbacks.onBattleAction?.(action, payload);
  }

  function renderBattleItemsBar(snapshot) {
    battleItemsBar.innerHTML = '';
    const items = snapshot?.availableItems || [];
    if (items.length === 0) {
      battleItemsBar.appendChild(el('span', 'rpg-item-desc', { text: 'Sen obxectos de combate dispoñibles.' }));
    } else {
      items.forEach(({ item, count }) => {
        const btn = el('button', 'rpg-btn rpg-btn-gold', {
          type: 'button',
          text: `${item.shortName || item.name} ×${count}`,
          title: item.desc || item.name,
        });
        btn.addEventListener('click', () => {
          callbacks.onPlayBlip?.();
          battleItemMenuOpen = false;
          triggerBattleAction('item', item.id);
        });
        battleItemsBar.appendChild(btn);
      });
    }

    const backBtn = el('button', 'rpg-btn', {
      type: 'button',
      text: 'Volver',
      title: 'Volver ás ordes (Esc)',
    });
    backBtn.addEventListener('click', () => {
      callbacks.onPlayBlip?.();
      battleItemMenuOpen = false;
      updateBattle(latestBattleSnapshot);
    });
    battleItemsBar.appendChild(backBtn);
  }

  function updateBattle(snapshot) {
    if (!snapshot) return;
    latestBattleSnapshot = snapshot;

    const enemy = snapshot.enemy || {};
    const enemyKey = snapshot.enemyKey || enemy.spriteKey || enemy.id || 'trasno';
    const isBoss = Boolean(enemy.isBoss);
    const eMaxHp = Math.max(1, snapshot.enemyMaxHp ?? enemy.maxHp ?? 60);
    const eHp = Math.max(0, Math.min(eMaxHp, snapshot.enemyHp ?? eMaxHp));

    battleStage.classList.toggle('is-boss', isBoss);
    enemyNameEl.textContent = enemy.name || 'Espírito';
    enemyBossBadge.classList.toggle('rpg-hidden', !isBoss);
    enemyStunBadge.classList.toggle('rpg-hidden', !snapshot.enemyStunned);

    enemyFill.classList.toggle('rpg-bar-fill--boss', isBoss);
    enemyFill.classList.toggle('rpg-bar-fill--enemy', !isBoss);
    enemyFill.style.width = `${Math.round((eHp / eMaxHp) * 100)}%`;
    enemyHpVal.textContent = `${eHp}/${eMaxHp}`;

    enemySpriteBox.classList.toggle('is-boss', isBoss);
    enemySpriteBox.classList.toggle('is-hit', Boolean(snapshot.enemyHit));
    enemySpriteBox.classList.toggle('is-stunned', Boolean(snapshot.enemyStunned));
    battleWindow.classList.toggle('is-hero-hit', Boolean(snapshot.heroHit));

    const currentSpriteKey = enemySpriteBox.dataset.spriteKey;
    if (currentSpriteKey !== enemyKey || snapshot.enemySprite) {
      enemySpriteBox.dataset.spriteKey = enemyKey;
      mountVisualSource(
        enemySpriteBox,
        snapshot.enemySprite || portraitRegistry.get(enemyKey) || getFallbackEnemySprite(enemyKey),
        enemy.name || enemyKey
      );
    }

    const hero = snapshot.hero || {};
    const hMaxHp = Math.max(1, hero.maxHp ?? 100);
    const hHp = Math.max(0, Math.min(hMaxHp, hero.hp ?? hMaxHp));
    const hMaxLan = Math.max(1, hero.maxLantern ?? 60);
    const hLan = Math.max(0, Math.min(hMaxLan, hero.lantern ?? hMaxLan));

    battleHeroName.textContent = `${hero.name || 'Brais'} NV ${hero.level ?? 1}`;
    battleOilBadge.classList.toggle('rpg-hidden', !snapshot.blessedOil);
    battleGuardBadge.classList.toggle('rpg-hidden', !hero.defending);

    bHpFill.style.width = `${Math.round((hHp / hMaxHp) * 100)}%`;
    bHpVal.textContent = `${hHp}/${hMaxHp}`;
    bLanFill.style.width = `${Math.round((hLan / hMaxLan) * 100)}%`;
    bLanVal.textContent = `${hLan}/${hMaxLan}`;
    updateHeroStats(hero, snapshot.gold ?? hero.gold);

    // Actualizar rexistro de combate
    battleLog.innerHTML = '';
    const logLines = Array.isArray(snapshot.log) ? snapshot.log : [];
    logLines.forEach((entry) => {
      const text = typeof entry === 'string' ? entry : entry.text;
      const kind = typeof entry === 'string' ? 'info' : entry.kind || 'info';
      const p = el('p', `rpg-log-line rpg-log-line--${kind}`, { text });
      battleLog.appendChild(p);
    });
    battleLog.scrollTop = battleLog.scrollHeight;

    // Fase dos controis
    const isEnded = snapshot.phase === 'victory' || snapshot.phase === 'defeat';
    const canAct = Boolean(snapshot.playerTurn) && !snapshot.busy && !isEnded;
    const cost = snapshot.lanternCost ?? 12;
    cmdLanternSub.textContent = snapshot.blessedOil ? `${cost} Luz · ×1.5` : `${cost} Luz`;

    cmdAttack.disabled = !canAct;
    cmdLantern.disabled = !canAct || hLan < cost;
    cmdBag.disabled = !canAct;
    cmdDefend.disabled = !canAct;

    if (isEnded) {
      battleItemMenuOpen = false;
      battleCmds.classList.add('rpg-hidden');
      battleItemsBar.classList.add('rpg-hidden');
      battleContinueRow.classList.remove('rpg-hidden');
      battleContinueBtn.textContent = snapshot.phase === 'victory' ? 'Continuar' : 'Espertar na Praza';
    } else if (battleItemMenuOpen && canAct) {
      battleCmds.classList.add('rpg-hidden');
      renderBattleItemsBar(snapshot);
      battleItemsBar.classList.remove('rpg-hidden');
      battleContinueRow.classList.add('rpg-hidden');
    } else {
      battleCmds.classList.remove('rpg-hidden');
      battleItemsBar.classList.add('rpg-hidden');
      battleContinueRow.classList.add('rpg-hidden');
    }
  }

  function showBattle(snapshot, onAction) {
    closeInventory();
    battleOpen = true;
    battleItemMenuOpen = false;
    battleActionHandler = typeof onAction === 'function' ? onAction : null;
    enemySpriteBox.dataset.spriteKey = '';
    battleBackdrop.classList.remove('rpg-hidden');
    syncPromptVisibility();
    updateBattle(snapshot);
  }

  function hideBattle() {
    battleOpen = false;
    battleItemMenuOpen = false;
    battleActionHandler = null;
    latestBattleSnapshot = null;
    battleBackdrop.classList.add('rpg-hidden');
    syncPromptVisibility();
  }

  // ==========================================================================
  // Conectar eventos da interface
  // ==========================================================================
  startBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    hideTitle();
    if (typeof callbacks.onStartGame === 'function') {
      callbacks.onStartGame();
    } else {
      callbacks.onStart?.();
    }
  });

  bagBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    if (battleOpen) return;
    if (invOpen) {
      closeInventory();
    } else if (typeof callbacks.onOpenInventory === 'function') {
      callbacks.onOpenInventory();
    } else if (typeof callbacks.onToggleInventory === 'function') {
      callbacks.onToggleInventory();
    } else {
      openInventory(callbacks.getInventory?.() || {});
    }
  });

  audioBtn.addEventListener('click', () => {
    const next = callbacks.onToggleAudio?.();
    if (typeof next === 'boolean') {
      setMuted(next);
    } else {
      setMuted(!currentMuted);
    }
    callbacks.onPlayBlip?.();
  });

  camBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    camDrawer.classList.toggle('rpg-hidden');
  });

  rotLeftBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onCameraOrbit?.(-22.5);
  });
  rotRightBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onCameraOrbit?.(22.5);
  });
  tiltDownBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onCameraTilt?.(-8);
  });
  tiltUpBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onCameraTilt?.(8);
  });
  fovSlider.addEventListener('input', () => {
    const v = parseInt(fovSlider.value, 10);
    fovVal.textContent = `FOV: ${v}°`;
    callbacks.onCameraFov?.(v);
  });
  presetBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onToggleCamera?.();
  });
  resetCamBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onCameraReset?.();
  });

  mapBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onToggleMap?.();
  });

  zoomOutBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onZoomChange?.(1);
  });

  zoomInBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onZoomChange?.(-1);
  });

  fsBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onToggleFullscreen?.();
  });

  promptPill.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    callbacks.onInteract?.();
  });

  dialogueBox.addEventListener('click', () => {
    advanceDialogue();
  });

  invCloseBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    closeInventory();
  });

  invBackdrop.addEventListener('click', (ev) => {
    if (ev.target === invBackdrop) {
      closeInventory();
    }
  });

  cmdAttack.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    triggerBattleAction('attack');
  });

  cmdLantern.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    triggerBattleAction('lantern');
  });

  cmdBag.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    battleItemMenuOpen = true;
    updateBattle(latestBattleSnapshot);
  });

  cmdDefend.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    triggerBattleAction('defend');
  });

  battleContinueBtn.addEventListener('click', () => {
    callbacks.onPlayBlip?.();
    triggerBattleAction('continue');
  });

  function onKeyDown(ev) {
    if (ev.repeat) return;

    // Inicio desde a pantalla de título
    if (!titleOverlay.classList.contains('rpg-hidden')) {
      if (ev.code === 'Enter' || ev.code === 'Space') {
        ev.preventDefault();
        startBtn.click();
      }
      return;
    }

    // Avanzar diálogo
    if (dialogueState) {
      if (ev.code === 'Space' || ev.code === 'Enter' || ev.code === 'KeyE') {
        ev.preventDefault();
        ev.stopPropagation();
        advanceDialogue();
      }
      return;
    }

    // Atallos de combate
    if (battleOpen && latestBattleSnapshot) {
      if (ev.code === 'Escape' && battleItemMenuOpen) {
        ev.preventDefault();
        battleItemMenuOpen = false;
        updateBattle(latestBattleSnapshot);
        return;
      }
      if (latestBattleSnapshot.phase === 'victory' || latestBattleSnapshot.phase === 'defeat') {
        if (ev.code === 'Enter' || ev.code === 'Space') {
          ev.preventDefault();
          triggerBattleAction('continue');
        }
        return;
      }
      if (latestBattleSnapshot.playerTurn && !latestBattleSnapshot.busy && !battleItemMenuOpen) {
        if (ev.key === '1') { cmdAttack.click(); }
        else if (ev.key === '2' && !cmdLantern.disabled) { cmdLantern.click(); }
        else if (ev.key === '3') { cmdBag.click(); }
        else if (ev.key === '4') { cmdDefend.click(); }
      }
      return;
    }

    // Pechar mochila con Escape
    if (invOpen && ev.code === 'Escape') {
      ev.preventDefault();
      closeInventory();
    }
  }

  window.addEventListener('keydown', onKeyDown, true);

  function updateCameraReadout({ yawDeg, pitchDeg, fovDeg } = {}) {
    if (Number.isFinite(yawDeg)) {
      const norm = ((Math.round(yawDeg) % 360) + 360) % 360;
      orbitVal.textContent = `Xiro: ${norm}°`;
    }
    if (Number.isFinite(pitchDeg)) {
      tiltVal.textContent = `Tilt: ${Math.round(pitchDeg)}°`;
    }
    if (Number.isFinite(fovDeg) && document.activeElement !== fovSlider) {
      const f = Math.round(fovDeg);
      fovVal.textContent = `FOV: ${f}°`;
      fovSlider.value = String(f);
    }
  }

  return {
    showTitle,
    hideTitle,
    setHeroPortrait,
    updateHeroStats,
    updateCameraReadout,
    setLocation,
    setQuest,
    setPrompt,
    showDialogue,
    isDialogueOpen: () => Boolean(dialogueState),
    openInventory,
    closeInventory,
    isInventoryOpen: () => invOpen,
    showBattle,
    updateBattle,
    hideBattle,
    isBattleOpen: () => battleOpen,
    showToast,
    setMuted,
    registerPortrait(key, source) {
      if (key && source) portraitRegistry.set(key, source);
    },
    dispose() {
      stopTypewriter();
      if (toastTimer !== null) clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      root.innerHTML = '';
    },
  };
}
