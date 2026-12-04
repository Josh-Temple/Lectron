export const MAX_TACTICAL_TAPS = 35;
export const OVERDRIVE_POOL_LIMIT = 24;
export const MAX_GOLD_PRICE = 1e300;
export const MAX_OVERDRIVE_REFILLS = 32;
export const MAX_OVERDRIVE_LEVEL = 512;
export const MAX_REACTOR_PROCS_PER_TURN = 6;
export const MAX_DROPLETS = 80;
export const MAX_BUMPER_BOUNCES = 12;

export const MUTATIONS = [
  { id: 'cross', cost: 4 },
  { id: 'golden', cost: 4 },
  { id: 'prism', cost: 5 }
];

export const TOOLS = [
  { id: 'swap', icon: 'tool_swap', cost: 3 },
  { id: 'blast', icon: 'tool_blast', cost: 3 },
  { id: 'mirror', icon: 'tool_mirror', cost: 3 }
];

export const TUNING_SCHEMA = Object.freeze({
  tacSlots: [4, 2, 12, 1, 'trTacSlots', 'tune.tacSlots'],
  tacRange: [4, 0, 6, 1, 'trTacRange', 'tune.tacRange'],
  odSlots: [6, 2, 12, 1, 'trOdSlots', 'tune.odSlots'],
  odCurve: [4.5, 2, 8, 0.5, 'trCurve', 'tune.odCurve'],
  probMult: [1, 0.5, 2, 0.1, 'trProb', 'tune.probMult'],
  speedMult: [1, 0.5, 2.5, 0.1, 'trSpeed', 'tune.speedMult'],
  assistRate: [65, 0, 100, 5, 'trAssist', 'tune.assistRate'],
  initBurstLv: [4, 3, 5, 1, 'trInitLv', 'tune.initBurstLv'],
  refillLvInc: [1, 0, 2, 1, 'trLvInc', 'tune.refillLvInc']
});

export function defaultTuning() {
  return Object.fromEntries(Object.entries(TUNING_SCHEMA).map(([k, v]) => [k, v[0]]));
}

export function isTuningCustom(obj) {
  if (!obj || typeof obj !== 'object') return false;
  for (const [key, [initial]] of Object.entries(TUNING_SCHEMA)) {
    if (obj[key] !== undefined && obj[key] !== initial) return true;
  }
  return false;
}

export function validateTuning(obj) {
  const values = {}, ignored = [], adjusted = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { values, ignored, adjusted, invalidRoot: true };
  for (const [key, raw] of Object.entries(obj)) {
    if (!Object.hasOwn(TUNING_SCHEMA, key)) { ignored.push(key); continue; }
    if (typeof raw !== 'number' && !(typeof raw === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()))) {
      ignored.push(key); continue;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) { ignored.push(key); continue; }
    const [, min, max, step] = TUNING_SCHEMA[key];
    const bounded = Math.max(min, Math.min(max, n));
    const v = Number((min + Math.round((bounded - min) / step) * step).toFixed(8));
    values[key] = v;
    if (v !== n) adjusted.push(key);
  }
  return { values, ignored, adjusted, invalidRoot: false };
}

export function calcOverdriveTarget(stage, curve = TUNING_SCHEMA.odCurve[0]) {
  const area = Math.floor((stage - 1) / 3);
  const sub = (stage - 1) % 3;
  const mid = Math.max(0, stage - 9);
  const late = Math.max(0, stage - 22);
  const endless = Math.max(0, stage - 18);
  const endlessMult = endless > 0 ? Math.exp(0.22 * endless + 0.065 * endless * endless) : 1;
  const base = 420 * Math.pow(curve, area) * Math.pow(Math.max(1, 2.7 / curve), Math.max(0, area - 2)) *
    Math.exp(0.0055 * mid ** 2 + 0.003 * late ** 2) * endlessMult;
  const subMult = sub === 0 ? 1.0 : sub === 1 ? 1.7 : 2.6;
  const raw = base * subMult;
  if (!Number.isFinite(raw) || raw >= 1e300) return 1e300;
  return Math.min(1e300, Math.round(raw / 10) * 10);
}

export function overdriveAssistRate(stage, level, wave, base = TUNING_SCHEMA.assistRate[0]) {
  return base * Math.max(0, Math.min(1, (38 - level) / 30)) *
    Math.max(0.2, 1 - (stage - 1) * 0.027) * Math.max(0.15, 1 - Math.max(0, wave - 2) * 0.07);
}

export function overdriveRefillInc(stage, level, wave, base = TUNING_SCHEMA.refillLvInc[0]) {
  if (stage >= 25) return base + 6;
  if (stage >= 22 || wave >= 14 || level >= 35) return base + 4;
  if (stage >= 19 || wave >= 9 || level >= 25) return base + 2;
  return base + Number(wave >= 5 || stage >= 12);
}

export function overdriveHazards(level, wave) {
  if (level >= 50) return { ice: 0.52, armor: 0.38, blank: 0.42, short: 0.95, range: 2 };
  if (level >= 38) return { ice: 0.46, armor: 0.36, blank: 0.35, short: 0.85, range: 2 };
  if (level >= 30) return { ice: 0.38, armor: 0.32, blank: 0.27, short: 0.68, range: 2.5 };
  if (level >= 25) return { ice: 0.30, armor: 0.26, blank: 0.20, short: 0.50, range: 3 };
  if (wave >= 5) return { ice: 0.24, armor: 0.20, blank: 0.12, short: 0.25, range: 3 };
  return {
    ice: wave === 4 ? 0.18 : wave === 3 ? 0.10 : 0,
    armor: wave === 4 ? 0.14 : wave === 3 ? 0.08 : 0,
    blank: 0,
    short: 0,
    range: 3
  };
}

export function waveTempo(wave) {
  return [1, 1.3, 1.6, 2, 2.4, 2.8, 3.2][Math.min(wave, 7) - 1];
}

export function waveColor(w) {
  if (w <= 1) return '#ff2e7e';
  if (w === 2) return '#ff6b1a';
  if (w === 3) return '#ffb020';
  if (w === 4) return '#ff2e7e';
  if (w === 5) return '#ff45b5';
  return '#ffffff';
}

export function formatBestStage(m, st) {
  if (!st || st <= 0) return '--';
  return m === 'tactical'
    ? `S${String(st).padStart(2, '0')}`
    : `A${Math.floor((st - 1) / 3) + 1}-${((st - 1) % 3) + 1}`;
}

export function formatGold(value) {
  return value >= 1e7 ? value.toExponential(2) : String(value);
}

export function shuffle(array, rng = Math.random) {
  const result = array.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export const AREA_THEMES = [
  {
    id: 'quantum_lab',
    boardFloor: '#0a101b',
    gridLine: 'rgba(65, 92, 135, 0.32)',
    accent: '#00e5ff'
  },
  {
    id: 'cryo_vault',
    boardFloor: '#08131d',
    gridLine: 'rgba(56, 189, 248, 0.28)',
    accent: '#38bdf8'
  },
  {
    id: 'plasma_core',
    boardFloor: '#150a18',
    gridLine: 'rgba(255, 65, 130, 0.26)',
    accent: '#ff2e7e'
  },
  {
    id: 'void_rift',
    boardFloor: '#0b0918',
    gridLine: 'rgba(167, 139, 250, 0.28)',
    accent: '#a78bfa'
  },
  {
    id: 'solar_singularity',
    boardFloor: '#160f08',
    gridLine: 'rgba(255, 176, 32, 0.26)',
    accent: '#ffb020'
  }
];

export function getAreaTheme(stage = 1) {
  const area = Math.max(0, Math.floor((Math.max(1, stage) - 1) / 3));
  return AREA_THEMES[area % AREA_THEMES.length];
}
