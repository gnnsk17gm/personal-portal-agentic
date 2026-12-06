import { describe, expect, it } from 'vitest';
import {
  COMPACT_BREAKDOWN_LIMIT,
  buildFinanceAnalyticsHref,
  limitBreakdownEntries,
} from '@/lib/financeBreakdownView';

describe('limitBreakdownEntries', () => {
  it('デフォルトの上限は 5 件である', () => {
    expect(COMPACT_BREAKDOWN_LIMIT).toBe(5);
  });

  it('0 件のときは空配列と hiddenCount: 0 を返す', () => {
    const result = limitBreakdownEntries([]);
    expect(result).toEqual({
      visibleEntries: [],
      hiddenCount: 0,
    });
  });

  it('5 件未満のときは全件と hiddenCount: 0 を返す', () => {
    const items = ['食費', '日用品', '交通費'];
    const result = limitBreakdownEntries(items);
    expect(result).toEqual({
      visibleEntries: ['食費', '日用品', '交通費'],
      hiddenCount: 0,
    });
  });

  it('5 件ちょうどのときは全 5 件と hiddenCount: 0 を返す', () => {
    const items = ['食費', '日用品', '交通費', '交際費', '医療費'];
    const result = limitBreakdownEntries(items);
    expect(result).toEqual({
      visibleEntries: ['食費', '日用品', '交通費', '交際費', '医療費'],
      hiddenCount: 0,
    });
  });

  it('6 件のときは上位 5 件と hiddenCount: 1 を返す', () => {
    const items = ['食費', '日用品', '交通費', '交際費', '医療費', '娯楽'];
    const result = limitBreakdownEntries(items);
    expect(result).toEqual({
      visibleEntries: ['食費', '日用品', '交通費', '交際費', '医療費'],
      hiddenCount: 1,
    });
  });

  it('8 件のときは上位 5 件と hiddenCount: 3 を返し、元配列を変更しない', () => {
    const items = ['1', '2', '3', '4', '5', '6', '7', '8'];
    const snapshot = [...items];
    const result = limitBreakdownEntries(items);
    expect(result).toEqual({
      visibleEntries: ['1', '2', '3', '4', '5'],
      hiddenCount: 3,
    });
    expect(items).toEqual(snapshot);
  });

  it('カスタム上限および 0 以下の上限を安全に処理する', () => {
    const items = ['A', 'B', 'C', 'D'];
    expect(limitBreakdownEntries(items, 2)).toEqual({
      visibleEntries: ['A', 'B'],
      hiddenCount: 2,
    });
    expect(limitBreakdownEntries(items, 0)).toEqual({
      visibleEntries: [],
      hiddenCount: 4,
    });
    expect(limitBreakdownEntries(items, -3)).toEqual({
      visibleEntries: [],
      hiddenCount: 4,
    });
  });
});

describe('buildFinanceAnalyticsHref', () => {
  it('対象月クエリ付きの /finance/analytics パスを生成する', () => {
    expect(buildFinanceAnalyticsHref('2026-12')).toBe('/finance/analytics?month=2026-12');
  });
});
