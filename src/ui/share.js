import { curInv, formatScore, maxSlots } from '../core/state.js';
import { normalizeCoreId } from '../data/cores.js';

export const DEFAULT_SHARE_BASE_URL = 'https://josh-temple.github.io/Lectron/';
const MAX_SEED_LEN = 32;
const VALID_MODES = new Set(['tactical', 'overdrive']);

export function sanitizeSeed(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, MAX_SEED_LEN);
}

export function isValidDateKey(raw) {
  if (typeof raw !== 'string') return false;
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function parseChallengeParams(searchStr) {
  const empty = { mode: null, seed: null, daily: null, hasChallenge: false };
  if (typeof searchStr !== 'string' || !searchStr.trim()) return empty;
  let params;
  try {
    params = new URLSearchParams(searchStr.startsWith('?') ? searchStr : `?${searchStr}`);
  } catch (_) {
    return empty;
  }

  const rawMode = (params.get('mode') || '').trim().toLowerCase();
  const mode = VALID_MODES.has(rawMode) ? rawMode : null;

  const rawSeed = params.get('seed');
  let seed = null;
  if (typeof rawSeed === 'string' && rawSeed.trim()) {
    const clean = sanitizeSeed(rawSeed.replace(/<[^>]*>/g, ''));
    if (clean) seed = clean;
  }

  const rawDaily = (params.get('daily') || '').trim();
  const daily = isValidDateKey(rawDaily) ? rawDaily : null;

  return {
    mode,
    seed,
    daily,
    hasChallenge: Boolean(seed || daily)
  };
}

export function computeProgressUnits(game) {
  const st = game?.state || {};
  const total = 6;
  if (st.victoryAchieved) return { filled: total, total };
  const stage = Math.max(0, Math.floor(Number(st.stage) || 0));
  if (stage <= 0) return { filled: 0, total };
  const filled = Math.min(total, Math.max(1, Math.ceil(stage / 3)));
  return { filled, total };
}

export function buildProgressGauge(filled, total = 6) {
  const clamped = Math.max(0, Math.min(total, Math.floor(Number(filled) || 0)));
  return `[${'\u25a0'.repeat(clamped)}${'\u25a1'.repeat(total - clamped)}]`;
}

export function resolveShareBaseUrl(win) {
  const loc = win?.location;
  if (
    loc &&
    (loc.protocol === 'http:' || loc.protocol === 'https:') &&
    typeof loc.origin === 'string' &&
    /^https?:\/\//i.test(loc.origin)
  ) {
    const pathname = typeof loc.pathname === 'string' && loc.pathname.startsWith('/') ? loc.pathname : '/';
    return `${loc.origin}${pathname}`;
  }
  return DEFAULT_SHARE_BASE_URL;
}

function translate(tFn, key, params, fallback) {
  if (typeof tFn === 'function') {
    const out = tFn(key, params);
    if (typeof out === 'string' && out !== key) return out;
  }
  return fallback.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => String(params?.[k] ?? ''));
}

export function formatStageCompact(mode, stage) {
  const s = Math.max(1, Math.floor(Number(stage) || 1));
  if (mode === 'overdrive') {
    const area = Math.floor((s - 1) / 3) + 1;
    const sub = ((s - 1) % 3) + 1;
    return `A${area}-${sub} (S${s})`;
  }
  return `S${String(s).padStart(2, '0')}`;
}

export function buildSharePayload(game, opts = {}) {
  const state = game?.state || {};
  const mode = game?.mode === 'overdrive' ? 'overdrive' : 'tactical';
  const tFn = opts.t || game?.hooks?.t;
  const lang = opts.lang || game?.preferences?.lang || 'en';
  const stage = Math.max(1, Math.floor(Number(state.stage) || 1));
  const stageCode = formatStageCompact(mode, stage);
  const { filled: filledBlocks, total: totalBlocks } = computeProgressUnits(game);
  const gauge = buildProgressGauge(filledBlocks, totalBlocks);
  const scoreText = formatScore(state.runScore || 0);
  const maxChain = Math.max(0, Math.floor(Number(state.maxChainRun) || 0));

  const inv = state.inv?.[mode] ? curInv(game) : { equipped: [] };
  const eqCount = Array.isArray(inv?.equipped) ? inv.equipped.length : 0;
  const maxSlotsCount = game?.tuning ? maxSlots(game) : (mode === 'overdrive' ? 6 : 4);

  const coreId = normalizeCoreId(state.coreId);
  const defaultCoreLabel = coreId.charAt(0).toUpperCase() + coreId.slice(1);
  const coreName = translate(tFn, `core.${coreId}.name`, {}, defaultCoreLabel);

  const isDaily = Boolean(state.isDailyRun && isValidDateKey(state.dailyDate));
  const dailyDate = isDaily ? state.dailyDate : null;
  const seed = !isDaily ? sanitizeSeed(opts.seed ?? (state.isSeededRun ? state.customSeed : '')) : '';

  const modeTag = mode === 'overdrive' ? 'OVERDRIVE' : 'TACTICAL';
  const headerCore = isDaily ? `LECTRON // DAILY ${dailyDate}` : `LECTRON // ${modeTag}`;
  const rawRank = opts.rank ?? state.submittedRank;
  const confirmedRank = Number.isInteger(Number(rawRank)) && Number(rawRank) >= 1 ? Number(rawRank) : null;
  const extraTags = [];
  if (confirmedRank) extraTags.push(`[RANK #${confirmedRank}]`);
  if (state.ascension > 0) extraTags.push(`[ASC ${state.ascension}]`);
  if (seed) extraTags.push(`[SEED:${seed}]`);
  if (state.isCustomRun) extraTags.push('[CUSTOM]');
  if (state.isDebugUsed) extraTags.push('[DEV]');
  const line1 = extraTags.length ? `${headerCore} ${extraTags.join(' ')}` : headerCore;

  const statusTag = state.victoryAchieved
    ? translate(tFn, 'share.victoryTag', {}, 'VICTORY')
    : translate(tFn, 'share.clearTag', {}, 'RUN');

  const line2 = translate(
    tFn,
    'share.line2',
    { stage: stageCode, status: statusTag, gauge, score: scoreText, chain: maxChain },
    '{stage} {status} {gauge} | Score {score} | Max Chain {chain}'
  );

  const line3 = translate(
    tFn,
    'share.line3',
    { core: coreName, eq: eqCount, max: maxSlotsCount },
    'Core: {core} | Relics: {eq}/{max}'
  );

  const hashtags = isDaily ? '#Lectron #LectronDaily' : '#Lectron';
  const text = [line1, line2, line3, hashtags].join('\n');

  const rawBase = typeof opts.baseUrl === 'string' && opts.baseUrl.trim()
    ? opts.baseUrl.trim()
    : resolveShareBaseUrl(opts.win);
  const cleanBase = rawBase.split(/[?#]/)[0] || DEFAULT_SHARE_BASE_URL;

  let shareUrl = cleanBase;
  if (isDaily && dailyDate) {
    shareUrl = `${cleanBase}?daily=${encodeURIComponent(dailyDate)}`;
  } else if (seed) {
    shareUrl = `${cleanBase}?mode=${encodeURIComponent(mode)}&seed=${encodeURIComponent(seed)}`;
  }

  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;

  return {
    text,
    shareUrl,
    xIntentUrl,
    lang,
    mode,
    modeTag,
    isDaily,
    dailyDate,
    seed: seed || null,
    stage,
    stageCode,
    statusTag,
    victoryAchieved: Boolean(state.victoryAchieved),
    gauge,
    filledBlocks,
    totalBlocks,
    scoreText,
    maxChain,
    coreId,
    coreName,
    eqCount,
    maxSlotsCount,
    rank: confirmedRank,
    hashtags
  };
}
