export const MAX_ASCENSION = 10;

export function clampAscension(lv) {
  const n = Math.floor(Number(lv) || 0);
  return Math.max(0, Math.min(MAX_ASCENSION, n));
}

export function ascensionEffects(lv = 0) {
  const a = clampAscension(lv);
  return {
    level: a,
    coinPenalty: a >= 10 ? 2 : a >= 1 ? 1 : 0,
    hazardShift: a >= 2 ? 1 : 0,
    rerollExtra: a >= 3 ? 1 : 0,
    bossMult: a >= 9 ? 1.25 : a >= 4 ? 1.15 : 1.0,
    slotPenalty: a >= 5 ? 1 : 0,
    interestCapPenalty: a >= 6 ? 1 : 0,
    tapPenalty: a >= 7 ? 1 : 0,
    relicPriceMult: a >= 8 ? 1.1 : 1.0
  };
}
