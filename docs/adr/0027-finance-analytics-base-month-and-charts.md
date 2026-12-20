# ADR 0027: 家計簿グラフ分析画面の基準月連動（案B）および推移・決済内訳グラフ設計

- **ステータス:** Accepted
- **日付:** 2026-12-19
- **関連 Spec:** `specs/active/034-finance-analytics-charts.md`
- **関連 ADR:** `docs/adr/0023-finance-analytics-page-and-compact-breakdown.md`, `docs/adr/0021-payment-methods-and-card-master.md`

---

## 1. コンテキストと課題

Spec 029 で新設したグラフ分析画面（`/finance/analytics`）には現在「全件カテゴリ別支出内訳（単月）」のみが配置されており、家計の全体像を把握するうえで以下の分析機能が不足していた：

1. **月次推移の可視化不足:** 収入・支出・収支差額（黒字／赤字）の月ごとのトレンドや、支出増減の原因が固定費か変動費かの切り分けができない。
2. **支払い方法・カード別集計の不足:** 所持カード（`payment_cards`）や決済手段ごとの当月支出内訳を確認したい。
3. **単月グラフと複数月グラフの期間管理の整合性:** 画面ヘッダーが月単位で管理されているため、単月系グラフと複数月（推移）系グラフが混在したときに操作が分散せず、一貫した期間軸で連動する設計が必要である。

---

## 2. 決定事項

### 2.1 案B：共通「基準月」連動モデル（＋ 遡り期間切替）

- 画面上部のヘッダーにある **基準月スイッチャー（`< YYYY年MM月 >`）** を画面全体の共通基準月として維持する。
- **単月系グラフ**（全件カテゴリ別支出内訳、支払い方法・カード別内訳）は、選択中の基準月単月のデータを表示する。
- **推移系グラフ**（月次収支の推移、固定費・変動費の月次推移）は、**選択中の基準月を終点とした過去 N ヶ月間**（`直近6ヶ月` または `直近12ヶ月`、デフォルトは **`直近6ヶ月`**）を連動表示する。
- ヘッダーの基準月スイッチャーの隣に **`直近6ヶ月` / `直近12ヶ月`** のトグルスイッチを配置し、推移グラフと関連 KPI がまとめて切り替わるようにする。

### 2.2 追加する分析データ・純粋関数設計

既存の DB スキーマ（`finance_transactions`, `payment_cards`）をそのまま利用し、**DB マイグレーション不要** で以下の集計をサーバー／純粋関数で算出する：

1. **月次集計データ（`MonthlyAnalyticsPoint[]`）:**
   - 基準月を終点とする 6 ヶ月分または 12 ヶ月分の各月について、データが存在しない月も `0` 埋めで連続配列を生成する。
   - 各月項目：`month` (`YYYY-MM`), `income`（収入合計）, `expense`（支出合計）, `balance`（`income - expense`）, `fixedExpense`（`billingMonth !== null` の支出合計）, `variableExpense`（`billingMonth === null` の支出合計）。
2. **支払い方法・所持カード別支出内訳（`PaymentBreakdownItem[]`）:**
   - 基準月の支出明細を対象に、`paymentMethod` および `paymentCardId` ごとに金額・構成比を集計する（クレジットカードでカード指定がある場合はカード名単位、未指定やその他決済手段はラベル単位で集計）。
   - 金額降順でソートし、停止中（`isActive = false`）カードも過去明細に紐づく場合は名称＋`（停止中）` で表示する。
3. **サマリー KPI 算出:**
   - 基準月の収支差額・貯蓄率（収入 0 円時は `null` / `—` 表示）
   - 選択期間（6 ヶ月 / 12 ヶ月）の平均月間支出と基準月との差額
   - 選択期間の累計収支差額
   - 基準月の固定費比率（支出 0 円時は `0%`）と固定費・変動費の金額内訳

### 2.3 描画ライブラリ方針

- 既存の `CategoryBreakdown` / `FullCategoryBreakdownCard` / `GasPriceChart` と同様に、**追加パッケージ不要の軽量 SVG チャート**（レスポンシブ `viewBox`）で描画する。

---

## 3. 影響範囲

- `src/lib/financeAnalytics.ts`: 基準月からの期間月リスト生成、月次収支／固定費・変動費集計、支払い方法・カード別内訳集計、サマリー KPI 算出の純粋関数群。
- `src/lib/__tests__/financeAnalytics.test.ts`: 上記純粋関数の Vitest 単体テスト。
- `src/components/finance/analytics/`:
  - `AnalyticsKpiCards.tsx`: 4 枚のサマリー KPI カード
  - `MonthlyIncomeExpenseChartCard.tsx`: 月次収支の推移（収入・支出の棒グラフ＋収支差額の折れ線グラフ＋クリック月サマリーバー）
  - `FixedVariableTrendChartCard.tsx`: 固定費・変動費の月次推移（積み上げ棒グラフ）
  - `PaymentBreakdownCard.tsx`: 支払い方法・所持カード別の支出内訳（横棒プログレスリスト）
- `src/components/finance/FinanceHorizontalViewport.tsx` & `src/app/finance/page.tsx` & `src/app/finance/analytics/page.tsx`: 基準月を終点とした直近 12 ヶ月分のデータ取得・受け渡し（6 ヶ月切替時はクライアント側で末尾 6 件をスライスして即時切替）。
