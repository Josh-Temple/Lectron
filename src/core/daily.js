import { QUANTUM_CORES } from '../data/cores.js';

export function utcDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hashSeedString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createSeededRng(seedStr) {
  let a = hashSeedString(String(seedStr)) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyConfig(dateKey = utcDateKey()) {
  const h = hashSeedString(`lectron-daily:${dateKey}`);
  const mode = (h & 1) === 0 ? 'tactical' : 'overdrive';
  const core = QUANTUM_CORES[(h >>> 1) % QUANTUM_CORES.length];
  return {
    dateKey,
    mode,
    coreId: core.id,
    ascension: 0,
    seed: `lectron-daily:${dateKey}:${mode}:${core.id}`
  };
}
