# ADR 0022: CSV 自動振り分けルールの手動マスタ管理（Category Rules）設計

- **ステータス:** Accepted
- **日付:** 2026-12-05
- **関連 Spec:** `specs/active/028-category-rules-master.md`
- **関連 ADR:** `docs/adr/0019-finance-category-groups-and-dynamic-categories.md`, `docs/adr/0021-payment-methods-and-card-master.md`

---

## 1. コンテキストと課題

カード利用明細 CSV インポート機能（Spec 023 / 026 / 027）において、従来はコード内のハードコーディング辞書と過去明細の完全一致検索によって初期カテゴリを推測していた。しかし運用を進める中で以下の課題が明確になった：

1. **店舗名バリエーションへの弱さ:** 「モスバーガー 練馬店」「モスバーガー 池袋店」のように店舗名が付くケースが多く、完全一致では機能しないため部分一致が必要である。
2. **暗黙の自動学習による複雑化の回避:** CSV 取り込み時の自動学習や自動キーワード抽出は、意図しない単語での誤学習や UI 上の「学習済」表示など余計な複雑さ・煩わしさを生む。
3. **ユーザー主導のシンプルなルール管理:** 初回シードや自動学習は行わず、ユーザー自身が「キーワード（部分一致）→ カテゴリ」のルールをゼロから手動で登録・編集・削除できるマスタ画面に一本化することで、100% 予測可能で軽量な振り分けを実現する。
4. **画面導線の整理（情報設計の改善）:** マスタ管理系モーダル（固定費・カード・カテゴリ・振り分けルール）の増加に伴いヘッダーのボタンを統合し、同時に「CSV取込」を「収支入力（支出モード）」カードへ集約することで操作導線を直感的にする。

---

## 2. 決定事項

### 2.1 データベーススキーマ設計（`category_rules` テーブル）

SQLite に以下のマスタテーブルを追加する（初回自動シードは行わず、空の状態で開始する）。

- **`category_rules`（自動振り分けルールマスタテーブル）**
  - `id`: `integer` (PK, autoIncrement)
  - `keyword`: `text` (NOT NULL, 正規化済み部分一致キーワード。例: `モスバーガー`, `Amazon`, `プレミアムドッグフード`)
  - `category`: `text` (NOT NULL, 割り当てる支出カテゴリ名)
  - `createdAt`: `text` (NOT NULL, ISO 8601)
  - `updatedAt`: `text` (NOT NULL, ISO 8601)
  - **ユニーク制約:** `keyword`（正規化・小文字化後の値、または `keyword` カラム自体）にユニーク制約を設け、同一キーワードの重複登録を防止する。

### 2.2 マッチングアルゴリズム（最長部分一致・大文字小文字無視）

CSV 取込プレビュー生成時、各行の正規化済みメモ（`note`）に対して `category_rules` の全件（数十〜数百件規模で極めて高速）を照合する：

1. 比較時は `note` と `rule.keyword` の双方に `NFKC` 正規化・トリム・小文字化（`.toLowerCase()`）を適用し、半角/全角や大文字/小文字の揺れ（例: `AMAZON` と `Amazon`）を吸収する。
2. `normalizedNote.includes(normalizedKeyword)` を満たすルールをすべて抽出する。
3. 複数ヒットした場合は **`normalizedKeyword.length` が最も長いルール（最長一致）** を採用する（例: `"Amazon Prime"` と `"Amazon"` が両方登録されていれば、より具体的な `"Amazon Prime"` を優先）。
4. いずれのルールにも一致しない場合は、デフォルトカテゴリ（`'その他'`）を割り当てる。従来のハードコーディング辞書および過去明細全件走査は廃止し、すべて本マスタに一本化する。

### 2.3 カテゴリ変更・削除時の連動整合性

- **カテゴリリネーム時（Spec 024 拡張）:** カテゴリ管理モーダルで支出カテゴリ名をリネームした際、同一トランザクション内で `category_rules.category` の該当名称も新名称へ一括更新する。
- **カテゴリ削除時（Spec 024 拡張）:** 使用中カテゴリを削除して移行先カテゴリを指定した際、`category_rules.category` も移行先カテゴリ名へ一括更新する。

---

## 3. 影響範囲

- `src/db/schema.ts` & `drizzle/`: `categoryRules` テーブル追加およびマイグレーション生成。
- `src/lib/categoryRules.ts`: ルール CRUD、正規化、最長部分一致マッチング関数の実装。
- `src/lib/financeCategories.ts`: カテゴリリネーム・削除トランザクションへの `category_rules` 連動追加。
- `src/lib/cardCsvParser.ts` & `src/lib/finance.ts`: CSV プレビュー時のカテゴリ判定を `categoryRules` ベースに一本化。
- `src/components/finance/`: `CategoryRuleManageModal.tsx` 新規作成、`QuickTransactionForm.tsx`（「収支入力」への改称＆支出時限定「CSV取込」配置）、`src/app/finance/page.tsx`（ヘッダーの「マスタ管理」ドロップダウン統合）。
