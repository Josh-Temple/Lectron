import { t as defaultT } from '../i18n/index.js';

export const RELIC_SVG = {
  first_pierce: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 8h11M9 4l4 4-4 4"/></svg>',
  edge_reflect_2: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 3v10M13 4L5 8l8 4"/></svg>',
  phase_shift: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 2v12M2 8h12M4 4l8 8"/></svg>',
  push_one: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="5" width="5" height="6"/><path d="M8 8h6M11 5l3 3-3 3"/></svg>',
  overcharge_det: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="2.5"/><path d="M8 1v3M8 12v3M1 8h3M12 8h3M3 3l2 2M11 11l2 2M13 3l-2 2M5 11l-2 2"/></svg>',
  thaw_wave: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 2c2 3 4 4.5 4 7a4 4 0 1 1-8 0c0-2.5 2-4 4-7z"/></svg>',
  chain_tax: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="5" width="5" height="6"/><rect x="9" y="5" width="5" height="6"/><path d="M7 8h2"/></svg>',
  armor_breaker: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 3h10v6l-5 4-5-4V3zM3 13L13 3"/></svg>',
  wall_reflect: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="2" width="12" height="12"/><path d="M5 11l6-6"/></svg>',
  bounce_charge: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 1L3 9h5l-1 6 6-8H8l1-6z"/></svg>',
  cross_burst: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 2l12 12M14 2L2 14"/><circle cx="8" cy="8" r="3"/></svg>',
  crit_refill: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
  chain_ripple: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="2"/><circle cx="8" cy="8" r="5.5" stroke-dasharray="3 2"/></svg>',
  chain_lucky: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 8c2-4 4 4 6 0s4 4 6 0"/></svg>',
  split_bounce: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 8h5l6-5M7 8l6 5"/></svg>',
  crit_pop: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z"/></svg>',
  last_stand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 2l6 11H2L8 2zM8 6v3M8 11v.5"/></svg>',
  snowball: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="4.5" cy="11.5" r="2.5"/><circle cx="10" cy="6" r="4.2"/></svg>'
};

export function relicIcon(id) {
  return RELIC_SVG[id] || '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="4" width="8" height="8"/></svg>';
}

export const TACTICAL_RELICS = [
  { id: 'first_pierce', roleKey: 'role.pierce', roleCls: 'role-pierce', cost: 4 },
  { id: 'edge_reflect_2', roleKey: 'role.reflect', roleCls: 'role-reflect', cost: 4 },
  { id: 'phase_shift', roleKey: 'role.ctrl', roleCls: 'role-ctrl', cost: 5 },
  { id: 'push_one', roleKey: 'role.ctrl', roleCls: 'role-ctrl', cost: 4 },
  { id: 'overcharge_det', rarity: 'rare', roleKey: 'role.chain', roleCls: 'role-chain', cost: 5 },
  { id: 'thaw_wave', rarity: 'rare', roleKey: 'role.ctrl', roleCls: 'role-ctrl', cost: 4 },
  { id: 'chain_tax', roleKey: 'role.chain', roleCls: 'role-chain', cost: 6 },
  { id: 'armor_breaker', rarity: 'rare', roleKey: 'role.pierce', roleCls: 'role-pierce', cost: 5 }
];

export const OVERDRIVE_RELICS = [
  { id: 'wall_reflect', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'common', cost: 5 },
  { id: 'cross_burst', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 22 },
  { id: 'crit_refill', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 24 },
  { id: 'chain_ripple', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'common', cost: 7 },
  { id: 'chain_lucky', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 20 },
  { id: 'split_bounce', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'rare', cost: 18 },
  { id: 'last_stand', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'rare', cost: 20 },
  { id: 'pulse_cashout', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'common', cost: 8 },
  { id: 'wave_dividend', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'common', cost: 7 },
  { id: 'compound_interest', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'rare', cost: 24 },
  { id: 'saver_wallet', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'rare', cost: 20 },
  { id: 'ion_mining', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'epic', cost: 55 },
  { id: 'golden_excitation', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'mythic', cost: 180 },
  { id: 'chain_echo', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'mythic', cost: 135 },
  { id: 'overload_reactor', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'mythic', cost: 175 },
  { id: 'quantum_gambler', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'epic', cost: 65 },
  { id: 'reflection_singularity', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'mythic', cost: 150 },
  { id: 'extreme_inflation', roleKey: 'role.risk', roleCls: 'role-risk', rarity: 'epic', cost: 60 },
  { id: 'one_shot_pulse', roleKey: 'role.risk', roleCls: 'role-risk', rarity: 'rare', cost: 22 },
  { id: 'black_market', roleKey: 'role.risk', roleCls: 'role-risk', rarity: 'rare', cost: 28 },
  { id: 'risk_fund', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'rare', cost: 24 },
  { id: 'midas_beam', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'epic', cost: 55 },
  { id: 'critical_jackpot', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 22 },
  { id: 'electron_split', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'epic', cost: 62 },
  { id: 'chaos_refill', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'mythic', cost: 145 },
  { id: 'armor_crush', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'rare', cost: 18 },
  { id: 'vacuum_bridge', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'epic', cost: 65 },
  { id: 'zero_break', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'epic', cost: 68 },
  { id: 'inertia_drive', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 25 },
  { id: 'refill_overdose', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'mythic', cost: 165 },
  { id: 'bankruptcy', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'epic', cost: 75 },
  { id: 'glass_accelerator', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'mythic', cost: 185 },
  // Step 2: 28 New Board-Interference, Beam-Physics, Chain-Engine, Clutch & Economy Relics
  { id: 'bumper_shatter', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'rare', cost: 20 },
  { id: 'bumper_amp', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'common', cost: 6 },
  { id: 'bumper_nova', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'mythic', cost: 155 },
  { id: 'thermal_coil', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'common', cost: 7 },
  { id: 'armor_converter', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'epic', cost: 62 },
  { id: 'void_magnet', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'rare', cost: 22 },
  { id: 'pierce_lens', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'mythic', cost: 165 },
  { id: 'wall_prism', roleKey: 'role.reflect', roleCls: 'role-reflect', rarity: 'mythic', cost: 170 },
  { id: 'orbital_shift', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 22 },
  { id: 'perimeter_rail', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'epic', cost: 60 },
  { id: 'short_boost', roleKey: 'role.pierce', roleCls: 'role-pierce', rarity: 'common', cost: 6 },
  { id: 'edge_homing', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 20 },
  { id: 'domino_tap', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'common', cost: 6 },
  { id: 'chain_arc', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'rare', cost: 22 },
  { id: 'wave_shock', roleKey: 'role.surge', roleCls: 'role-surge', rarity: 'epic', cost: 58 },
  { id: 'crit_contagion', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'epic', cost: 65 },
  { id: 'twin_tap', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'mythic', cost: 160 },
  { id: 'echo_finisher', roleKey: 'role.chain', roleCls: 'role-chain', rarity: 'epic', cost: 55 },
  { id: 'clutch_spark', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'rare', cost: 20 },
  { id: 'pulse_compress', roleKey: 'role.risk', roleCls: 'role-risk', rarity: 'rare', cost: 24 },
  { id: 'overheat_core', roleKey: 'role.risk', roleCls: 'role-risk', rarity: 'epic', cost: 64 },
  { id: 'final_spark', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'common', cost: 7 },
  { id: 'refill_gamble', roleKey: 'role.taps', roleCls: 'role-taps', rarity: 'rare', cost: 22 },
  { id: 'hazard_bounty', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'common', cost: 7 },
  { id: 'tool_fab', roleKey: 'role.tool', roleCls: 'role-tool', rarity: 'rare', cost: 24 },
  { id: 'mut_catalyst', roleKey: 'role.mut', roleCls: 'role-mut', rarity: 'epic', cost: 58 },
  { id: 'quantum_wholesaler', roleKey: 'role.gold', roleCls: 'role-gold', rarity: 'rare', cost: 26 },
  { id: 'reroll_charge', roleKey: 'role.ctrl', roleCls: 'role-ctrl', rarity: 'common', cost: 6 }
];

export function roleBadgeHtml(kind, item, t = defaultT) {
  if (kind === 'relic' && item.roleKey) {
    const rarity = item.rarity?.toUpperCase();
    return `<span class="role-tag ${item.roleCls || 'role-ctrl'}">${t(item.roleKey)}</span>` +
      (rarity ? `<span class="role-tag rarity-${item.rarity}">${rarity}</span>` : '');
  }
  if (kind === 'upgrade' && item.roleKey) return `<span class="role-tag ${item.roleCls || 'role-ctrl'}">${t(item.roleKey)}</span>`;
  if (kind === 'mutation') return `<span class="role-tag role-mut">${t('role.mut')}</span>`;
  if (kind === 'tool') return `<span class="role-tag role-tool">${t('role.tool')}</span>`;
  if (kind === 'taps') return `<span class="role-tag role-taps">${t('role.taps')}</span>`;
  return '';
}
