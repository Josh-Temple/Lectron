import { MAX_TACTICAL_TAPS, shuffle } from '../data/config.js';
import { TACTICAL_RELICS } from '../data/relics.js';
import {
  TACTICAL_ANOMALIES,
  TACTICAL_BLESSINGS,
  TACTICAL_BOSSES,
  TACTICAL_CARD_IDS
} from '../data/anomalies.js';
import { curInv, maxSlots, saveRunState } from './state.js';
import { recordRelicDiscovery } from './meta.js';

export function tacticalBoss(game, area = game.tacticalRoute.area) {
  return TACTICAL_BOSSES[(area - 1) % TACTICAL_BOSSES.length];
}

export function newTacticalArea(game, area = 1, blessings = {}) {
  const rng = game.rng;
  const deck = shuffle([...TACTICAL_CARD_IDS.slice(0, 6), ...shuffle(Object.keys(TACTICAL_ANOMALIES), rng).slice(0, 2)], rng);
  return { area, deck, open: deck.splice(0, 3), blessings, phase: 'cards', active: null, choices: [] };
}

export function restoreTacticalRoute(game, raw, savedPhase) {
  if (raw == null && (savedPhase === 'stage' || savedPhase === 'shop')) {
    return { ...newTacticalArea(game), phase: savedPhase, active: 'legacy' };
  }
  if (!raw || !Number.isSafeInteger(raw.area) || raw.area < 1 ||
      !Array.isArray(raw.deck) || !Array.isArray(raw.open) || raw.deck.length > 5 || raw.open.length > 3 ||
      !Array.isArray(raw.choices) || !raw.blessings || typeof raw.blessings !== 'object' ||
      Array.isArray(raw.blessings)) throw Error('Invalid tactical route');
  const ids = [...raw.open, ...raw.deck];
  const active = raw.active;
  const isCombat = active === 'boss' || active === 'legacy' ||
    (typeof active === 'string' && (active.startsWith('normal-') || Object.hasOwn(TACTICAL_ANOMALIES, active)));
  const phaseMatches = (savedPhase === 'route' && ['cards', 'supply', 'lab', 'blessing'].includes(raw.phase)) ||
    (savedPhase === raw.phase && ['stage', 'shop'].includes(raw.phase));
  if (!phaseMatches || ids.length > 8 || !ids.every(id => TACTICAL_CARD_IDS.includes(id)) ||
      new Set(ids).size !== ids.length || (raw.deck.length && raw.open.length !== 3) ||
      (raw.phase === 'cards' && active !== null) ||
      (raw.phase === 'stage' && !isCombat) ||
      (raw.phase === 'stage' && !['boss', 'legacy'].includes(active) && !raw.open.includes(active)) ||
      (['shop', 'supply', 'lab'].includes(raw.phase) && !(active === raw.phase && raw.open.includes(active)) &&
        !(raw.phase === 'shop' && active === 'legacy')) ||
      (active === 'boss' && ids.length !== 0) ||
      (raw.phase === 'blessing' && (active !== 'boss' || raw.choices.length !== 3 ||
        new Set(raw.choices).size !== 3 || !raw.choices.every(id => Object.hasOwn(TACTICAL_BLESSINGS, id))))) {
    throw Error('Invalid tactical card state');
  }
  const blessings = {};
  for (const [id, value] of Object.entries(raw.blessings)) {
    if (!Object.hasOwn(TACTICAL_BLESSINGS, id) || !Number.isSafeInteger(value) || value < 1 ||
        value > raw.area - 1 || (!TACTICAL_BLESSINGS[id].repeat && value !== 1)) throw Error('Invalid blessing');
    blessings[id] = value;
  }
  return {
    area: raw.area,
    deck: raw.deck.slice(),
    open: raw.open.slice(),
    blessings,
    phase: raw.phase,
    active,
    choices: raw.phase === 'blessing' ? raw.choices.slice() : []
  };
}

export function blessingRank(game, id) {
  return game.mode === 'tactical' ? game.tacticalRoute?.blessings[id] || 0 : 0;
}

export function tacticalTraits(game) {
  if (game.mode !== 'tactical' || game.tacticalRoute?.phase !== 'stage') return [];
  const id = game.tacticalRoute.active;
  if (id === 'boss') return tacticalBoss(game).traits;
  if (!Object.hasOwn(TACTICAL_ANOMALIES, id)) return [];
  const endlessArea = Math.max(0, (game.tacticalRoute?.area || 1) - 3);
  if (endlessArea <= 0) return [id];
  const allIds = Object.keys(TACTICAL_ANOMALIES);
  const primaryIdx = allIds.indexOf(id);
  const others = allIds.filter(trait => trait !== id);
  if (!others.length) return [id];
  const secondary = others[(endlessArea + primaryIdx) % others.length];
  return [id, secondary];
}

export function isTacticalFreezeBoss(game) {
  return game.mode === 'tactical' && game.tacticalRoute?.phase === 'stage' &&
    tacticalTraits(game).includes('freeze');
}

export function tacticalCard(game, id) {
  const t = game.hooks.t;
  if (id === 'boss') {
    const boss = tacticalBoss(game);
    return {
      icon: 'route_boss',
      name: t(`tacBoss.${boss.id}.name`),
      rule: boss.traits.map(trait => t(`anomaly.${trait}.name`)).join(t('route.bossTraitsJoin')),
      reward: t('route.cardBossReward')
    };
  }
  if (Object.hasOwn(TACTICAL_ANOMALIES, id)) {
    return {
      icon: TACTICAL_ANOMALIES[id].icon,
      name: t(`anomaly.${id}.name`),
      rule: t(`anomaly.${id}.rule`),
      reward: t('route.cardAnomalyReward')
    };
  }
  if (id === 'shop') return { icon: 'route_shop', name: t('route.cardShopName'), rule: t('route.cardShopRule'), reward: t('route.cardShopReward') };
  if (id === 'supply') return { icon: 'route_supply', name: t('route.cardSupplyName'), rule: t('route.cardSupplyRule'), reward: t('route.cardSupplyReward') };
  if (id === 'lab') return { icon: 'route_lab', name: t('route.cardLabName'), rule: t('route.cardLabRule'), reward: t('route.cardLabReward') };
  return { icon: 'route_normal', name: t('route.cardNormalName'), rule: t('route.cardNormalRule'), reward: t('route.cardNormalReward') };
}

export function enterTacticalRoute(game, focus = true) {
  game.state.busy = false;
  game.state.tappedThisStage = false;
  game.state.stageCleared = false;
  game.state.activeTool = null;
  game.state.swapFirst = null;
  game.hooks.syncTacticalScreen();
  game.hooks.updateUI();
  saveRunState(game, 'route');
  game.hooks.enterTacticalRoute(focus);
}

export function selectTacticalCard(game, id) {
  if (game.mode !== 'tactical' || game.tacticalRoute.phase !== 'cards' || game.state.runOver) return;
  const { open, deck } = game.tacticalRoute;
  if (id === 'boss' ? open.length || deck.length : !open.includes(id)) return;
  game.tacticalRoute.active = id;
  if (id === 'shop') {
    game.tacticalRoute.phase = 'shop';
    game.hooks.syncTacticalScreen();
    game.hooks.openShop();
    game.hooks.focusShopExit();
  } else if (id === 'supply' || id === 'lab') {
    game.tacticalRoute.phase = id;
    enterTacticalRoute(game);
  } else {
    game.tacticalRoute.phase = 'stage';
    game.state.taps = Math.min(game.state.maxTaps, game.state.taps + blessingRank(game, 'reserve'));
    game.hooks.startStage(false);
    game.hooks.focusCanvas();
    if (!game.state.taps) game.hooks.onGameOver();
  }
}

export function completeTacticalCard(game) {
  const route = game.tacticalRoute;
  const index = route.open.indexOf(route.active);
  if (index !== -1) {
    route.open.splice(index, 1);
    if (route.deck.length) route.open.push(route.deck.shift());
  }
  route.active = null;
  route.phase = 'cards';
  enterTacticalRoute(game);
}

export function labRareAvailable(game) {
  return TACTICAL_RELICS.filter(relic => relic.rarity === 'rare' && !curInv(game).owned.includes(relic.id));
}

export function labBenchRelic(game) {
  const inv = curInv(game);
  return TACTICAL_RELICS.find(relic => inv.owned.includes(relic.id) && !inv.equipped.includes(relic.id));
}

export function resolveTacticalEvent(game, choice) {
  if (game.mode !== 'tactical') return;
  const t = game.hooks.t;
  if (game.tacticalRoute.phase === 'supply') {
    if (choice === 'heal') game.state.taps = Math.min(game.state.maxTaps, game.state.taps + 5);
    else if (choice === 'capacity' && game.state.maxTaps < MAX_TACTICAL_TAPS) game.state.maxTaps = Math.min(MAX_TACTICAL_TAPS, game.state.maxTaps + 2);
    else return;
  } else if (game.tacticalRoute.phase === 'lab') {
    if (choice === 'rare') {
      const available = labRareAvailable(game);
      if (game.state.taps < 3 || !available.length) return;
      game.state.taps -= 3;
      const relic = shuffle(available, game.rng)[0];
      const inv = curInv(game);
      inv.owned.push(relic.id);
      recordRelicDiscovery(game, relic.id);
      const name = t(`relic.${relic.id}.name`);
      if (inv.equipped.length < maxSlots(game)) {
        inv.equipped.push(relic.id);
        game.hooks.toast(t('toast.relicEquipped', { name }), '#00e58b');
      } else {
        game.hooks.toast(t('toast.relicBenched', { name }), '#00e5ff');
      }
    } else if (choice === 'sell') {
      const relic = labBenchRelic(game);
      if (!relic) return;
      curInv(game).owned = curInv(game).owned.filter(id => id !== relic.id);
      game.state.coins += 6;
      game.hooks.toast(t('toast.relicSold', { name: t(`relic.${relic.id}.name`) }), '#ffb020');
    } else if (choice !== 'leave') return;
  } else return;
  completeTacticalCard(game);
}

export function offerTacticalBlessings(game) {
  const current = game.tacticalRoute.blessings;
  const entries = Object.entries(TACTICAL_BLESSINGS);
  const newIds = shuffle(entries.filter(([id]) => !current[id]).map(([id]) => id), game.rng);
  const repeats = shuffle(entries.filter(([id, value]) => value.repeat && current[id] && (!value.maxRank || current[id] < value.maxRank)).map(([id]) => id), game.rng);
  game.tacticalRoute.phase = 'blessing';
  game.tacticalRoute.choices = [...newIds, ...repeats].slice(0, 3);
  enterTacticalRoute(game);
}

export function chooseTacticalBlessing(game, id) {
  const route = game.tacticalRoute;
  if (game.mode !== 'tactical' || route.phase !== 'blessing' || !route.choices.includes(id)) return;
  const blessings = { ...route.blessings, [id]: (route.blessings[id] || 0) + 1 };
  game.tacticalRoute = newTacticalArea(game, route.area + 1, blessings);
  enterTacticalRoute(game);
}
