# ADR 0021: 支払い方法および所持カードマスタ（Payment Cards）設計

- **ステータス:** Accepted
- **日付:** 2026-12-05
- **関連 Spec:** `specs/active/027-payment-methods-and-card-management.md`
- **関連 ADR:** `docs/adr/0018-finance-module-and-recurring-snapshot.md`, `docs/adr/0019-finance-category-groups-and-dynamic-categories.md`

---

## 1. コンテキストと課題

家計簿モジュール（`/finance`）の運用において、支出の「何で支払ったか（支払い方法・利用カード）」を記録・把握したいという要件が生じた。

1. **同一カード会社の複数カード区別:** 同じアメリカン・エキスプレス（AMEX）であっても「アメックスゴールドプリファード」と「ANAアメックスゴールド」のように複数枚を併用しており、明細単位でどのカードを使ったか区別したい。
2. **CSV インポート時のスムーズなカード紐付け:** CSV 取り込み時はファイルヘッダーからカード会社（AMEX / 楽天カード）が自動判別されるため、そのカード会社に該当する所持カードだけに絞り込んだ状態でカード種別を選択し、プレビュー・一括登録へ進みたい。
3. **将来の資産管理機能への拡張性:** 所持カードのデータは単なる文字列ではなく独立したマスタテーブル（`payment_cards`）として管理し、将来的に引き落とし口座連携・利用枠・請求予定額・ポイント管理などの資産管理モジュールとそのまま結合できるようにする。

---

## 2. 決定事項

### 2.1 データベーススキーマ設計（SQLite + Drizzle ORM）

1. **`payment_cards`（所持カードマスタテーブル）**
   - `id`: `integer` (PK, autoIncrement)
   - `name`: `text` (NOT NULL, 例: `アメックスゴールドプリファード`, `ANAアメックスゴールド`, `楽天カード`)
   - `issuer`: `text` (`'amex' | 'rakuten' | 'other'`, NOT NULL, CSV 取込時のカード会社自動絞り込みキー)
   - `isActive`: `integer` (boolean mode, NOT NULL, デフォルト `true`)
   - `sortOrder`: `integer` (NOT NULL, デフォルト `0`, 昇順表示)
   - `createdAt`: `text` (NOT NULL, ISO 8601)
   - `updatedAt`: `text` (NOT NULL, ISO 8601)

2. **`finance_transactions`（収支明細テーブル）へのカラム追加**
   - `paymentMethod`: `text` (NULLABLE, `'cash' | 'credit_card' | 'e_money' | 'bank_transfer'`, 既存データおよび未選択時は `NULL`)
   - `paymentCardId`: `integer` (NULLABLE, `payment_cards.id` への外部キー。`ON DELETE SET NULL`。`paymentMethod === 'credit_card'` のとき任意で紐付け)

3. **`recurring_expenses`（固定費マスタテーブル）へのカラム追加（任意連携）**
   - `paymentMethod`: `text` (NULLABLE, `'cash' | 'credit_card' | 'e_money' | 'bank_transfer'`)
   - `paymentCardId`: `integer` (NULLABLE, `payment_cards.id` への外部キー。`ON DELETE SET NULL`)
   - 固定費スナップショット自動計上時にも `paymentMethod` と `paymentCardId` を明細へ引き継ぐ。

### 2.2 CSV インポートの 3 ステップフロー

CSV 取込モーダル（`CardCsvImportModal`）は以下の 3 ステップ構成とする：

- **Step 1（ファイル選択）:** CSV ファイルをアップロードし、ヘッダーからカード会社（`issuer`: `'amex'` または `'rakuten'`）を自動判別する。
- **Step 2（利用カード選択）:** 判別された `issuer` に一致する有効な `payment_cards` のみに絞り込んだ選択肢を表示し、今回取り込むカード種別を選択させる（未登録や指定なしも選択可能、一致カードが 1 枚のみの場合は初期選択状態にする）。
- **Step 3（プレビュー＆取り込み結果画面）:** 選択したカード名をヘッダーに表示した状態で明細プレビューと一括登録を行い、登録されるすべての明細に `paymentMethod = 'credit_card'` および選択された `paymentCardId` を自動付与する。

---

## 3. 影響範囲

- `src/db/schema.ts` & `drizzle/`: `paymentCards` テーブル新規追加、`financeTransactions` / `recurringExpenses` への `paymentMethod`, `paymentCardId` 追加およびマイグレーション生成。
- `src/lib/finance-constants.ts`: 支払い方法定数（`cash`, `credit_card`, `e_money`, `bank_transfer`）およびカード発行会社定数（`amex`, `rakuten`, `other`）の定義。
- `src/lib/paymentCards.ts`（または `src/lib/finance.ts`）: 所持カードマスタ CRUD および並び替え・削除保護ロジック。
- `src/components/finance/`: `PaymentCardManageModal.tsx`（所持カード管理モーダル）、`QuickTransactionForm.tsx`、`TransactionList.tsx`、`RecurringExpenseManager.tsx`、`CardCsvImportModal.tsx` の UI 拡張。
