export const COMPACT_BREAKDOWN_LIMIT = 5;

export interface LimitedBreakdownEntries<T> {
  visibleEntries: T[];
  hiddenCount: number;
}

/**
 * 金額降順に並んだ内訳リストを上位 N 件にスライスし、省略件数を算出する。
 */
export function limitBreakdownEntries<T>(
  entries: readonly T[],
  limit: number = COMPACT_BREAKDOWN_LIMIT,
): LimitedBreakdownEntries<T> {
  const safeLimit = Math.max(0, Math.floor(limit));
  const visibleEntries = entries.slice(0, safeLimit);
  const hiddenCount = Math.max(0, entries.length - visibleEntries.length);

  return {
    visibleEntries,
    hiddenCount,
  };
}

/**
 * 対象月クエリ付きの家計簿グラフ分析ページ URL を生成する。
 */
export function buildFinanceAnalyticsHref(month: string): string {
  const params = new URLSearchParams({ month });
  return `/finance/analytics?${params.toString()}`;
}
