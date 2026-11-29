export const OVERDRIVE_UPGRADES = [
  { id: 'pre_charge', name: '初期励起', icon: '⚡', role: '電離', roleCls: 'role-ion', baseCost: 3, costRate: 1.45, desc: '開始時・リフィル直後に未臨界セルへ事前励起（最大でも臨界止め）。' },
  { id: 'over_excite', name: '過励起', icon: '✦', role: '貫通', roleCls: 'role-pierce', baseCost: 4, costRate: 1.50, desc: 'タップ・ビーム着弾時、確率で励起量が+1ではなく+2準位になる。' },
  { id: 'resonance_arc', name: '共鳴放電', icon: '↯', role: '連鎖', roleCls: 'role-chain', baseCost: 4, costRate: 1.50, desc: '一定電離ごとに臨界優先の未消去セルへ自動で追撃パルスを放電。' },
  { id: 'refill_surge', name: 'リフィル余波', icon: '✴', role: '誘爆', roleCls: 'role-surge', baseCost: 4, costRate: 1.48, desc: '全消しリフィル完了直後、新盤面へ自動で励起パルスを撃ち込む。' },
  { id: 'pulse_recycle', name: 'パルス還流', icon: '↻', role: '補給', roleCls: 'role-taps', baseCost: 5, costRate: 1.55, desc: 'ステージ累計電離で残パルスを+1回復（同面回復ごとに必要数+4）。' }
];

export const OVERDRIVE_UPGRADE_MAP = Object.fromEntries(OVERDRIVE_UPGRADES.map(u => [u.id, u]));
export const OVERDRIVE_UPGRADE_MAX_LV = 99;

export function defaultUpgrades() {
  return { pre_charge: 0, over_excite: 0, resonance_arc: 0, refill_surge: 0, pulse_recycle: 0 };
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

export function formatUpgradeDelta(id, lv, probMult = 1) {
  const cur = calcUpgradeStats(id, lv, probMult);
  const nxt = calcUpgradeStats(id, lv + 1, probMult);
  const pct = v => `${Math.round(v * 100)}%`;
  if (id === 'pre_charge') return `Lv.${lv} → Lv.${lv + 1} / 事前励起 ${cur.charges}回 → ${nxt.charges}回`;
  if (id === 'over_excite') return `Lv.${lv} → Lv.${lv + 1} / 発動率 ${pct(cur.prob)} → ${pct(nxt.prob)}`;
  if (id === 'resonance_arc') {
    const curStr = lv <= 0 ? '未解放' : `${cur.threshold}電離ごと${cur.bolts}発`;
    return `Lv.${lv} → Lv.${lv + 1} / ${curStr} → ${nxt.threshold}電離ごと${nxt.bolts}発`;
  }
  if (id === 'refill_surge') return `Lv.${lv} → Lv.${lv + 1} / 誘爆 ${cur.pulses}発 → ${nxt.pulses}発`;
  if (id === 'pulse_recycle') {
    const curStr = lv <= 0 ? '未解放' : `${cur.req}電離(上限+${cur.stageCap})`;
    return `Lv.${lv} → Lv.${lv + 1} / ${curStr} → ${nxt.req}電離(上限+${nxt.stageCap})`;
  }
  return `Lv.${lv} → Lv.${lv + 1}`;
}
