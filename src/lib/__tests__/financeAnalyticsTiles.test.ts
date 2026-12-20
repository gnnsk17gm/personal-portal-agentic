import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FINANCE_ANALYTICS_TILES,
  FINANCE_ANALYTICS_TILES_COOKIE,
  FINANCE_ANALYTICS_TILE_REGISTRY,
  addFinanceAnalyticsTile,
  getAvailableFinanceAnalyticsTilesToAdd,
  parseFinanceAnalyticsTiles,
  removeFinanceAnalyticsTile,
  reorderFinanceAnalyticsTiles,
  serializeFinanceAnalyticsTiles,
  type FinanceAnalyticsTileId,
} from '@/lib/financeAnalyticsTiles';

describe('financeAnalyticsTiles', () => {
  it('デフォルト設定とレジストリ定義が仕様どおりである', () => {
    expect(FINANCE_ANALYTICS_TILES_COOKIE).toBe('finance_analytics_tiles');
    expect(DEFAULT_FINANCE_ANALYTICS_TILES).toEqual([
      'income-expense',
      'fixed-variable',
      'category-breakdown',
      'payment-breakdown',
    ]);
    expect(FINANCE_ANALYTICS_TILE_REGISTRY.map((t) => t.id)).toEqual([
      'income-expense',
      'fixed-variable',
      'category-breakdown',
      'payment-breakdown',
    ]);
  });

  describe('parseFinanceAnalyticsTiles', () => {
    it('未設定（undefined / null / 空文字）はデフォルト4種を返す', () => {
      expect(parseFinanceAnalyticsTiles(undefined)).toEqual([
        'income-expense',
        'fixed-variable',
        'category-breakdown',
        'payment-breakdown',
      ]);
      expect(parseFinanceAnalyticsTiles(null)).toEqual([
        'income-expense',
        'fixed-variable',
        'category-breakdown',
        'payment-breakdown',
      ]);
      expect(parseFinanceAnalyticsTiles('')).toEqual([
        'income-expense',
        'fixed-variable',
        'category-breakdown',
        'payment-breakdown',
      ]);
    });

    it('有効なJSON配列をそのまま順序どおりに返す', () => {
      expect(
        parseFinanceAnalyticsTiles('["category-breakdown","payment-breakdown","income-expense"]'),
      ).toEqual(['category-breakdown', 'payment-breakdown', 'income-expense']);
    });

    it('明示的に保存された空配列 [] は空のまま返す', () => {
      expect(parseFinanceAnalyticsTiles('[]')).toEqual([]);
    });

    it('不正なIDや非文字列・重複を安全にフィルタリングする', () => {
      expect(
        parseFinanceAnalyticsTiles(
          '["payment-breakdown","unknown",123,null,"income-expense","payment-breakdown"]',
        ),
      ).toEqual(['payment-breakdown', 'income-expense']);
    });

    it('壊れたJSONや配列以外のJSONはデフォルトにフォールバックする', () => {
      expect(parseFinanceAnalyticsTiles('{broken')).toEqual(DEFAULT_FINANCE_ANALYTICS_TILES);
      expect(parseFinanceAnalyticsTiles('{"id":true}')).toEqual(DEFAULT_FINANCE_ANALYTICS_TILES);
      expect(parseFinanceAnalyticsTiles('"income-expense"')).toEqual(
        DEFAULT_FINANCE_ANALYTICS_TILES,
      );
    });
  });

  describe('serializeFinanceAnalyticsTiles', () => {
    it('重複や不正値を除外したJSON配列文字列を返す', () => {
      expect(
        serializeFinanceAnalyticsTiles([
          'category-breakdown',
          'income-expense',
          'category-breakdown',
        ]),
      ).toBe('["category-breakdown","income-expense"]');
      expect(serializeFinanceAnalyticsTiles([])).toBe('[]');
    });
  });

  describe('reorderFinanceAnalyticsTiles', () => {
    it('後方および前方へ移動でき、元配列を変更しない', () => {
      const original: FinanceAnalyticsTileId[] = [
        'income-expense',
        'fixed-variable',
        'category-breakdown',
        'payment-breakdown',
      ];
      expect(reorderFinanceAnalyticsTiles(original, 0, 2)).toEqual([
        'fixed-variable',
        'category-breakdown',
        'income-expense',
        'payment-breakdown',
      ]);
      expect(reorderFinanceAnalyticsTiles(original, 3, 0)).toEqual([
        'payment-breakdown',
        'income-expense',
        'fixed-variable',
        'category-breakdown',
      ]);
      expect(original).toEqual([
        'income-expense',
        'fixed-variable',
        'category-breakdown',
        'payment-breakdown',
      ]);
    });

    it('範囲外インデックスや空配列を安全に処理する', () => {
      const original: FinanceAnalyticsTileId[] = ['income-expense', 'fixed-variable'];
      expect(reorderFinanceAnalyticsTiles(original, -1, 1)).toEqual(original);
      expect(reorderFinanceAnalyticsTiles(original, 2, 0)).toEqual(original);
      expect(reorderFinanceAnalyticsTiles(original, 0, 99)).toEqual([
        'fixed-variable',
        'income-expense',
      ]);
      expect(reorderFinanceAnalyticsTiles([], 0, 1)).toEqual([]);
    });
  });

  describe('removeFinanceAnalyticsTile / addFinanceAnalyticsTile / getAvailableFinanceAnalyticsTilesToAdd', () => {
    it('タイルの削除と再追加・追加候補の抽出ができる', () => {
      const removed = removeFinanceAnalyticsTile(
        DEFAULT_FINANCE_ANALYTICS_TILES,
        'fixed-variable',
      );
      expect(removed).toEqual(['income-expense', 'category-breakdown', 'payment-breakdown']);
      expect(getAvailableFinanceAnalyticsTilesToAdd(removed).map((t) => t.id)).toEqual([
        'fixed-variable',
      ]);

      const added = addFinanceAnalyticsTile(removed, 'fixed-variable');
      expect(added).toEqual([
        'income-expense',
        'category-breakdown',
        'payment-breakdown',
        'fixed-variable',
      ]);
      expect(addFinanceAnalyticsTile(added, 'fixed-variable')).toEqual(added);
      expect(getAvailableFinanceAnalyticsTilesToAdd(added)).toEqual([]);
    });
  });
});
