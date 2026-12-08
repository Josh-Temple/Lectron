# Lectron

**Play Now:** [https://lectron-99l.pages.dev/](https://lectron-99l.pages.dev/)

**Lectron** は、量子力学の「電子雲（Electron Cloud）」の励起・電離連鎖をテーマにした、ローグライク連鎖パズルゲームです。  
外部CDN・外部フォント・外部ランタイム依存ゼロ（Vite + ES Modules 構成、ローカル同梱フォント＋カスタムSVGアイコン体系）で動作し、PC（16:9 横画面コックピットUI）・スマートフォン縦持ち（360×740〜）・デスクトップ版（Tauri v2 / Steamworks対応）のすべてに対応しています。

## 特徴

- **数字ゼロの電子雲ビジュアル（60fpsモバイル最適化）**
  - `shadowBlur` を一切使わず、事前ベイクした64×64の電子雲スプライトと確率点群の明滅で描画。
  - 励起準位はサイズ・色相・4葉の張り出しで直感的に判別可能：  
    基底シアン（残4）→ 2sノード環（残3・エメラルド）→ 4方向張り出し（残2・オレンジ）→ 臨界白熱＆破線リング（残1・ホットピンク）。
  - 斜め射出セルは `d_xy` 軌道風の斜め4葉電子雲、凍結セルは絶対零度で確率揺らぎが静止。
  - **脱絵文字カスタムSVGアイコン体系（`src/ui/icons.js`）＆ ローカル同梱フォント（`Space Grotesk` / `JetBrains Mono`）** によりOS間の表示ブレを排除。
  - **量子跳躍（Quantum Jump）・極短ヒットストップ・ビーム寿命減衰＆消滅スパーク・5種エリア配色テーマ**（演出軽減ON時は安全に抑制）。
- **4層アダプティブBGM ＆ Web Audio 完全シンセ合成サウンド（外部音声ゼロ）**
  - `src/audio/synth.js` によるリアルタイム合成SE（励起プラック・ペンタトニック上昇電離・反射金属クリック・氷砕けノイズ・方向装甲ダンピング・Wave昇格アルペジオ・共鳴放電アーク等）と、マスター段 `DynamicsCompressorNode` による音割れ防止。
  - `src/audio/bgm.js` による **4層アダプティブBGM**（Quantum Drone → Pulse Bass → Excitation Arp → Boss/Overdrive Percussion）がWave・連鎖・ボス戦に連動して動的展開。設定モーダルでBGM/SE音量と公式対応演出速度（`1x` / `1.5x` / `2x`）を調整可能。
- **2つの対照的なゲームモード（Dual-Chassis UI / 統一有限4マス射程）**
  - **TACTICAL**：6×6固定・確率発動レリックなし（100%決定論レリック20種・盤面ソルバー非導入）。3枚カード進行・6種異常盤面・3種複合ボス・祝福・ホバー／長押し射程プレビューを搭載し、Area 3ボス撃破で公式勝利（以降エンドレス深層）。
  - **OVERDRIVE**：初期4マス射程＋常設無限強化（`pre_charge` / `over_excite` / `pulse_recycle` / `beam_range`）と経済システム（利子・倹約ボーナス・リロール倍増）で爆発的連鎖を構築。全消し後0.15秒リフィルで盤面拡大（6×6 → 7×7 → 8×8）・Wave倍率青天井。
    - **6種OVERDRIVEボス制約**：`freeze`（氷結の盤面）・`wind`（偏西風）・`onetap`（ワントライ）・`decay`（量子減衰）・`lockdown`（スロット遮断）・`overload`（高圧炉心）。
    - **出撃プロトコル（Risk Protocol）**：ショップ後に通常出撃または高負荷2択（`bounty` 報酬2倍 / `relic_hunt` 未所持レリック+1 / `free_reroll` 無料リロール+3）を選択可能。
    - **ブレイクスルー進化（Breakthroughs）**：Stage 6・Stage 12突破時に永続進化4種（`extra_slot` / `wall_mastery` / `free_reroll_engine` / `range_overclock`）から3択を獲得。
    - **全92種レリック（TACTICAL 20種 + OVERDRIVE 72種）**：ミシック `twin_tap`（二重励起パルス：直接タップ+2励起＆十字4マス衝撃波）を含む全92種に固有16×16 SVGアイコンを割り当て、`tests/smoke.mjs` で死蔵レリック検出を常時検査。
- **8種の初期コア（Quantum Cores）・アセンション（Lv.0〜10）・デイリーラン・図鑑（Codex）**
  - 8種の初期コア（`standard`, `mirror`, `cryo`, `broker`, `ionizer`, `modular`, `glass`, `chaos`）を実績条件で解放し、セットアップ画面でコア選択→モード出撃の自然なフローで開始可能。
  - 公式勝利で **アセンション（Lv.0〜10）** を段階解放。UTC固定シードの **デイリーラン（`#LectronDaily`）**・任意シード指定（Seeded Run）・4タブ構成の **量子図鑑（Codex）**・**ビルドカードPNG出力** に対応。
- **PC 16:9 横画面コックピットUI・モバイル360×740最適化・ゲームパッド対応**
  - PCワイド画面（`>= 960×580`）では3カラム常設レイアウトへ自動切替。左サイドバーに **励起準位レジェンド・リアルタイムラン遥測・直前タップレリック発動ログ** を常時表示し、右カラムにロードアウト常設パネルを配置。
  - モバイル360×740ではトップバーのタッチ領域（36px〜）・リスタート誤タップ防止・狭幅プレイ中の誤モード切替防止・初回Stage 1-1インラインオンボーディングバナーを装備。
  - **ゲームパッド（`src/ui/gamepad.js`）**：Standard Gamepad LayoutおよびSteam Deck向けSVGパッドグリフに完全対応。
- **多言語（i18n）・公式／カスタムルール隔離・デスクトップ版（Tauri v2）**
  - 外部ライブラリ不使用の自前辞書（`src/i18n/`）で日本語（`ja`）と英語（`en`）をリロードなしで即時切替可能（`zh-CN` 辞書は翻訳完了までUI非表示・プログラムAPIおよびキー整合検証は維持）。
  - 公式ランとカスタムルール（Sandbox）／`?debug=1` DEVランを厳密分離し、公式自己ベストと図鑑・メタ進行を保護。
  - `src-tauri/` による **Tauri v2 デスクトップラッパー**（ローカル `save.json` ミラーリング・和集合マージ・ウィンドウモード／UIスケール設定・Steamworks 24実績／デイリーリーダーボード／Demoビルド分岐）を単一コードベースで同梱。

## ローカル開発・ビルド・公開（Cloudflare Pages + D1）

1. 動作要件：**Node.js 20+（CI および推奨環境：Node.js 22）**
   ```bash
   npm install
   npm run dev       # Vite開発サーバ起動
   npm test          # 静的・i18n・死蔵レリック・公式/カスタム隔離・モックDOM・API・ビルド検証を一括実行
   npm run build     # dist/ へプロダクションビルド（base: './'）
   npm run preview   # dist/ のローカルプレビュー
   ```
2. Cloudflare Pages + D1 公開（推奨本番環境）：
   - 本番URL：[https://lectron-99l.pages.dev/](https://lectron-99l.pages.dev/)（`functions/api/` の Cloudflare Pages Functions と D1 データベースで公式オンラインランキングが稼働します。詳細は `docs/CLOUDFLARE_DEPLOY.md` を参照）。
   - `public/_headers` によりセキュリティヘッダ（CSP / HSTS / Permissions-Policy 等）と長期キャッシュを適用し、`public/manifest.webmanifest` による PWA にも対応しています。

## リポジトリ構成

```text
Lectron/
├── index.html                    # HTMLシェル（OGP/Twitter/Manifestメタ、最小スクリプト読込）
├── package.json                  # ESM設定・engines(node>=20)・スクリプト（ランタイム依存ゼロ）
├── vite.config.js                # base: './'（GitHub Pages & Tauriデスクトップ両対応）
├── public/
│   ├── manifest.webmanifest      # Web App Manifest（PWAメタデータ）
│   └── icon.svg                  # アプリアイコンSVG
├── .github/workflows/
│   └── deploy-pages.yml          # Node 22でのテスト・ビルド・GitHub Pages公開ワークフロー
├── README.md                     # プロジェクト概要・開発/公開手順
├── docs/
│   └── SPEC.md                   # システム・レリック・UI描画・i18n・デスクトップ仕様の正本
├── src/
│   ├── main.js                   # アプリ起動・モジュール結線・ライフサイクル管理
│   ├── styles/main.css           # スタイルシート（360pxモバイル＆16:9PCコックピット両対応）
│   ├── assets/fonts/             # ローカル同梱WOFF2（Space Grotesk / JetBrains Mono）
│   ├── i18n/                     # 軽量多言語辞書（DOM非依存：index / ja / en / zh-CN）
│   ├── data/                     # 静的定義（DOM非依存：config / relics / upgrades / anomalies / cores / ascension / achievements）
│   ├── core/                     # ゲームロジック本体（DOM非依存：state / board / simulation / economy / tactical / meta / daily）
│   ├── render/                   # Canvas描画層（sprites / renderer、shadowBlur不使用）
│   ├── audio/                    # Web AudioシンセSE＆4層アダプティブBGM（synth / bgm）
│   ├── platform/                 # Web/Tauri v2プラットフォーム抽象化・セーブミラー（bridge）
│   └── ui/                       # DOM・入力層（hud / loadout / shop / modals / input / gamepad / icons）
├── src-tauri/                    # Tauri v2デスクトップラッパー＆Steamworks統合（Cargo.toml / tauri.conf.json / src/）
└── tests/
    ├── smoke.mjs                 # 静的制約・数値式・i18n整合・死蔵レリック検査・依存境界・絵文字禁止・Viteビルド検証
    └── boot.mjs                  # モックDOM上の起動・全モード・92レリック・オンボーディング・保存復帰テスト
```

## 開発ガイドライン

- 変更は `main` へ直接コミットせず、フィーチャーブランチ＋Pull Requestで管理します。
- 詳細なゲームシステム・数値設計・描画ルール・モジュール依存境界は [`docs/SPEC.md`](./docs/SPEC.md) を参照してください。

## 操作・設定・検証

- **キーボード**：盤面にTabで移動し、矢印キーで選択、Enter/Spaceで実行、Escapeでツール解除またはモーダル終了。`?` でミニガイド、`⚙` から残耐久数字表示・演出軽減・BGM/SE音量・公式演出速度（`1x`/`1.5x`/`2x`）を選べます。
- **ゲームパッド**：D-Pad／左スティックでカーソル移動、A決定、B解除、Xツール／リロール、Yロードアウト、LB/RB切替、RT長押しでOVERDRIVE 3倍速ターボ、Start設定、Selectヘルプ。
- **保存と復帰**：設定・公式自己ベスト・図鑑/メタ進行・進行中ランのオートセーブを `localStorage`（Desktop時は `save.json` へ透過ミラー）に保存します。
- **TACTICAL方針**：ランダム盤面のため解けない配置も意図的に許容し、盤面ソルバーや解けるまでの再生成は導入しません。
- **自動検証**：Node.js 22 で `npm test`（`node tests/smoke.mjs && node tests/boot.mjs`）。ランタイム外部ライブラリ不要。
