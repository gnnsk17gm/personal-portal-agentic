import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type AppDb } from '@/db';
import { categoryRules, financeTransactions, recurringExpenses } from '@/db/schema';
import {
  calculateGroupBreakdown,
  createCategoryGroup,
  createFinanceCategory,
  deleteCategoryGroup,
  deleteFinanceCategory,
  ensureDefaultFinanceCategories,
  getFinanceCategoryCatalog,
  isCategoryRegisteredForType,
  listCategoryGroupsWithCategories,
  listCategoryNamesByType,
  reorderCategoriesInGroup,
  reorderCategoryGroups,
  updateCategoryGroup,
  updateFinanceCategory,
} from '@/lib/financeCategories';

describe('financeCategories domain logic', () => {
  let db: AppDb;

  beforeEach(() => {
    db = createTestDb();
  });

  describe('初期シード処理の冪等性', () => {
    it('初回呼び出しでデフォルトの支出4グループ9カテゴリ・収入2グループ4カテゴリが生成され、複数回呼んでも重複しない', () => {
      ensureDefaultFinanceCategories(db);
      ensureDefaultFinanceCategories(db);
      ensureDefaultFinanceCategories(db);

      const expenseGroups = listCategoryGroupsWithCategories('expense', db);
      const incomeGroups = listCategoryGroupsWithCategories('income', db);

      expect(expenseGroups.map((g) => g.name)).toEqual([
        '生活基本費',
        '固定・インフラ',
        'ゆとり・自己投資',
        'その他',
      ]);
      expect(expenseGroups.flatMap((g) => g.categories.map((c) => c.name))).toEqual([
        '食費',
        '日用品',
        '医療・健康',
        '住居・光熱通信',
        '交通費',
        '趣味・娯楽',
        '衣服・美容',
        '交際費',
        'その他',
      ]);

      expect(incomeGroups.map((g) => g.name)).toEqual(['定期収入', '臨時・その他収入']);
      expect(incomeGroups.flatMap((g) => g.categories.map((c) => c.name))).toEqual([
        '給与',
        '賞与・副収入',
        '臨時収入',
        'その他',
      ]);

      expect(isCategoryRegisteredForType('expense', '食費', db)).toBe(true);
      expect(isCategoryRegisteredForType('income', '給与', db)).toBe(true);
      expect(isCategoryRegisteredForType('expense', '給与', db)).toBe(false);
    });
  });

  describe('カテゴリグループおよびカテゴリのCRUDと並び替え永続化', () => {
    it('グループの作成・リネーム・並び替えが永続化される', () => {
      ensureDefaultFinanceCategories(db);
      const created = createCategoryGroup({ type: 'expense', name: '特別費' }, db);
      expect(created.name).toBe('特別費');
      expect(created.sortOrder).toBe(4);

      const renamed = updateCategoryGroup(created.id, { name: '旅行・特別費' }, db);
      expect(renamed?.name).toBe('旅行・特別費');

      const groupsBefore = listCategoryGroupsWithCategories('expense', db);
      const reorderedIds = [
        created.id,
        ...groupsBefore.filter((g) => g.id !== created.id).map((g) => g.id),
      ];
      reorderCategoryGroups('expense', reorderedIds, db);

      const groupsAfter = listCategoryGroupsWithCategories('expense', db);
      expect(groupsAfter[0].id).toBe(created.id);
      expect(groupsAfter[0].name).toBe('旅行・特別費');
      expect(groupsAfter.map((g) => g.sortOrder)).toEqual([0, 1, 2, 3, 4]);
    });

    it('同一種別内でのグループ名・カテゴリ名の重複を拒否する（異種別なら許可）', () => {
      ensureDefaultFinanceCategories(db);

      expect(() => createCategoryGroup({ type: 'expense', name: '生活基本費' }, db)).toThrow(
        /すでに存在/,
      );
      // 収入側なら同名グループでも作成可能
      const incomeSameName = createCategoryGroup({ type: 'income', name: '生活基本費' }, db);
      expect(incomeSameName.type).toBe('income');

      const expenseGroup = listCategoryGroupsWithCategories('expense', db)[0];
      expect(() =>
        createFinanceCategory(
          { groupId: expenseGroup.id, name: '食費', colorKey: 'orange' },
          db,
        ),
      ).toThrow(/すでに存在/);
    });

    it('カテゴリの追加・色変更・グループ内並び替えが永続化される', () => {
      ensureDefaultFinanceCategories(db);
      const group = listCategoryGroupsWithCategories('expense', db)[0]; // 生活基本費
      const created = createFinanceCategory(
        { groupId: group.id, name: 'カフェ', colorKey: 'cyan' },
        db,
      );
      expect(created.colorKey).toBe('cyan');

      const updated = updateFinanceCategory(created.id, { colorKey: 'emerald' }, db);
      expect(updated?.colorKey).toBe('emerald');

      const refreshedGroup = listCategoryGroupsWithCategories('expense', db)[0];
      const reversedIds = [...refreshedGroup.categories].reverse().map((c) => c.id);
      reorderCategoriesInGroup(group.id, reversedIds, db);

      const afterGroup = listCategoryGroupsWithCategories('expense', db)[0];
      expect(afterGroup.categories.map((c) => c.id)).toEqual(reversedIds);
      expect(afterGroup.categories[0].name).toBe('カフェ');
      expect(afterGroup.categories[0].colorKey).toBe('emerald');
    });

    it('24色プリセットキーおよびカスタムHEX（小文字・#なし含む）を大文字#RRGGBBへ正規化して永続化でき、不正値は拒否される', () => {
      ensureDefaultFinanceCategories(db);
      const group = listCategoryGroupsWithCategories('expense', db)[0];

      // 新24色プリセットでの作成
      const presetCat = createFinanceCategory(
        { groupId: group.id, name: '外食', colorKey: 'vivid-red' },
        db,
      );
      expect(presetCat.colorKey).toBe('vivid-red');

      // カスタムHEX（小文字・#なし）での作成 → #RRGGBB 大文字に正規化
      const customCat = createFinanceCategory(
        { groupId: group.id, name: 'サブスク', colorKey: '3b82f6' },
        db,
      );
      expect(customCat.colorKey).toBe('#3B82F6');

      // カスタムHEX（小文字・#あり）への更新 → #RRGGBB 大文字に正規化
      const updated = updateFinanceCategory(customCat.id, { colorKey: '#a855f7' }, db);
      expect(updated?.colorKey).toBe('#A855F7');

      // 不正なカラー値は作成・更新ともに拒否
      expect(() =>
        createFinanceCategory({ groupId: group.id, name: '不正色', colorKey: '#12345' }, db),
      ).toThrow(/無効なカラー/);
      expect(() =>
        updateFinanceCategory(customCat.id, { colorKey: 'not-a-color' }, db),
      ).toThrow(/無効なカラー/);
    });

    it('カテゴリの所属グループ移動ができる（異種別グループへの移動は拒否）', () => {
      ensureDefaultFinanceCategories(db);
      const expenseGroups = listCategoryGroupsWithCategories('expense', db);
      const incomeGroups = listCategoryGroupsWithCategories('income', db);
      const lifeGroup = expenseGroups[0]; // 生活基本費
      const infraGroup = expenseGroups[1]; // 固定・インフラ
      const foodCat = lifeGroup.categories.find((c) => c.name === '食費')!;

      // 異種別グループへの移動はエラー
      expect(() =>
        updateFinanceCategory(foodCat.id, { groupId: incomeGroups[0].id }, db),
      ).toThrow(/同じ収支種別/);

      // 同一種別の別グループへ移動
      const moved = updateFinanceCategory(foodCat.id, { groupId: infraGroup.id }, db);
      expect(moved?.groupId).toBe(infraGroup.id);

      const updatedGroups = listCategoryGroupsWithCategories('expense', db);
      expect(updatedGroups[0].categories.some((c) => c.name === '食費')).toBe(false);
      expect(updatedGroups[1].categories.some((c) => c.name === '食費')).toBe(true);
    });
  });

  describe('カテゴリリネーム時の自動追従（トランザクション整合性）', () => {
    it('支出カテゴリをリネームすると finance_transactions と recurring_expenses が一括更新され、収入の同名カテゴリには影響しない', () => {
      ensureDefaultFinanceCategories(db);
      const now = new Date().toISOString();

      db.insert(financeTransactions)
        .values([
          {
            type: 'expense',
            amount: 1500,
            category: 'その他',
            date: '2026-11-10',
            note: '雑費',
            createdAt: now,
          },
          {
            type: 'income',
            amount: 5000,
            category: 'その他',
            date: '2026-11-11',
            note: 'キャッシュバック',
            createdAt: now,
          },
        ])
        .run();

      db.insert(recurringExpenses)
        .values({
          title: 'サブスク',
          amount: 980,
          category: 'その他',
          dayOfMonth: 1,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const expenseOther = listCategoryGroupsWithCategories('expense', db)
        .flatMap((g) => g.categories)
        .find((c) => c.name === 'その他')!;

      updateFinanceCategory(expenseOther.id, { name: '雑費・その他' }, db);

      const txs = db.select().from(financeTransactions).all();
      const expenseTx = txs.find((t) => t.type === 'expense')!;
      const incomeTx = txs.find((t) => t.type === 'income')!;
      expect(expenseTx.category).toBe('雑費・その他');
      // 収入の「その他」は変更されないこと
      expect(incomeTx.category).toBe('その他');

      const recs = db.select().from(recurringExpenses).all();
      expect(recs[0].category).toBe('雑費・その他');
      expect(listCategoryNamesByType('expense', db)).toContain('雑費・その他');
      expect(listCategoryNamesByType('expense', db)).not.toContain('その他');
    });
  });

  describe('削除時のデータ移行と空でないグループの削除防止ガード', () => {
    it('使用中カテゴリの削除は移行先指定が必須であり、指定すれば明細・固定費が一括付け替えされてから削除される', () => {
      ensureDefaultFinanceCategories(db);
      const now = new Date().toISOString();

      db.insert(financeTransactions)
        .values({
          type: 'expense',
          amount: 2400,
          category: '交際費',
          date: '2026-11-12',
          note: '飲み会',
          createdAt: now,
        })
        .run();

      db.insert(recurringExpenses)
        .values({
          title: 'オンラインサロン',
          amount: 1000,
          category: '交際費',
          dayOfMonth: 15,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const expenseCats = listCategoryGroupsWithCategories('expense', db).flatMap(
        (g) => g.categories,
      );
      const socialCat = expenseCats.find((c) => c.name === '交際費')!;
      const foodCat = expenseCats.find((c) => c.name === '食費')!;
      const incomeCat = listCategoryGroupsWithCategories('income', db)[0].categories[0];

      expect(socialCat.transactionCount).toBe(1);
      expect(socialCat.recurringCount).toBe(1);
      expect(socialCat.usageCount).toBe(2);

      // 移行先なしはエラー
      expect(() => deleteFinanceCategory(socialCat.id, {}, db)).toThrow(/移行先カテゴリ/);
      // 自分自身への移行はエラー
      expect(() =>
        deleteFinanceCategory(socialCat.id, { migrateToCategoryId: socialCat.id }, db),
      ).toThrow(/移行先カテゴリ/);
      // 異種別カテゴリへの移行はエラー
      expect(() =>
        deleteFinanceCategory(socialCat.id, { migrateToCategoryId: incomeCat.id }, db),
      ).toThrow(/同じ収支種別/);

      // 正常に移行して削除
      const deleted = deleteFinanceCategory(
        socialCat.id,
        { migrateToCategoryId: foodCat.id },
        db,
      );
      expect(deleted).toBe(true);

      const txs = db.select().from(financeTransactions).all();
      expect(txs[0].category).toBe('食費');

      const recs = db.select().from(recurringExpenses).all();
      expect(recs[0].category).toBe('食費');

      expect(isCategoryRegisteredForType('expense', '交際費', db)).toBe(false);
    });

    it('未使用カテゴリは移行先なしで即時削除でき、空でないグループは削除拒否・空グループは削除できる', () => {
      ensureDefaultFinanceCategories(db);
      const newGroup = createCategoryGroup({ type: 'expense', name: '一時グループ' }, db);
      const newCat = createFinanceCategory(
        { groupId: newGroup.id, name: '一時カテゴリ', colorKey: 'slate' },
        db,
      );

      // 配下にカテゴリがあるグループは削除不可
      expect(() => deleteCategoryGroup(newGroup.id, db)).toThrow(/カテゴリが残っている/);

      // 未使用カテゴリは移行先なしで削除可能
      expect(deleteFinanceCategory(newCat.id, undefined, db)).toBe(true);

      // 空になったグループは削除可能
      expect(deleteCategoryGroup(newGroup.id, db)).toBe(true);
    });

    it('支出カテゴリをリネーム・削除移行したとき category_rules の該当カテゴリも同一トランザクションで追従更新される', () => {
      ensureDefaultFinanceCategories(db);
      const now = new Date().toISOString();

      db.insert(categoryRules)
        .values([
          {
            keyword: 'モスバーガー',
            category: '食費',
            createdAt: now,
            updatedAt: now,
          },
          {
            keyword: '居酒屋',
            category: '交際費',
            createdAt: now,
            updatedAt: now,
          },
        ])
        .run();

      const expenseCats = listCategoryGroupsWithCategories('expense', db).flatMap(
        (g) => g.categories,
      );
      const foodCat = expenseCats.find((c) => c.name === '食費')!;
      const socialCat = expenseCats.find((c) => c.name === '交際費')!;

      // リネームで category_rules が追従更新されること
      updateFinanceCategory(foodCat.id, { name: '食料・外食' }, db);
      const afterRename = db.select().from(categoryRules).all();
      expect(afterRename.find((r) => r.keyword === 'モスバーガー')?.category).toBe('食料・外食');
      expect(afterRename.find((r) => r.keyword === '居酒屋')?.category).toBe('交際費');

      // 振り分けルールのみで使用中のカテゴリも削除時に移行先指定が必要であり、移行先へ一括更新されること
      expect(() => deleteFinanceCategory(socialCat.id, undefined, db)).toThrow(/移行先カテゴリ/);

      const deleted = deleteFinanceCategory(
        socialCat.id,
        { migrateToCategoryId: foodCat.id },
        db,
      );
      expect(deleted).toBe(true);

      const afterDelete = db.select().from(categoryRules).all();
      expect(afterDelete.find((r) => r.keyword === '居酒屋')?.category).toBe('食料・外食');
    });
  });

  describe('グループ別支出集計の計算精度', () => {
    it('所属グループごとに支出合計と切り捨て構成比を算出し、未登録カテゴリも安全に集計する', () => {
      ensureDefaultFinanceCategories(db);
      const catalog = getFinanceCategoryCatalog(db);
      const now = new Date().toISOString();

      const txs = [
        {
          id: 1,
          type: 'expense' as const,
          amount: 1000,
          category: '食費', // 生活基本費
          date: '2026-11-01',
          note: '',
          recurringId: null,
          billingMonth: null,
          createdAt: now,
        },
        {
          id: 2,
          type: 'expense' as const,
          amount: 1000,
          category: '日用品', // 生活基本費 -> 計 2000 (66.66% -> floor 66)
          date: '2026-11-02',
          note: '',
          recurringId: null,
          billingMonth: null,
          createdAt: now,
        },
        {
          id: 3,
          type: 'expense' as const,
          amount: 500,
          category: '交通費', // 固定・インフラ -> 500 (16.66% -> floor 16)
          date: '2026-11-03',
          note: '',
          recurringId: null,
          billingMonth: null,
          createdAt: now,
        },
        {
          id: 4,
          type: 'expense' as const,
          amount: 500,
          category: 'レガシー不明カテゴリ', // 未分類 -> 500 (16.66% -> floor 16)
          date: '2026-11-04',
          note: '',
          recurringId: null,
          billingMonth: null,
          createdAt: now,
        },
        {
          id: 5,
          type: 'income' as const,
          amount: 300000,
          category: '給与',
          date: '2026-11-05',
          note: '',
          recurringId: null,
          billingMonth: null,
          createdAt: now,
        },
      ];

      const breakdown = calculateGroupBreakdown(txs, catalog.expenseGroups);
      expect(breakdown).toHaveLength(3);
      expect(breakdown[0]).toMatchObject({
        groupName: '生活基本費',
        colorKey: 'orange',
        amount: 2000,
        percentage: 66,
        count: 2,
      });
      expect(breakdown[1]).toMatchObject({
        groupName: '固定・インフラ',
        amount: 500,
        percentage: 16,
        count: 1,
      });
      expect(breakdown[2]).toMatchObject({
        groupId: null,
        groupName: '未分類',
        colorKey: 'slate',
        amount: 500,
        percentage: 16,
        count: 1,
      });
    });
  });
});
