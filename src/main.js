import './style.css';
import * as THREE from 'three';

import { createHD2DRenderer } from './engine/hd2dRenderer.js';
import { buildCuntisHD2DWorld } from './world/cuntisWorld.js';
import { createCharacterSprite, createEnemySprite } from './sprites/pixelSprites.js';
import { createSpriteStackedTraffic } from './sprites/spriteStackedCars.js';
import { createSpriteStackedProps } from './sprites/spriteStackedProps.js';
import { createInteriorsManager } from './world/interiors.js';
import { createRetroAudio } from './audio/retroAudio.js';
import {
  ITEMS,
  ENEMIES,
  createInitialGameState,
  getActiveQuestInfo,
  getNpcDialogue,
} from './rpg/storyAndQuests.js';
import { createBattleSystem } from './rpg/battleSystem.js';
import { createRPGHUD } from './ui/rpgHud.js';
import { createTitleScreen16Bit } from './ui/titleScreen16Bit.js';
import { createPixelMap } from './ui/pixelMap.js';

const CAMERA_MODES = [
  { name: 'HD-2D Clásica', dist: 22.0, pitchDeg: 47, fov: 34 },
  { name: 'Rúa de Presto', dist: 14.5, pitchDeg: 38, fov: 40 },
  { name: 'Vista Alta', dist: 38.0, pitchDeg: 55, fov: 34 },
  { name: 'Panorámica Vila', dist: 76.0, pitchDeg: 64, fov: 38 },
];

const ENTERABLE_IDS = [
  'concello',
  'iglesia',
  'taberna',
  'termas',
  'barberia_paco',
  'loteria',
  'reboredo',
  'valenciano',
  'mercamas',
];

async function init() {
  const viewportEl = document.getElementById('game-viewport');
  const scene = new THREE.Scene();

  let camModeIdx = 0;
  let camYawRad = 0; // Orbit angle around Brais (ArrowLeft / ArrowRight / right-drag)
  let camPitchDeg = CAMERA_MODES[0].pitchDeg; // Tilt elevation (ArrowUp / ArrowDown / right-drag)
  let camDist = CAMERA_MODES[0].dist; // Distance from Brais (wheel / + / -)
  let camFov = CAMERA_MODES[0].fov; // Lens FOV (Z / X / slider)

  const camera = new THREE.PerspectiveCamera(
    camFov,
    16 / 9,
    0.4,
    1200
  );

  const hd2d = createHD2DRenderer(viewportEl, scene, camera);
  const { renderer, composer } = hd2d;

  const audio = createRetroAudio();
  const gameState = createInitialGameState();
  const battleSystem = createBattleSystem(audio);

  let started = false;
  let world = null;
  let traffic = null;
  let stackedProps = null;
  let pixelMap = null;
  let interiors = null;
  let activeInterior = null;
  let savedOutdoorPos = { x: 0, z: -2 };
  let activePromptAction = null;
  let interactionCooldown = 0;

  function adjustZoom(deltaSteps) {
    camDist = THREE.MathUtils.clamp(camDist * Math.pow(1.18, deltaSteps), 7.5, 105);
  }

  function applyCameraPreset(idx) {
    camModeIdx = ((idx % CAMERA_MODES.length) + CAMERA_MODES.length) % CAMERA_MODES.length;
    const mode = CAMERA_MODES[camModeIdx];
    camDist = mode.dist;
    camPitchDeg = mode.pitchDeg;
    camFov = mode.fov;
    camera.fov = camFov;
    camera.updateProjectionMatrix();
    hud?.updateCameraReadout?.({
      yawDeg: THREE.MathUtils.radToDeg(camYawRad),
      pitchDeg: camPitchDeg,
      fovDeg: camFov,
    });
    hud?.showToast?.(`Cámara: ${mode.name}`);
  }

  function resetCamera() {
    camYawRad = 0;
    applyCameraPreset(0);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Lighting (outdoor dusk)
  const hemiLight = new THREE.HemisphereLight(0x6b87a8, 0x1d232b, 0.92);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xaac4e2, 1.05);
  moonLight.position.set(85, 130, 75);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(512, 512);
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 360;
  const sd = 85;
  moonLight.shadow.camera.left = -sd;
  moonLight.shadow.camera.right = sd;
  moonLight.shadow.camera.top = sd;
  moonLight.shadow.camera.bottom = -sd;
  moonLight.shadow.bias = -0.0008;
  scene.add(moonLight);

  // Player sprite (Brais) + glowing brass lantern PointLight
  const heroSprite = createCharacterSprite('brais');
  heroSprite.mesh.name = 'HeroBrais';
  scene.add(heroSprite.mesh);

  const lanternLight = new THREE.PointLight(0xffb85c, 9.5, 16, 1.4);
  scene.add(lanternLight);

  // Pre-build portrait registry & enemy battle images (and immediately dispose temp GPU objects!)
  const npcKeys = [
    'carmela',
    'xose',
    'anton',
    'sabela',
    'alba',
    'paco',
    'maruxa',
    'manolo',
    'valenciano',
    'rosa',
    'loteira',
    'chari',
    'suso',
  ];
  const portraitCache = {};
  for (const k of npcKeys) {
    const tmp = createCharacterSprite(k);
    portraitCache[k] = tmp.portraitUrl;
    tmp.texture?.dispose?.();
    tmp.mesh?.geometry?.dispose?.();
    tmp.mesh?.material?.emissiveMap?.dispose?.();
    tmp.mesh?.material?.dispose?.();
  }

  const enemySpriteCache = {};
  for (const ek of Object.keys(ENEMIES)) {
    const es = createEnemySprite(ek);
    enemySpriteCache[ek] = es.battleImageUrl;
    es.texture?.dispose?.();
    es.mesh?.geometry?.dispose?.();
    es.mesh?.material?.emissiveMap?.dispose?.();
    es.mesh?.material?.dispose?.();
  }

  // HUD
  const hud = createRPGHUD({
    onStart: () => beginAdventure(),
    onOpenInventory: () => hud.openInventory(gameState),
    getInventory: () => gameState.inventory,
    onInteract: () => {
      if (activePromptAction) activePromptAction();
    },
    onToggleAudio: () => {
      audio.unlock();
      const muted = audio.toggleMute();
      hud.setMuted(muted);
      titleScreen.setMuted(muted);
      return muted;
    },
    onToggleCamera: () => {
      audio.playSelect();
      applyCameraPreset(camModeIdx + 1);
    },
    onCameraOrbit: (degDelta) => {
      camYawRad += THREE.MathUtils.degToRad(degDelta);
      hud.updateCameraReadout({ yawDeg: THREE.MathUtils.radToDeg(camYawRad) });
    },
    onCameraTilt: (degDelta) => {
      camPitchDeg = THREE.MathUtils.clamp(camPitchDeg + degDelta, 24, 76);
      hud.updateCameraReadout({ pitchDeg: camPitchDeg });
    },
    onCameraFov: (deg) => {
      camFov = THREE.MathUtils.clamp(deg, 24, 78);
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    },
    onCameraReset: () => {
      audio.playSelect();
      resetCamera();
    },
    onToggleMap: () => {
      if (pixelMap && started && !battleSystem.isActive()) {
        audio.playSelect();
        pixelMap.toggle();
      }
    },
    onZoomChange: (dir) => {
      adjustZoom(dir);
    },
    onToggleFullscreen: () => {
      toggleFullscreen();
    },
    onUseItem: (itemId) => {
      const item = ITEMS[itemId];
      if (!item || !item.usableInField) return false;
      const count = gameState.inventory[itemId] || 0;
      if (count <= 0) return false;
      gameState.inventory[itemId] = count - 1;
      if (item.hpRestore) {
        gameState.hero.hp = Math.min(gameState.hero.maxHp, gameState.hero.hp + item.hpRestore);
      }
      if (item.lanternRestore) {
        gameState.hero.lantern = Math.min(
          gameState.hero.maxLantern,
          gameState.hero.lantern + item.lanternRestore
        );
      }
      audio.playHeal();
      refreshHudState();
      hud.showToast(`Usaches ${item.shortName}!`);
      return true;
    },
    onBattleContinue: () => {
      if (battleSystem.isActive()) battleSystem.finishOutcome();
    },
    onBattleAction: (action, payload) => {
      if (!battleSystem.isActive()) return;
      if (action === 'finish' || action === 'continue') {
        battleSystem.finishOutcome();
      } else {
        battleSystem.performAction(action, payload);
      }
    },
    onPlayBlip: () => audio.playBlip(),
  });

  // Hide default simple HUD title because we use the full 16-bit Mode-7 Title Screen!
  hud.hideTitle();
  hud.setHeroPortrait(heroSprite.portraitUrl);
  for (const [k, url] of Object.entries(portraitCache)) {
    hud.registerPortrait(k, url);
  }

  function refreshHudState() {
    hud.updateHeroStats(gameState.hero, gameState.gold);
    hud.setQuest(getActiveQuestInfo(gameState));
  }
  refreshHudState();

  // 16-Bit Mode-7 Title Screen
  const titleScreen = createTitleScreen16Bit({
    onStart: () => {
      beginAdventure();
    },
    onToggleAudio: () => {
      audio.unlock();
      const muted = audio.toggleMute();
      hud.setMuted(muted);
      titleScreen.setMuted(muted);
    },
  });
  titleScreen.show();

  function beginAdventure() {
    if (started) return;
    started = true;
    audio.unlock();
    audio.playStartFanfare();
    audio.setMusicMode('town');
    audio.setRainVolume(0.75);
    refreshHudState();
    hud.showToast('Benvido a Cuntis! Fala con Dona Carmela na Praza.');
  }

  // Load Cuntis real data asynchronously while the Mode-7 Title Screen animates
  let buildingsData, osmData, elevationData, photoMappings;
  try {
    const [bRes, oRes, eRes, pRes] = await Promise.all([
      fetch('./data/cuntis_buildings.json'),
      fetch('./data/cuntis_osm.json'),
      fetch('./data/cuntis_elevation.json'),
      fetch('./data/cuntis_photo_mappings.json').catch(() => null),
    ]);
    [buildingsData, osmData, elevationData, photoMappings] = await Promise.all([
      bRes.json(),
      oRes.json(),
      eRes.json(),
      pRes && pRes.ok ? pRes.json() : Promise.resolve({ mappings: [] }),
    ]);
  } catch (err) {
    console.error('Erro cargando datos de Cuntis:', err);
    return;
  }

  world = buildCuntisHD2DWorld(scene, {
    buildingsData,
    osmData,
    elevationData,
    photoMappings,
  });

  traffic = createSpriteStackedTraffic(scene, osmData, world.getGroundY);
  stackedProps = createSpriteStackedProps(scene, {
    osmData,
    landmarks: world.landmarks,
    getGroundY: world.getGroundY,
    isBlocked: world.isBlocked,
    registerCircleCollider: world.registerCircleCollider,
    registerBoxCollider: world.registerBoxCollider,
  });
  interiors = createInteriorsManager(scene, createCharacterSprite);

  pixelMap = createPixelMap({
    buildingsData,
    osmData,
    landmarks: world.landmarks,
    onFastTravel: (landmarkId) => {
      const lm = world.landmarks[landmarkId];
      if (!lm) return;
      if (activeInterior) exitBuilding();
      playerPos.set(lm.x, lm.y, lm.z);
      clickTarget = null;
      targetRing.visible = false;
      audio.playSelect();
      hud.setLocation(lm.label);
      hud.showToast(`Viaxaches ata ${lm.label}`);
    },
    onClose: () => {
      audio.playSelect();
    },
  });

  // Outdoor entities group (hidden when inside an interior)
  const outdoorActorsGroup = new THREE.Group();
  outdoorActorsGroup.name = 'OutdoorActors';
  scene.add(outdoorActorsGroup);

  // Place Hero at Praza da Constitución
  const playerPos = new THREE.Vector3(world.landmarks.plaza.x, world.landmarks.plaza.y, world.landmarks.plaza.z);
  let playerDir = 'down';
  let stepAudioTimer = 0;

  // Point-and-Click target marker & path goal
  let clickTarget = null;
  let pendingInteractAfterMove = null;
  const targetRingGeo = new THREE.RingGeometry(0.32, 0.52, 16);
  targetRingGeo.rotateX(-Math.PI / 2);
  const targetRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
  targetRing.visible = false;
  scene.add(targetRing);

  // Outdoor NPCs (stationary + wandering street townsfolk like Paco o Barbeiro & Maruxa!)
  const outdoorNpcs = [];

  function spawnOutdoorNpc({ id, key, name, waypoints, speed = 2.2 }) {
    const sprite = createCharacterSprite(key);
    const safeWaypoints = waypoints.map(([wx, wz]) => world.findSafeSpawn(wx, wz));
    const start = safeWaypoints[0];
    sprite.mesh.position.set(start.x, start.y, start.z);
    outdoorActorsGroup.add(sprite.mesh);
    outdoorNpcs.push({
      id,
      key,
      name,
      sprite,
      waypoints: safeWaypoints,
      wpIndex: 0,
      speed,
      waitTimer: Math.random() * 2.5,
      dir: 'down',
    });
  }

  // 1. Dona Carmela right on Praza da Constitución
  spawnOutdoorNpc({
    id: 'carmela',
    key: 'carmela',
    name: 'Dona Carmela',
    waypoints: [
      [world.landmarks.plaza.x + 3.2, world.landmarks.plaza.z - 2.4],
      [world.landmarks.plaza.x + 5.0, world.landmarks.plaza.z - 0.8],
    ],
    speed: 0.85,
  });

  // 2. PACO O BARBEIRO — wandering cheerfully along Praza da Constitución, Rúa do Balneario & Barbería!
  spawnOutdoorNpc({
    id: 'paco',
    key: 'paco',
    name: 'Paco o Barbeiro',
    waypoints: [
      [8, -4],
      [22, -10],
      [32, -16],
      [18, 4],
      [-2, 3],
      [-14, -4],
    ],
    speed: 2.35,
  });

  // 3. Veciña Maruxa — wandering between Praza, Igrexa & Rúa Colón (A Meiga da Burga)!
  spawnOutdoorNpc({
    id: 'maruxa',
    key: 'maruxa',
    name: 'Maruxa',
    waypoints: [
      [-18, -14],
      [-28, -28],
      [-45, -75],
      [-60, -135],
      [-25, -90],
      [-14, -22],
    ],
    speed: 1.95,
  });

  // 4. CHARI (media melena morena) — paseando entre a Praza da Constitución e a Rúa Colón (onda Charo!)
  spawnOutdoorNpc({
    id: 'chari',
    key: 'chari',
    name: 'Chari',
    waypoints: [
      [-6, -12],
      [-22, -24],
      [-45, -78],
      [-64, -145],
      [-32, -88],
      [-10, -24],
    ],
    speed: 2.05,
  });

  // 5. SUSO (calvo con pelo branco nos lados) — paseando pola Rúa Bernardo Sagasta!
  spawnOutdoorNpc({
    id: 'suso',
    key: 'suso',
    name: 'Suso',
    waypoints: [
      [-228.7, -25.1],
      [-233.8, -3.8],
      [-237.1, 7.4],
      [-254.5, -41.6],
      [-205.2, -72.3],
      [-181.6, -129.4],
    ],
    speed: 1.9,
  });

  // 6. Extra strolling villager near Termas & Taberna
  spawnOutdoorNpc({
    id: 'maruxa',
    key: 'carmela',
    name: 'Veciña da Burga',
    waypoints: [
      [26, -24],
      [36, -34],
      [18, -14],
    ],
    speed: 1.5,
  });

  // 7. Extra strolling villager near Mercamas / O Valenciano
  spawnOutdoorNpc({
    id: 'paco',
    key: 'manolo',
    name: 'Veciño das Compras',
    waypoints: [
      [-18, -250],
      [-28, -236],
      [-10, -210],
      [4, -172],
    ],
    speed: 1.85,
  });

  // Roaming Folklore Enemies on outer paths / near Río Gallo & Termas
  const roamingEnemies = [];
  const enemySpawns = [
    { key: 'trasno', x: 24, z: -26 },
    { key: 'trasno', x: -38, z: -48 },
    { key: 'meiga', x: -55, z: -115 },
    { key: 'moura', x: -120, z: -110 },
    { key: 'meiga', x: 16, z: -110 },
    { key: 'moura', x: -85, z: -40 },
  ];

  for (const sp of enemySpawns) {
    const safe = world.findSafeSpawn(sp.x, sp.z);
    const es = createEnemySprite(sp.key);
    es.mesh.position.set(safe.x, safe.y, safe.z);
    outdoorActorsGroup.add(es.mesh);
    roamingEnemies.push({
      key: sp.key,
      sprite: es,
      home: { x: safe.x, z: safe.z },
      angle: Math.random() * Math.PI * 2,
      respawnTimer: 0,
      alive: true,
    });
  }

  // Interior transition helpers
  function enterBuilding(interiorId) {
    const room = interiors.enter(interiorId);
    if (!room) return;
    audio.playDoor();
    audio.setRainVolume(0.18);
    audio.setMusicMode('interior');

    savedOutdoorPos = { x: playerPos.x, z: playerPos.z };
    activeInterior = room;
    world.worldGroup.visible = false;
    outdoorActorsGroup.visible = false;
    traffic.setVisible(false);
    if (stackedProps) stackedProps.setVisible(false);

    // Lower outdoor ambient lights so interior candlelight shines
    hemiLight.intensity = 0.28;
    moonLight.intensity = 0.15;
    lanternLight.intensity = 4.5;

    playerPos.set(room.spawn.x, room.spawn.y, room.spawn.z);
    playerDir = 'up';
    clickTarget = null;
    targetRing.visible = false;
    interactionCooldown = 0.55;
    hud.setLocation(`Interior · ${room.title}`);
    hud.showToast(`Entraches en ${room.title}`);
  }

  function exitBuilding() {
    if (!activeInterior) return;
    audio.playDoor();
    audio.setRainVolume(0.75);
    audio.setMusicMode('town');

    interiors.exit();
    activeInterior = null;
    world.worldGroup.visible = true;
    outdoorActorsGroup.visible = true;
    traffic.setVisible(true);
    if (stackedProps) stackedProps.setVisible(true);

    hemiLight.intensity = 0.92;
    moonLight.intensity = 1.05;
    lanternLight.intensity = 9.5;

    const safe = world.findSafeSpawn(savedOutdoorPos.x, savedOutdoorPos.z);
    playerPos.set(safe.x, safe.y, safe.z);
    playerDir = 'down';
    clickTarget = null;
    targetRing.visible = false;
    interactionCooldown = 0.6;
    hud.setLocation('Cuntis · Pontevedra');
  }

  // Start Turn-Based Battle
  function triggerBattle(enemyKey, roamingRef = null) {
    if (battleSystem.isActive() || hud.isDialogueOpen()) return;
    clickTarget = null;
    targetRing.visible = false;
    audio.playEncounter();
    audio.setMusicMode('battle');

    const snapshot = battleSystem.start(enemyKey, gameState, {
      onUpdate: (snap) => {
        hud.updateBattle({
          ...snap,
          enemySprite: enemySpriteCache[enemyKey],
        });
        refreshHudState();
      },
      onVictory: (payload) => {
        if (roamingRef) {
          roamingRef.alive = false;
          roamingRef.respawnTimer = 38;
          roamingRef.sprite.mesh.visible = false;
        }
        if (payload.goldReward) audio.playCoin();
        hud.hideBattle();
        audio.setMusicMode(activeInterior ? 'interior' : 'town');
        refreshHudState();
        if (payload.bossDefeated) {
          hud.showToast('VITORIA! As augas das Termas volven quecer Cuntis!');
        } else {
          hud.showToast(`Vitoria! +${payload.xpGained} XP · +${payload.goldReward || 0}€`);
        }
      },
      onDefeat: () => {
        hud.hideBattle();
        if (activeInterior) exitBuilding();
        const safe = world.landmarks.plaza;
        playerPos.set(safe.x, safe.y, safe.z);
        audio.setMusicMode('town');
        refreshHudState();
        hud.showToast('Espertaches na Praza da Constitución...');
      },
    });

    hud.showBattle({
      ...snapshot,
      enemySprite: enemySpriteCache[enemyKey],
    });
  }

  // Open NPC Dialogue
  function talkToNpc(npcId) {
    if (hud.isDialogueOpen() || battleSystem.isActive()) return;
    clickTarget = null;
    targetRing.visible = false;
    audio.playSelect();

    const dlg = getNpcDialogue(npcId, gameState);
    if (!dlg) return;

    const handleResult = (res) => {
      if (!res) return;
      if (res.playedCoin) audio.playCoin();
      if (res.toast) hud.showToast(res.toast);
      refreshHudState();
      if (res.startBossBattle) {
        setTimeout(() => triggerBattle(res.startBossBattle, null), 220);
      }
    };

    const wrappedPages = (dlg.pages || []).map((page) => {
      if (!page.choices) return page;
      return {
        ...page,
        choices: page.choices.map((ch) => ({
          ...ch,
          onSelect: () => {
            audio.playSelect();
            const r = ch.onSelect ? ch.onSelect(gameState) : {};
            handleResult(r);
            return r;
          },
        })),
      };
    });

    hud.showDialogue({
      speaker: dlg.speaker,
      portrait: portraitCache[dlg.portraitKey] || portraitCache.carmela,
      portraitKey: dlg.portraitKey,
      pages: wrappedPages,
      onComplete: () => {
        const r = dlg.onComplete ? dlg.onComplete(gameState) : {};
        handleResult(r);
      },
    });
  }

  // Keyboard controls
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    if (titleScreen.isVisible()) return;
    if (battleSystem.isActive()) return;

    if (e.code === 'KeyI' || e.code === 'Tab') {
      e.preventDefault();
      if (hud.isInventoryOpen()) hud.closeInventory();
      else hud.openInventory(gameState);
      return;
    }

    if (e.code === 'KeyM') {
      if (pixelMap && !hud.isDialogueOpen() && !hud.isInventoryOpen()) {
        e.preventDefault();
        audio.playSelect();
        pixelMap.toggle();
      }
      return;
    }

    if (e.code === 'KeyN') {
      audio.unlock();
      const muted = audio.toggleMute();
      hud.setMuted(muted);
      titleScreen.setMuted(muted);
      return;
    }

    if (pixelMap?.isOpen()) return;

    if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      adjustZoom(1);
      return;
    }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      adjustZoom(-1);
      return;
    }

    if (e.code === 'KeyZ') {
      camFov = THREE.MathUtils.clamp(camFov - 3, 24, 78);
      camera.fov = camFov;
      camera.updateProjectionMatrix();
      hud.updateCameraReadout({ fovDeg: camFov });
      return;
    }
    if (e.code === 'KeyX') {
      camFov = THREE.MathUtils.clamp(camFov + 3, 24, 78);
      camera.fov = camFov;
      camera.updateProjectionMatrix();
      hud.updateCameraReadout({ fovDeg: camFov });
      return;
    }

    if (e.code === 'KeyR' && !hud.isDialogueOpen() && !hud.isInventoryOpen()) {
      audio.playSelect();
      resetCamera();
      return;
    }

    if (e.code === 'KeyC' && !hud.isDialogueOpen() && !hud.isInventoryOpen()) {
      audio.playSelect();
      applyCameraPreset(camModeIdx + 1);
      return;
    }

    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
      if (hud.isDialogueOpen() || hud.isInventoryOpen()) return;
      if (activePromptAction) {
        e.preventDefault();
        activePromptAction();
      }
      return;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight'
    ) {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      keys.add(e.code);
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD'
      ) {
        clickTarget = null;
        pendingInteractAfterMove = null;
        targetRing.visible = false;
      }
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // Right-click / Middle-click drag to orbit & tilt camera freely around Brais
  let isOrbitDragging = false;
  let lastDragX = 0;
  let lastDragY = 0;

  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.button === 1) {
      isOrbitDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      e.preventDefault();
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!isOrbitDragging) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    camYawRad -= dx * 0.0085;
    camPitchDeg = THREE.MathUtils.clamp(camPitchDeg + dy * 0.28, 24, 76);
    hud.updateCameraReadout({
      yawDeg: THREE.MathUtils.radToDeg(camYawRad),
      pitchDeg: camPitchDeg,
    });
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2 || e.button === 1) isOrbitDragging = false;
  });

  // Point-and-Click movement & direct interaction
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !started || titleScreen.isVisible()) return;
    if (hud.isDialogueOpen() || hud.isInventoryOpen() || battleSystem.isActive()) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const groundTargets = activeInterior ? activeInterior.groundMeshes : world.groundMeshes;
    const hits = raycaster.intersectObjects(groundTargets, true);
    if (hits.length > 0) {
      const pt = hits[0].point;
      clickTarget = new THREE.Vector3(pt.x, pt.y, pt.z);
      targetRing.position.set(pt.x, pt.y + 0.14, pt.z);
      targetRing.visible = true;
      pendingInteractAfterMove = null;

      // Check if click was right next to an NPC or doorway
      if (activeInterior) {
        for (const npc of activeInterior.npcs) {
          if (Math.hypot(pt.x - npc.x, pt.z - npc.z) < 2.2) {
            pendingInteractAfterMove = () => talkToNpc(npc.id);
            break;
          }
        }
        if (
          !pendingInteractAfterMove &&
          Math.hypot(pt.x - activeInterior.exitPos.x, pt.z - activeInterior.exitPos.z) < 2.2
        ) {
          pendingInteractAfterMove = () => exitBuilding();
        }
      } else {
        for (const npc of outdoorNpcs) {
          const p = npc.sprite.mesh.position;
          if (Math.hypot(pt.x - p.x, pt.z - p.z) < 2.4) {
            pendingInteractAfterMove = () => talkToNpc(npc.id);
            break;
          }
        }
        if (!pendingInteractAfterMove) {
          for (const id of ENTERABLE_IDS) {
            const lm = world.landmarks[id];
            if (lm && Math.hypot(pt.x - lm.x, pt.z - lm.z) < 2.6) {
              pendingInteractAfterMove = () => enterBuilding(id);
              break;
            }
          }
        }
      }
    }
  });

  renderer.domElement.addEventListener(
    'wheel',
    (e) => {
      if (!started || titleScreen.isVisible() || pixelMap?.isOpen()) return;
      e.preventDefault();
      adjustZoom(e.deltaY > 0 ? 0.65 : -0.65);
    },
    { passive: false }
  );

  window.addEventListener('resize', () => {
    camera.aspect = 16 / 9;
    camera.updateProjectionMatrix();
    hd2d.resize();
  });

  // Collision helper (buildings, urban furniture, streetlamps, tree trunks, deep river & cars)
  function isPosBlocked(x, z) {
    if (activeInterior) return interiors.isBlocked(x, z, 0.55);
    if (world.isBlocked(x, z, 0.56)) return true;
    if (
      traffic?.isBlockedByCar &&
      traffic.isBlockedByCar(x, z, 0.42) &&
      !traffic.isBlockedByCar(playerPos.x, playerPos.z, 0.42)
    ) {
      return true;
    }
    return false;
  }

  function getSurfaceY(x, z) {
    if (activeInterior) return 0;
    return world.getGroundY(x, z);
  }

  // Smooth HD-2D camera setup
  const camTargetSmooth = playerPos.clone();
  const tempDesiredCam = new THREE.Vector3();
  const initPitchRad = THREE.MathUtils.degToRad(camPitchDeg);
  camera.position.set(
    playerPos.x + Math.sin(camYawRad) * camDist * Math.cos(initPitchRad),
    playerPos.y + camDist * Math.sin(initPitchRad),
    playerPos.z + Math.cos(camYawRad) * camDist * Math.cos(initPitchRad)
  );
  camera.lookAt(playerPos.x, playerPos.y + 1.2, playerPos.z);

  // Main Game Loop
  const clock = new THREE.Clock();
  let cullFrame = 0;

  function animate() {
    requestAnimationFrame(animate);
    try {
      stepFrame();
    } catch (err) {
      console.error('Erro nun frame (recuperado):', err);
    }
  }

  function stepFrame() {
    const dt = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.elapsedTime;
    if (interactionCooldown > 0) interactionCooldown = Math.max(0, interactionCooldown - dt);

    const canControl =
      started &&
      !titleScreen.isVisible() &&
      !pixelMap?.isOpen() &&
      !hud.isDialogueOpen() &&
      !hud.isInventoryOpen() &&
      !battleSystem.isActive();

    let moveX = 0;
    let moveZ = 0;
    let screenInputX = 0;
    let screenInputZ = 0;

    // Arrow keys smoothly rotate (←/→) and tilt (↑/↓) the camera around Brais!
    if (canControl) {
      const orbitInput =
        (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
      const tiltInput =
        (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
      if (orbitInput !== 0) {
        camYawRad += orbitInput * 1.65 * dt;
        hud.updateCameraReadout({ yawDeg: THREE.MathUtils.radToDeg(camYawRad) });
      }
      if (tiltInput !== 0) {
        camPitchDeg = THREE.MathUtils.clamp(camPitchDeg + tiltInput * 42 * dt, 24, 76);
        hud.updateCameraReadout({ pitchDeg: camPitchDeg });
      }

      // WASD moves Brais relative to the current rotated camera angle!
      screenInputX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      screenInputZ = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);

      if (screenInputX !== 0 || screenInputZ !== 0) {
        const sinY = Math.sin(camYawRad);
        const cosY = Math.cos(camYawRad);
        // Camera right = (cosY, -sinY), camera back (screen down / S) = (sinY, cosY)
        moveX = screenInputX * cosY + screenInputZ * sinY;
        moveZ = -screenInputX * sinY + screenInputZ * cosY;
      } else if (clickTarget) {
        const dx = clickTarget.x - playerPos.x;
        const dz = clickTarget.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < (pendingInteractAfterMove ? 1.85 : 0.45)) {
          clickTarget = null;
          targetRing.visible = false;
          if (pendingInteractAfterMove) {
            const fn = pendingInteractAfterMove;
            pendingInteractAfterMove = null;
            fn();
          }
        } else {
          moveX = dx / dist;
          moveZ = dz / dist;
        }
      }
    }

    const isMoving = Math.hypot(moveX, moveZ) > 0.05;
    if (isMoving) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;

      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.65 : 1.0;
      const baseSpeed = activeInterior ? 4.8 : 7.6;
      const step = baseSpeed * sprint * dt;

      const nextX = playerPos.x + moveX * step;
      const nextZ = playerPos.z + moveZ * step;

      let moved = false;
      if (!isPosBlocked(nextX, nextZ)) {
        playerPos.x = nextX;
        playerPos.z = nextZ;
        moved = true;
      } else if (!isPosBlocked(nextX, playerPos.z)) {
        playerPos.x = nextX;
        moved = true;
      } else if (!isPosBlocked(playerPos.x, nextZ)) {
        playerPos.z = nextZ;
        moved = true;
      } else if (clickTarget) {
        // Blocked while clicking — stop cleanly
        clickTarget = null;
        targetRing.visible = false;
      }

      // Compute hero's sprite facing in camera-screen space so animations always match screen movement
      const sinY = Math.sin(camYawRad);
      const cosY = Math.cos(camYawRad);
      const localRight = moveX * cosY - moveZ * sinY;
      const localBack = moveX * sinY + moveZ * cosY;
      if (Math.abs(localRight) > Math.abs(localBack)) {
        playerDir = localRight > 0 ? 'right' : 'left';
      } else {
        playerDir = localBack > 0 ? 'down' : 'up';
      }

      if (moved) {
        stepAudioTimer -= dt;
        if (stepAudioTimer <= 0) {
          audio.playStep();
          if (!activeInterior) {
            world.spawnFootstepRipple?.(playerPos.x, playerPos.z);
          }
          stepAudioTimer = sprint > 1 ? 0.24 : 0.34;
        }
      }
    }

    playerPos.y = getSurfaceY(playerPos.x, playerPos.z);
    heroSprite.mesh.position.set(playerPos.x, playerPos.y + 0.02, playerPos.z);
    heroSprite.setState(playerDir, isMoving, dt);

    // Subtle glowing lantern pulse following Brais
    lanternLight.position.set(playerPos.x, playerPos.y + 1.55, playerPos.z + 0.35);
    lanternLight.intensity =
      (activeInterior ? 4.5 : 9.5) + Math.sin(elapsed * 7.5) * 0.65;

    // Billboard hero toward camera yaw
    const camYaw = Math.atan2(
      camera.position.x - playerPos.x,
      camera.position.z - playerPos.z
    );
    heroSprite.mesh.rotation.y = camYaw;

    // Pulse click ring
    if (targetRing.visible) {
      const pulse = 0.9 + Math.sin(elapsed * 8) * 0.16;
      targetRing.scale.setScalar(pulse);
    }

    // Update exterior vs interior actors & prompts
    activePromptAction = null;
    let promptText = '';

    if (activeInterior) {
      interiors.update(dt, elapsed, camera);

      // Check interior NPC proximity
      let nearestNpc = null;
      let nearestDist = 2.6;
      for (const npc of activeInterior.npcs) {
        const d = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestNpc = npc;
        }
      }
      if (nearestNpc) {
        promptText = `[E] · Falar con ${nearestNpc.name}`;
        activePromptAction = () => talkToNpc(nearestNpc.id);
      } else {
        const exitDist = Math.hypot(
          playerPos.x - activeInterior.exitPos.x,
          playerPos.z - activeInterior.exitPos.z
        );
        if (exitDist < 1.65) {
          promptText = '[E] · Saír á rúa de Cuntis';
          activePromptAction = () => exitBuilding();
          if (interactionCooldown <= 0 && exitDist < 0.85 && moveZ > 0.3) {
            exitBuilding();
          }
        }
      }
    } else {
      // Update world rain (camera-adaptive), water ripples, beacons, sprite-stacked props & frustum culling
      world.update(dt, elapsed, playerPos, camera);
      traffic.update(dt, elapsed, playerPos, camera);
      if (stackedProps) stackedProps.update(dt, elapsed, camera, playerPos);
      if (++cullFrame % 2 === 0) {
        world.updateFrustumCulling(camera);
      }

      // Update wandering street NPCs (Paco o Barbeiro, Maruxa, Dona Carmela, etc.)
      for (const npc of outdoorNpcs) {
        const pos = npc.sprite.mesh.position;
        const distToPlayer = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
        let npcMoving = false;

        if (distToPlayer < 2.8) {
          // Stop politely and look toward Brais
          const dx = playerPos.x - pos.x;
          const dz = playerPos.z - pos.z;
          npc.dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
        } else if (npc.waypoints.length > 1) {
          if (npc.waitTimer > 0) {
            npc.waitTimer -= dt;
          } else {
            const wp = npc.waypoints[npc.wpIndex];
            const dx = wp.x - pos.x;
            const dz = wp.z - pos.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.8) {
              npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              npc.waitTimer = 1.6 + Math.random() * 2.2;
            } else {
              const step = npc.speed * dt;
              const nx = pos.x + (dx / d) * step;
              const nz = pos.z + (dz / d) * step;
              if (!world.isBlocked(nx, nz, 0.55)) {
                pos.x = nx;
                pos.z = nz;
                pos.y = world.getGroundY(nx, nz);
                npcMoving = true;
              } else {
                npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              }
              npc.dir =
                Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
            }
          }
        }

        npc.sprite.setState(npc.dir, npcMoving, dt);
        npc.sprite.mesh.rotation.y = camYaw;
      }

      // Update roaming folklore enemies
      for (const re of roamingEnemies) {
        if (!re.alive) {
          re.respawnTimer -= dt;
          if (re.respawnTimer <= 0) {
            re.alive = true;
            re.sprite.mesh.visible = true;
          }
          continue;
        }
        re.angle += dt * 0.55;
        const ex = re.home.x + Math.cos(re.angle) * 4.5;
        const ez = re.home.z + Math.sin(re.angle * 0.8) * 4.5;
        if (!world.isBlocked(ex, ez, 0.6)) {
          re.sprite.mesh.position.set(ex, world.getGroundY(ex, ez) + 0.15, ez);
        }
        re.sprite.update(dt);
        re.sprite.mesh.rotation.y = camYaw;

        if (canControl && interactionCooldown <= 0) {
          const d = Math.hypot(
            playerPos.x - re.sprite.mesh.position.x,
            playerPos.z - re.sprite.mesh.position.z
          );
          if (d < 1.85) {
            triggerBattle(re.key, re);
          }
        }
      }

      // Check outdoor NPC or building doorway proximity
      let bestDist = 3.0;
      for (const npc of outdoorNpcs) {
        const d = Math.hypot(
          playerPos.x - npc.sprite.mesh.position.x,
          playerPos.z - npc.sprite.mesh.position.z
        );
        if (d < bestDist) {
          bestDist = d;
          promptText = `[E] · Falar con ${npc.name}`;
          activePromptAction = () => talkToNpc(npc.id);
        }
      }

      if (!activePromptAction) {
        let bestDoorDist = 2.9;
        for (const id of ENTERABLE_IDS) {
          const lm = world.landmarks[id];
          if (!lm) continue;
          const d = Math.hypot(playerPos.x - lm.x, playerPos.z - lm.z);
          if (d < bestDoorDist) {
            bestDoorDist = d;
            promptText = `[E] · Entrar en ${lm.label}`;
            activePromptAction = () => enterBuilding(id);
          }
        }
      }

      // Update location badge dynamically based on nearest landmark
      if (cullFrame % 20 === 0) {
        let nearestLabel = 'Rúas de Cuntis';
        let bestLocDist = 42;
        for (const lm of Object.values(world.landmarks)) {
          const d = Math.hypot(playerPos.x - lm.x, playerPos.z - lm.z);
          if (d < bestLocDist) {
            bestLocDist = d;
            nearestLabel = lm.label;
          }
        }
        hud.setLocation(nearestLabel);
      }
    }

    hud.setPrompt(canControl ? promptText : '', activePromptAction);

    // Smooth HD-2D Orbital Follow Camera (Yaw, Pitch/Tilt, Zoom & dynamic fog/rain)
    const effDist = activeInterior ? 11.4 : THREE.MathUtils.clamp(camDist, 7.5, 105);
    const effPitchRad = THREE.MathUtils.degToRad(
      activeInterior ? THREE.MathUtils.clamp(camPitchDeg, 26, 60) : camPitchDeg
    );
    const effYaw = activeInterior ? camYawRad * 0.35 : camYawRad;
    if (!activeInterior && world?.setCameraDistance) {
      world.setCameraDistance(effDist);
    }
    camTargetSmooth.lerp(playerPos, 1 - Math.exp(-8 * dt));
    const horizDist = effDist * Math.cos(effPitchRad);
    tempDesiredCam.set(
      camTargetSmooth.x + Math.sin(effYaw) * horizDist,
      camTargetSmooth.y + effDist * Math.sin(effPitchRad),
      camTargetSmooth.z + Math.cos(effYaw) * horizDist
    );
    camera.position.lerp(tempDesiredCam, 1 - Math.exp(-7.5 * dt));
    camera.lookAt(camTargetSmooth.x, camTargetSmooth.y + 1.15, camTargetSmooth.z);

    if (pixelMap?.isOpen()) {
      pixelMap.updateLive({
        playerPos,
        playerDir,
        outdoorNpcs,
        cars: traffic?.cars || [],
        enemies: roamingEnemies,
        activeInteriorId: interiors?.getActiveId() || null,
      });
    }

    composer.render();
  }

  animate();
}

init();
