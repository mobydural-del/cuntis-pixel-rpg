// Motor de combate JRPG por quendas para Cuntis HD-2D Pixel RPG
// Xestiona accións do xogador, debilidade á Luz + bonos do Aceite Bendito,
// obxectos (caldo, agua_termal, empanada, licor_cafe, sal_gruesa), IA inimiga,
// subidas de nivel, recompensas en ouro/botín, xefe final e recuperación tras derrota.

import { ENEMIES, ITEMS } from './storyAndQuests.js';

const LANTERN_COST = 12;
const ENEMY_TURN_DELAY_MS = 640;
const VICTORY_HOLD_LOG_MAX = 6;

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function getUsableBattleItems(state) {
  const inv = state?.inventory || {};
  return Object.keys(ITEMS)
    .map((id) => ({
      item: ITEMS[id],
      count: inv[id] || 0,
    }))
    .filter(({ item, count }) => item.usableInBattle && count > 0);
}

export function createBattleSystem(audio) {
  let active = false;
  let state = null;
  let callbacks = {};
  let enemyKey = null;
  let enemyDef = null;
  let enemyHp = 0;
  let enemyMaxHp = 0;
  let enemyStunnedTurns = 0;
  let phase = 'idle'; // idle | player | busy | victory | defeat
  let enemyHit = false;
  let heroHit = false;
  let log = [];
  let pendingTimer = null;
  let outcomePayload = null;

  function clearTimers() {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function pushLog(message, kind = 'info') {
    log.push({ text: message, kind });
    if (log.length > VICTORY_HOLD_LOG_MAX) {
      log = log.slice(log.length - VICTORY_HOLD_LOG_MAX);
    }
  }

  function getSnapshot() {
    const hero = state?.hero || {};
    return {
      active,
      phase,
      playerTurn: phase === 'player',
      busy: phase === 'busy',
      enemyKey,
      enemy: enemyDef ? { ...enemyDef } : null,
      enemyHp,
      enemyMaxHp,
      enemyStunned: enemyStunnedTurns > 0,
      enemyStunnedTurns,
      enemyHit,
      heroHit,
      blessedOil: Boolean(state?.flags?.hasBlessedOil),
      lanternCost: LANTERN_COST,
      gold: state?.gold ?? 0,
      hero: {
        name: hero.name || 'Brais',
        level: hero.level || 1,
        hp: hero.hp ?? 100,
        maxHp: hero.maxHp ?? 100,
        lantern: hero.lantern ?? 60,
        maxLantern: hero.maxLantern ?? 60,
        atk: hero.atk ?? 16,
        def: hero.def ?? 6,
        xp: hero.xp ?? 0,
        nextXp: hero.nextXp ?? 50,
        defending: Boolean(hero.defending),
      },
      availableItems: getUsableBattleItems(state),
      log: [...log],
      outcome: outcomePayload ? { ...outcomePayload } : null,
    };
  }

  function emitUpdate() {
    if (typeof callbacks.onUpdate === 'function') {
      callbacks.onUpdate(getSnapshot());
    }
  }

  function flashEnemyHit() {
    enemyHit = true;
    emitUpdate();
    setTimeout(() => {
      if (!active) return;
      enemyHit = false;
      emitUpdate();
    }, 260);
  }

  function flashHeroHit() {
    heroHit = true;
    emitUpdate();
    setTimeout(() => {
      if (!active) return;
      heroHit = false;
      emitUpdate();
    }, 260);
  }

  function handleVictory() {
    clearTimers();
    state.hero.defending = false;
    state.defeatedCount = (state.defeatedCount || 0) + 1;

    const xpGained = enemyDef.xp || 20;
    const goldReward = enemyDef.goldReward ?? (enemyDef.isBoss ? 50 : randInt(12, 24));
    state.hero.xp = (state.hero.xp || 0) + xpGained;
    state.gold = (state.gold || 0) + goldReward;

    let leveledUp = false;
    while (state.hero.xp >= state.hero.nextXp) {
      state.hero.xp -= state.hero.nextXp;
      state.hero.level += 1;
      state.hero.maxHp += 12;
      state.hero.maxLantern += 8;
      state.hero.atk += 3;
      state.hero.def += 2;
      state.hero.hp = state.hero.maxHp;
      state.hero.lantern = state.hero.maxLantern;
      state.hero.nextXp = Math.round(state.hero.nextXp * 1.45 + 15);
      leveledUp = true;
    }

    let lootItem = null;
    if (enemyDef.lootItem && ITEMS[enemyDef.lootItem]) {
      const chance = enemyDef.lootChance ?? 0.7;
      if (enemyDef.isBoss || Math.random() < chance) {
        lootItem = enemyDef.lootItem;
        if (!state.inventory) state.inventory = {};
        state.inventory[lootItem] = (state.inventory[lootItem] || 0) + 1;
      }
    }

    if (enemyDef.isBoss) {
      if (!state.flags) state.flags = {};
      state.flags.defeatedBoss = true;
      state.questStage = 4;
      state.hero.hp = state.hero.maxHp;
      state.hero.lantern = state.hero.maxLantern;
    }

    phase = 'victory';
    audio?.playVictory?.();
    pushLog(`${enemyDef.name} disólvese en vapor! +${xpGained} XP e +${goldReward}€.`, 'victory');
    if (leveledUp) {
      pushLog(`Subes ao Nivel ${state.hero.level}! (+12 HP, +8 Farol, +3 ATQ, +2 DEF)`, 'victory');
    }
    if (lootItem) {
      pushLog(`Botín recollido: ${ITEMS[lootItem].name}.`, 'loot');
    }
    if (enemyDef.isBoss) {
      pushLog('As Termas de Cuntis volven agromar quentes!', 'victory');
    }

    outcomePayload = {
      result: 'victory',
      enemyKey,
      enemy: { ...enemyDef },
      xpGained,
      goldReward,
      leveledUp,
      newLevel: state.hero.level,
      lootItem,
      isBoss: Boolean(enemyDef.isBoss),
    };

    emitUpdate();
  }

  function handleDefeat() {
    clearTimers();
    state.hero.defending = false;
    const restoredHp = Math.max(1, Math.round(state.hero.maxHp * 0.6));
    const restoredLantern = Math.max(state.hero.lantern || 0, Math.round(state.hero.maxLantern * 0.5));
    state.hero.hp = restoredHp;
    state.hero.lantern = restoredLantern;
    state.location = 'Praza da Constitución';

    phase = 'defeat';
    pushLog('Caes esgotado entre a néboa... Espertas ao abeiro da Praza da Constitución (60% HP).', 'defeat');

    outcomePayload = {
      result: 'defeat',
      enemyKey,
      enemy: { ...enemyDef },
      wakeLocation: 'Praza da Constitución',
      restoredHp,
    };

    emitUpdate();
  }

  function runEnemyTurn() {
    if (!active || phase === 'victory' || phase === 'defeat') return;

    if (enemyStunnedTurns > 0) {
      enemyStunnedTurns -= 1;
      pushLog(`${enemyDef.name} recúa perante o círculo de Sal Groso e perde a quenda.`, 'status');
      phase = 'player';
      emitUpdate();
      return;
    }

    const useSpecial = Math.random() < (enemyDef.isBoss ? 0.36 : 0.25);
    const mult = useSpecial ? 1.28 : 1.0;
    const moveName = useSpecial ? enemyDef.specialMove : enemyDef.basicMove;

    const raw = Math.round(enemyDef.atk * mult + randInt(-2, 3) - state.hero.def * 0.55);
    let dmg = Math.max(3, raw);

    if (state.hero.defending) {
      dmg = Math.max(2, Math.floor(dmg * 0.5));
      state.hero.defending = false;
      pushLog(`${enemyDef.name} usa ${moveName}: garda firme, recibes só ${dmg} de dano.`, 'enemy');
    } else {
      pushLog(`${enemyDef.name} usa ${moveName} e cáusache ${dmg} de dano.`, 'enemy');
    }

    state.hero.hp = Math.max(0, state.hero.hp - dmg);
    audio?.playHit?.();
    flashHeroHit();

    if (state.hero.hp <= 0) {
      handleDefeat();
      return;
    }

    phase = 'player';
    emitUpdate();
  }

  function queueEnemyTurn() {
    clearTimers();
    if (enemyHp <= 0) {
      handleVictory();
      return;
    }
    phase = 'busy';
    emitUpdate();
    pendingTimer = setTimeout(runEnemyTurn, ENEMY_TURN_DELAY_MS);
  }

  function start(nextEnemyKey, gameState, nextCallbacks = {}) {
    clearTimers();
    const resolvedDef = ENEMIES[nextEnemyKey] || ENEMIES.trasno;
    enemyKey = resolvedDef.id;
    enemyDef = resolvedDef;
    state = gameState;
    callbacks = nextCallbacks || {};
    enemyMaxHp = resolvedDef.maxHp;
    enemyHp = resolvedDef.maxHp;
    enemyStunnedTurns = 0;
    enemyHit = false;
    heroHit = false;
    outcomePayload = null;
    state.hero.defending = false;
    active = true;
    phase = 'player';
    log = [];

    pushLog(
      resolvedDef.isBoss
        ? `${resolvedDef.name} xorde entre o vapor xeado das Termas!`
        : `Un ${resolvedDef.name} aparece baixo o orballo!`,
      'start'
    );
    if (state?.flags?.hasBlessedOil && resolvedDef.weakToLantern) {
      pushLog('O teu farol arde con Aceite Bendito (Luz ×1.5).', 'status');
    }

    audio?.playEncounter?.();
    emitUpdate();
    return getSnapshot();
  }

  function attack() {
    if (!active || phase !== 'player') return false;
    state.hero.defending = false;

    const crit = Math.random() < 0.14;
    const base = state.hero.atk + randInt(0, 5) - Math.floor(enemyDef.def * 0.65);
    const dmg = Math.max(5, Math.round(base * (crit ? 1.45 : 1)));
    enemyHp = Math.max(0, enemyHp - dmg);

    audio?.playHit?.();
    pushLog(
      crit
        ? `Golpe certeiro! Atacas e causas ${dmg} de dano.`
        : `Atacas a ${enemyDef.name} e causas ${dmg} de dano.`,
      'player'
    );
    flashEnemyHit();
    queueEnemyTurn();
    return true;
  }

  function lantern() {
    if (!active || phase !== 'player') return false;
    if ((state.hero.lantern || 0) < LANTERN_COST) {
      pushLog(`Precisas ${LANTERN_COST} de Luz do Farol. Deféndete para recuperar aceite.`, 'warn');
      audio?.playBlip?.();
      emitUpdate();
      return false;
    }

    state.hero.defending = false;
    state.hero.lantern = Math.max(0, state.hero.lantern - LANTERN_COST);

    let dmg = 24 + (state.hero.level || 1) * 4 + randInt(0, 6) - Math.floor(enemyDef.def * 0.25);
    const tags = [];
    if (enemyDef.weakToLantern) {
      dmg *= 1.25;
      tags.push('débil á luz');
    }
    if (state?.flags?.hasBlessedOil) {
      dmg *= 1.5;
      tags.push('Aceite Bendito ×1.5');
    }
    dmg = Math.max(10, Math.round(dmg));
    enemyHp = Math.max(0, enemyHp - dmg);

    audio?.playLantern?.();
    const suffix = tags.length > 0 ? ` (${tags.join(', ')})` : '';
    pushLog(`Luz do Farol! Desatas ${dmg} de dano luminoso${suffix}.`, 'lantern');
    flashEnemyHit();
    queueEnemyTurn();
    return true;
  }

  function useItem(itemId) {
    if (!active || phase !== 'player') return false;
    const item = ITEMS[itemId];
    const count = state?.inventory?.[itemId] || 0;
    if (!item || !item.usableInBattle || count <= 0) {
      pushLog('Non tes ese obxecto dispoñible para o combate.', 'warn');
      emitUpdate();
      return false;
    }

    state.hero.defending = false;
    state.inventory[itemId] = count - 1;

    if (itemId === 'sal_gruesa') {
      const spiritMult = enemyDef.weakToLantern ? 1.25 : 1.0;
      const dmg = Math.round(((item.saltDamage || 32) + (state.hero.level || 1) * 3 + randInt(0, 5)) * spiritMult);
      enemyHp = Math.max(0, enemyHp - dmg);
      enemyStunnedTurns = Math.max(enemyStunnedTurns, item.stunTurns || 1);
      audio?.playLantern?.();
      pushLog(`Guindas Sal Groso! ${dmg} de dano e ${enemyDef.name} queda atordado 1 quenda.`, 'lantern');
      flashEnemyHit();
    } else if ((item.hpRestore || 0) > 0 || (item.lanternRestore || 0) > 0) {
      const hpBefore = state.hero.hp;
      const lanBefore = state.hero.lantern;
      if (item.hpRestore) {
        state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + item.hpRestore);
      }
      if (item.lanternRestore) {
        state.hero.lantern = Math.min(state.hero.maxLantern, state.hero.lantern + item.lanternRestore);
      }
      const hpGain = state.hero.hp - hpBefore;
      const lanGain = state.hero.lantern - lanBefore;
      audio?.playHeal?.();
      const parts = [];
      if (item.hpRestore) parts.push(`+${hpGain} HP`);
      if (item.lanternRestore) parts.push(`+${lanGain} Farol`);
      pushLog(`Usas ${item.name}: recuperas ${parts.join(' e ')}.`, 'heal');
    } else {
      pushLog(`Usas ${item.name}.`, 'player');
    }

    queueEnemyTurn();
    return true;
  }

  function defend() {
    if (!active || phase !== 'player') return false;
    state.hero.defending = true;
    const before = state.hero.lantern;
    state.hero.lantern = Math.min(state.hero.maxLantern, state.hero.lantern + 10);
    const gained = state.hero.lantern - before;

    audio?.playBlip?.();
    pushLog(`Protéxeste co capote (metade de dano) e recargas +${gained} de Luz do Farol.`, 'status');
    queueEnemyTurn();
    return true;
  }

  function finishOutcome() {
    if (!active || (phase !== 'victory' && phase !== 'defeat')) return false;
    clearTimers();
    const payload = outcomePayload;
    const cb = callbacks;
    const currentPhase = phase;
    active = false;
    phase = 'idle';
    outcomePayload = null;

    if (currentPhase === 'victory') {
      cb.onVictory?.(payload);
    } else {
      cb.onDefeat?.(payload);
    }
    cb.onEnd?.(currentPhase, payload);
    return true;
  }

  function performAction(action, payload) {
    if (action === 'attack') return attack();
    if (action === 'lantern') return lantern();
    if (action === 'item') return useItem(payload);
    if (action === 'defend') return defend();
    if (action === 'continue') return finishOutcome();
    return false;
  }

  function cancel() {
    clearTimers();
    active = false;
    phase = 'idle';
    outcomePayload = null;
  }

  return {
    start,
    attack,
    lantern,
    useItem,
    defend,
    performAction,
    finishOutcome,
    cancel,
    isActive: () => active,
    getSnapshot,
  };
}
