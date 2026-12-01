import { t as defaultT } from '../i18n/index.js';

export const OVERDRIVE_UPGRADES = [
  { id: 'pre_charge', icon: 'upg_charge', roleKey: 'role.ion', roleCls: 'role-ion', baseCost: 3, costRate: 1.45 },
  { id: 'over_excite', icon: 'upg_excite', roleKey: 'role.pierce', roleCls: 'role-pierce', baseCost: 4, costRate: 1.50 },
  { id: 'pulse_recycle', icon: 'upg_recycle', roleKey: 'role.taps', roleCls: 'role-taps', baseCost: 5, costRate: 1.55 },
  { id: 'beam_range', icon: 'upg_range', roleKey: 'role.pierce', roleCls: 'role-pierce', baseCost: 3, costRate: 1.45 }
];

export const OVERDRIVE_UPGRADE_MAP = Object.fromEntries(OVERDRIVE_UPGRADES.map(u => [u.id, u]));
export const OVERDRIVE_UPGRADE_MAX_LV = 99;

export function defaultUpgrades() {
  return { pre_charge: 0, over_excite: 0, pulse_recycle: 0, beam_range: 0 };
}

export function calcUpgradeCost(id, lv) {
  const u = OVERDRIVE_UPGRADE_MAP[id];
  if (!u) return 0;
  const k = Math.max(0, Math.min(60, Math.floor(Number(lv) || 0)));
  return Math.round(u.baseCost * Math.pow(u.costRate, k));
}

export function calcUpgradeStats(id, lv, probMult = 1) {
  const k = Math.max(0, Math.min(OVERDRIVE_UPGRADE_MAX_LV, Math.floor(Number(lv) || 0)));
  const pm = Number.isFinite(probMult) && probMult > 0 ? probMult : 1;
  if (id === 'pre_charge') return { charges: Math.min(48, k * 2) };
  if (id === 'beam_range') return { cells: Math.min(40, 4 + k) };
  if (id === 'over_excite') {
    const baseP = k <= 0 ? 0 : 0.75 * (1 - Math.exp(-0.26 * k));
    return { prob: Math.min(0.75, Math.max(0, baseP * pm)) };
  }
  if (id === 'resonance_arc') {
    return {
      threshold: k <= 0 ? 0 : Math.max(2, 6 - Math.floor((k - 1) / 2)),
      bolts: k <= 0 ? 0 : Math.min(4, 1 + Math.floor(k / 2)),
      maxProcsPerTurn: 16
    };
  }
  if (id === 'refill_surge') return { pulses: Math.min(12, k * 2) };
  if (id === 'pulse_recycle') {
    return {
      req: k <= 0 ? 0 : Math.max(8, 22 - (k - 1) * 2),
      stageCap: k <= 0 ? 0 : Math.min(4, 1 + Math.floor((k - 1) / 2)),
      stepInc: 4,
      maxTaps: 10
    };
  }
  return {};
}

export function formatUpgradeDelta(id, lv, probMult = 1, t = defaultT) {
  const cur = calcUpgradeStats(id, lv, probMult);
  const nxt = calcUpgradeStats(id, lv + 1, probMult);
  const pct = v => `${Math.round(v * 100)}%`;
  const next = lv + 1;
  if (id === 'pre_charge') return t('upg.delta.pre_charge', { lv, next, cur: cur.charges, nxt: nxt.charges });
  if (id === 'beam_range') return t('upg.delta.beam_range', { lv, next, cur: cur.cells, nxt: nxt.cells });
  if (id === 'over_excite') return t('upg.delta.over_excite', { lv, next, cur: pct(cur.prob), nxt: pct(nxt.prob) });
  if (id === 'resonance_arc') {
    const curStr = lv <= 0 ? t('upg.delta.locked') : t('upg.delta.resonance_arc_cur', { threshold: cur.threshold, bolts: cur.bolts });
    return t('upg.delta.resonance_arc', { lv, next, cur: curStr, nxtThreshold: nxt.threshold, nxtBolts: nxt.bolts });
  }
  if (id === 'refill_surge') return t('upg.delta.refill_surge', { lv, next, cur: cur.pulses, nxt: nxt.pulses });
  if (id === 'pulse_recycle') {
    const curStr = lv <= 0 ? t('upg.delta.locked') : t('upg.delta.pulse_recycle_cur', { req: cur.req, cap: cur.stageCap });
    return t('upg.delta.pulse_recycle', { lv, next, cur: curStr, nxtReq: nxt.req, nxtCap: nxt.stageCap });
  }
  return `Lv.${lv} → Lv.${next}`;
}
