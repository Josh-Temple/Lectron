import { isOfficialRun } from '../core/meta.js';
import { normalizeCoreId } from '../data/cores.js';

export const NICKNAME_MAX_LEN = 12;
export const CLIENT_UUID_KEY = 'lectron.clientUuid.v1';
export const NICKNAME_KEY = 'lectron.nickname.v1';
export const LOCAL_RANKING_KEY = 'lectron.localRanking.v1';

// Allowed: half-width alphanumeric, Hiragana, Katakana (incl. prolonged sound mark), underscore, hyphen, dot, space
const NICKNAME_ALLOWED_RE = /^[A-Za-z0-9\u3041-\u3096\u30A1-\u30FA\u30FC_\-. ]+$/;
const VALID_MODES = new Set(['overdrive', 'tactical']);

function normalizeMode(mode) {
  return VALID_MODES.has(mode) ? mode : 'overdrive';
}

export function validateNickname(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, value: '', reason: 'empty' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: '', reason: 'empty' };
  }
  const chars = [...trimmed];
  if (chars.length > NICKNAME_MAX_LEN) {
    return { valid: false, value: trimmed, reason: 'too_long' };
  }
  if (!NICKNAME_ALLOWED_RE.test(trimmed)) {
    return { valid: false, value: trimmed, reason: 'invalid_chars' };
  }
  return { valid: true, value: trimmed, reason: null };
}

export function sanitizeNickname(raw) {
  const res = validateNickname(raw);
  return res.valid ? res.value : '';
}

export function getOrCreateClientUuid(storage) {
  try {
    const existing = storage?.getItem?.(CLIENT_UUID_KEY);
    if (typeof existing === 'string' && existing.trim().length >= 8) {
      return existing.trim();
    }
  } catch (_) {}

  let uuid = '';
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      uuid = globalThis.crypto.randomUUID();
    }
  } catch (_) {}
  if (!uuid) {
    const hex = () => Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
    uuid = `${hex()}-${hex().slice(0, 4)}-4${hex().slice(1, 4)}-8${hex().slice(1, 4)}-${hex()}${hex().slice(0, 4)}`;
  }

  try {
    storage?.setItem?.(CLIENT_UUID_KEY, uuid);
  } catch (_) {}
  return uuid;
}

export function loadSavedNickname(storage) {
  try {
    const raw = storage?.getItem?.(NICKNAME_KEY);
    if (typeof raw === 'string') {
      const check = validateNickname(raw);
      if (check.valid) return check.value;
    }
  } catch (_) {}
  return '';
}

export function saveNickname(storage, nickname) {
  const check = validateNickname(nickname);
  if (!check.valid) return false;
  try {
    storage?.setItem?.(NICKNAME_KEY, check.value);
    return true;
  } catch (_) {
    return false;
  }
}

function normalizeEntry(raw, fallbackMode = 'overdrive', clientUuid = '') {
  if (!raw || typeof raw !== 'object') return null;
  const score = Number(raw.score);
  const stage = Math.max(1, Math.floor(Number(raw.stage) || 1));
  const maxChain = Math.max(0, Math.floor(Number(raw.maxChain ?? raw.max_chain ?? raw.chain) || 0));
  const createdAt = Number.isFinite(Number(raw.createdAt ?? raw.created_at ?? raw.ts))
    ? Number(raw.createdAt ?? raw.created_at ?? raw.ts)
    : 0;
  const rawName = typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, NICKNAME_MAX_LEN) : '';
  const entryUuid = typeof (raw.clientUuid ?? raw.client_uuid) === 'string'
    ? String(raw.clientUuid ?? raw.client_uuid)
    : '';
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    clientUuid: entryUuid,
    mode: normalizeMode(raw.mode || fallbackMode),
    nickname: rawName || 'PLAYER',
    score: Number.isFinite(score) && score >= 0 ? score : 0,
    stage,
    maxChain,
    coreId: normalizeCoreId(raw.coreId ?? raw.core_id),
    createdAt,
    isSelf: Boolean(raw.isSelf || (clientUuid && entryUuid && entryUuid === clientUuid)),
    isRecent: Boolean(raw.isRecent)
  };
}

export function loadLocalRankingStore(storage) {
  const empty = { overdrive: [], tactical: [] };
  if (!storage || typeof storage.getItem !== 'function') return empty;
  try {
    const parsed = JSON.parse(storage.getItem(LOCAL_RANKING_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return empty;
    return {
      overdrive: Array.isArray(parsed.overdrive)
        ? parsed.overdrive.map(e => normalizeEntry(e, 'overdrive')).filter(Boolean)
        : [],
      tactical: Array.isArray(parsed.tactical)
        ? parsed.tactical.map(e => normalizeEntry(e, 'tactical')).filter(Boolean)
        : []
    };
  } catch (_) {
    return empty;
  }
}

function sortRankingEntries(entries) {
  return entries.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.stage !== a.stage) return b.stage - a.stage;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}

export function getLocalCoreBest(storage, mode, coreId) {
  const m = normalizeMode(mode);
  const cid = normalizeCoreId(coreId);
  const store = loadLocalRankingStore(storage);
  const match = store[m].filter(e => normalizeCoreId(e.coreId) === cid);
  if (!match.length) return null;
  return sortRankingEntries(match)[0];
}

export function isNewCoreBestScore(storage, mode, coreId, score) {
  const s = Math.max(0, Math.floor(Number(score) || 0));
  if (s <= 0) return false;
  const prev = getLocalCoreBest(storage, mode, coreId);
  return !prev || s > prev.score;
}

export function saveLocalRankingEntry(storage, mode, rawEntry) {
  const m = normalizeMode(mode);
  const store = loadLocalRankingStore(storage);
  const entry = normalizeEntry({
    ...rawEntry,
    mode: m,
    createdAt: rawEntry.createdAt || Date.now(),
    isSelf: true,
    isRecent: true
  }, m, rawEntry.clientUuid || '');
  if (!entry) return { rank: null, isNewBest: false, entries: store[m] };

  const cid = normalizeCoreId(entry.coreId);
  const existingIdx = store[m].findIndex(e => normalizeCoreId(e.coreId) === cid);
  const prevCoreBest = existingIdx >= 0 ? store[m][existingIdx].score : 0;
  const isNewBest = entry.score > prevCoreBest;

  for (const prev of store[m]) prev.isRecent = false;
  let activeEntry = entry;
  if (existingIdx >= 0) {
    if (entry.score >= store[m][existingIdx].score) {
      store[m][existingIdx] = entry;
    } else {
      // Keep higher existing score for this core, refresh nickname & recent flag
      store[m][existingIdx].nickname = entry.nickname;
      store[m][existingIdx].isRecent = true;
      activeEntry = store[m][existingIdx];
    }
  } else {
    store[m].push(entry);
  }

  store[m] = sortRankingEntries(store[m]).slice(0, 50);

  try {
    storage?.setItem?.(LOCAL_RANKING_KEY, JSON.stringify(store));
  } catch (_) {}

  const idx = store[m].indexOf(activeEntry);
  const rank = idx >= 0 ? idx + 1 : store[m].length;
  return { rank, isNewBest, entries: store[m] };
}

export function buildLocalRankingEntries(game, mode, storage, clientUuid = '') {
  const m = normalizeMode(mode);
  const store = loadLocalRankingStore(storage);
  const savedNick = loadSavedNickname(storage) || 'YOU';
  const byCore = new Map();

  const upsertCore = (cand) => {
    const cid = normalizeCoreId(cand.coreId);
    const cur = byCore.get(cid);
    if (!cur || cand.score > cur.score || (cand.score === cur.score && cand.stage > cur.stage)) {
      byCore.set(cid, { ...cand, coreId: cid, isSelf: true });
    }
  };

  for (const e of store[m]) upsertCore(e);

  const recentRuns = Array.isArray(game?.meta?.recentRuns) ? game.meta.recentRuns : [];
  recentRuns.forEach((run, i) => {
    if (run.mode !== m) return;
    const score = Number(run.score) || 0;
    const stage = Math.max(1, Math.floor(Number(run.stage) || 1));
    const coreId = normalizeCoreId(run.coreId);
    const createdAt = Number(run.ts) || 0;
    upsertCore({
      id: `local-recent-${m}-${i}`,
      clientUuid,
      mode: m,
      nickname: savedNick,
      score,
      stage,
      maxChain: Math.max(0, Math.floor(Number(run.chain) || 0)),
      coreId,
      createdAt,
      isSelf: true,
      isRecent: i === 0 && !store[m].some(e => e.isRecent)
    });
  });

  const bestRec = game?.records?.[m];
  if (bestRec && (bestRec.score > 0 || bestRec.stage > 0) && byCore.size === 0) {
    upsertCore({
      id: `local-best-${m}`,
      clientUuid,
      mode: m,
      nickname: savedNick,
      score: Number(bestRec.score) || 0,
      stage: Math.max(1, Math.floor(Number(bestRec.stage) || 1)),
      maxChain: Math.max(0, Math.floor(Number(bestRec.chain) || 0)),
      coreId: 'standard',
      createdAt: 0,
      isSelf: true,
      isRecent: false
    });
  }

  const sorted = sortRankingEntries([...byCore.values()]);
  let bestSelfMarked = false;
  return sorted.map((entry, idx) => {
    const isPersonalBest = entry.isSelf && !bestSelfMarked;
    if (isPersonalBest) bestSelfMarked = true;
    return {
      ...entry,
      rank: idx + 1,
      isPersonalBest
    };
  });
}

export function buildScoreSubmitPayload(game, { runToken = null, clientUuid = '', nickname = '' } = {}) {
  if (!isOfficialRun(game)) return null;
  const check = validateNickname(nickname);
  if (!check.valid) return null;
  const st = game.state || {};
  const mode = game.mode === 'overdrive' ? 'overdrive' : 'tactical';
  return {
    runToken: typeof runToken === 'string' && runToken.trim() ? runToken.trim() : null,
    clientUuid: String(clientUuid || ''),
    mode,
    nickname: check.value,
    score: Math.max(0, Math.floor(Number(st.runScore) || 0)),
    stage: Math.max(1, Math.floor(Number(st.stage) || 1)),
    maxChain: Math.max(0, Math.floor(Number(st.maxChainRun) || 0)),
    coreId: normalizeCoreId(st.coreId)
  };
}

async function fetchJsonWithTimeout(fetchFn, url, init = {}, timeoutMs = 4000) {
  if (typeof fetchFn !== 'function') {
    throw new Error('fetch_unavailable');
  }
  let timer = null;
  let controller = null;
  const reqInit = { ...init };
  if (typeof globalThis.AbortController === 'function' && timeoutMs > 0) {
    controller = new globalThis.AbortController();
    reqInit.signal = controller.signal;
    timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  }
  try {
    const res = await fetchFn(url, reqInit);
    if (!res || !res.ok) {
      throw new Error(`http_${res?.status || 0}`);
    }
    const data = await res.json();
    return data;
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
}

export async function startOfficialRun(mode, opts = {}) {
  const m = normalizeMode(mode);
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const apiBase = typeof opts.apiBase === 'string' ? opts.apiBase.replace(/\/$/, '') : '';
  try {
    const data = await fetchJsonWithTimeout(
      fetchFn,
      `${apiBase}/api/run/start`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: m, timestamp: Date.now() })
      },
      opts.timeoutMs ?? 3500
    );
    const token = typeof data?.runToken === 'string' && data.runToken.trim() ? data.runToken.trim() : null;
    return { runToken: token, offline: !token };
  } catch (_) {
    return { runToken: null, offline: true };
  }
}

export async function submitScore(
  { runToken = null, clientUuid = '', nickname = '', score = 0, stage = 1, maxChain = 0, coreId = 'standard', mode = 'overdrive' } = {},
  opts = {}
) {
  const m = normalizeMode(mode);
  const check = validateNickname(nickname);
  if (!check.valid) {
    return { ok: false, error: check.reason, rank: null, isNewBest: false, source: 'none', offline: false };
  }
  const storage = opts.storage;
  const effectiveUuid = clientUuid || getOrCreateClientUuid(storage);
  saveNickname(storage, check.value);

  const localRes = saveLocalRankingEntry(storage, m, {
    clientUuid: effectiveUuid,
    nickname: check.value,
    score: Math.max(0, Math.floor(Number(score) || 0)),
    stage: Math.max(1, Math.floor(Number(stage) || 1)),
    maxChain: Math.max(0, Math.floor(Number(maxChain) || 0)),
    coreId: normalizeCoreId(coreId),
    createdAt: Date.now()
  });

  const fetchFn = opts.fetch ?? globalThis.fetch;
  const apiBase = typeof opts.apiBase === 'string' ? opts.apiBase.replace(/\/$/, '') : '';
  try {
    const data = await fetchJsonWithTimeout(
      fetchFn,
      `${apiBase}/api/run/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runToken,
          clientUuid: effectiveUuid,
          mode: m,
          nickname: check.value,
          score: Math.max(0, Math.floor(Number(score) || 0)),
          stage: Math.max(1, Math.floor(Number(stage) || 1)),
          maxChain: Math.max(0, Math.floor(Number(maxChain) || 0)),
          coreId: normalizeCoreId(coreId)
        })
      },
      opts.timeoutMs ?? 4500
    );
    const onlineRank = Number(data?.rank);
    if (Number.isFinite(onlineRank) && onlineRank >= 1) {
      return {
        ok: true,
        rank: Math.floor(onlineRank),
        isNewBest: Boolean(data?.isNewBest),
        source: 'online',
        offline: false
      };
    }
  } catch (_) {
    // Fall back seamlessly to local ranking record
  }

  return {
    ok: true,
    rank: localRes.rank,
    isNewBest: localRes.isNewBest,
    source: 'local',
    offline: true
  };
}

function applyCoreFilterAndRank(entries, coreFilter, lim) {
  const filtered = coreFilter
    ? entries.filter(e => normalizeCoreId(e.coreId) === coreFilter)
    : entries;
  let bestSelfMarked = false;
  return filtered.slice(0, lim).map((entry, idx) => {
    const isPersonalBest = entry.isSelf && !bestSelfMarked;
    if (isPersonalBest) bestSelfMarked = true;
    return { ...entry, rank: idx + 1, isPersonalBest };
  });
}

export async function fetchRanking(mode, limit = 50, opts = {}) {
  const m = normalizeMode(mode);
  const lim = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
  const rawCore = typeof opts.coreId === 'string' ? opts.coreId.trim() : '';
  const coreFilter = rawCore && rawCore !== 'all' ? normalizeCoreId(rawCore) : null;
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const apiBase = typeof opts.apiBase === 'string' ? opts.apiBase.replace(/\/$/, '') : '';
  const clientUuid = opts.clientUuid || (opts.storage ? getOrCreateClientUuid(opts.storage) : '');

  const query = `mode=${encodeURIComponent(m)}&limit=${encodeURIComponent(lim)}` +
    (coreFilter ? `&coreId=${encodeURIComponent(coreFilter)}` : '');

  try {
    const data = await fetchJsonWithTimeout(
      fetchFn,
      `${apiBase}/api/ranking?${query}`,
      { method: 'GET', headers: { Accept: 'application/json', ...(clientUuid ? { 'X-Client-Uuid': clientUuid } : {}) } },
      opts.timeoutMs ?? 4000
    );
    if (Array.isArray(data?.entries)) {
      const normalized = data.entries
        .map(raw => normalizeEntry(raw, m, clientUuid))
        .filter(Boolean);
      const entries = applyCoreFilterAndRank(normalized, coreFilter, lim);
      return { entries, source: 'online', offline: false, coreId: coreFilter || 'all' };
    }
  } catch (_) {
    // Seamless offline / API-unavailable fallback
  }

  const localAll = buildLocalRankingEntries(opts.game, m, opts.storage, clientUuid);
  const localEntries = applyCoreFilterAndRank(localAll, coreFilter, lim);
  return { entries: localEntries, source: 'local', offline: true, coreId: coreFilter || 'all' };
}
