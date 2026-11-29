export const MAX_TACTICAL_TAPS = 35;
export const OVERDRIVE_POOL_LIMIT = 18;
export const MAX_GOLD_PRICE = 1e300;
export const MAX_OVERDRIVE_REFILLS = 32;
export const MAX_OVERDRIVE_LEVEL = 512;
export const MAX_REACTOR_PROCS_PER_TURN = 6;
export const MAX_DROPLETS = 80;

export const MUTATIONS = [
  { id: 'cross', name: 'クロス変異', cost: 4, desc: '次ステージ以降、斜め4方向オービタル原子の出現率が+12%。' },
  { id: 'golden', name: 'ゴールデン変異', cost: 4, desc: '電離で+1コイン＆基礎点2倍の黄金同位体の出現率+10%。' },
  { id: 'prism', name: 'プリズム変異', cost: 5, desc: '1発命中で貫通ビームを放つプリズム出現率+8%。' }
];

export const TOOLS = [
  { id: 'swap', name: 'スワップ', icon: '⇄', cost: 3, desc: '任意の2マスの原子を入れ替える。' },
  { id: 'blast', name: 'ピンポイント爆破', icon: '✹', cost: 3, desc: '指定1マスを耐久無視で即座に電離させる。' },
  { id: 'mirror', name: 'ミラーシールド', icon: '◈', cost: 3, desc: '次の1タップの間、画面端が2回反射壁になる。' }
];

export const TUNING_SCHEMA = Object.freeze({
  tacSlots: [4, 2, 12, 1, 'trTacSlots', 'TACTICAL 装備枠数'],
  odSlots: [6, 2, 12, 1, 'trOdSlots', 'OVERDRIVE 装備枠数'],
  odCurve: [4.5, 2, 8, 0.5, 'trCurve', 'OVERDRIVE 難易度カーブ'],
  probMult: [1, 0.5, 2, 0.1, 'trProb', '確率レリック発動補正'],
  speedMult: [1, 0.5, 2.5, 0.1, 'trSpeed', '電子ビーム移動速度'],
  assistRate: [65, 0, 100, 5, 'trAssist', 'リフィル進路アシスト率'],
  initBurstLv: [4, 3, 5, 1, 'trInitLv', '初期電離Lv'],
  refillLvInc: [1, 0, 2, 1, 'trLvInc', 'リフィル上昇']
});

export function defaultTuning() {
  return Object.fromEntries(Object.entries(TUNING_SCHEMA).map(([k, v]) => [k, v[0]]));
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
  const base = 420 * Math.pow(curve, area) * Math.pow(Math.max(1, 2.7 / curve), Math.max(0, area - 2)) *
    Math.exp(0.007 * mid ** 2 + 0.004 * late ** 2);
  const subMult = sub === 0 ? 1.0 : sub === 1 ? 1.7 : 2.6;
  return Math.min(1e300, Math.round((base * subMult) / 10) * 10);
}

export function overdriveAssistRate(stage, level, wave, base = TUNING_SCHEMA.assistRate[0]) {
  return base * Math.max(0, Math.min(1, (38 - level) / 30)) *
    Math.max(0.2, 1 - (stage - 1) * 0.027) * Math.max(0.15, 1 - Math.max(0, wave - 2) * 0.07);
}

export function overdriveRefillInc(stage, level, wave, base = TUNING_SCHEMA.refillLvInc[0]) {
  if (wave >= 14 || level >= 35 || stage >= 38) return base + 4;
  if (wave >= 9 || level >= 25 || stage >= 24) return base + 2;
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
