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
  { id: 'first_pierce', name: 'ファーストアロー', short: '貫通初弾', role: '貫通', roleCls: 'role-pierce', cost: 4, desc: '各タップで最初に電離した1個から出る電子ビームが盤面を貫通する。' },
  { id: 'edge_reflect_2', name: 'エッジリフレクト', short: '壁反射2', role: '反射', roleCls: 'role-reflect', cost: 4, desc: '各タップにつき、最初に画面端へ当たった電子2発が跳ね返る。' },
  { id: 'phase_shift', name: 'フェーズシフト', short: '方向切替', role: '制御', roleCls: 'role-ctrl', cost: 5, desc: '各ステージ1回、対象マスの射出軌道を「十字↔斜め」に切替できる。' },
  { id: 'push_one', name: 'プッシュ1', short: '1マス移動', role: '制御', roleCls: 'role-ctrl', cost: 4, desc: '各ステージ1回、タップ消費なしで原子を隣接空きマスへ移動できる。' },
  { id: 'overcharge_det', rarity: 'rare', name: 'オーバーチャージ', short: '8方向電離', role: '連鎖', roleCls: 'role-chain', cost: 5, desc: '臨界原子を直接タップすると、十字＋斜めの8方向へ発射する。' },
  { id: 'thaw_wave', rarity: 'rare', name: '解凍波', short: '自動解凍2', role: '制御', roleCls: 'role-ctrl', cost: 4, desc: '各最初の攻撃を始めるとき、凍結マスを最大2個自動で融解する。' },
  { id: 'chain_tax', name: '効率回収', short: '2連鎖+1弾', role: '連鎖', roleCls: 'role-chain', cost: 6, desc: '残弾回復の条件が「3連鎖ごと」から「2連鎖ごと」に短縮される。' },
  { id: 'armor_breaker', rarity: 'rare', name: '装甲ブレイク', short: '周囲装甲破', role: '貫通', roleCls: 'role-pierce', cost: 5, desc: '直接タップは方向装甲を破壊し、周囲4マスの装甲も剥がす。' }
];

export const OVERDRIVE_RELICS = [
  { id: 'wall_reflect', name: 'リフレクト壁', short: '外周反射', role: '反射', roleCls: 'role-reflect', rarity: 'common', cost: 5, desc: '画面端に当たった電子ビームが1回だけ跳ね返る。' },
  { id: 'bounce_charge', name: '跳弾チャージ', short: '反射+25', role: '反射', roleCls: 'role-reflect', rarity: 'common', cost: 6, desc: '壁で反射した電子が命中した原子の基礎点+25。' },
  { id: 'cross_burst', name: 'クロスバースト', short: '交差3×3', role: '連鎖', roleCls: 'role-chain', rarity: 'rare', cost: 22, desc: '電子同士が交差すると周囲3×3の原子が励起+1（1Wave最大4回）。' },
  { id: 'crit_refill', name: '臨界リフィル', short: '35%臨界湧', role: '連鎖', roleCls: 'role-chain', rarity: 'rare', cost: 24, desc: '全消しリフィル時、35%の確率で最初から臨界状態で湧く。' },
  { id: 'chain_ripple', name: '連鎖の余波', short: '5連鎖追撃', role: '連鎖', roleCls: 'role-chain', rarity: 'common', cost: 7, desc: '5連鎖ごとに盤面上で最も耐久が高い原子に1ヒット。' },
  { id: 'chain_lucky', name: 'チェーンラッキー', short: '25%追加波', role: '連鎖', roleCls: 'role-chain', rarity: 'rare', cost: 20, desc: '電離時、25%の確率で追加の4方向電子をもう1波放つ。' },
  { id: 'split_bounce', name: 'スプリットバウンス', short: '40%反射分裂', role: '反射', roleCls: 'role-reflect', rarity: 'rare', cost: 18, desc: '壁反射時、40%の確率で電子が2発（斜め追加）に分裂する。' },
  { id: 'crit_pop', name: 'クリティカルポップ', short: '20%×4.0', role: '倍率', roleCls: 'role-mult', rarity: 'epic', cost: 50, desc: '電離時、20%の確率でその電離スコアが×4.0になる。' },
  { id: 'last_stand', name: '背水の陣', short: '残1で×2.5', role: '倍率', roleCls: 'role-mult', rarity: 'rare', cost: 20, desc: '残りタップが1以下のとき、すべての獲得スコアが×2.5。' },
  { id: 'snowball', name: '雪だるま機関', short: '15連鎖+3', role: '倍率', roleCls: 'role-mult', rarity: 'epic', cost: 52, desc: '1タップで15連鎖以上するたび、ラン終了まで基礎点+3。' },
  { id: 'pulse_cashout', name: '余剰パルス換金', short: '残弾×2G', role: '経済', roleCls: 'role-gold', rarity: 'common', cost: 8, desc: 'クリア時、残パルス1発につき+2 GOLD。' },
  { id: 'wave_dividend', name: '高Wave配当', short: 'W3 +3G', role: '経済', roleCls: 'role-gold', rarity: 'common', cost: 7, desc: '各ターンでWave 3に到達すると+3 GOLD。' },
  { id: 'compound_interest', name: '複利モジュール', short: '利子上限10', role: '経済', roleCls: 'role-gold', rarity: 'rare', cost: 24, desc: 'クリア時の利子上限を+5し、最大+10 GOLDにする。' },
  { id: 'saver_wallet', name: '節約家の財布', short: '倹約+4G', role: '経済', roleCls: 'role-gold', rarity: 'rare', cost: 20, desc: '購入もリロールもせずにショップを出ると、倹約ボーナスが+4 GOLD。' },
  { id: 'ion_mining', name: '電離マイニング', short: '10電離+1G', role: '経済', roleCls: 'role-gold', rarity: 'epic', cost: 55, desc: '装備中の電離10回ごとに+1 GOLD。進捗は持ち越す。' },
  { id: 'golden_excitation', name: '黄金の励起', short: '10Gごと×1.5', role: '倍率', roleCls: 'role-mult', rarity: 'mythic', cost: 200, desc: '電離時の所持GOLD 10ごとにスコア倍率を×1.5。' },
  { id: 'chain_echo', name: '連鎖の残響', short: '30%追加波', role: '連鎖', roleCls: 'role-chain', rarity: 'mythic', cost: 135, desc: '電離時に30%で同じ射出波を追加。1ターン最大8回。' },
  { id: 'overload_reactor', name: '過負荷リアクター', short: '昇格×1.25', role: '倍率', roleCls: 'role-mult', rarity: 'mythic', cost: 175, desc: '装備中のWave昇格でラン中の基礎倍率×1.25（1ターン最大6回）。' },
  { id: 'quantum_gambler', name: '量子ギャンブラー', short: '10%×10＋1G', role: '経済', roleCls: 'role-gold', rarity: 'epic', cost: 65, desc: '電離時に10%でその電離のスコア×10と+1 GOLD。' },
  { id: 'reflection_singularity', name: '反射シンギュラリティ', short: '反射+1／+0.5', role: '反射', roleCls: 'role-reflect', rarity: 'mythic', cost: 150, desc: '同じビームが反射するたび、命中時の励起力+1、その電離の倍率+0.5。' },
  { id: 'extreme_inflation', name: '極限インフレ', short: '倍率増分×1.5', role: '過負荷', roleCls: 'role-risk', rarity: 'epic', cost: 60, desc: 'Wave倍率の上昇幅が1.5倍になる代わり、リフィルごとに氷殻セルが4個増える。' },
  { id: 'one_shot_pulse', name: '一撃必殺パルス', short: '初弾+3／弾−3', role: '過負荷', roleCls: 'role-risk', rarity: 'rare', cost: 22, desc: '初期パルスを3減らし（最低1発）、最初のパルスの励起力を+3。' },
  { id: 'black_market', name: 'ブラックマーケット', short: '出現×2／価格↑', role: '過負荷', roleCls: 'role-risk', rarity: 'rare', cost: 28, desc: 'ミシック出現率が2倍になる代わり、ショップの全商品が25%値上げ（端数切り上げ）。' },
  { id: 'risk_fund', name: 'リスクファンド', short: '投資×1.5', role: '経済', roleCls: 'role-gold', rarity: 'rare', cost: 24, desc: '開幕にGOLDの20%を投資。クリア時に1.5倍で返還。' },
  { id: 'midas_beam', name: 'ミダスビーム', short: '反射15%+1G', role: '経済', roleCls: 'role-gold', rarity: 'epic', cost: 55, desc: '壁・偏向板で反射するたび15%で+1 GOLD。1ターン最大8 GOLD。' },
  { id: 'gold_compression', name: '黄金の圧縮', short: '支出20G:+0.5×', role: '経済', roleCls: 'role-gold', rarity: 'epic', cost: 70, desc: '一度装備すると、ショップ累計支出20 GOLDごとに基礎倍率+0.5がラン中続く。' },
  { id: 'critical_jackpot', name: '臨界ジャックポット', short: '20%即電離', role: '連鎖', roleCls: 'role-chain', rarity: 'rare', cost: 22, desc: '直接タップしたセルが20%で即電離。氷殻・残耐久を無視する。' },
  { id: 'electron_split', name: '分裂電子', short: '命中15%で2発', role: '連鎖', roleCls: 'role-chain', rarity: 'epic', cost: 62, desc: 'ビーム命中時15%で進路から左右へ2発分裂。1ターン最大8回。' },
  { id: 'chaos_refill', name: 'カオス・リフィル', short: '25%妨害解除', role: '制御', roleCls: 'role-ctrl', rarity: 'mythic', cost: 145, desc: 'リフィル時25%で盤面上の氷殻・方向装甲をすべて解除する。' },
  { id: 'armor_crush', name: '装甲粉砕パルス', short: '装甲40%粉砕', role: '貫通', roleCls: 'role-pierce', rarity: 'rare', cost: 18, desc: '方向装甲で遮断されるビームが40%で装甲を壊し、そのまま励起する。' },
  { id: 'vacuum_bridge', name: '真空ブリッジ', short: '空白ごと+1', role: '貫通', roleCls: 'role-pierce', rarity: 'epic', cost: 65, desc: '同じビームが空白セルへ進入するたび、そのビームの励起力+1。' },
  { id: 'zero_break', name: '絶対零度ブレイク', short: '解凍で周囲+1', role: '連鎖', roleCls: 'role-chain', rarity: 'epic', cost: 68, desc: '氷殻を割ったとき、周囲8マスへ励起+1の衝撃波。' },
  { id: 'inertia_drive', name: '慣性ドライブ', short: '前Waveで初手↑', role: '連鎖', roleCls: 'role-chain', rarity: 'rare', cost: 25, desc: '前ターンがWave 3以上なら次のパルスの励起+1、Wave 5以上なら+2。' },
  { id: 'refill_overdose', name: 'リフィル・オーバードーズ', short: 'W4から臨界3', role: '連鎖', roleCls: 'role-chain', rarity: 'mythic', cost: 165, desc: 'Wave 4以降のリフィルで最大3セルを臨界にする。' },
  { id: 'bankruptcy', name: '破産契約', short: '0Gで×4', role: '過負荷', roleCls: 'role-risk', rarity: 'epic', cost: 75, desc: '電離直前の所持GOLDが0の間だけ、そのスコア倍率×4。' },
  { id: 'glass_accelerator', name: 'ガラスの加速器', short: '半弾・ビーム×2', role: '過負荷', roleCls: 'role-risk', rarity: 'mythic', cost: 185, desc: '開幕パルスが半分（切り上げ）。全ビームの励起力2倍、スコア倍率3倍。' }
];

export function roleBadgeHtml(kind, item) {
  if (kind === 'relic' && item.role) {
    const rarity = item.rarity?.toUpperCase();
    return `<span class="role-tag ${item.roleCls || 'role-ctrl'}">${item.role}</span>` +
      (rarity ? `<span class="role-tag rarity-${item.rarity}">${rarity}</span>` : '');
  }
  if (kind === 'upgrade' && item.role) return `<span class="role-tag ${item.roleCls || 'role-ctrl'}">${item.role}</span>`;
  if (kind === 'mutation') return '<span class="role-tag role-mut">変異</span>';
  if (kind === 'tool') return '<span class="role-tag role-tool">ツール</span>';
  if (kind === 'taps') return '<span class="role-tag role-taps">補給</span>';
  return '';
}
