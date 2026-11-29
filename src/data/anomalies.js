export const TACTICAL_ANOMALIES = {
  freeze: { icon: '❄', name: '絶対零度の静寂', rule: '初期配置の半数以上が氷殻。タップ終了ごとに1セル再凍結。' },
  armor: { icon: '⬢', name: '重装シェルター', rule: '中央または外周に、向きが揃った方向装甲の壁。' },
  mirror: { icon: '◇', name: '鏡面迷宮', rule: '偏向板が増え、外周4辺で反射。初期耐久+1〜2。' },
  cooling: { icon: '◈', name: '不安定炉心', rule: 'ターン終了時、臨界のまま残ったセルは残耐久2へ戻るのは毎ターン最大1体。そのセルは直タップで電離。' },
  gap: { icon: '✚', name: '真空ギャップ', rule: '十字か斜めの空白帯が盤面を分断。ビームは通過する。' },
  damping: { icon: '≋', name: '減衰フィールド', rule: '電離ビームは2〜3マス分の距離で消滅。' }
};

export const TACTICAL_BOSSES = [
  { name: '凍結要塞', traits: ['freeze', 'armor'] },
  { name: '反射の炉心', traits: ['mirror', 'cooling'] },
  { name: '真空断層', traits: ['gap', 'damping'] }
];

export const TACTICAL_BLESSINGS = {
  reserve: { name: '予備パルス', rule: '戦闘開始時に残弾+1。', repeat: true },
  ice: { name: '氷殻貫通', rule: '命中したビームが氷殻を割り、その一撃で励起する。' },
  walls: { name: '反射境界', rule: '各ビームが外周でさらに1回反射。', repeat: true },
  discount: { name: '量子優待', rule: 'ショップの商品価格が20%引き（四捨五入・最低1）。', repeat: true },
  chain: { name: '連鎖回収', rule: '戦闘中、各ターンの初回3連鎖で残弾+1。' },
  clear: { name: '電離配当', rule: '戦闘クリア時にコイン+2。' }
};

export const TACTICAL_CARD_IDS = ['normal-1', 'normal-2', 'normal-3', 'shop', 'supply', 'lab', ...Object.keys(TACTICAL_ANOMALIES)];

export const BOSS_MODS = [
  { id: 'freeze', name: '氷結の盤面', desc: 'ランダムな6マスが凍結状態で開始' },
  { id: 'wind', name: '偏西風', desc: '左への電子が出ず、右へ2連射される' },
  { id: 'onetap', name: 'ワントライ', desc: '初期タップ2回・高密度臨界・Wave×2.0開始' }
];
