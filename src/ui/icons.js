// Unified high-contrast 16x16 geometric SVG icon system (zero Unicode emojis, zero external assets).
// Matches the visual language of RELIC_SVG in src/data/relics.js.

export const UI_ICONS = {
  // Top bar & chrome
  coin: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v6M6 8h4"/>',
  home: '<path d="M2.5 8L8 3l5.5 5M4 7v6h8V7"/>',
  help: '<path d="M5.5 5.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8"/><path d="M8 12.2v.6"/>',
  settings: '<circle cx="8" cy="8" r="2.6"/><path d="M8 1.8v1.8M8 12.4v1.8M1.8 8h1.8M12.4 8h1.8M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M12.4 3.6l-1.3 1.3M4.9 11.1l-1.3 1.3"/>',
  sound_on: '<path d="M2.5 6h2.5l3.5-3v10L5 10H2.5V6z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M13 3.8a6 6 0 0 1 0 8.4"/>',
  sound_off: '<path d="M2.5 6h2.5l3.5-3v10L5 10H2.5V6z"/><path d="M10.5 5.5l4 5M14.5 5.5l-4 5"/>',
  restart: '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5v2.8h-2.8"/>',
  daily: '<rect x="2.2" y="3.2" width="11.6" height="10.6"/><path d="M2.2 6.5h11.6M5.2 1.8v2.4M10.8 1.8v2.4"/>',
  codex: '<path d="M3 2.5h8.5a1.5 1.5 0 0 1 1.5 1.5v9.5H4.5A1.5 1.5 0 0 1 3 12V2.5z"/><path d="M5.5 6h5M5.5 8.8h3.5"/>',
  play: '<path d="M4.5 3l8 5-8 5V3z" fill="currentColor" stroke="none"/>',
  sandbox: '<path d="M6 2.5h4M7 2.5v3.8L3.5 12.8h9L9 6.3V2.5"/>',
  copy: '<rect x="5.2" y="5.2" width="8.3" height="8.3"/><path d="M10.5 5.2V2.5H2.5v8h2.7"/>',
  import: '<path d="M8 2.5v7.5M5 7l3 3 3-3M2.5 12.8h11"/>',
  warning: '<path d="M8 2.2l6.2 11H1.8L8 2.2zM8 6.4v3.2M8 11.4v.5"/>',
  trophy: '<path d="M4.5 2.5h7v4a3.5 3.5 0 0 1-7 0v-4zM4.5 4H2.2v1.8A2.2 2.2 0 0 0 4.5 8M11.5 4h2.3v1.8A2.2 2.2 0 0 1 11.5 8M8 10v3.5M5.2 13.5h5.6"/>',
  unlock: '<rect x="3" y="7" width="10" height="6.8"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.4-1"/>',
  lock: '<rect x="3.5" y="7.2" width="9" height="6.6"/><path d="M5.5 7.2V5.3a2.5 2.5 0 0 1 5 0v1.9"/>',
  chevron_left: '<path d="M10 3.5L5.5 8 10 12.5"/>',
  chevron_right: '<path d="M6 3.5L10.5 8 6 12.5"/>',
  skip: '<path d="M3 3.5l5.5 4.5L3 12.5v-9zM11.5 3.5v9"/>',
  reroll: '<rect x="2.5" y="2.5" width="11" height="11"/><circle cx="5.6" cy="5.6" r=".8" fill="currentColor"/><circle cx="8" cy="8" r=".8" fill="currentColor"/><circle cx="10.4" cy="10.4" r=".8" fill="currentColor"/>',
  peek: '<path d="M1.8 8s2.4-4 6.2-4 6.2 4 6.2 4-2.4 4-6.2 4-6.2-4-6.2-4z"/><circle cx="8" cy="8" r="1.8"/>',
  back: '<path d="M13 8H3.8M7 4.5L3.5 8 7 11.5"/>',

  // Quantum Cores (8)
  core_standard: '<circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="8" cy="8" rx="6.2" ry="2.8" transform="rotate(35 8 8)"/><ellipse cx="8" cy="8" rx="6.2" ry="2.8" transform="rotate(-35 8 8)"/>',
  core_mirror: '<path d="M3 2.5v11M13 3.5L6.5 8l6.5 4.5"/>',
  core_cryo: '<path d="M8 1.8v12.4M2.6 4.9l10.8 6.2M13.4 4.9L2.6 11.1"/>',
  core_broker: '<circle cx="8" cy="8" r="5.6"/><path d="M8 4.4v7.2M5.8 6.2h4.4M5.8 9.8h4.4"/>',
  core_ionizer: '<path d="M9.2 1.8L3.8 8.6h4L6.8 14.2l5.4-6.8h-4l1-5.6z"/>',
  core_modular: '<rect x="2.2" y="2.2" width="4.8" height="4.8"/><rect x="9" y="2.2" width="4.8" height="4.8"/><rect x="2.2" y="9" width="4.8" height="4.8"/><rect x="9" y="9" width="4.8" height="4.8"/>',
  core_glass: '<path d="M8 2l5.5 5.5L8 14 2.5 7.5 8 2zM8 2v12"/>',
  core_chaos: '<path d="M8 2.2a5.8 5.8 0 1 1-4.8 9M8 5a3 3 0 1 1-2.2 5"/>',

  // Tactical Anomalies (6)
  anom_freeze: '<path d="M8 1.8v12.4M2.6 4.9l10.8 6.2M13.4 4.9L2.6 11.1"/>',
  anom_armor: '<path d="M8 2l5.2 3v6L8 14l-5.2-3V5L8 2z"/>',
  anom_mirror: '<path d="M8 2l6 6-6 6-6-6 6-6z"/>',
  anom_cooling: '<path d="M8 2l6 6-6 6-6-6 6-6z"/><circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none"/>',
  anom_gap: '<path d="M8 2v12M2 8h12"/>',
  anom_damping: '<path d="M2 5.2c2-1.6 4 1.6 6 0s4 1.6 6 0M2 10.8c2-1.6 4 1.6 6 0s4 1.6 6 0"/>',

  // Route, Boss, Blessings, Upgrades, Tools
  route_normal: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6.2 2.5v11M9.8 2.5v11M2.5 6.2h11M2.5 9.8h11"/>',
  route_shop: '<path d="M8 2l6 6-6 6-6-6 6-6z"/><circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none"/>',
  route_supply: '<path d="M9.2 1.8L3.8 8.6h4L6.8 14.2l5.4-6.8h-4l1-5.6z"/>',
  route_supply_cap: '<rect x="2.5" y="4" width="11" height="8"/><path d="M5.5 4v8M8.5 4v8M11.5 4v8"/>',
  route_lab: '<path d="M6 2.5h4M7 2.5v3.8L3.5 12.8h9L9 6.3V2.5"/>',
  route_boss: '<path d="M8 2l6.2 11H1.8L8 2zM8 6.2v3.2M8 11.2v.6"/>',
  boss_tac: '<path d="M8 1.8L14 5v6l-6 3.2L2 11V5l6-3.2zM5.5 6.8h5M8 5v6"/>',
  boss_ovd: '<path d="M9.2 1.8L3.8 8.6h4L6.8 14.2l5.4-6.8h-4l1-5.6z"/>',
  blessing: '<path d="M8 1.8l1.7 4.5 4.5 1.7-4.5 1.7L8 14.2l-1.7-4.5L1.8 8l4.5-1.7L8 1.8z"/>',
  upg_charge: '<path d="M9.2 1.8L3.8 8.6h4L6.8 14.2l5.4-6.8h-4l1-5.6z"/>',
  upg_excite: '<path d="M8 1.8l1.7 4.5 4.5 1.7-4.5 1.7L8 14.2l-1.7-4.5L1.8 8l4.5-1.7L8 1.8z"/>',
  upg_range: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 8h10M9 4l4 4-4 4"/><path d="M14 3v10" stroke-dasharray="2 2"/></svg>',
  seed: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="5"/><path d="M8 3v10M3 8h10"/></svg>',
  card_export: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M8 5.5v5M5.5 8.5L8 11l2.5-2.5"/></svg>',
  tutorial: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4.5L8 2.5l5.5 2v7L8 13.5l-5.5-2v-7z"/><path d="M8 2.5v11"/></svg>',
  upg_recycle: '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5v2.8h-2.8"/>',
  tool_swap: '<path d="M2.5 5.5h10M9.5 3l3 2.5-3 2.5M13.5 10.5h-10M6.5 8l-3 2.5 3 2.5"/>',
  tool_blast: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v2.4M8 11.8v2.4M1.8 8h2.4M11.8 8h2.4M3.6 3.6l1.8 1.8M10.6 10.6l1.8 1.8M12.4 3.6l-1.8 1.8M5.4 10.6l-1.8 1.8"/>',
  tool_mirror: '<path d="M8 2l6 6-6 6-6-6 6-6z"/>',
  mut_star: '<path d="M8 2l1.6 4.4L14 8l-4.4 1.6L8 14l-1.6-4.4L2 8l4.4-1.6L8 2z"/>'
};

export function renderIcon(id, { size = 14, cls = '', ariaLabel = '' } = {}) {
  const body = UI_ICONS[id] || '<rect x="3" y="3" width="10" height="10"/>';
  const aria = ariaLabel ? ` role="img" aria-label="${ariaLabel}"` : ' aria-hidden="true"';
  const classAttr = cls ? `ui-icon ${cls}` : 'ui-icon';
  return `<svg class="${classAttr}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter"${aria}>${body}</svg>`;
}

export function renderGamepadGlyph(label) {
  const clean = String(label || '').trim();
  const isFace = ['A', 'B', 'X', 'Y'].includes(clean);
  const w = isFace ? 18 : Math.max(24, clean.length * 7 + 10);
  const rx = isFace ? 9 : 3;
  const accent = clean === 'A' ? '#00e58b' : clean === 'B' ? '#ff2e7e' : clean === 'X' ? '#00e5ff' : clean === 'Y' ? '#ffb020' : 'currentColor';
  return `<svg class="pad-glyph" width="${w}" height="18" viewBox="0 0 ${w} 18" aria-hidden="true"><rect x="1" y="1" width="${w - 2}" height="16" rx="${rx}" fill="rgba(14,19,30,0.9)" stroke="${accent}" stroke-width="1.5"/><text x="${w / 2}" y="12.5" text-anchor="middle" fill="${accent}" font-size="9.5" font-weight="700" font-family="JetBrains Mono, monospace">${clean}</text></svg>`;
}

export function renderGamepadHintHtml(rawText) {
  return String(rawText || '').replace(/\[([^\]]+)\]/g, (_, token) => renderGamepadGlyph(token));
}
