// Platform abstraction layer for Web (GitHub Pages) and Desktop (Tauri v2 + Steamworks).
// Zero external runtime dependencies; safe no-op fallbacks on Web.

export const WINDOW_MODES = Object.freeze(['windowed', 'borderless', 'fullscreen']);
export const UI_SCALES = Object.freeze([90, 100, 110, 125]);

export function isDesktopEnv(win = globalThis) {
  return Boolean(win && win.__TAURI_INTERNALS__ && typeof win.__TAURI_INTERNALS__.invoke === 'function');
}

export function normalizeWindowMode(mode) {
  return WINDOW_MODES.includes(mode) ? mode : 'windowed';
}

export function normalizeUiScale(scale) {
  const n = Number(scale);
  if (!Number.isFinite(n)) return 100;
  let best = 100;
  let minDiff = Infinity;
  for (const s of UI_SCALES) {
    const d = Math.abs(s - n);
    if (d < minDiff) {
      minDiff = d;
      best = s;
    }
  }
  return best;
}

export function getBuildTarget() {
  try {
    const t = import.meta?.env?.VITE_BUILD_TARGET;
    return t === 'demo' ? 'demo' : 'full';
  } catch (_) {
    return 'full';
  }
}

export function mergeRecordsBest(localRec, remoteRec) {
  const out = {
    version: 1,
    tactical: { stage: 0, score: 0, chain: 0 },
    overdrive: { stage: 0, score: 0, chain: 0 }
  };
  for (const src of [localRec, remoteRec]) {
    if (!src || typeof src !== 'object') continue;
    for (const m of ['tactical', 'overdrive']) {
      const r = src[m];
      if (!r || typeof r !== 'object') continue;
      out[m].stage = Math.max(out[m].stage, Number(r.stage) || 0);
      out[m].score = Math.max(out[m].score, Number(r.score) || 0);
      out[m].chain = Math.max(out[m].chain, Number(r.chain) || 0);
    }
  }
  return out;
}

export function mergeMetaUnion(localMeta, remoteMeta) {
  if (!localMeta && !remoteMeta) return null;
  const a = localMeta && typeof localMeta === 'object' ? localMeta : {};
  const b = remoteMeta && typeof remoteMeta === 'object' ? remoteMeta : {};
  const unlockedCores = [...new Set(['standard', ...(a.unlockedCores || []), ...(b.unlockedCores || [])])];
  const unlockedAchievements = [...new Set([...(a.unlockedAchievements || []), ...(b.unlockedAchievements || [])])];
  const seenAnomalies = [...new Set([...(a.seenAnomalies || []), ...(b.seenAnomalies || [])])];
  const seenBosses = [...new Set([...(a.seenBosses || []), ...(b.seenBosses || [])])];

  const discoveredRelics = {};
  for (const src of [a.discoveredRelics, b.discoveredRelics]) {
    if (!src || typeof src !== 'object') continue;
    for (const [id, rec] of Object.entries(src)) {
      if (!rec || typeof rec !== 'object') continue;
      const prev = discoveredRelics[id] || { count: 0, maxStage: 0 };
      discoveredRelics[id] = {
        count: Math.max(prev.count, Number(rec.count) || 0),
        maxStage: Math.max(prev.maxStage, Number(rec.maxStage) || 0)
      };
    }
  }

  const sa = a.stats || {};
  const sb = b.stats || {};
  const stats = {
    totalIonizations: Math.max(Number(sa.totalIonizations) || 0, Number(sb.totalIonizations) || 0),
    totalReflections: Math.max(Number(sa.totalReflections) || 0, Number(sb.totalReflections) || 0),
    maxChain: Math.max(Number(sa.maxChain) || 0, Number(sb.maxChain) || 0),
    maxGold: Math.max(Number(sa.maxGold) || 0, Number(sb.maxGold) || 0),
    maxRelicsInRun: Math.max(Number(sa.maxRelicsInRun) || 0, Number(sb.maxRelicsInRun) || 0),
    freezeBossDefeated: Boolean(sa.freezeBossDefeated || sb.freezeBossDefeated),
    area3BossDefeated: Boolean(sa.area3BossDefeated || sb.area3BossDefeated),
    totalRuns: Math.max(Number(sa.totalRuns) || 0, Number(sb.totalRuns) || 0),
    tacticalVictories: Math.max(Number(sa.tacticalVictories) || 0, Number(sb.tacticalVictories) || 0),
    overdriveVictories: Math.max(Number(sa.overdriveVictories) || 0, Number(sb.overdriveVictories) || 0),
    maxWave: Math.max(Number(sa.maxWave) || 1, Number(sb.maxWave) || 1)
  };

  const maxAscension = {
    tactical: Math.max(Number(a.maxAscension?.tactical) || 0, Number(b.maxAscension?.tactical) || 0),
    overdrive: Math.max(Number(a.maxAscension?.overdrive) || 0, Number(b.maxAscension?.overdrive) || 0)
  };

  const dailyRecords = {};
  for (const src of [a.dailyRecords, b.dailyRecords]) {
    if (!src || typeof src !== 'object') continue;
    for (const [dateKey, rec] of Object.entries(src)) {
      if (!rec || typeof rec !== 'object') continue;
      const prev = dailyRecords[dateKey];
      if (!prev || (Number(rec.score) || 0) > (Number(prev.score) || 0) || (rec.victory && !prev.victory)) {
        dailyRecords[dateKey] = { ...rec };
      }
    }
  }

  const recentRuns = [...(a.recentRuns || []), ...(b.recentRuns || [])]
    .filter(r => r && typeof r === 'object')
    .sort((x, y) => (Number(y.ts) || 0) - (Number(x.ts) || 0))
    .filter((r, i, arr) => i === 0 || r.ts !== arr[i - 1].ts || r.score !== arr[i - 1].score)
    .slice(0, 10);

  return {
    version: 1,
    unlockedCores,
    unlockedAchievements,
    discoveredRelics,
    seenAnomalies,
    seenBosses,
    stats,
    maxAscension,
    dailyRecords,
    recentRuns
  };
}

export function createPlatformBridge({ win = globalThis, doc = win?.document } = {}) {
  const desktop = isDesktopEnv(win);
  const buildTarget = getBuildTarget();
  let mirrorTimer = null;

  async function invoke(cmd, args = {}) {
    if (!desktop) return null;
    try {
      return await win.__TAURI_INTERNALS__.invoke(cmd, args);
    } catch (_) {
      return null;
    }
  }

  function applyPlatformAttributes() {
    if (doc?.body?.setAttribute) {
      doc.body.setAttribute('data-platform', desktop ? 'desktop' : 'web');
      doc.body.setAttribute('data-build', buildTarget);
    }
  }

  function applyUiScale(scalePct) {
    const norm = normalizeUiScale(scalePct);
    if (doc?.documentElement?.style) {
      doc.documentElement.style.setProperty('--ui-scale', String(norm / 100));
    }
    return norm;
  }

  async function setWindowMode(mode) {
    const norm = normalizeWindowMode(mode);
    if (!desktop) return norm;
    await invoke('set_window_mode', { mode: norm });
    return norm;
  }

  async function quitApp() {
    if (!desktop) return false;
    await invoke('quit_app');
    return true;
  }

  async function loadSaveBundle() {
    if (!desktop) return null;
    const raw = await invoke('load_save_bundle');
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  async function saveSaveBundle(bundle) {
    if (!desktop || !bundle || typeof bundle !== 'object') return false;
    const payload = JSON.stringify({ ...bundle, version: 1, updatedAt: Date.now() });
    const res = await invoke('save_save_bundle', { payload });
    return res !== null;
  }

  function buildBundleFromStorage(storage, keys) {
    if (!storage) return null;
    const readJson = k => {
      try {
        const s = storage.getItem(k);
        return s ? JSON.parse(s) : null;
      } catch (_) {
        return null;
      }
    };
    return {
      version: 1,
      updatedAt: Date.now(),
      preferences: readJson(keys.storageKey),
      records: readJson(keys.recordsKey),
      meta: readJson(keys.metaKey),
      run: readJson(keys.runSaveKey)
    };
  }

  function scheduleMirror(storage, keys) {
    if (!desktop || !storage) return;
    const flush = () => {
      mirrorTimer = null;
      const bundle = buildBundleFromStorage(storage, keys);
      if (bundle) saveSaveBundle(bundle);
    };
    if (typeof win?.setTimeout === 'function') {
      if (mirrorTimer) win.clearTimeout(mirrorTimer);
      mirrorTimer = win.setTimeout(flush, 60);
    } else {
      flush();
    }
  }

  function wrapStorage(baseStorage, keys) {
    if (!baseStorage || !desktop) return baseStorage;
    return {
      getItem: k => baseStorage.getItem(k),
      setItem: (k, v) => {
        baseStorage.setItem(k, v);
        scheduleMirror(baseStorage, keys);
      },
      removeItem: k => {
        baseStorage.removeItem(k);
        scheduleMirror(baseStorage, keys);
      }
    };
  }

  async function hydrateFromDesktop(storage, keys, onHydrated) {
    if (!desktop || !storage) return false;
    const remote = await loadSaveBundle();
    if (!remote) {
      const local = buildBundleFromStorage(storage, keys);
      if (local && (local.meta || local.records || local.preferences)) await saveSaveBundle(local);
      return false;
    }
    const readJson = k => {
      try { return JSON.parse(storage.getItem(k) || 'null'); } catch (_) { return null; }
    };
    const mergedRec = mergeRecordsBest(readJson(keys.recordsKey), remote.records);
    const mergedMeta = mergeMetaUnion(readJson(keys.metaKey), remote.meta);
    try {
      storage.setItem(keys.recordsKey, JSON.stringify(mergedRec));
      if (mergedMeta) storage.setItem(keys.metaKey, JSON.stringify(mergedMeta));
      if (remote.preferences && !readJson(keys.storageKey)) {
        storage.setItem(keys.storageKey, JSON.stringify(remote.preferences));
      }
      if (remote.run && !readJson(keys.runSaveKey)) {
        storage.setItem(keys.runSaveKey, JSON.stringify(remote.run));
      }
    } catch (_) {}
    if (typeof onHydrated === 'function') onHydrated();
    return true;
  }

  async function unlockAchievement(id) {
    if (!desktop || !id) return false;
    const res = await invoke('unlock_achievement', { id: String(id) });
    return Boolean(res);
  }

  async function submitDailyScore(dateKey, score, chain = 0) {
    if (!desktop || !dateKey) return false;
    const res = await invoke('submit_daily_score', { dateKey: String(dateKey), score: Number(score) || 0, chain: Number(chain) || 0 });
    return Boolean(res);
  }

  async function openStorePage() {
    if (!desktop) return false;
    const res = await invoke('open_store_page');
    return Boolean(res);
  }

  return {
    isDesktop: desktop,
    buildTarget,
    applyPlatformAttributes,
    applyUiScale,
    setWindowMode,
    quitApp,
    loadSaveBundle,
    saveSaveBundle,
    wrapStorage,
    hydrateFromDesktop,
    unlockAchievement,
    submitDailyScore,
    openStorePage
  };
}
