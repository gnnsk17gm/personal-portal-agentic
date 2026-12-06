import { describe, expect, it } from 'vitest';
import {
  buildFinanceViewHref,
  resolveFinanceViewFromPath,
} from '@/lib/financeViewRoute';

describe('resolveFinanceViewFromPath', () => {
  it('/finance/analytics を analytics ビューとして判定する', () => {
    expect(resolveFinanceViewFromPath('/finance/analytics')).toBe('analytics');
    expect(resolveFinanceViewFromPath('/finance/analytics/')).toBe('analytics');
  });

  it('/finance およびその他のパスを tracker ビューとして判定する', () => {
    expect(resolveFinanceViewFromPath('/finance')).toBe('tracker');
    expect(resolveFinanceViewFromPath('/finance/')).toBe('tracker');
    expect(resolveFinanceViewFromPath('/')).toBe('tracker');
  });
});

describe('buildFinanceViewHref', () => {
  it('tracker ビューの URL を生成する（カテゴリ指定なし）', () => {
    expect(buildFinanceViewHref('tracker', '2026-12')).toBe('/finance?month=2026-12');
    expect(buildFinanceViewHref('tracker', '2026-12', null)).toBe('/finance?month=2026-12');
    expect(buildFinanceViewHref('tracker', '2026-12', '  ')).toBe('/finance?month=2026-12');
  });

  it('tracker ビューでカテゴリ指定がある場合は category クエリを保持する', () => {
    expect(buildFinanceViewHref('tracker', '2026-12', '食費')).toBe(
      '/finance?month=2026-12&category=%E9%A3%9F%E8%B2%BB',
    );
  });

  it('analytics ビューの URL を生成し、category クエリは付与しない', () => {
    expect(buildFinanceViewHref('analytics', '2026-12')).toBe(
      '/finance/analytics?month=2026-12',
    );
    expect(buildFinanceViewHref('analytics', '2026-12', '食費')).toBe(
      '/finance/analytics?month=2026-12',
    );
  });
});
