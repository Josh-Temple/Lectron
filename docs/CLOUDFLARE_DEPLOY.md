# Lectron Cloudflare Pages + D1 デプロイ手順書

Lectron のフロントエンド（Vite ビルド済み静的サイト）と公式オンラインランキング API（Pages Functions + D1）を同一オリジンで運用するためのセットアップ手順です。

## 1. D1 データベース作成＆スキーマ適用

Cloudflare ダッシュボード（またはローカル `npx wrangler`）で D1 データベースを作成します。

1. Cloudflare ダッシュボード → **Storage & Databases → D1 SQL Database → Create**
   - Database name: `lectron-ranking`
2. 作成した DB の **Console** タブ（または `wrangler d1 execute`）で `docs/ranking_d1_schema.sql` の内容を実行します。
   ```bash
   npx wrangler d1 execute lectron-ranking --remote --file=./docs/ranking_d1_schema.sql
   ```

## 2. Cloudflare Pages プロジェクト作成（Git 連携）

1. Cloudflare ダッシュボード → **Workers & Pages → Create → Pages → Connect to Git**
2. リポジトリ `Josh-Temple/Lectron` を選択し、ビルド設定を入力します：
   - Production branch: `main`
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable（推奨）: `NODE_VERSION = 22`

## 3. D1 バインディング＆シークレット設定

1. 作成した Pages プロジェクト → **Settings → Bindings → Add → D1 database**
   - Variable name: `DB`
   - D1 database: `lectron-ranking`
2. **Settings → Variables and Secrets → Add**（任意・推奨）
   - Type: Secret
   - Variable name: `RUN_TOKEN_SECRET`
   - Value: 任意の32文字以上のランダム文字列（`/api/run/start` の HMAC 署名検証を厳格化します）
3. 設定保存後、**Deployments → Retry deployment** で再デプロイすると `/api/run/start`・`/api/run/submit`・`/api/ranking` がオンラインで有効になります。

## 4. 疎通確認

公開 URL（例：`https://lectron-99l.pages.dev`）に対して以下を確認します：
- `GET https://lectron-99l.pages.dev/api/ranking?mode=overdrive&limit=10` が `{"ok":true,"mode":"overdrive","coreId":"all","entries":[]}` を返すこと。
- ゲーム内の **RANKING** モーダルが `ONLINE` モードで動作し、公式ラン終了後のスコア送信で順位が返ること。
