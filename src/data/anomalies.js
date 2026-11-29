export const TACTICAL_ANOMALIES = {
  freeze: { icon: '❄' },
  armor: { icon: '⬢' },
  mirror: { icon: '◇' },
  cooling: { icon: '◈' },
  gap: { icon: '✚' },
  damping: { icon: '≋' }
};

export const TACTICAL_BOSSES = [
  { id: 0, traits: ['freeze', 'armor'] },
  { id: 1, traits: ['mirror', 'cooling'] },
  { id: 2, traits: ['gap', 'damping'] }
];

export const TACTICAL_BLESSINGS = {
  reserve: { repeat: true },
  ice: {},
  walls: { repeat: true },
  discount: { repeat: true },
  chain: {},
  clear: {}
};

export const TACTICAL_CARD_IDS = ['normal-1', 'normal-2', 'normal-3', 'shop', 'supply', 'lab', ...Object.keys(TACTICAL_ANOMALIES)];

export const BOSS_MODS = [
  { id: 'freeze' },
  { id: 'wind' },
  { id: 'onetap' }
];
