export type FinanceView = 'tracker' | 'analytics';

/**
 * URL パスから家計簿2ペインビューのアクティブ側を判定する。
 */
export function resolveFinanceViewFromPath(pathname: string): FinanceView {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === '/finance/analytics' ? 'analytics' : 'tracker';
}

/**
 * ビュー・対象月・（任意で）絞り込みカテゴリから同期先 URL を生成する。
 */
export function buildFinanceViewHref(
  view: FinanceView,
  month: string,
  selectedCategory?: string | null,
): string {
  const params = new URLSearchParams({ month });
  if (view === 'tracker' && selectedCategory && selectedCategory.trim() !== '') {
    params.set('category', selectedCategory.trim());
  }
  const basePath = view === 'analytics' ? '/finance/analytics' : '/finance';
  return `${basePath}?${params.toString()}`;
}
