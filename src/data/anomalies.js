export const TACTICAL_ANOMALIES = {
  freeze: { icon: 'anom_freeze' },
  armor: { icon: 'anom_armor' },
  mirror: { icon: 'anom_mirror' },
  cooling: { icon: 'anom_cooling' },
  gap: { icon: 'anom_gap' },
  damping: { icon: 'anom_damping' }
};

export const TACTICAL_BOSSES = [
  { id: 0, traits: ['freeze', 'armor'] },
  { id: 1, traits: ['mirror', 'cooling'] },
  { id: 2, traits: ['gap', 'damping'] }
];

export const TACTICAL_BLESSINGS = {
  reserve: { repeat: true },
  ice: {},
  walls: { repeat: true, maxRank: 2 },
  discount: { repeat: true },
  chain: {},
  clear: {}
};

export const TACTICAL_CARD_IDS = ['normal-1', 'normal-2', 'normal-3', 'shop', 'supply', 'lab', ...Object.keys(TACTICAL_ANOMALIES)];

export const BOSS_MODS = [
  { id: 'freeze' },
  { id: 'wind' },
  { id: 'onetap' },
  { id: 'decay' },
  { id: 'lockdown' },
  { id: 'overload' }
];

export const OVERDRIVE_PROTOCOLS = [
  { id: 'bounty', targetMult: 1.35 },
  { id: 'relic_hunt', targetMult: 1.45 },
  { id: 'free_reroll', targetMult: 1.30 }
];

export const OVERDRIVE_PROTOCOL_MAP = Object.fromEntries(OVERDRIVE_PROTOCOLS.map(p => [p.id, p]));

export const OVERDRIVE_BREAKTHROUGHS = [
  { id: 'extra_slot', icon: 'core_modular' },
  { id: 'wall_mastery', icon: 'anom_mirror' },
  { id: 'free_reroll_engine', icon: 'reroll' },
  { id: 'range_overclock', icon: 'upg_range' }
];

export const OVERDRIVE_STAGE_TRAITS = [
  { id: 'standard', icon: 'route_normal' },
  { id: 'cryo', icon: 'anom_freeze' },
  { id: 'deflector', icon: 'anom_mirror' },
  { id: 'diagonal', icon: 'tool_swap' },
  { id: 'dense', icon: 'core_modular' },
  { id: 'gold_vein', icon: 'coin' }
];

export const OVERDRIVE_STAGE_TRAIT_MAP = Object.fromEntries(OVERDRIVE_STAGE_TRAITS.map(t => [t.id, t]));
