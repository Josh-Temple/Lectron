import { evaluateSteamAchievements } from '../data/achievements.js';
import { QUANTUM_CORES, normalizeCoreId } from '../data/cores.js';
import { MAX_ASCENSION, clampAscension } from '../data/ascension.js';

export function createDefaultMeta() {
  return {
    version: 1,
    unlockedCores: ['standard'],
    unlockedAchievements: [],
    discoveredRelics: {},
    seenAnomalies: [],
    seenBosses: [],
    stats: {
      totalIonizations: 0,
      totalReflections: 0,
      maxChain: 0,
      maxGold: 0,
      maxRelicsInRun: 0,
      freezeBossDefeated: false,
      area1BossDefeated: false,
      area3BossDefeated: false,
      totalRuns: 0,
      tacticalVictories: 0,
      overdriveVictories: 0,
      maxWave: 1
    },
    maxAscension: { tactical: 0, overdrive: 0 },
    dailyRecords: {},
    recentRuns: []
  };
}

export function isOfficialRun(game) {
  return Boolean(game?.state && !game.state.isCustomRun && !game.state.isDebugUsed && !game.state.isSeededRun);
}

export function isCoreUnlocked(game, coreId) {
  const id = normalizeCoreId(coreId);
  if (id === 'standard') return true;
  return Boolean(game?.meta?.unlockedCores?.includes(id));
}

export function hasCoreSelectionUnlocked(game) {
  const meta = game?.meta;
  if (!meta) return false;
  const totalRuns = meta.stats?.totalRuns || 0;
  const area1BossDefeated = Boolean(meta.stats?.area1BossDefeated || meta.stats?.area3BossDefeated);
  const victories = (meta.stats?.tacticalVictories || 0) + (meta.stats?.overdriveVictories || 0);
  const maxAsc = typeof meta.maxAscension === 'number'
    ? meta.maxAscension
    : Math.max(meta.maxAscension?.tactical || 0, meta.maxAscension?.overdrive || 0);
  return totalRuns >= 1 || area1BossDefeated || victories >= 1 || maxAsc >= 1;
}

export function sanitizeMeta(raw) {
  const base = createDefaultMeta();
  if (!raw || typeof raw !== 'object') return base;
  const unlocked = new Set(['standard']);
  if (Array.isArray(raw.unlockedCores)) {
    for (const id of raw.unlockedCores) {
      const norm = normalizeCoreId(id);
      if (norm) unlocked.add(norm);
    }
  }
  base.unlockedCores = [...unlocked];
  if (Array.isArray(raw.unlockedAchievements)) {
    base.unlockedAchievements = [...new Set(raw.unlockedAchievements.filter(x => typeof x === 'string'))];
  }

  if (raw.discoveredRelics && typeof raw.discoveredRelics === 'object') {
    for (const [id, entry] of Object.entries(raw.discoveredRelics)) {
      if (!entry || typeof entry !== 'object') continue;
      base.discoveredRelics[id] = {
        count: Math.max(0, Math.floor(Number(entry.count) || 0)),
        maxStage: Math.max(0, Math.floor(Number(entry.maxStage) || 0))
      };
    }
  }
  if (Array.isArray(raw.seenAnomalies)) {
    base.seenAnomalies = [...new Set(raw.seenAnomalies.filter(x => typeof x === 'string'))];
  }
  if (Array.isArray(raw.seenBosses)) {
    base.seenBosses = [...new Set(raw.seenBosses.filter(x => typeof x === 'string'))];
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of ['totalIonizations', 'totalReflections', 'maxChain', 'maxGold', 'maxRelicsInRun', 'totalRuns', 'tacticalVictories', 'overdriveVictories', 'maxWave']) {
      const v = Number(raw.stats[k]);
      if (Number.isFinite(v) && v >= 0) base.stats[k] = Math.floor(v);
    }
    base.stats.freezeBossDefeated = Boolean(raw.stats.freezeBossDefeated);
    base.stats.area1BossDefeated = Boolean(raw.stats.area1BossDefeated || raw.stats.area3BossDefeated);
    base.stats.area3BossDefeated = Boolean(raw.stats.area3BossDefeated);
  }
  if (Array.isArray(raw.recentRuns)) {
    base.recentRuns = raw.recentRuns.slice(0, 10).filter(r => r && typeof r === 'object').map(r => ({
      mode: r.mode === 'overdrive' ? 'overdrive' : 'tactical',
      coreId: normalizeCoreId(r.coreId),
      stage: Math.max(1, Math.floor(Number(r.stage) || 1)),
      score: Number.isFinite(Number(r.score)) ? Number(r.score) : 0,
      chain: Math.max(0, Math.floor(Number(r.chain) || 0)),
      ts: Number.isFinite(Number(r.ts)) ? Number(r.ts) : 0
    }));
  }
  if (raw.maxAscension && typeof raw.maxAscension === 'object') {
    base.maxAscension.tactical = clampAscension(raw.maxAscension.tactical);
    base.maxAscension.overdrive = clampAscension(raw.maxAscension.overdrive);
  }
  if (raw.dailyRecords && typeof raw.dailyRecords === 'object') {
    for (const [k, rec] of Object.entries(raw.dailyRecords)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !rec || typeof rec !== 'object') continue;
      base.dailyRecords[k] = {
        mode: rec.mode === 'overdrive' ? 'overdrive' : 'tactical',
        coreId: normalizeCoreId(rec.coreId),
        stage: Math.max(1, Math.floor(Number(rec.stage) || 1)),
        score: Number.isFinite(Number(rec.score)) ? Number(rec.score) : 0,
        chain: Math.max(0, Math.floor(Number(rec.chain) || 0)),
        victory: Boolean(rec.victory)
      };
    }
  }
  return base;
}

export function loadMeta(game) {
  game.meta = createDefaultMeta();
  if (!game.storage || !game.metaKey) return game.meta;
  try {
    const raw = JSON.parse(game.storage.getItem(game.metaKey) || 'null');
    if (raw) game.meta = sanitizeMeta(raw);
  } catch (_) {}
  return game.meta;
}

export function saveMeta(game) {
  if (!game.storage || !game.metaKey || !game.meta) return false;
  try {
    game.storage.setItem(game.metaKey, JSON.stringify(game.meta));
    return true;
  } catch (_) {
    return false;
  }
}

export function syncAchievements(game) {
  if (!isOfficialRun(game) || !game.meta) return [];
  const newly = evaluateSteamAchievements({
    meta: game.meta,
    state: game.state,
    records: game.records,
    mode: game.mode
  });
  if (newly.length) {
    if (!Array.isArray(game.meta.unlockedAchievements)) game.meta.unlockedAchievements = [];
    for (const id of newly) {
      if (!game.meta.unlockedAchievements.includes(id)) {
        game.meta.unlockedAchievements.push(id);
        game.hooks?.onAchievementUnlocked?.(id);
      }
    }
    saveMeta(game);
  }
  return newly;
}

export function evaluateCoreUnlocks(game) {
  if (!isOfficialRun(game) || !game.meta) return [];
  const newlyUnlocked = [];
  for (const core of QUANTUM_CORES) {
    if (core.defaultUnlocked || game.meta.unlockedCores.includes(core.id)) continue;
    const { current, target } = core.progress(game.meta);
    if (current >= target) {
      game.meta.unlockedCores.push(core.id);
      newlyUnlocked.push(core.id);
    }
  }
  // Re-check chaos core in case another core just unlocked as the 5th
  if (!game.meta.unlockedCores.includes('chaos')) {
    const chaos = QUANTUM_CORES.find(c => c.id === 'chaos');
    const { current, target } = chaos.progress(game.meta);
    if (current >= target) {
      game.meta.unlockedCores.push('chaos');
      newlyUnlocked.push('chaos');
    }
  }
  if (newlyUnlocked.length) {
    saveMeta(game);
    for (const id of newlyUnlocked) {
      const name = game.hooks?.t?.(`core.${id}.name`) || id;
      game.hooks?.toast?.(game.hooks?.t?.('toast.coreUnlocked', { name }) || name, '#00e58b');
    }
  }
  syncAchievements(game);
  return newlyUnlocked;
}

export function recordRelicDiscovery(game, relicId) {
  if (!isOfficialRun(game) || !game.meta || !relicId) return;
  const cur = game.meta.discoveredRelics[relicId] || { count: 0, maxStage: 0 };
  cur.count += 1;
  cur.maxStage = Math.max(cur.maxStage, game.state.stage || 1);
  game.meta.discoveredRelics[relicId] = cur;
  const inv = game.state.inv[game.mode];
  if (inv && inv.owned.length > game.meta.stats.maxRelicsInRun) {
    game.meta.stats.maxRelicsInRun = inv.owned.length;
  }
  evaluateCoreUnlocks(game);
  saveMeta(game);
}

export function recordThreatSeen(game, kind, id) {
  if (!isOfficialRun(game) || !game.meta || !id) return;
  const list = kind === 'boss' ? game.meta.seenBosses : game.meta.seenAnomalies;
  if (!list.includes(id)) {
    list.push(id);
    saveMeta(game);
    syncAchievements(game);
  }
}

export function recordIonization(game, chainCount = 1) {
  if (!isOfficialRun(game) || !game.meta) return;
  game.meta.stats.totalIonizations += 1;
  if (chainCount > game.meta.stats.maxChain) {
    game.meta.stats.maxChain = chainCount;
    evaluateCoreUnlocks(game);
  }
}

export function recordReflection(game) {
  if (!isOfficialRun(game) || !game.meta) return;
  game.meta.stats.totalReflections += 1;
  if (game.meta.stats.totalReflections === 100) {
    evaluateCoreUnlocks(game);
  }
}

export function recordGoldSnapshot(game) {
  if (!isOfficialRun(game) || !game.meta) return;
  if (game.mode === 'overdrive' && game.state.coins > game.meta.stats.maxGold) {
    game.meta.stats.maxGold = game.state.coins;
    evaluateCoreUnlocks(game);
  }
}

export function recordBossDefeated(game, { isFreezeBoss = false, isArea1Plus = false, isArea3Plus = false } = {}) {
  if (!isOfficialRun(game) || !game.meta) return;
  if (isFreezeBoss) game.meta.stats.freezeBossDefeated = true;
  if (isArea1Plus || isArea3Plus) game.meta.stats.area1BossDefeated = true;
  if (isArea3Plus) game.meta.stats.area3BossDefeated = true;
  evaluateCoreUnlocks(game);
  saveMeta(game);
}

export function recordRunFinished(game, nowTs = Date.now()) {
  if (!isOfficialRun(game) || !game.meta) return;
  const st = game.state;
  game.meta.stats.totalRuns += 1;
  if ((st.wave || 1) > (game.meta.stats.maxWave || 1)) game.meta.stats.maxWave = st.wave || 1;
  if (st.maxChainRun > game.meta.stats.maxChain) game.meta.stats.maxChain = st.maxChainRun;
  const inv = st.inv[game.mode];
  if (inv && inv.owned.length > game.meta.stats.maxRelicsInRun) {
    game.meta.stats.maxRelicsInRun = inv.owned.length;
  }
  game.meta.recentRuns.unshift({
    mode: game.mode,
    coreId: normalizeCoreId(st.coreId),
    stage: st.stage || 1,
    score: st.runScore || 0,
    chain: st.maxChainRun || 0,
    ts: nowTs
  });
  game.meta.recentRuns = game.meta.recentRuns.slice(0, 10);
  evaluateCoreUnlocks(game);
  saveMeta(game);
}

export function recordOfficialVictory(game) {
  if (!isOfficialRun(game) || !game.meta) return { unlockedAscension: null };
  const mode = game.mode === 'overdrive' ? 'overdrive' : 'tactical';
  const curMax = clampAscension(game.meta.maxAscension?.[mode] ?? 0);
  const runAsc = clampAscension(game.state.ascension ?? 0);
  let unlockedAscension = null;
  if (mode === 'overdrive') game.meta.stats.overdriveVictories = (game.meta.stats.overdriveVictories || 0) + 1;
  else game.meta.stats.tacticalVictories = (game.meta.stats.tacticalVictories || 0) + 1;
  if (runAsc >= curMax && curMax < MAX_ASCENSION) {
    game.meta.maxAscension[mode] = curMax + 1;
    unlockedAscension = curMax + 1;
  }
  saveMeta(game);
  syncAchievements(game);
  return { unlockedAscension };
}

export function recordDailyResult(game) {
  if (!isOfficialRun(game) || !game.meta || !game.state.isDailyRun || !game.state.dailyDate) return;
  const k = game.state.dailyDate;
  const prev = game.meta.dailyRecords[k];
  const st = game.state;
  if (!prev || st.stage > prev.stage || st.runScore > prev.score || (st.victoryAchieved && !prev.victory)) {
    game.meta.dailyRecords[k] = {
      mode: game.mode,
      coreId: normalizeCoreId(st.coreId),
      stage: st.stage || 1,
      score: st.runScore || 0,
      chain: st.maxChainRun || 0,
      victory: Boolean(st.victoryAchieved)
    };
    saveMeta(game);
  }
}
