# ADR 0024: ガソリン料金・給油タイミング予報および無課金日次AIバッチ設計

- **ステータス:** Accepted
- **日付:** 2026-12-11
- **関連 Spec:** `specs/active/030-gas-price-forecast.md`
- **関連 ADR:** `docs/adr/0017-iphone-style-tile-editing.md`

---

## 1. コンテキストと課題

自宅普段使い用パーソナルポータルにおいて、給油時期を見極めるための「ガソリン料金・給油タイミング予報機能」を追加する。設計上の要件と課題は以下のとおりである：

1. **情報の正確性と鮮度の担保:** ページ表示のたびに AI を呼び出すと表示遅延やハルシネーション（架空価格）のリスクがある。日次バッチで最新の公開価格情報・市況ニュースを収集・構造化して SQLite に保存し、Web 画面はそのスナップショットを高速に描画する構成とする。
2. **完全無課金（¥0）運用の保証:** 個人向け Gemini CLI の無料枠終了に伴い、Google AI Studio で請求先アカウントを紐付けずに発行する **無料枠専用 `GEMINI_API_KEY`** を Node.js バッチスクリプトから呼び出す方式を採用する（無料枠上限到達時は自動停止するため課金リスク 0 円）。
3. **お気に入り店舗・給油サービス × 3 油種対応:** 基本的に利用する給油サービス（初期想定：`コスモ石油`）や具体的なお気に入り店舗（例：`コスモ石油 セルフ練馬SS`）を登録でき、**レギュラー・ハイオク・軽油**の 3 油種の「今日の料金」と来週の昇降予測を管理できるようにする。
4. **ダッシュボードのミニマルデザイン維持（案A採用）:** ホーム画面（`/`）の正方形タイルには `Gas Forecast` といった英語ラベルや長文の予測根拠テキストは一切表示せず、店舗名・メイン油種の本日目安価格・先週比・給油アクション推奨バッジ・来週予想価格・3油種ミニ比較のみをミニマルに配置する。

---

## 2. 決定事項

### 2.1 データベーススキーマ設計（SQLite + Drizzle ORM）

1. **`gas_favorite_stations`（お気に入り店舗・給油サービスマスタ）**
   - `id`: `integer` (PK, autoIncrement)
   - `brand`: `text` (NOT NULL, 例: `'コスモ石油'`, `'ENEOS'`, `'apollostation'`)
   - `stationName`: `text` (NOT NULL, 例: `'コスモ石油 セルフ練馬SS'`, エリア目安の場合は `'コスモ石油 エリア目安'`)
   - `area`: `text` (NOT NULL, デフォルト `''`, 例: `'東京都練馬区'`)
   - `primaryFuel`: `text` (`'regular' | 'high_octane' | 'diesel'`, NOT NULL, デフォルト `'regular'`)
   - `isPrimary`: `integer` (boolean mode, NOT NULL, デフォルト `false`。メイン店舗は常に 1 件が優先表示される)
   - `sortOrder`: `integer` (NOT NULL, デフォルト `0`)
   - `createdAt`: `text` (NOT NULL, ISO 8601)
   - `updatedAt`: `text` (NOT NULL, ISO 8601)
   - **初期シード:** レコードが 0 件の場合、デフォルトで `brand: 'コスモ石油'`, `stationName: 'コスモ石油 エリア目安'`, `primaryFuel: 'regular'`, `isPrimary: true` を 1 件自動登録する。

2. **`gas_station_prices`（店舗別・日次価格スナップショット）**
   - `id`: `integer` (PK, autoIncrement)
   - `stationId`: `integer` (NOT NULL, `gas_favorite_stations.id` への外部キー。`ON DELETE CASCADE`)
   - `fetchedDate`: `text` (NOT NULL, `YYYY-MM-DD` 形式)
   - `regularPrice`: `real` (NULLABLE, レギュラー 円/L)
   - `highOctanePrice`: `real` (NULLABLE, ハイオク 円/L)
   - `dieselPrice`: `real` (NULLABLE, 軽油 円/L)
   - `regularDiff`: `real` (NULLABLE, 先週比 円)
   - `highOctaneDiff`: `real` (NULLABLE, 先週比 円)
   - `dieselDiff`: `real` (NULLABLE, 先週比 円)
   - `sourceNote`: `text` (NOT NULL, デフォルト `''`, 例: `'本日投稿価格'`, `'週次統計目安'`)
   - `createdAt`: `text` (NOT NULL, ISO 8601)
   - **ユニーク制約:** `(stationId, fetchedDate)` にユニークインデックスを設け、同日複数回実行時は `UPSERT` で最新値に上書きする。

3. **`gas_market_forecasts`（市況・来週昇降予測レポート）**
   - `id`: `integer` (PK, autoIncrement)
   - `forecastDate`: `text` (NOT NULL, `YYYY-MM-DD` 形式, ユニークインデックス)
   - `trend`: `text` (`'up' | 'flat' | 'down'`, NOT NULL, 来週の昇降予測)
   - `actionLabel`: `text` (NOT NULL, 例: `'今週給油推奨'`, `'通常どおり'`, `'様子見推奨'`)
   - `expectedDeltaYen`: `integer` (NOT NULL, 例: `+3`, `0`, `-2`)
   - `summary`: `text` (NOT NULL, 詳細画面に表示する予測根拠サマリー)
   - `nationalRegularAvg`: `real` (NULLABLE, 経産省調査の全国/エリア平均目安)
   - `sourcesJson`: `text` (NOT NULL, デフォルト `'[]'`, 参照元タイトル・URL 配列)
   - `updatedAt`: `text` (NOT NULL, ISO 8601)

### 2.2 無課金日次バッチ構成（`scripts/fetch-gas-forecast.ts`）

- **実行コマンド:** `npm run batch:gas-forecast`（`tsx scripts/fetch-gas-forecast.ts`）
- **AI 呼び出し:** `process.env.GEMINI_API_KEY`（Google AI Studio 無料枠キー）を使用し、Gemini API（`gemini-3-flash-preview` 等）の Google 検索グラウンディング + JSON 構造化出力で以下を取得・保存する：
  1. 経済産業省 資源エネルギー庁の最新「石油製品価格調査」および直近の原油・為替・補助金動向に基づく来週の昇降予測（`up` / `flat` / `down`、予想変動幅、予測根拠サマリー）。
  2. `gas_favorite_stations` に登録された各店舗（最大 5 店舗程度）の最新公開価格（レギュラー・ハイオク・軽油）と先週比。公開価格が見つからない店舗はブランド・エリア平均目安へ安全にフォールバックする。
- **日次自動起動 ＆ 手動更新:**
  - ローカル／本番サーバーの `pm2`（`cron_restart` 設定）または macOS `launchd` で毎日朝 07:00 に自動起動できるよう設定手順・エコシステム定義を用意する。
  - 詳細画面（`/gas-forecast`）の「最新情報に更新」ボタンから Server Action 経由でも同じ収集処理を手動実行できるようにする。
  - `GEMINI_API_KEY` 未設定時はクラッシュせず、設定案内メッセージ（または未取得プレースホルダー）を安全に表示する。

---

## 3. 影響範囲

- `src/db/schema.ts` & `drizzle/`: `gasFavoriteStations`, `gasStationPrices`, `gasMarketForecasts` テーブルおよびマイグレーション追加。
- `src/lib/gasForecast.ts`: お気に入り店舗 CRUD、メイン店舗切替、価格履歴・予測データ取得、Gemini API 連携収集ロジック。
- `scripts/fetch-gas-forecast.ts` & `package.json`: 日次バッチスクリプトおよび `npm run batch:gas-forecast` の追加。
- `src/components/dashboard/GasForecastTile.tsx` & `src/lib/dashboard-tiles.ts`: ダッシュボード正方形タイル（案A ミニマル表示）の追加。
- `src/app/gas-forecast/page.tsx` & `src/components/gas/`: 詳細・比較画面、価格推移 SVG グラフ、お気に入り店舗・油種設定モーダルの新規作成。
