import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type AppDb } from '@/db';
import {
  createCategoryRule,
  deleteCategoryRule,
  listCategoryRules,
  matchCategoryRule,
  normalizeRuleKeyword,
  updateCategoryRule,
} from '@/lib/categoryRules';

describe('categoryRules domain logic', () => {
  let db: AppDb;

  beforeEach(() => {
    db = createTestDb();
  });

  describe('初期状態・CRUD・バリデーション', () => {
    it('初回起動時は自動シードを行わず 0 件で開始する', () => {
      expect(listCategoryRules(db)).toEqual([]);
    });

    it('ルールの作成・一覧取得・更新・削除ができる', () => {
      const rule1 = createCategoryRule(
        { keyword: 'モスバーガー', category: '食費' },
        db,
      );
      const rule2 = createCategoryRule(
        { keyword: 'Amazon', category: '日用品' },
        db,
      );

      expect(rule1.keyword).toBe('モスバーガー');
      expect(rule1.category).toBe('食費');

      const all = listCategoryRules(db);
      expect(all.map((r) => r.id)).toEqual([rule2.id, rule1.id]);

      const updated = updateCategoryRule(
        rule1.id,
        { keyword: 'モスバーガー 宅配', category: '食費' },
        db,
      );
      expect(updated?.keyword).toBe('モスバーガー 宅配');
      expect(updated?.category).toBe('食費');

      expect(deleteCategoryRule(rule2.id, db)).toBe(true);
      expect(deleteCategoryRule(99999, db)).toBe(false);
      expect(listCategoryRules(db)).toHaveLength(1);
    });

    it('NFKC 正規化（全角英数字・全角スペースの半角化）と前後トリムが適用される', () => {
      expect(normalizeRuleKeyword('　Ａｍａｚｏｎ　Ｐｒｉｍｅ　')).toBe(
        'Amazon Prime',
      );

      const created = createCategoryRule(
        { keyword: '　Ａｍａｚｏｎ　', category: '日用品' },
        db,
      );
      expect(created.keyword).toBe('Amazon');
    });

    it('空文字や未登録カテゴリの場合はエラーになる', () => {
      expect(() =>
        createCategoryRule({ keyword: '   　 ', category: '食費' }, db),
      ).toThrow('キーワードを入力してください');

      expect(() =>
        createCategoryRule({ keyword: 'テスト', category: '存在しないカテゴリ' }, db),
      ).toThrow('有効な支出カテゴリを選択してください');
    });

    it('大文字・小文字および全角/半角を区別しない同一キーワードの重複登録・重複更新を禁止する', () => {
      const r1 = createCategoryRule({ keyword: 'Amazon', category: '日用品' }, db);
      const r2 = createCategoryRule({ keyword: 'モスバーガー', category: '食費' }, db);

      expect(() =>
        createCategoryRule({ keyword: 'amazon', category: '趣味・娯楽' }, db),
      ).toThrow('同じキーワードのルールがすでに登録されています');

      expect(() =>
        createCategoryRule({ keyword: 'ＡＭＡＺＯＮ', category: '趣味・娯楽' }, db),
      ).toThrow('同じキーワードのルールがすでに登録されています');

      // 他レコードと重複するキーワードへの更新も禁止
      expect(() =>
        updateCategoryRule(r2.id, { keyword: 'AMAZON', category: '食費' }, db),
      ).toThrow('同じキーワードのルールがすでに登録されています');

      // 自分自身のケース変更・カテゴリ変更は許可
      const selfUpdated = updateCategoryRule(
        r1.id,
        { keyword: 'AMAZON', category: '趣味・娯楽' },
        db,
      );
      expect(selfUpdated?.keyword).toBe('AMAZON');
      expect(selfUpdated?.category).toBe('趣味・娯楽');
    });
  });

  describe('matchCategoryRule（部分一致・最長一致・フォールバック）', () => {
    it('店舗名付きの利用店名に対して部分一致でカテゴリを返す', () => {
      const rules = [
        { keyword: 'モスバーガー', category: '食費' },
        { keyword: 'セブン-イレブン', category: '食費' },
      ];

      expect(matchCategoryRule('モスバーガー 練馬店', rules)).toBe('食費');
      expect(matchCategoryRule('セブン-イレブン 渋谷駅前店', rules)).toBe('食費');
    });

    it('全角/半角・大文字/小文字の揺れを吸収してマッチする', () => {
      const rules = [{ keyword: 'Amazon', category: '日用品' }];

      expect(matchCategoryRule('AMAZON.CO.JP', rules)).toBe('日用品');
      expect(matchCategoryRule('ａｍａｚｏｎ マーケットプレイス', rules)).toBe('日用品');
    });

    it('複数ルールが同時に一致する場合はキーワード文字数が最長のルールを優先する', () => {
      const rules = [
        { keyword: 'Amazon', category: '日用品' },
        { keyword: 'Amazon Prime', category: '趣味・娯楽' },
        { keyword: 'Prime', category: '固定費' },
      ];

      expect(matchCategoryRule('AMAZON PRIME 会費', rules)).toBe('趣味・娯楽');
      expect(matchCategoryRule('AMAZON.CO.JP', rules)).toBe('日用品');
    });

    it('一致するルールがない場合は「その他」にフォールバックする', () => {
      const rules = [{ keyword: 'モスバーガー', category: '食費' }];

      expect(matchCategoryRule('未知の商店', rules)).toBe('その他');
      expect(matchCategoryRule('', rules)).toBe('その他');
      expect(matchCategoryRule('モスバーガー 練馬店', [])).toBe('その他');
    });

    it('validCategories が指定された場合、無効なカテゴリのルールは無視する', () => {
      const rules = [
        { keyword: 'Amazon Prime', category: '削除済みカテゴリ' },
        { keyword: 'Amazon', category: '日用品' },
      ];
      const valid = new Set(['食費', '日用品', 'その他']);

      expect(matchCategoryRule('Amazon Prime', rules, valid)).toBe('日用品');
    });
  });
});
