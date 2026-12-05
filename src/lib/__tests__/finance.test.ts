import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type AppDb } from '@/db';
import {
  bulkCreateTransactions,
  calculateCategoryBreakdown,
  calculateEffectiveMonthlyTotal,
  calculateMonthlySummary,
  classifyAmexImportRows,
  createRecurringExpense,
  createTransaction,
  deleteRecurringExpense,
  deleteTransaction,
  ensureRecurringTransactionsForMonth,
  getMonthlyBudget,
  hasRecurringGenerationRecord,
  listRecurringExpenses,
  listTransactionsByMonth,
  shiftMonth,
  toMonthlyEquivalent,
  toggleRecurringExpenseActive,
  updateRecurringExpense,
  updateTransaction,
  upsertMonthlyBudget,
} from '@/lib/finance';
import { createCategoryRule } from '@/lib/categoryRules';
import { createPaymentCard } from '@/lib/paymentCards';

describe('finance domain logic', () => {
  let db: AppDb;

  beforeEach(() => {
    db = createTestDb();
  });

  describe('収支明細 CRUD と月次集計', () => {
    it('支出・収入の登録、更新、削除が永続化され、日付降順・ID降順で取得できる', () => {
      const tx1 = createTransaction(
        { type: 'expense', amount: 1200, category: '食費', date: '2026-11-10', note: 'ランチ' },
        db,
      );
      const tx2 = createTransaction(
        { type: 'expense', amount: 3500, category: '日用品', date: '2026-11-10', note: '洗剤など' },
        db,
      );
      const tx3 = createTransaction(
        { type: 'income', amount: 250000, category: '給与', date: '2026-11-25', note: '11月分' },
        db,
      );

      const list = listTransactionsByMonth('2026-11', db);
      expect(list.map((t) => t.id)).toEqual([tx3.id, tx2.id, tx1.id]);

      const updated = updateTransaction(
        tx1.id,
        { amount: 1500, category: '交際費', date: '2026-11-11', note: '会食ランチ' },
        db,
      );
      expect(updated).toMatchObject({
        id: tx1.id,
        amount: 1500,
        category: '交際費',
        date: '2026-11-11',
        note: '会食ランチ',
      });

      expect(deleteTransaction(tx2.id, db)).toBe(true);
      expect(listTransactionsByMonth('2026-11', db)).toHaveLength(2);
    });

    it('不正な入力（金額0以下・不正カテゴリ・不正日付・100文字超メモ）を拒否する', () => {
      expect(() =>
        createTransaction({ type: 'expense', amount: 0, category: '食費', date: '2026-11-10' }, db),
      ).toThrow();
      expect(() =>
        createTransaction(
          { type: 'expense', amount: 1000, category: '給与', date: '2026-11-10' },
          db,
        ),
      ).toThrow();
      expect(() =>
        createTransaction(
          { type: 'expense', amount: 1000, category: '食費', date: '2026-02-30' },
          db,
        ),
      ).toThrow();
      expect(() =>
        createTransaction(
          {
            type: 'expense',
            amount: 1000,
            category: '食費',
            date: '2026-11-10',
            note: 'あ'.repeat(101),
          },
          db,
        ),
      ).toThrow();
    });

    it('収支合計・収支バランス・前月比・予算消化率・カテゴリ構成比を切り捨て精度で計算する', () => {
      // 前月（2026-10）: 支出 30,000円
      createTransaction(
        { type: 'expense', amount: 30000, category: '食費', date: '2026-10-05' },
        db,
      );
      // 当月（2026-11）: 支出 35,000円（食費 20,000 + 交通費 15,000）、収入 100,000円
      createTransaction(
        { type: 'expense', amount: 20000, category: '食費', date: '2026-11-01' },
        db,
      );
      createTransaction(
        { type: 'expense', amount: 15000, category: '交通費', date: '2026-11-02' },
        db,
      );
      createTransaction(
        { type: 'income', amount: 100000, category: '給与', date: '2026-11-25' },
        db,
      );
      const budget = upsertMonthlyBudget('2026-11', 60000, db);

      const currentTxs = listTransactionsByMonth('2026-11', db);
      const prevTxs = listTransactionsByMonth('2026-10', db);

      const summary = calculateMonthlySummary({
        month: '2026-11',
        transactions: currentTxs,
        prevMonthTransactions: prevTxs,
        budget,
      });

      expect(summary.totalExpense).toBe(35000);
      expect(summary.totalIncome).toBe(100000);
      expect(summary.balance).toBe(65000);
      expect(summary.prevMonthExpense).toBe(30000);
      expect(summary.expenseDiffFromPrevMonth).toBe(5000);
      // 5000 / 30000 * 100 = 16.666... -> 切り捨て 16
      expect(summary.expenseDiffPercent).toBe(16);
      expect(summary.budgetRemaining).toBe(25000);
      // 35000 / 60000 * 100 = 58.333... -> 切り捨て 58
      expect(summary.budgetUsagePercent).toBe(58);
      expect(summary.isOverBudget).toBe(false);

      const breakdown = calculateCategoryBreakdown(currentTxs);
      expect(breakdown).toEqual([
        // 20000 / 35000 * 100 = 57.14... -> 57
        { category: '食費', amount: 20000, percentage: 57, count: 1 },
        // 15000 / 35000 * 100 = 42.85... -> 42
        { category: '交通費', amount: 15000, percentage: 42, count: 1 },
      ]);
    });

    it('予算超過時に isOverBudget が true になり残額がマイナスになる', () => {
      createTransaction(
        { type: 'expense', amount: 55000, category: '住居・光熱通信', date: '2026-11-05' },
        db,
      );
      const budget = upsertMonthlyBudget('2026-11', 50000, db);
      const summary = calculateMonthlySummary({
        month: '2026-11',
        transactions: listTransactionsByMonth('2026-11', db),
        prevMonthTransactions: [],
        budget,
      });

      expect(summary.isOverBudget).toBe(true);
      expect(summary.budgetRemaining).toBe(-5000);
      expect(summary.budgetUsagePercent).toBe(110);
    });
  });

  describe('月間予算の保存と直近過去月からの継承', () => {
    it('未設定の月は直近過去月の予算を継承し、明示設定すれば上書きされる', () => {
      expect(getMonthlyBudget('2026-11', db)).toEqual({
        month: '2026-11',
        amount: null,
        isInherited: false,
        inheritedFromMonth: null,
      });

      upsertMonthlyBudget('2026-09', 120000, db);
      upsertMonthlyBudget('2026-10', 150000, db);

      // 2026-11 は 2026-10 から継承される
      expect(getMonthlyBudget('2026-11', db)).toEqual({
        month: '2026-11',
        amount: 150000,
        isInherited: true,
        inheritedFromMonth: '2026-10',
      });

      // 2026-08 はそれより過去がないため null
      expect(getMonthlyBudget('2026-08', db).amount).toBeNull();

      // 2026-11 を明示的に保存すると継承ではなくなる
      upsertMonthlyBudget('2026-11', 180000, db);
      expect(getMonthlyBudget('2026-11', db)).toEqual({
        month: '2026-11',
        amount: 180000,
        isInherited: false,
        inheritedFromMonth: null,
      });
    });
  });

  describe('固定費スナップショット自動計上エンジン', () => {
    it('当月に対してのみ自動生成され、同一月で何度実行しても二重計上されない（冪等性）', () => {
      createRecurringExpense(
        { title: '家賃', amount: 80000, category: '住居・光熱通信', dayOfMonth: 1 },
        db,
      );
      createRecurringExpense(
        { title: '動画サブスク', amount: 1490, category: '趣味・娯楽', dayOfMonth: 15 },
        db,
      );

      // 過去月・未来月では自動生成されない
      expect(
        ensureRecurringTransactionsForMonth('2026-10', { currentMonth: '2026-11' }, db),
      ).toBe(0);
      expect(
        ensureRecurringTransactionsForMonth('2026-12', { currentMonth: '2026-11' }, db),
      ).toBe(0);
      expect(listTransactionsByMonth('2026-10', db)).toHaveLength(0);
      expect(listTransactionsByMonth('2026-12', db)).toHaveLength(0);

      // 当月初回実行で2件生成
      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(2);
      const txs = listTransactionsByMonth('2026-11', db);
      expect(txs).toHaveLength(2);
      expect(txs[0]).toMatchObject({
        amount: 1490,
        category: '趣味・娯楽',
        date: '2026-11-15',
        note: '動画サブスク',
        billingMonth: '2026-11',
      });
      expect(txs[1]).toMatchObject({
        amount: 80000,
        category: '住居・光熱通信',
        date: '2026-11-01',
        note: '家賃',
        billingMonth: '2026-11',
      });

      // 2回目以降は 0 件（二重登録されない）
      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(0);
      expect(listTransactionsByMonth('2026-11', db)).toHaveLength(2);
    });

    it('当月生成された固定費明細を手動削除しても、同月内に復活（再生成）しない', () => {
      const recurring = createRecurringExpense(
        { title: 'ジム', amount: 8800, category: '医療・健康', dayOfMonth: 5 },
        db,
      );

      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(1);
      const [generated] = listTransactionsByMonth('2026-11', db);
      expect(deleteTransaction(generated.id, db)).toBe(true);

      // 再実行しても復活しない
      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(0);
      expect(listTransactionsByMonth('2026-11', db)).toHaveLength(0);
      expect(hasRecurringGenerationRecord(recurring.id, '2026-11', db)).toBe(true);

      // 翌月になれば通常どおり生成される
      expect(
        ensureRecurringTransactionsForMonth('2026-12', { currentMonth: '2026-12' }, db),
      ).toBe(1);
      expect(listTransactionsByMonth('2026-12', db)).toHaveLength(1);
    });

    it('固定費マスタの編集・停止・削除後も既存スナップショットは不変で、翌月から新設定が適用される', () => {
      const rent = createRecurringExpense(
        { title: '家賃', amount: 80000, category: '住居・光熱通信', dayOfMonth: 1 },
        db,
      );
      const sub = createRecurringExpense(
        { title: '音楽サブスク', amount: 1080, category: '趣味・娯楽', dayOfMonth: 10 },
        db,
      );
      const cloud = createRecurringExpense(
        { title: 'クラウドストレージ', amount: 400, category: '住居・光熱通信', dayOfMonth: 20 },
        db,
      );

      // 2026-11 に自動計上
      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(3);

      // 1) 家賃を値上げ（80,000 -> 85,000）
      updateRecurringExpense(
        rent.id,
        { title: '家賃（改定後）', amount: 85000, category: '住居・光熱通信', dayOfMonth: 2 },
        db,
      );
      // 2) 音楽サブスクを停止
      toggleRecurringExpenseActive(sub.id, false, db);
      // 3) クラウドストレージを削除（ON DELETE SET NULL & ON DELETE CASCADE）
      expect(deleteRecurringExpense(cloud.id, db)).toBe(true);
      expect(hasRecurringGenerationRecord(cloud.id, '2026-11', db)).toBe(false);

      // 2026-11 の既存スナップショットは一切変わっていないこと
      const novTxs = listTransactionsByMonth('2026-11', db);
      expect(novTxs).toHaveLength(3);
      const novRent = novTxs.find((t) => t.note === '家賃');
      const novSub = novTxs.find((t) => t.note === '音楽サブスク');
      const novCloud = novTxs.find((t) => t.note === 'クラウドストレージ');

      expect(novRent).toMatchObject({ amount: 80000, date: '2026-11-01', recurringId: rent.id });
      expect(novSub).toMatchObject({ amount: 1080, date: '2026-11-10', recurringId: sub.id });
      // マスタ削除された明細は履歴として残り、recurringId のみ null になる
      expect(novCloud).toMatchObject({ amount: 400, date: '2026-11-20', recurringId: null });

      // 2026-12（翌月相当）では有効な家賃のみ新設定で自動計上される
      expect(
        ensureRecurringTransactionsForMonth('2026-12', { currentMonth: '2026-12' }, db),
      ).toBe(1);
      const decTxs = listTransactionsByMonth('2026-12', db);
      expect(decTxs).toHaveLength(1);
      expect(decTxs[0]).toMatchObject({
        amount: 85000,
        date: '2026-12-02',
        note: '家賃（改定後）',
        recurringId: rent.id,
        billingMonth: '2026-12',
      });

      // マスタ一覧には家賃（有効）と音楽サブスク（停止）のみ残る
      expect(listRecurringExpenses(db)).toHaveLength(2);
    });

    it('年払い固定費は monthOfYear と一致する月のみ自動計上され、不一致の月には計上されない', () => {
      const monthly = createRecurringExpense(
        {
          title: 'インターネット',
          amount: 5000,
          category: '住居・光熱通信',
          frequency: 'monthly',
          dayOfMonth: 10,
        },
        db,
      );
      const yearly = createRecurringExpense(
        {
          title: 'プライム年会費',
          amount: 12000,
          category: '趣味・娯楽',
          frequency: 'yearly',
          monthOfYear: 12,
          dayOfMonth: 15,
        },
        db,
      );

      expect(monthly.frequency).toBe('monthly');
      expect(monthly.monthOfYear).toBeNull();
      expect(yearly.frequency).toBe('yearly');
      expect(yearly.monthOfYear).toBe(12);

      // 11月（不一致月）: 月払いのみ計上される
      expect(
        ensureRecurringTransactionsForMonth('2026-11', { currentMonth: '2026-11' }, db),
      ).toBe(1);
      const novTxs = listTransactionsByMonth('2026-11', db);
      expect(novTxs).toHaveLength(1);
      expect(novTxs[0]).toMatchObject({
        note: 'インターネット',
        amount: 5000,
        date: '2026-11-10',
      });

      // 12月（一致月）: 月払い＋年払いの2件が計上される
      expect(
        ensureRecurringTransactionsForMonth('2026-12', { currentMonth: '2026-12' }, db),
      ).toBe(2);
      const decTxs = listTransactionsByMonth('2026-12', db);
      expect(decTxs).toHaveLength(2);
      const yearlyTx = decTxs.find((t) => t.note === 'プライム年会費');
      expect(yearlyTx).toMatchObject({
        amount: 12000,
        category: '趣味・娯楽',
        date: '2026-12-15',
        recurringId: yearly.id,
        billingMonth: '2026-12',
      });

      // 12月に再実行しても二重計上されない
      expect(
        ensureRecurringTransactionsForMonth('2026-12', { currentMonth: '2026-12' }, db),
      ).toBe(0);
    });

    it('年払い固定費のバリデーション（計上月必須・1〜12範囲）および頻度変更が正しく機能する', () => {
      // yearly で monthOfYear 未指定・範囲外はエラー
      expect(() =>
        createRecurringExpense(
          {
            title: '年会費',
            amount: 10000,
            category: 'その他',
            frequency: 'yearly',
            dayOfMonth: 1,
          },
          db,
        ),
      ).toThrow();
      expect(() =>
        createRecurringExpense(
          {
            title: '年会費',
            amount: 10000,
            category: 'その他',
            frequency: 'yearly',
            monthOfYear: 13,
            dayOfMonth: 1,
          },
          db,
        ),
      ).toThrow();

      // monthly に monthOfYear を渡しても null に正規化される
      const created = createRecurringExpense(
        {
          title: 'サブスク',
          amount: 1000,
          category: '趣味・娯楽',
          frequency: 'monthly',
          monthOfYear: 4,
          dayOfMonth: 5,
        },
        db,
      );
      expect(created.monthOfYear).toBeNull();

      // monthly -> yearly -> monthly への更新
      const toYearly = updateRecurringExpense(
        created.id,
        {
          title: 'サブスク年額',
          amount: 10000,
          category: '趣味・娯楽',
          frequency: 'yearly',
          monthOfYear: 4,
          dayOfMonth: 1,
        },
        db,
      );
      expect(toYearly).toMatchObject({
        frequency: 'yearly',
        monthOfYear: 4,
        dayOfMonth: 1,
      });

      const backToMonthly = updateRecurringExpense(
        created.id,
        {
          title: 'サブスク月額',
          amount: 1000,
          category: '趣味・娯楽',
          frequency: 'monthly',
          monthOfYear: null,
          dayOfMonth: 5,
        },
        db,
      );
      expect(backToMonthly).toMatchObject({
        frequency: 'monthly',
        monthOfYear: null,
        dayOfMonth: 5,
      });
    });

    it('月払いと年払い（÷12 切り捨て）を合算した実質月額合計を正確に算出する', () => {
      expect(toMonthlyEquivalent(12000)).toBe(1000);
      // 10000 / 12 = 833.333... -> 切り捨て 833
      expect(toMonthlyEquivalent(10000)).toBe(833);
      // 11999 / 12 = 999.916... -> 四捨五入ではなく切り捨て 999
      expect(toMonthlyEquivalent(11999)).toBe(999);

      const total = calculateEffectiveMonthlyTotal([
        { amount: 80000, frequency: 'monthly', isActive: true },
        { amount: 12000, frequency: 'yearly', isActive: true }, // 1000
        { amount: 10000, frequency: 'yearly', isActive: true }, // 833
        { amount: 5000, frequency: 'monthly', isActive: false }, // 停止中は除外
        { amount: 24000, frequency: 'yearly', isActive: false }, // 停止中は除外
      ]);
      expect(total).toBe(81833);
    });
  });

  describe('月移動ユーティリティ', () => {
    it('年またぎの前月・次月を正しく計算できる', () => {
      expect(shiftMonth('2026-01', -1)).toBe('2025-12');
      expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    });
  });

  describe('カード CSV インポート（重複判定・振り分けルール・一括登録）', () => {
    it('同一日・同額・同店名の重複をカウントベースで判定し、2回目以降は新規扱いする', () => {
      // DB に 1 件だけ登録済み
      createTransaction(
        {
          type: 'expense',
          amount: 540,
          category: '食費',
          date: '2026-11-20',
          note: 'セブンイレブン 渋谷店',
        },
        db,
      );

      // CSV 内に同じ内容が 2 行＋マイナス行が 1 行
      const classified = classifyAmexImportRows(
        [
          { rowIndex: 1, date: '2026-11-20', note: 'セブンイレブン　渋谷店', amount: 540 },
          { rowIndex: 2, date: '2026-11-20', note: 'セブンイレブン 渋谷店', amount: 540 },
          { rowIndex: 3, date: '2026-11-10', note: '口座振替によるお支払い', amount: -30000 },
        ],
        db,
      );

      expect(classified[0]).toMatchObject({ status: 'duplicate', selected: false });
      expect(classified[1]).toMatchObject({ status: 'new', selected: true });
      expect(classified[2]).toMatchObject({ status: 'negative', selected: false });
    });

    it('category_rules の最長部分一致で初期カテゴリを割り当て、一致なしは「その他」にする', () => {
      createCategoryRule({ keyword: 'モスバーガー', category: '食費' }, db);
      createCategoryRule({ keyword: 'Amazon', category: '日用品' }, db);
      createCategoryRule({ keyword: 'Amazon Prime', category: '趣味・娯楽' }, db);

      const classified = classifyAmexImportRows(
        [
          { rowIndex: 1, date: '2026-11-21', note: 'モスバーガー　練馬店', amount: 850 },
          { rowIndex: 2, date: '2026-11-22', note: 'ＡＭＡＺＯＮ　ＰＲＩＭＥ', amount: 600 },
          { rowIndex: 3, date: '2026-11-23', note: 'Amazon.co.jp', amount: 1980 },
          { rowIndex: 4, date: '2026-11-24', note: 'ローソン 新宿店', amount: 320 },
        ],
        db,
      );

      expect(classified[0]).toMatchObject({
        category: '食費',
        status: 'new',
        selected: true,
      });
      expect(classified[1]).toMatchObject({
        category: '趣味・娯楽',
        status: 'new',
        selected: true,
      });
      expect(classified[2]).toMatchObject({
        category: '日用品',
        status: 'new',
        selected: true,
      });
      expect(classified[3]).toMatchObject({
        category: 'その他',
        status: 'new',
        selected: true,
      });
    });

    it('bulkCreateTransactions で複数件を一括永続化し、不正データ時は全件ロールバックする', () => {
      const inserted = bulkCreateTransactions(
        [
          { date: '2026-11-20', amount: 1308, category: '趣味・娯楽', note: 'Apple iTunes Store' },
          { date: '2026-11-21', amount: 540, category: '食費', note: 'セブンイレブン' },
        ],
        db,
      );
      expect(inserted).toHaveLength(2);
      expect(listTransactionsByMonth('2026-11', db)).toHaveLength(2);
      expect(inserted[0].recurringId).toBeNull();
      expect(inserted[0].billingMonth).toBeNull();

      // 2行目に不正な金額（0以下）を含めると例外になり、1行目も登録されない
      expect(() =>
        bulkCreateTransactions(
          [
            { date: '2026-12-01', amount: 1000, category: '食費', note: '正常行' },
            { date: '2026-12-02', amount: -500, category: '食費', note: '不正行' },
          ],
          db,
        ),
      ).toThrow();
      expect(listTransactionsByMonth('2026-12', db)).toHaveLength(0);
    });
  });

  describe('支払い方法および所持カード連携（Spec 027）', () => {
    it('収支明細の paymentMethod と paymentCardId を保存・更新でき、クレカ以外では paymentCardId が null になる', () => {
      const card = createPaymentCard({ name: 'アメックスゴールドプリファード', issuer: 'amex' }, db);

      // クレジットカード + カードID指定
      const tx1 = createTransaction(
        {
          type: 'expense',
          amount: 3200,
          category: '食費',
          date: '2026-12-03',
          note: 'スーパー',
          paymentMethod: 'credit_card',
          paymentCardId: card.id,
        },
        db,
      );
      expect(tx1.paymentMethod).toBe('credit_card');
      expect(tx1.paymentCardId).toBe(card.id);

      // クレジットカード以外（現金）を指定した場合は paymentCardId を渡しても null に正規化
      const tx2 = createTransaction(
        {
          type: 'expense',
          amount: 500,
          category: '食費',
          date: '2026-12-04',
          note: '自販機',
          paymentMethod: 'cash',
          paymentCardId: card.id,
        },
        db,
      );
      expect(tx2.paymentMethod).toBe('cash');
      expect(tx2.paymentCardId).toBeNull();

      // 収入は paymentMethod / paymentCardId ともに null
      const incomeTx = createTransaction(
        {
          type: 'income',
          amount: 300000,
          category: '給与',
          date: '2026-12-05',
          paymentMethod: 'bank_transfer',
          paymentCardId: card.id,
        },
        db,
      );
      expect(incomeTx.paymentMethod).toBeNull();
      expect(incomeTx.paymentCardId).toBeNull();

      // 更新でクレジットカード → 電子マネーへ変更すると paymentCardId が null になる
      const updated = updateTransaction(
        tx1.id,
        {
          amount: 3200,
          category: '食費',
          date: '2026-12-03',
          note: 'スーパー',
          paymentMethod: 'e_money',
          paymentCardId: card.id,
        },
        db,
      );
      expect(updated?.paymentMethod).toBe('e_money');
      expect(updated?.paymentCardId).toBeNull();

      // 存在しないカード ID をクレジットカードで指定するとエラー
      expect(() =>
        createTransaction(
          {
            type: 'expense',
            amount: 1000,
            category: '食費',
            date: '2026-12-06',
            paymentMethod: 'credit_card',
            paymentCardId: 99999,
          },
          db,
        ),
      ).toThrow();
    });

    it('固定費に紐づけた支払い方法とカードIDが当月スナップショット生成時に引き継がれる', () => {
      const card = createPaymentCard({ name: 'ANAアメックスゴールド', issuer: 'amex' }, db);

      const recurring = createRecurringExpense(
        {
          title: 'クラウドストレージ',
          amount: 1300,
          category: '住居・光熱通信',
          dayOfMonth: 5,
          paymentMethod: 'credit_card',
          paymentCardId: card.id,
        },
        db,
      );
      expect(recurring.paymentMethod).toBe('credit_card');
      expect(recurring.paymentCardId).toBe(card.id);

      const generatedCount = ensureRecurringTransactionsForMonth(
        '2026-12',
        { currentMonth: '2026-12' },
        db,
      );
      expect(generatedCount).toBe(1);

      const txs = listTransactionsByMonth('2026-12', db);
      expect(txs).toHaveLength(1);
      expect(txs[0].paymentMethod).toBe('credit_card');
      expect(txs[0].paymentCardId).toBe(card.id);
    });

    it('bulkCreateTransactions で指定した paymentMethod と paymentCardId が全件に付与される', () => {
      const card = createPaymentCard({ name: '楽天カード', issuer: 'rakuten' }, db);

      const inserted = bulkCreateTransactions(
        [
          { date: '2026-12-01', amount: 2400, category: '食費', note: '楽天市場' },
          { date: '2026-12-02', amount: 980, category: '日用品', note: 'ドラッグストア' },
        ],
        db,
        { paymentMethod: 'credit_card', paymentCardId: card.id },
      );

      expect(inserted).toHaveLength(2);
      for (const tx of inserted) {
        expect(tx.paymentMethod).toBe('credit_card');
        expect(tx.paymentCardId).toBe(card.id);
      }

      // カード未指定（paymentCardId: null）でも credit_card として登録可能
      const insertedNoCard = bulkCreateTransactions(
        [{ date: '2026-12-03', amount: 1500, category: '食費', note: 'カフェ' }],
        db,
        { paymentMethod: 'credit_card', paymentCardId: null },
      );
      expect(insertedNoCard[0].paymentMethod).toBe('credit_card');
      expect(insertedNoCard[0].paymentCardId).toBeNull();
    });
  });
});
