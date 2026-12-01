# ADR 0020: 年払い固定費のサポートおよび家計簿 UI/UX 改善設計

- **ステータス:** Accepted
- **日付:** 2026-12-01
- **関連 Spec:** `specs/active/025-finance-ux-and-yearly-recurring.md`
- **関連 ADR:** `docs/adr/0018-finance-module-and-recurring-snapshot.md`, `docs/adr/0019-finance-category-groups-and-dynamic-categories.md`

---

## 1. コンテキストと課題

本番運用を開始した家計簿モジュール（`/finance`）において、日々の操作性と実用性をさらに高めるため、以下の 4 点の改善を行う。

1. **年払い（年単位）固定費のサポート:**
   - 年額サブスクリプションや年会費など、年 1 回発生する固定費をマスタ登録し、指定した月（`monthOfYear`）にのみ自動計上したい。
   - 固定費管理パネルの合計表示は、月払いと年払い（$\text{年額} \div 12$）を合算した**実質月額合計**に統一し、毎月の固定費負担感を直感的に把握できるようにする。
2. **金額入力の 3 桁カンマ整形:**
   - すべての金額入力欄において、フォーカスアウト時に `1,200` のような 3 桁カンマ区切り表示を行い、桁間違いを防止する。
3. **IME 変換確定 Enter の誤動作防止:**
   - カテゴリ管理モーダルでのグループ名・カテゴリ名編集時に、日本語変換確定の `Enter` で保存・フォーカス解除が暴発しないようにする。
4. **追加アクション時のオートフォーカス:**
   - 「カテゴリ追加」等のボタンを押した際、入力欄へ自動フォーカスしてキーボード操作だけで連続入力できるようにする。

---

## 2. 決定事項

### 2.1 `recurring_expenses` テーブルの拡張（年払い対応）

- `recurring_expenses` テーブルに以下の 2 カラムを追加する（マイグレーション生成）：
  - `frequency`: `text` (`'monthly' | 'yearly'`, NOT NULL, デフォルト `'monthly'`)
  - `monthOfYear`: `integer` (NULLABLE, `1`〜`12`。`frequency = 'yearly'` のとき必須、`frequency = 'monthly'` のときは `NULL`)
- **自動計上ロジック（`ensureRecurringTransactionsForMonth`）:**
  - `frequency = 'monthly'` の有効レコードは従来通り当月分を生成する。
  - `frequency = 'yearly'` の有効レコードは、対象月の月部分（`01`〜`12`）が `monthOfYear` と一致する場合にのみ、その月の `dayOfMonth` 日付でスナップショット明細を 1 件生成する。
- **実質月額合計の計算ルール:**
  - 有効（`isActive = true`）な固定費の合計は、$\sum (\text{monthly の amount}) + \sum \lfloor \text{yearly の amount} / 12 \rfloor$（または四捨五入 `Math.round(amount / 12)`）で算出する。

### 2.2 共通金額入力コンポーネント（`AmountInput`）の導入

- `<input type="text" inputMode="numeric">` をベースとした共通コンポーネント `AmountInput` を作成し、家計簿内の全金額入力（クイック収支入力、明細インライン編集、固定費マスタ登録・編集、月間総予算入力）に適用する。
- **挙動仕様:**
  - `onFocus`: カンマを除去した生数字文字列（例: `"12000"`）を表示して編集しやすくする。
  - `onBlur`: 有効な数値であれば `Number(val).toLocaleString('ja-JP')` で 3 桁カンマ区切り（例: `"12,000"`）に整形する。
  - フォーム送信・Server Action 呼び出し時は常にカンマを除去した整数値（`number`）を渡す。

### 2.3 IME 変換判定（`isComposing`）の徹底

- キーボードイベントで `Enter` による確定・保存を行う入力欄では、`e.nativeEvent.isComposing || e.keyCode === 229` の場合に処理をスキップする共通ガードを適用する。

---

## 3. 影響範囲

- `src/db/schema.ts` & `drizzle/`: `recurring_expenses` への `frequency`, `monthOfYear` 追加およびマイグレーション生成。
- `src/lib/finance.ts`: 年払い対応の自動計上判定、バリデーション、実質月額合計計算の追加。
- `src/components/finance/AmountInput.tsx`: 3 桁カンマ対応の共通金額入力コンポーネントの新規作成。
- `src/components/finance/`: `RecurringExpenseManager.tsx`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `FinanceSummaryCards.tsx`, `CategoryManageModal.tsx` の UI 改善。
