# ADR 0023: 家計簿グラフ分析ビューの新設・内訳コンパクト化・横スライド画面遷移設計

- **ステータス:** Accepted
- **日付:** 2026-12-06
- **関連 Spec:** `specs/active/029-finance-analytics-and-compact-breakdown.md`
- **関連 ADR:** `docs/adr/0018-finance-module-and-recurring-snapshot.md`, `docs/adr/0019-finance-category-groups-and-dynamic-categories.md`

---

## 1. コンテキストと課題

家計簿画面（`/finance`）においてカテゴリ管理機能（Spec 024）によりカテゴリ数が増えた結果、「カテゴリ別支出内訳」パネルの右側に全カテゴリが縦に並び、パネル全体の高さが肥大化して画面全体の視認性・一覧性が損なわれていた。

また、今後の拡張として「月毎の支出・収入推移グラフ」や「支払い方法別の集計グラフ」など、複数の分析チャートを追加していきたいというニーズがある。その際、単なる瞬時ページ遷移ではなく、左に「家計簿画面」、右に「グラフ分析画面」が横並びになっており、左右の横スライドアニメーションで直感的に切り替わる操作体験を実現したい。

## 2. 決定事項

### 2.1 `/finance` 内訳パネルのコンパクト化（Top 5 表示）

- `/finance` の `CategoryBreakdown` コンポーネントにおいて、**ドーナツグラフ自体は全カテゴリ（または全グループ）のデータで正確に描画**しつつ、右側の凡例リストの表示件数を **最大 5 件** に制限する。
- 6 件以上ある場合は、5 件目の下に `他 ●件` の省略インジケータを表示する。
- パネルをクリック（個別カテゴリ行のフィルタ操作を除くパネル領域、およびヘッダーの「詳細・全件表示 >」導線）すると、現在表示中の年月を維持したまま右側の「グラフ分析ビュー」へ横スライド遷移する。

### 2.2 2ペイン横並びコンテナによる完全横スライド遷移方式

- 「家計簿ビュー（左ペイン）」と「グラフ分析ビュー（右ペイン）」を横並び（幅 `200%`・各ペイン幅 `50%` の `overflow-x-hidden` ビューポート）で配置するクライアントコンテナ（`FinanceHorizontalViewport.tsx`）を導入する。
- ビュー切り替え時は CSS `transform: translateX(0%)`（家計簿）⇔ `translateX(-50%)`（グラフ分析）を `transition-transform duration-300 ease-out` でアニメーションさせ、左の画面が押し出されながら右の画面が滑り込む完全な横スライドを実現する。
- **URL 同期と直リンク・ブラウザバック対応:**
  - ビュー切り替え時に `window.history.pushState` で URL を `/finance?month=YYYY-MM` ⇔ `/finance/analytics?month=YYYY-MM` へ同期し、`popstate` イベントでブラウザの戻る／進む操作でもスライドアニメーション付きで切り替わるようにする。
  - `/finance/analytics/page.tsx` ルートも用意し、`/finance/analytics` への直接アクセスやリロード時は初期表示を右ペイン（`analytics` ビュー）で即座に表示する。
  - 切り替え完了後は画面最上部へスムーズスクロールし、非アクティブ側ペインの高さによる不要な縦スクロール余白が発生しないよう高さ制御を行う。

### 2.3 将来拡張を見据えたコンポーネント分割

- グラフ分析ビューのコンテンツは `src/components/finance/analytics/` 配下の独立コンポーネント（例: `FullCategoryBreakdownCard.tsx`）として実装し、今後「月毎の支出・収入推移グラフ（`MonthlyTrendChartCard.tsx`）」等を縦積み・グリッドで容易に追加できる構造とする。

## 3. 影響範囲

- `src/lib/financeBreakdownView.ts`: 内訳上位 N 件抽出・省略件数算出ヘルパー。
- `src/components/finance/CategoryBreakdown.tsx`: 右側リストの最大表示件数制限（5 件）と、グラフ分析ビューへの切り替えトリガー追加。
- `src/components/finance/FinanceHorizontalViewport.tsx`: 2ペイン横並びスライドコンテナの新規作成。
- `src/components/finance/analytics/FullCategoryBreakdownCard.tsx`: 全カテゴリ・全グループを省略なしで表示する分析用内訳コンポーネントの新規作成。
- `src/app/finance/page.tsx` & `src/app/finance/analytics/page.tsx`: 初期ビュー（`'tracker' | 'analytics'`）指定で共通レイアウト・データを描画。
