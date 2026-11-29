# ADR 0019: 家計簿カテゴリの2階層管理（カテゴリグループ＆動的カテゴリ）設計

- **ステータス:** Accepted
- **日付:** 2026-11-28
- **関連 Spec:** `specs/active/024-finance-category-management.md`
- **関連 ADR:** `docs/adr/0018-finance-module-and-recurring-snapshot.md`

---

## 1. コンテキストと課題

家計簿機能（`/finance`）の初期実装（Spec 021）では、支出・収入カテゴリをコード内の固定定数（`finance-constants.ts`）で管理していた。しかし自宅での普段使いを続けるにあたり、以下のニーズが生じた：

1. **ライフスタイルに合わせたカスタマイズ:** カテゴリグループ（大分類）とカテゴリ（小分類）を自由に追加・リネーム・グループ移動・削除し、任意の順番に並び替えたい。
2. **既存データの整合性維持:** 既存の `finance_transactions` および `recurring_expenses` は `category` カラムにカテゴリ名文字列を保持している。カテゴリのリネームや削除を行った際に、過去の明細集計やグラフ表示が壊れないようにする必要がある。
3. **シームレスな初期移行:** 既存環境からアップデートした際、従来のデフォルトカテゴリ（支出 9 種・収入 4 種）が自動的に初期グループへ移行され、過去の明細がそのまま扱えること。

---

## 2. 決定事項

### 2.1 データベーススキーマ設計（SQLite + Drizzle ORM）

既存の SQLite データベースに以下の 2 テーブルを追加する。

1. **`finance_category_groups`（カテゴリグループテーブル）**
   - `id`: `integer` (PK, autoIncrement)
   - `type`: `text` (`'expense' | 'income'`, NOT NULL)
   - `name`: `text` (NOT NULL)
   - `sortOrder`: `integer` (NOT NULL, 昇順表示用)
   - `createdAt`: `text` (NOT NULL, ISO 8601)
   - **ユニーク制約:** `(type, name)` にユニークインデックスを設け、同一種別内でのグループ名重複を防止する。

2. **`finance_categories`（カテゴリマスタテーブル）**
   - `id`: `integer` (PK, autoIncrement)
   - `groupId`: `integer` (NOT NULL, `finance_category_groups.id` への外部キー。`ON DELETE RESTRICT`)
   - `type`: `text` (`'expense' | 'income'`, NOT NULL)
   - `name`: `text` (NOT NULL)
   - `colorKey`: `text` (NOT NULL, 12 色のプリセットカラー識別子)
   - `sortOrder`: `integer` (NOT NULL, グループ内の昇順表示用)
   - `createdAt`: `text` (NOT NULL, ISO 8601)
   - **ユニーク制約:** `(type, name)` にユニークインデックスを設け、同一種別内でのカテゴリ名重複を防止する（`finance_transactions.category` との文字列結合の一意性を保証するため）。

### 2.2 初期シード（自動初期化）戦略

- アプリケーションがカテゴリ一覧を取得する際（またはマイグレーション後の初回アクセス時）、`finance_category_groups` が 0 件であれば、従来のデフォルトカテゴリを以下の初期グループ構成で自動シード（冪等）する：
  - **支出（`expense`）:**
    - `生活基本費`: `食費`, `日用品`, `医療・健康`
    - `固定・インフラ`: `住居・光熱通信`, `交通費`
    - `ゆとり・自己投資`: `趣味・娯楽`, `衣服・美容`, `交際費`
    - `その他`: `その他`
  - **収入（`income`）:**
    - `定期収入`: `給与`
    - `臨時・その他収入`: `賞与・副収入`, `臨時収入`, `その他`
- 既存の `finance_transactions` に存在するがマスタに未登録のカテゴリ名が見つかった場合も、フォールバック色（スレート系）で安全に描画・集計できる防御的設計を維持する。

### 2.3 リネーム追従・削除時移行トランザクション

1. **カテゴリリネーム時の自動追従:**
   - カテゴリの `name` を変更する際は、単一の SQLite トランザクション内で `finance_categories.name` に加え、同一 `type` の `finance_transactions.category` および `recurring_expenses.category` の旧名称を新名称へ一括 `UPDATE` する。これにより過去月の集計や AMEX 履歴学習が分断されない。
2. **カテゴリ削除時のデータ保護（移行先指定）:**
   - 削除対象カテゴリを使用している `finance_transactions` または `recurring_expenses` が 1 件以上存在する場合、**移行先カテゴリ ID の指定を必須**とし、トランザクション内で該当レコードを移行先カテゴリ名へ一括更新してからカテゴリを削除する。使用件数が 0 件の場合はそのまま即時削除できる。
3. **カテゴリグループ削除時の安全ガード:**
   - 配下にカテゴリが 1 つでも属しているグループは直接削除不可とし、先に配下カテゴリを別グループへ移動するか削除するよう促す（空のグループのみ削除可能）。

---

## 3. 影響範囲

- `src/db/schema.ts` & `drizzle/`: `finance_category_groups`、`finance_categories` テーブルおよびマイグレーション追加。
- `src/lib/finance-constants.ts`: 12 色カラーパレット定義、初期シード用デフォルト定義、フォールバック色の整理。
- `src/lib/finance.ts` & `src/lib/financeCategories.ts`: グループ・カテゴリ CRUD、並び順更新、リネーム一括追従、削除時データ移行、グループ別集計ロジックの実装。
- `src/app/finance/`: `CategoryManageModal.tsx` の追加、`CategoryBreakdown.tsx` の「カテゴリ／グループ」切替対応、入力フォーム・明細・CSV 取込の動的カテゴリ対応。
