import {
  MAX_GOLD_PRICE,
  MAX_OVERDRIVE_LEVEL,
  MAX_TACTICAL_TAPS,
  MUTATIONS,
  OVERDRIVE_POOL_LIMIT,
  TOOLS,
  calcOverdriveTarget,
  defaultTuning,
  isTuningCustom,
  validateTuning
} from '../data/config.js';
import { OVERDRIVE_RELICS, TACTICAL_RELICS } from '../data/relics.js';
import { CORE_PASSIVES, normalizeCoreId } from '../data/cores.js';
import { ascensionEffects, clampAscension } from '../data/ascension.js';
import {
  OVERDRIVE_UPGRADES,
  OVERDRIVE_UPGRADE_MAX_LV,
  calcUpgradeCost,
  defaultUpgrades
} from '../data/upgrades.js';
import { BOSS_MODS } from '../data/anomalies.js';
import { normalizeLang } from '../i18n/index.js';

export function formatScore(n) {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1e9) return n.toExponential(2).replace('e+', 'e');
  return Math.round(n).toLocaleString('en-US');
}

export function newOverdriveEconomy() {
  return {
    upgrades: defaultUpgrades(),
    spent: 0,
    pool: null,
    fundStage: 0,
    fundPrincipal: 0,
    fundReturn: 0,
    compression: false
  };
}

export function sanitizeRecordEntry(raw) {
  const intOr0 = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0) ? Math.floor(v) : 0;
  return { stage: intOr0(raw?.stage), score: intOr0(raw?.score), chain: intOr0(raw?.chain) };
}

export function createInitialState() {
  return {
    stage: 1,
    coreId: 'standard',
    ascension: 0,
    victoryAchieved: false,
    isDailyRun: false,
    dailyDate: null,
    taps: 10,
    maxTaps: 15,
    coins: 4,
    score: 0,
    runScore: 0,
    targetScore: 420,
    wave: 1,
    waveMult: 1.0,
    gridSize: 6,
    burstLv: 4,
    bossMod: null,
    stageTrait: null,
    tappedThisStage: false,
    busy: false,
    spentPulseThisTurn: false,
    chainCount: 0,
    maxChainStage: 0,
    maxChainRun: 0,
    refillsThisTap: 0,
    snowballBonus: 0,
    crossBurstCount: 0,
    perimeterRailCount: 0,
    edgeHomingCount: 0,
    critContagionCount: 0,
    hazardBountyGold: 0,
    clutchSparkUsed: false,
    refillGambleUsed: false,
    finalSparkFired: false,
    echoFinisherUsed: false,
    rerollCharges: 0,
    novaSites: [],
    resonanceArcCount: 0,
    inResonanceArc: false,
    recycleProgress: 0,
    recycleEarnedStage: 0,
    firstBurstDone: false,
    stageFirstBurstDone: false,
    cascadeCharge: false,
    edgeReflectLeft: 0,
    mirrorShieldActive: false,
    phaseShiftUsed: false,
    pushUsed: false,
    bumperFlipUsed: false,
    relayNodeUsed: false,
    tapsUsedStage: 0,
    isSeededRun: false,
    customSeed: '',
    tapRelicLog: [],
    activeProtocol: null,
    offeredProtocol: null,
    breakthroughs: [],
    pendingRelicDraft: [],
    freeRerolls: 0,
    rerollWaveBonus: 0,
    toolOverclockBonus: 0,
    goldenFeverMult: 0,
    activeTool: null,
    swapFirst: null,
    rerollCost: 2,
    odEconomy: newOverdriveEconomy(),
    midasGold: 0,
    beamSplits: 0,
    inertiaBoost: 0,
    shopBaseReward: 0,
    shopTapBonus: 0,
    shopInterest: 0,
    shopSpent: false,
    shopSavingBonus: 0,
    shopMarkup: false,
    shopBossGuarantee: false,
    brokerDiscount: 0,
    miningProgress: 0,
    reactorMult: 1,
    echoCount: 0,
    firstPulsePending: true,
    wave2Preview: null,
    wave2Done: false,
    freezeTurnCount: 0,
    coolingTurnCount: 0,
    shake: 0,
    edgePulse: 0,
    edgePulseColor: '#00e5ff',
    hitstop: 0,
    hitstopCd: 0,
    refillTimer: 0,
    pendingRefill: false,
    stageCleared: false,
    runOver: false,
    isCustomRun: false,
    isDebugUsed: false,
    peekMode: false,
    lastShareText: '',
    startBest: { stage: 0, score: 0, chain: 0 },
    inv: {
      tactical: { owned: [], equipped: [], tools: ['swap'], mutations: { cross: 0, golden: 0, prism: 0 }, upgrades: defaultUpgrades() },
      overdrive: { owned: [], equipped: [], tools: ['blast'], mutations: { cross: 0, golden: 0, prism: 0 }, upgrades: defaultUpgrades() }
    }
  };
}

export function createDefaultHooks() {
  const noop = () => {};
  return {
    t: key => key,
    isReducedMotion: () => false,
    audio: noop,
    toast: noop,
    cutin: noop,
    relicProc: noop,
    pulseCoin: noop,
    bumpMultCore: noop,
    flashAnomaly: noop,
    updateLiveHUD: noop,
    updateUI: noop,
    renderShop: noop,
    updateShopHeading: noop,
    openShopModal: noop,
    openShop: noop,
    syncTacticalScreen: noop,
    enterTacticalRoute: noop,
    closeLoadoutSheet: noop,
    clampKeyboardCell: noop,
    focusCanvas: noop,
    focusShopExit: noop,
    onModeRestored: noop,
    onGameOver: noop,
    startStage: noop,
    scheduleShop: noop,
    clearShopTimer: noop,
    clearPointers: noop,
    getMuted: () => false,
    setMuted: noop,
    onLangRestored: noop
  };
}

export function createGameContext(options = {}) {
  const pathname = options.pathname ?? '/';
  const initialLang = normalizeLang(options.initialLang) || 'ja';
  return {
    mode: 'tactical',
    tacticalRoute: null,
    tuning: defaultTuning(),
    customTuning: defaultTuning(),
    preferences: { numbers: false, reduceMotion: false, lang: initialLang, bgmVolume: 55, sfxVolume: 85, gameSpeed: 1, windowMode: 'windowed', uiScale: 100 },
    records: {
      tactical: { stage: 0, score: 0, chain: 0 },
      overdrive: { stage: 0, score: 0, chain: 0 }
    },
    state: createInitialState(),
    grid: [],
    bumpers: [],
    droplets: [],
    particles: [],
    rings: [],
    arcs: [],
    floaters: [],
    shopOffers: [],
    boardPx: 340,
    baseRng: options.rng || (() => Math.random()),
    rng: options.rng || (() => Math.random()),
    storage: options.storage || null,
    storageKey: 'lectron.preferences.v1:' + pathname,
    recordsKey: 'lectron.records.v1:' + pathname,
    metaKey: 'lectron.meta.v1:' + pathname,
    selectedCoreId: 'standard',
    selectedAscension: { tactical: 0, overdrive: 0 },
    meta: null,
    runSaveKey: 'lectron.run.v1:' + pathname,
    hooks: { ...createDefaultHooks(), ...(options.hooks || {}) }
  };
}

export function curInv(game) {
  return game.state.inv[game.mode];
}

export function relicCatalog(game) {
  return game.mode === 'tactical' ? TACTICAL_RELICS : OVERDRIVE_RELICS;
}

export function maxSlots(game) {
  let base = game.mode === 'tactical' ? game.tuning.tacSlots : game.tuning.odSlots;
  const cid = game.state?.coreId || 'standard';
  if (cid === 'modular') base = Math.min(12, base + 2);
  else if (cid === 'cryo' || cid === 'chaos') base = Math.max(2, base - 1);
  const asc = ascensionEffects(game.state?.ascension || 0);
  if (asc.slotPenalty > 0) base = Math.max(3, base - asc.slotPenalty);
  if (game.mode === 'overdrive' && Array.isArray(game.state?.breakthroughs) && game.state.breakthroughs.includes('extra_slot')) {
    base = Math.min(12, base + 1);
  }
  return base;
}

export function hasRelic(game, id) {
  const eq = curInv(game).equipped;
  if (game.mode === 'overdrive' && game.state?.bossMod?.id === 'lockdown' && eq.length > 0) {
    const activeCount = Math.max(0, eq.length - 2);
    return eq.slice(0, activeCount).includes(id);
  }
  return eq.includes(id);
}

export function countBenchRelics(game) {
  const inv = curInv(game);
  const eqSet = new Set(inv.equipped || []);
  return (inv.owned || []).filter(id => !eqSet.has(id)).length;
}

export function prob(game, base) {
  return Math.min(0.95, base * game.tuning.probMult);
}

export function triggerHitstop(game, ms = 28) {
  if (game.hooks.isReducedMotion() || game.state.hitstopCd > 0) return;
  game.state.hitstop = Math.max(game.state.hitstop, Math.min(0.035, Math.max(0.020, ms / 1000)));
  game.state.hitstopCd = 0.14;
}

export function addFloater(game, x, y, text, color = '#fff', size = 13) {
  game.floaters.push({ x, y, text, color, size, life: 1.0, vy: -38 });
}

export function spawnRing(game, x, y, color, maxR) {
  game.rings.push({ x, y, r: 4, maxR, color, life: 1.0 });
}

export function spawnParticles(game, x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const a = game.rng() * Math.PI * 2;
    const sp = 50 + game.rng() * 140;
    game.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: 1.8 + game.rng() * 2.8, color, life: 1.0
    });
  }
}

export function countRemainingDrops(game) {
  const size = game.state.gridSize;
  let count = 0;
  for (let r = 0; r < size; r++) {
    const row = game.grid[r];
    if (!row) continue;
    for (let c = 0; c < size; c++) {
      if (row[c]) count++;
    }
  }
  return count;
}

export function overdriveOpeningLevel(game) {
  const stage = game.state.stage;
  const preClear = game.tuning.initBurstLv + Math.max(0, Math.floor((stage - 10) / 2));
  const endlessBonus = stage > 18 ? Math.floor((stage - 18) * 1.5) : 0;
  return Math.min(MAX_OVERDRIVE_LEVEL, preClear + endlessBonus);
}

export function overdriveStartingTaps(game) {
  const cid = game.state?.coreId || 'standard';
  const asc = ascensionEffects(game.state?.ascension || 0);
  const tapDropStage = asc.tapPenalty > 0 ? 7 : 10;
  let base = game.state.bossMod?.id === 'onetap' ? 2 : game.state.stage >= tapDropStage ? 4 : 5;
  if (cid === 'glass' && game.state.bossMod?.id !== 'onetap') base = 3;
  else if (cid === 'ionizer' && game.state.bossMod?.id !== 'onetap') base = Math.max(3, base - 1);
  const taps = Math.max(1, base - (hasRelic(game, 'one_shot_pulse') ? 3 : 0) - (hasRelic(game, 'pulse_compress') ? 1 : 0));
  return hasRelic(game, 'glass_accelerator') ? Math.ceil(taps / 2) : taps;
}

export function restoreOverdriveEconomy(game, raw) {
  const economy = newOverdriveEconomy();
  const validGold = value => Number.isFinite(value) ? Math.max(0, Math.min(MAX_GOLD_PRICE, Math.floor(value))) : 0;
  for (const u of OVERDRIVE_UPGRADES) {
    const rank = raw?.upgrades?.[u.id];
    if (Number.isSafeInteger(rank) && rank > 0) economy.upgrades[u.id] = Math.min(OVERDRIVE_UPGRADE_MAX_LV, rank);
  }
  economy.spent = validGold(raw?.spent);
  economy.fundStage = raw?.fundStage === game.state.stage ? game.state.stage : 0;
  economy.fundPrincipal = economy.fundStage ? validGold(raw?.fundPrincipal) : 0;
  economy.fundReturn = validGold(raw?.fundReturn);
  economy.compression = raw?.compression === true;
  if (Array.isArray(raw?.pool)) {
    const valid = new Set(OVERDRIVE_RELICS.map(relic => relic.id));
    economy.pool = [...new Set(raw.pool.filter(id => valid.has(id)))].slice(0, OVERDRIVE_POOL_LIMIT);
  }
  return economy;
}

export function loadPreferences(game) {
  if (!game.storage) return;
  try {
    const saved = JSON.parse(game.storage.getItem(game.storageKey) || 'null');
    if (!saved || saved.version !== 1) return;
    // Migrate legacy `tuning` or load `customTuning` strictly into customTuning (never official `game.tuning`).
    const rawCustom = saved.customTuning ?? saved.tuning;
    if (rawCustom) Object.assign(game.customTuning, validateTuning(rawCustom).values);
    if (typeof saved.muted === 'boolean') game.hooks.setMuted(saved.muted);
    for (const key of ['numbers', 'reduceMotion']) {
      if (typeof saved.preferences?.[key] === 'boolean') game.preferences[key] = saved.preferences[key];
    }
    for (const key of ['bgmVolume', 'sfxVolume']) {
      const v = Number(saved.preferences?.[key]);
      if (Number.isFinite(v)) game.preferences[key] = Math.max(0, Math.min(100, Math.round(v)));
    }
    if (['windowed', 'borderless', 'fullscreen'].includes(saved.preferences?.windowMode)) {
      game.preferences.windowMode = saved.preferences.windowMode;
    }
    const rawScale = Number(saved.preferences?.uiScale);
    if ([90, 100, 110, 125].includes(rawScale)) game.preferences.uiScale = rawScale;
    const rawSpd = Number(saved.preferences?.gameSpeed);
    if ([1, 1.5, 2].includes(rawSpd)) game.preferences.gameSpeed = rawSpd;
    const savedLang = normalizeLang(saved.lang ?? saved.preferences?.lang);
    if (savedLang) {
      game.preferences.lang = savedLang;
      game.hooks.onLangRestored(savedLang);
    }
  } catch (_) { /* Storage unavailable or malformed; defaults remain usable. */ }
}

export function savePreferences(game) {
  if (!game.storage) return false;
  try {
    game.storage.setItem(game.storageKey, JSON.stringify({
      version: 1,
      lang: game.preferences.lang,
      customTuning: game.customTuning,
      muted: game.hooks.getMuted(),
      preferences: {
        numbers: game.preferences.numbers,
        reduceMotion: game.preferences.reduceMotion,
        lang: game.preferences.lang,
        bgmVolume: game.preferences.bgmVolume,
        sfxVolume: game.preferences.sfxVolume,
      gameSpeed: game.preferences.gameSpeed || 1,
        windowMode: game.preferences.windowMode,
        uiScale: game.preferences.uiScale
      }
    }));
    return true;
  } catch (_) { return false; }
}

export function loadRecords(game) {
  if (!game.storage) return;
  try {
    const saved = JSON.parse(game.storage.getItem(game.recordsKey) || 'null');
    if (!saved || saved.version !== 1) return;
    game.records.tactical = sanitizeRecordEntry(saved.tactical);
    game.records.overdrive = sanitizeRecordEntry(saved.overdrive);
  } catch (_) {}
}

export function saveRecords(game) {
  if (!game.storage) return false;
  try {
    game.storage.setItem(game.recordsKey, JSON.stringify({
      version: 1,
      tactical: game.records.tactical,
      overdrive: game.records.overdrive
    }));
    return true;
  } catch (_) { return false; }
}

export function commitBestRecords(game) {
  if (game.state.isCustomRun || game.state.isDebugUsed || game.state.isSeededRun) return;
  const rec = game.records[game.mode];
  let changed = false;
  if (game.state.stage > rec.stage) { rec.stage = game.state.stage; changed = true; }
  if (game.state.runScore > rec.score) { rec.score = game.state.runScore; changed = true; }
  if (game.state.maxChainRun > rec.chain) { rec.chain = game.state.maxChainRun; changed = true; }
  if (changed) saveRecords(game);
}

export function clearRunSave(game) {
  if (!game.storage) return;
  try {
    if (typeof game.storage.removeItem === 'function') game.storage.removeItem(game.runSaveKey);
    else game.storage.setItem(game.runSaveKey, '');
  } catch (_) {}
}

export function shouldAutosaveStage(game) {
  if (game.state.runOver) return false;
  const inv = curInv(game);
  const mut = inv.mutations;
  const hasUpg = game.mode === 'overdrive' && Object.values(inv.upgrades || {}).some(v => v > 0);
  return game.state.stage > 1 || inv.owned.length > 0 || game.state.coins !== 4 ||
    mut.cross > 0 || mut.golden > 0 || mut.prism > 0 || hasUpg || game.state.isCustomRun || game.state.isDebugUsed || game.state.isSeededRun;
}

export function serializeGrid(game) {
  return game.grid.map(row => row.map(d => d ? {
    lv: d.lv,
    burstLv: d.burstLv,
    type: d.type,
    frozen: !!d.frozen,
    armor: d.armor || null,
    bonusBase: d.bonusBase || 0
  } : null));
}

export function saveRunState(game, phase = 'stage') {
  if (game.state.runOver || !game.storage) return false;
  const { state, mode } = game;
  try {
    const payload = {
      version: 1,
      mode,
      phase,
      isCustomRun: !!state.isCustomRun,
      isDebugUsed: !!state.isDebugUsed,
      isSeededRun: !!state.isSeededRun,
      customSeed: state.customSeed || '',
      isDailyRun: !!state.isDailyRun,
      dailyDate: state.dailyDate || null,
      runTuning: state.isCustomRun ? { ...game.tuning } : null,
      tacticalRoute: mode === 'tactical' ? game.tacticalRoute : null,
      stage: state.stage,
      coreId: normalizeCoreId(state.coreId),
      ascension: clampAscension(state.ascension),
      runToken: typeof state.runToken === 'string' && state.runToken ? state.runToken : null,
      breakthroughs: Array.isArray(state.breakthroughs) ? state.breakthroughs.slice(0, 4) : [],
      activeProtocol: typeof state.activeProtocol === 'string' ? state.activeProtocol : null,
      offeredProtocol: typeof state.offeredProtocol === 'string' ? state.offeredProtocol : null,
      freeRerolls: Math.max(0, Math.floor(Number(state.freeRerolls) || 0)),
      rerollCharges: Math.max(0, Math.min(8, Math.floor(Number(state.rerollCharges) || 0))),
      victoryAchieved: !!state.victoryAchieved,
      taps: state.taps,
      maxTaps: state.maxTaps,
      coins: state.coins,
      score: state.score,
      runScore: state.runScore,
      maxChainRun: state.maxChainRun,
      maxChainStage: state.maxChainStage,
      targetScore: state.targetScore,
      wave: state.wave,
      waveMult: state.waveMult,
      gridSize: state.gridSize,
      burstLv: state.burstLv,
      stageTrait: state.stageTrait || null,
      snowballBonus: state.snowballBonus,
      recycleProgress: state.recycleProgress,
      recycleEarnedStage: state.recycleEarnedStage,
      rerollCost: state.rerollCost,
      odEconomy: mode === 'overdrive' ? {
        ...state.odEconomy,
        upgrades: { ...state.inv.overdrive.upgrades },
        prices: Object.fromEntries(OVERDRIVE_UPGRADES.map(u => [u.id, calcUpgradeCost(u.id, state.inv.overdrive.upgrades[u.id] || 0)]))
      } : null,
      shopBaseReward: state.shopBaseReward,
      shopTapBonus: state.shopTapBonus,
      shopInterest: state.shopInterest,
      shopSpent: state.shopSpent,
      shopSavingBonus: state.shopSavingBonus,
      shopMarkup: state.shopMarkup,
      shopBossGuarantee: mode === 'overdrive' && !!state.shopBossGuarantee,
      pendingRelicDraft: mode === 'overdrive' && Array.isArray(state.pendingRelicDraft)
        ? state.pendingRelicDraft.slice(0, 3)
        : [],
      brokerDiscount: Math.max(0, Math.min(CORE_PASSIVES.broker.maxShopDiscount, Math.floor(Number(state.brokerDiscount) || 0))),
      stageFirstBurstDone: !!state.stageFirstBurstDone,
      cascadeCharge: !!state.cascadeCharge,
      miningProgress: state.miningProgress,
      reactorMult: state.reactorMult,
      phaseShiftUsed: state.phaseShiftUsed,
      pushUsed: state.pushUsed,
      mirrorShieldActive: state.mirrorShieldActive,
      wave2Done: state.wave2Done,
      freezeTurnCount: state.freezeTurnCount,
      coolingTurnCount: state.coolingTurnCount,
      startBest: state.startBest,
      inv: {
        tactical: {
          owned: state.inv.tactical.owned.slice(),
          equipped: state.inv.tactical.equipped.slice(),
          tools: state.inv.tactical.tools.slice(),
          mutations: { ...state.inv.tactical.mutations }
        },
        overdrive: {
          owned: state.inv.overdrive.owned.slice(),
          equipped: state.inv.overdrive.equipped.slice(),
          tools: state.inv.overdrive.tools.slice(),
          mutations: { ...state.inv.overdrive.mutations },
          upgrades: { ...state.inv.overdrive.upgrades }
        }
      },
      grid: phase === 'stage' ? serializeGrid(game) : null,
      bumpers: phase === 'stage' ? game.bumpers.map(row => row.slice()) : null,
      wave2Preview: phase === 'stage' && Array.isArray(state.wave2Preview) ? state.wave2Preview : null,
      offers: phase === 'shop' ? game.shopOffers.map(o => ({ kind: o.kind, id: o.item.id, bought: !!o.bought })) : null
    };
    game.storage.setItem(game.runSaveKey, JSON.stringify(payload));
    return true;
  } catch (_) { return false; }
}

export function sanitizeSavedInv(game, rawInv, m) {
  const catIds = new Set((m === 'tactical' ? TACTICAL_RELICS : OVERDRIVE_RELICS).map(r => r.id));
  const toolIds = new Set(TOOLS.map(t => t.id));
  const slotCap = m === game.mode ? maxSlots(game) : (m === 'tactical' ? game.tuning.tacSlots : game.tuning.odSlots);
  const owned = Array.isArray(rawInv?.owned) ? [...new Set(rawInv.owned.filter(id => catIds.has(id)))] : [];
  const ownedSet = new Set(owned);
  const equipped = Array.isArray(rawInv?.equipped)
    ? [...new Set(rawInv.equipped.filter(id => ownedSet.has(id)))].slice(0, slotCap)
    : [];
  const tools = Array.isArray(rawInv?.tools)
    ? rawInv.tools.filter(id => toolIds.has(id)).slice(0, 3)
    : (m === 'tactical' ? ['swap'] : ['blast']);
  const clampMut = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0) ? Math.min(OVERDRIVE_UPGRADE_MAX_LV, Math.floor(v)) : 0;
  const mutations = {
    cross: clampMut(rawInv?.mutations?.cross),
    golden: clampMut(rawInv?.mutations?.golden),
    prism: clampMut(rawInv?.mutations?.prism)
  };
  const upgrades = defaultUpgrades();
  if (m === 'overdrive' && rawInv?.upgrades && typeof rawInv.upgrades === 'object' && !Array.isArray(rawInv.upgrades)) {
    for (const u of OVERDRIVE_UPGRADES) {
      upgrades[u.id] = clampMut(rawInv.upgrades[u.id]);
    }
  }
  return { owned, equipped, tools, mutations, upgrades };
}

export function restoreRunState(game, deps) {
  if (!game.storage) return false;
  let rawStr;
  try { rawStr = game.storage.getItem(game.runSaveKey); } catch (_) { return false; }
  if (!rawStr) return false;
  const { state } = game;
  try {
    const saved = JSON.parse(rawStr);
    if (!saved || saved.version !== 1) { clearRunSave(game); return false; }
    if (saved.mode !== 'tactical' && saved.mode !== 'overdrive') { clearRunSave(game); return false; }
    if (!['stage', 'shop'].includes(saved.phase) && !(saved.mode === 'tactical' && saved.phase === 'route')) { clearRunSave(game); return false; }
    const stg = Number(saved.stage);
    const gSz = Number(saved.gridSize);
    const coins = Number(saved.coins);
    const taps = Number(saved.taps);
    if (!Number.isInteger(stg) || stg < 1 || (saved.mode === 'tactical' ? !Number.isSafeInteger(stg) : stg > 999)) { clearRunSave(game); return false; }
    if (!Number.isInteger(gSz) || gSz < 6 || gSz > 8) { clearRunSave(game); return false; }
    if (!Number.isFinite(coins) || coins < -30 || !Number.isFinite(taps) || taps < 0) { clearRunSave(game); return false; }

    const savedRoute = saved.mode === 'tactical' ? deps.restoreTacticalRoute(game, saved.tacticalRoute, saved.phase) : null;
    game.mode = saved.mode;
    game.tacticalRoute = savedRoute;

    // Restore custom/debug flags and isolate official runs from customTuning
    Object.assign(game.tuning, defaultTuning());
    state.isCustomRun = saved.isCustomRun === true;
    state.isDebugUsed = saved.isDebugUsed === true;
    state.isSeededRun = saved.isSeededRun === true;
    state.customSeed = typeof saved.customSeed === 'string' ? saved.customSeed : '';
    state.isDailyRun = saved.isDailyRun === true;
    state.dailyDate = typeof saved.dailyDate === 'string' ? saved.dailyDate : null;
    if (state.isCustomRun && saved.runTuning) {
      Object.assign(game.tuning, validateTuning(saved.runTuning).values);
    } else if (isTuningCustom(game.tuning)) {
      Object.assign(game.tuning, defaultTuning());
    }

    game.hooks.onModeRestored(game.mode);

    state.coreId = normalizeCoreId(saved.coreId);
    state.ascension = clampAscension(saved.ascension ?? 0);
    state.runToken = typeof saved.runToken === 'string' && saved.runToken ? saved.runToken : null;
    state.breakthroughs = Array.isArray(saved.breakthroughs) ? saved.breakthroughs.filter(x => typeof x === 'string').slice(0, 4) : [];
    state.activeProtocol = typeof saved.activeProtocol === 'string' ? saved.activeProtocol : null;
    state.offeredProtocol = typeof saved.offeredProtocol === 'string' ? saved.offeredProtocol : null;
    state.freeRerolls = Math.max(0, Math.floor(Number(saved.freeRerolls) || 0));
    state.rerollCharges = Math.max(0, Math.min(8, Math.floor(Number(saved.rerollCharges) || 0)));
    state.victoryAchieved = saved.victoryAchieved === true;
    state.inv.tactical = sanitizeSavedInv(game, saved.inv?.tactical, 'tactical');
    state.inv.overdrive = sanitizeSavedInv(game, saved.inv?.overdrive, 'overdrive');
    state.stage = stg;
    state.maxTaps = game.mode === 'tactical' && Number.isInteger(saved.maxTaps)
      ? Math.min(MAX_TACTICAL_TAPS, Math.max(15, saved.maxTaps)) : 15;
    state.taps = Math.min(game.mode === 'tactical' ? state.maxTaps : 15, Math.floor(taps));
    state.coins = Math.floor(coins);
    state.score = Math.max(0, Math.floor(Number(saved.score) || 0));
    state.runScore = Math.max(state.score, Math.floor(Number(saved.runScore) || 0));
    state.maxChainStage = Math.max(0, Math.floor(Number(saved.maxChainStage) || 0));
    state.maxChainRun = Math.max(state.maxChainStage, Math.floor(Number(saved.maxChainRun) || 0));
    state.gridSize = gSz;
    const savedLevelCap = game.mode === 'overdrive' ? MAX_OVERDRIVE_LEVEL : 25;
    state.burstLv = Math.max(2, Math.min(savedLevelCap, Math.floor(Number(saved.burstLv) || game.tuning.initBurstLv)));
    state.wave = Math.max(1, Math.floor(Number(saved.wave) || 1));
    state.waveMult = Math.max(1, Number(saved.waveMult) || 1.0);
    state.snowballBonus = Math.max(0, Math.floor(Number(saved.snowballBonus) || 0));
    state.recycleProgress = Math.max(0, Math.floor(Number(saved.recycleProgress) || 0));
    state.recycleEarnedStage = Math.max(0, Math.floor(Number(saved.recycleEarnedStage) || 0));
    state.rerollCost = Math.max(2, Math.min(MAX_GOLD_PRICE, Math.floor(Number(saved.rerollCost) || 2)));
    state.odEconomy = restoreOverdriveEconomy(game, saved.odEconomy);
    for (const u of OVERDRIVE_UPGRADES) {
      const mergedLv = Math.max(state.inv.overdrive.upgrades[u.id] || 0, state.odEconomy.upgrades[u.id] || 0);
      state.inv.overdrive.upgrades[u.id] = mergedLv;
      state.odEconomy.upgrades[u.id] = mergedLv;
    }
    if (game.mode === 'overdrive' && saved.phase === 'shop' && !saved.odEconomy) {
      state.rerollCost = 2 ** Math.min(996, state.rerollCost - 1);
    }
    state.inertiaBoost = 0;
    state.shopBaseReward = Math.max(0, Math.floor(Number(saved.shopBaseReward) || 0));
    state.shopTapBonus = Math.max(0, Math.floor(Number(saved.shopTapBonus) || 0));
    state.shopInterest = Math.min(10, sanitizeRecordEntry({ score: saved.shopInterest }).score);
    state.shopSpent = saved.shopSpent === true || state.rerollCost > 2 ||
      (Array.isArray(saved.offers) && saved.offers.some(o => o?.bought));
    state.shopSavingBonus = game.mode === 'overdrive' ? (saved.shopSavingBonus === 7 ? 7 : 3) : 0;
    state.shopMarkup = saved.shopMarkup === true;
    state.shopBossGuarantee = game.mode === 'overdrive' && saved.shopBossGuarantee === true;
    const validOvdRelicIds = new Set(OVERDRIVE_RELICS.map(r => r.id));
    const ownedOvdSet = new Set(state.inv.overdrive.owned);
    state.pendingRelicDraft = game.mode === 'overdrive' && Array.isArray(saved.pendingRelicDraft)
      ? [...new Set(saved.pendingRelicDraft.filter(id => validOvdRelicIds.has(id) && !ownedOvdSet.has(id)))].slice(0, 3)
      : [];
    state.brokerDiscount = Math.max(0, Math.min(CORE_PASSIVES.broker.maxShopDiscount, Math.floor(Number(saved.brokerDiscount) || 0)));
    state.stageFirstBurstDone = saved.stageFirstBurstDone === true;
    state.cascadeCharge = saved.cascadeCharge === true;
    state.miningProgress = sanitizeRecordEntry({ score: saved.miningProgress }).score % 10;
    state.reactorMult = Number.isFinite(saved.reactorMult) ? Math.max(1, saved.reactorMult) : 1;
    state.firstPulsePending = true;
    state.phaseShiftUsed = !!saved.phaseShiftUsed;
    state.pushUsed = !!saved.pushUsed;
    state.mirrorShieldActive = !!saved.mirrorShieldActive;
    state.wave2Done = !!saved.wave2Done;
    state.freezeTurnCount = Math.max(0, Math.floor(Number(saved.freezeTurnCount) || 0));
    state.coolingTurnCount = Math.max(0, Math.floor(Number(saved.coolingTurnCount) || 0));
    state.startBest = saved.startBest ? sanitizeRecordEntry(saved.startBest) : { ...game.records[game.mode] };
    state.tappedThisStage = false;
    state.busy = false;
    state.chainCount = 0;
    state.refillsThisTap = 0;
    state.crossBurstCount = 0;
    state.resonanceArcCount = 0;
    state.inResonanceArc = false;
    state.activeTool = null;
    state.swapFirst = null;
    state.pendingRefill = false;
    state.runOver = false;
    state.hitstop = 0;
    state.hitstopCd = 0;
    game.droplets = [];
    game.particles = [];
    game.rings = [];
    game.arcs = [];
    game.floaters = [];

    if (game.mode === 'overdrive') {
      state.bossMod = (state.stage % 3 === 0) ? BOSS_MODS[(Math.floor(state.stage / 3) - 1) % BOSS_MODS.length] : null;
      state.stageTrait = typeof saved.stageTrait === 'string' ? saved.stageTrait : null;
      state.targetScore = calcOverdriveTarget(state.stage, game.tuning.odCurve);
    } else {
      state.bossMod = null;
      state.stageTrait = null;
    }

    const validTypes = new Set(['normal', 'cross', 'golden', 'prism']);
    if (saved.phase === 'route') {
      deps.createEmptyBoard(game, 6);
      state.stageCleared = false;
    } else if (saved.phase === 'stage') {
      if (!Array.isArray(saved.grid) || saved.grid.length !== gSz) { clearRunSave(game); return false; }
      deps.createEmptyBoard(game, gSz);
      let atomCount = 0;
      for (let r = 0; r < gSz; r++) {
        if (!Array.isArray(saved.grid[r]) || saved.grid[r].length !== gSz) { clearRunSave(game); return false; }
        for (let c = 0; c < gSz; c++) {
          const b = saved.bumpers?.[r]?.[c];
          if (b === '/' || b === '\\') game.bumpers[r][c] = b;
          const cell = saved.grid[r][c];
          if (cell && typeof cell === 'object') {
            const bLv = Math.max(2, Math.min(savedLevelCap, Math.floor(Number(cell.burstLv) || state.burstLv)));
            const lv = Math.max(1, Math.min(bLv - 1, Math.floor(Number(cell.lv) || 1)));
            const tp = validTypes.has(cell.type) ? cell.type : 'normal';
            const arm = (cell.armor === 'UD' || cell.armor === 'LR') ? cell.armor : null;
            const drop = deps.makeDrop(game, lv, bLv, { type: tp, frozen: !!cell.frozen, armor: arm });
            drop.scale = 1;
            if (cell.bonusBase > 0) drop.bonusBase = Math.floor(cell.bonusBase);
            game.grid[r][c] = drop;
            atomCount++;
          }
        }
      }
      if (atomCount === 0 || state.taps <= 0) { clearRunSave(game); return false; }
      state.wave2Preview = Array.isArray(saved.wave2Preview)
        ? saved.wave2Preview.filter(p => p && Number.isInteger(p.r) && p.r >= 0 && p.r < gSz && Number.isInteger(p.c) && p.c >= 0 && p.c < gSz)
          .map(p => ({ r: p.r, c: p.c, lv: Math.max(1, Math.min(state.burstLv - 1, Math.floor(Number(p.lv) || 1))), type: p.type === 'cross' ? 'cross' : 'normal' }))
        : null;
      state.stageCleared = false;
    } else {
      deps.createEmptyBoard(game, 6);
      deps.populateGrid(game, false);
      state.stageCleared = true;
      game.shopOffers = [];
      if (Array.isArray(saved.offers) && saved.offers.length > 0) {
        const cat = relicCatalog(game);
        saved.offers.forEach(o => {
          if (!o || typeof o !== 'object') return;
          let item = null;
          if (o.kind === 'relic') item = cat.find(r => r.id === o.id);
          else if (o.kind === 'mutation') item = MUTATIONS.find(m => m.id === o.id);
          else if (o.kind === 'tool') item = TOOLS.find(t => t.id === o.id);
          else if (o.kind === 'taps') item = { id: 'buy_taps', cost: 3 };
          if (item) game.shopOffers.push({ kind: o.kind, item, bought: !!o.bought });
        });
      }
      if (game.mode === 'overdrive' && !state.odEconomy.pool) {
        deps.initializeOverdrivePool(game, game.shopOffers.filter(offer => offer.kind === 'relic').map(offer => offer.item.id));
      }
      if (game.shopOffers.length === 0) {
        deps.generateShopOffers(game, { guaranteeEpicPlus: state.shopBossGuarantee });
      }
      game.hooks.updateShopHeading();
      game.hooks.renderShop();
      if (game.mode === 'overdrive' && state.pendingRelicDraft.length > 0 && typeof game.hooks.openRelicDraft === 'function') {
        game.hooks.openRelicDraft(state.pendingRelicDraft, () => game.hooks.openShopModal());
      } else {
        game.hooks.openShopModal();
      }
    }

    game.hooks.syncTacticalScreen();
    game.hooks.clampKeyboardCell();
    game.hooks.updateUI();
    game.hooks.toast(game.hooks.t('toast.resumed'), '#00e5ff');
    return true;
  } catch (_) {
    clearRunSave(game);
    return false;
  }
}
