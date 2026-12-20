import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type AppDb } from '@/db';
import { financeTransactions } from '@/db/schema';
import {
  createTransaction,
  listTransactionsInMonthRange,
  type FinanceTransactionRecord,
} from '@/lib/finance';
import {
  buildMonthlyAnalyticsSeries,
  calculateAnalyticsKpis,
  calculateFixedRatio,
  calculatePaymentBreakdown,
  calculateSavingsRate,
  formatCompactYenAxis,
  formatMonthPeriodLabel,
  generateMonthRange,
} from '@/lib/financeAnalytics';
import { createPaymentCard, type PaymentCardRecord } from '@/lib/paymentCards';

function makeTx(
  overrides: Partial<FinanceTransactionRecord> & {
    type: 'expense' | 'income';
    amount: number;
    date: string;
  },
): FinanceTransactionRecord {
  return {
    id: overrides.id ?? 1,
    type: overrides.type,
    amount: overrides.amount,
    category: overrides.category ?? (overrides.type === 'income' ? '給与' : '食費'),
    date: overrides.date,
    note: overrides.note ?? '',
    paymentMethod: overrides.paymentMethod ?? null,
    paymentCardId: overrides.paymentCardId ?? null,
    recurringId: overrides.recurringId ?? null,
    billingMonth: overrides.billingMonth ?? null,
    createdAt: overrides.createdAt ?? '2026-12-01T00:00:00.000Z',
  };
}

function makeCard(
  overrides: Partial<PaymentCardRecord> & { id: number; name: string },
): PaymentCardRecord {
  return {
    id: overrides.id,
    name: overrides.name,
    issuer: overrides.issuer ?? 'amex',
    isActive: overrides.isActive ?? true,
    sortOrder: overrides.sortOrder ?? 0,
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-01-01T00:00:00.000Z',
  };
}

describe('financeAnalytics domain logic', () => {
  describe('generateMonthRange', () => {
    it('基準月を終点として年またぎを含む連続 6 ヶ月配列を生成する', () => {
      expect(generateMonthRange('2026-03', 6)).toEqual([
        '2025-10',
        '2025-11',
        '2025-12',
        '2026-01',
        '2026-02',
        '2026-03',
      ]);
    });

    it('基準月を終点として連続 12 ヶ月配列を生成する', () => {
      const result = generateMonthRange('2026-12', 12);
      expect(result).toHaveLength(12);
      expect(result[0]).toBe('2026-01');
      expect(result[11]).toBe('2026-12');
    });

    it('件数が 0 以下の場合は空配列を返す', () => {
      expect(generateMonthRange('2026-12', 0)).toEqual([]);
      expect(generateMonthRange('2026-12', -3)).toEqual([]);
    });
  });

  describe('listTransactionsInMonthRange', () => {
    let db: AppDb;

    beforeEach(() => {
      db = createTestDb();
    });

    it('指定した月範囲内の取引のみを昇順で取得する', () => {
      createTransaction(
        { type: 'expense', amount: 500, category: '食費', date: '2025-12-31', note: '範囲外前' },
        db,
      );
      createTransaction(
        { type: 'income', amount: 300000, category: '給与', date: '2026-01-25', note: '開始月' },
        db,
      );
      createTransaction(
        { type: 'expense', amount: 2500, category: '日用品', date: '2026-06-15', note: '中間月' },
        db,
      );
      createTransaction(
        { type: 'expense', amount: 1800, category: '交通費', date: '2026-12-31', note: '終了月' },
        db,
      );
      createTransaction(
        { type: 'expense', amount: 900, category: '食費', date: '2027-01-01', note: '範囲外後' },
        db,
      );

      const rows = listTransactionsInMonthRange('2026-01', '2026-12', db);
      expect(rows.map((r) => r.note)).toEqual(['開始月', '中間月', '終了月']);
    });

    it('開始月が終了月より後または形式不正の場合はエラーを投げる', () => {
      expect(() => listTransactionsInMonthRange('2026-12', '2026-01', db)).toThrow();
      expect(() => listTransactionsInMonthRange('2026-13', '2026-12', db)).toThrow();
    });

    it('固定費（billingMonth あり）と変動費を DB 経由で正しく分離集計できる', () => {
      const card = createPaymentCard({ name: 'テストカード', issuer: 'amex' }, db);
      db.insert(financeTransactions)
        .values([
          {
            type: 'expense',
            amount: 80000,
            category: '住居・光熱通信',
            date: '2026-12-27',
            note: '家賃',
            paymentMethod: 'bank_transfer',
            paymentCardId: null,
            recurringId: null,
            billingMonth: '2026-12',
            createdAt: '2026-12-01T00:00:00.000Z',
          },
          {
            type: 'expense',
            amount: 20000,
            category: '食費',
            date: '2026-12-10',
            note: 'スーパー',
            paymentMethod: 'credit_card',
            paymentCardId: card.id,
            recurringId: null,
            billingMonth: null,
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ])
        .run();

      const rows = listTransactionsInMonthRange('2026-07', '2026-12', db);
      const series = buildMonthlyAnalyticsSeries('2026-12', rows, 6);
      expect(series[5]).toEqual({
        month: '2026-12',
        income: 0,
        expense: 100000,
        balance: -100000,
        fixedExpense: 80000,
        variableExpense: 20000,
      });
    });
  });

  describe('buildMonthlyAnalyticsSeries', () => {
    it('欠損月を 0 埋めしつつ収入・支出・差額・固定費・変動費を集計する', () => {
      const transactions: FinanceTransactionRecord[] = [
        makeTx({ id: 1, type: 'income', amount: 300000, date: '2026-10-25' }),
        makeTx({
          id: 2,
          type: 'expense',
          amount: 100000,
          date: '2026-10-27',
          billingMonth: '2026-10',
        }),
        makeTx({ id: 3, type: 'expense', amount: 40000, date: '2026-10-12', billingMonth: null }),
        makeTx({ id: 4, type: 'income', amount: 320000, date: '2026-12-25' }),
        makeTx({ id: 5, type: 'expense', amount: 150000, date: '2026-12-05', billingMonth: null }),
        // 範囲外の月
        makeTx({ id: 6, type: 'expense', amount: 99999, date: '2026-01-01', billingMonth: null }),
      ];

      const series = buildMonthlyAnalyticsSeries('2026-12', transactions, 6);
      expect(series).toHaveLength(6);
      expect(series[0]).toEqual({
        month: '2026-07',
        income: 0,
        expense: 0,
        balance: 0,
        fixedExpense: 0,
        variableExpense: 0,
      });
      // 2026-10
      expect(series[3]).toEqual({
        month: '2026-10',
        income: 300000,
        expense: 140000,
        balance: 160000,
        fixedExpense: 100000,
        variableExpense: 40000,
      });
      // 2026-11（データなし → 0 埋め）
      expect(series[4]).toEqual({
        month: '2026-11',
        income: 0,
        expense: 0,
        balance: 0,
        fixedExpense: 0,
        variableExpense: 0,
      });
      // 2026-12
      expect(series[5]).toEqual({
        month: '2026-12',
        income: 320000,
        expense: 150000,
        balance: 170000,
        fixedExpense: 0,
        variableExpense: 150000,
      });
    });
  });

  describe('calculatePaymentBreakdown', () => {
    it('所持カード（停止中ラベル付き）・その他決済手段・未指定を金額降順かつ切り捨て構成比で集計する', () => {
      const cards: PaymentCardRecord[] = [
        makeCard({ id: 1, name: 'ANAアメックスゴールド', issuer: 'amex', isActive: true }),
        makeCard({ id: 2, name: '旧楽天カード', issuer: 'rakuten', isActive: false }),
      ];

      const transactions: FinanceTransactionRecord[] = [
        // 収入は除外
        makeTx({ id: 1, type: 'income', amount: 300000, date: '2026-12-25' }),
        // カード1: 50,000円（2件）
        makeTx({
          id: 2,
          type: 'expense',
          amount: 30000,
          date: '2026-12-02',
          paymentMethod: 'credit_card',
          paymentCardId: 1,
        }),
        makeTx({
          id: 3,
          type: 'expense',
          amount: 20000,
          date: '2026-12-05',
          paymentMethod: 'credit_card',
          paymentCardId: 1,
        }),
        // 銀行振込: 30,000円
        makeTx({
          id: 4,
          type: 'expense',
          amount: 30000,
          date: '2026-12-10',
          paymentMethod: 'bank_transfer',
        }),
        // 停止中カード2: 10,000円
        makeTx({
          id: 5,
          type: 'expense',
          amount: 10000,
          date: '2026-12-12',
          paymentMethod: 'credit_card',
          paymentCardId: 2,
        }),
        // カード未選択クレジット: 5,000円
        makeTx({
          id: 6,
          type: 'expense',
          amount: 5000,
          date: '2026-12-15',
          paymentMethod: 'credit_card',
          paymentCardId: null,
        }),
        // 電子マネー: 2,000円
        makeTx({
          id: 7,
          type: 'expense',
          amount: 2000,
          date: '2026-12-18',
          paymentMethod: 'e_money',
        }),
        // 現金: 2,000円
        makeTx({
          id: 8,
          type: 'expense',
          amount: 2000,
          date: '2026-12-20',
          paymentMethod: 'cash',
        }),
        // 未指定: 1,000円
        makeTx({
          id: 9,
          type: 'expense',
          amount: 1000,
          date: '2026-12-22',
          paymentMethod: null,
        }),
      ];

      const result = calculatePaymentBreakdown(transactions, cards);
      expect(result).toEqual([
        {
          key: 'card:1',
          kind: 'credit_card',
          badgeLabel: 'クレカ',
          label: 'ANAアメックスゴールド',
          amount: 50000,
          percentage: 50,
          count: 2,
          isInactiveCard: false,
        },
        {
          key: 'method:bank_transfer',
          kind: 'bank_transfer',
          badgeLabel: '振替',
          label: '銀行振込・口座振替',
          amount: 30000,
          percentage: 30,
          count: 1,
          isInactiveCard: false,
        },
        {
          key: 'card:2',
          kind: 'credit_card',
          badgeLabel: 'クレカ',
          label: '旧楽天カード（停止中）',
          amount: 10000,
          percentage: 10,
          count: 1,
          isInactiveCard: true,
        },
        {
          key: 'method:credit_card',
          kind: 'credit_card',
          badgeLabel: 'クレカ',
          label: 'クレジットカード（未選択）',
          amount: 5000,
          percentage: 5,
          count: 1,
          isInactiveCard: false,
        },
        {
          key: 'method:cash',
          kind: 'cash',
          badgeLabel: '現金',
          label: '現金',
          amount: 2000,
          percentage: 2,
          count: 1,
          isInactiveCard: false,
        },
        {
          key: 'method:e_money',
          kind: 'e_money',
          badgeLabel: '電子',
          label: '電子マネー・QR',
          amount: 2000,
          percentage: 2,
          count: 1,
          isInactiveCard: false,
        },
        {
          key: 'unspecified',
          kind: 'unspecified',
          badgeLabel: '未指定',
          label: '未指定',
          amount: 1000,
          percentage: 1,
          count: 1,
          isInactiveCard: false,
        },
      ]);
    });

    it('支出が 0 円の場合は空配列を返す', () => {
      const result = calculatePaymentBreakdown(
        [makeTx({ id: 1, type: 'income', amount: 250000, date: '2026-12-25' })],
        [],
      );
      expect(result).toEqual([]);
    });

    it('構成比の小数点以下を切り捨てる', () => {
      const result = calculatePaymentBreakdown(
        [
          makeTx({ id: 1, type: 'expense', amount: 1, date: '2026-12-01', paymentMethod: 'cash' }),
          makeTx({
            id: 2,
            type: 'expense',
            amount: 2,
            date: '2026-12-02',
            paymentMethod: 'e_money',
          }),
        ],
        [],
      );
      expect(result.map((r) => r.percentage)).toEqual([66, 33]);
    });
  });

  describe('KPI 計算とゼロ除算防止', () => {
    it('収入 0 円・支出 0 円でも NaN や例外にならず安全に算出する', () => {
      const series = buildMonthlyAnalyticsSeries('2026-12', [], 6);
      const kpi = calculateAnalyticsKpis(series, '2026-12');

      expect(kpi).toEqual({
        baseMonth: '2026-12',
        baseMonthIncome: 0,
        baseMonthExpense: 0,
        baseMonthBalance: 0,
        baseMonthSavingsRate: null,
        periodMonths: 6,
        periodAverageExpense: 0,
        baseMonthDiffFromAverage: 0,
        periodTotalBalance: 0,
        baseMonthFixedExpense: 0,
        baseMonthVariableExpense: 0,
        baseMonthFixedRatio: 0,
      });
      expect(calculateSavingsRate(0, -10000)).toBeNull();
      expect(calculateFixedRatio(5000, 0)).toBe(0);
    });

    it('平均支出・基準月比・累計収支・貯蓄率・固定費比率を切り捨て精度で算出する', () => {
      const series = [
        {
          month: '2026-10',
          income: 300000,
          expense: 100000,
          balance: 200000,
          fixedExpense: 60000,
          variableExpense: 40000,
        },
        {
          month: '2026-11',
          income: 300000,
          expense: 200001,
          balance: 99999,
          fixedExpense: 60000,
          variableExpense: 140001,
        },
        {
          month: '2026-12',
          income: 300000,
          expense: 150000,
          balance: 150000,
          fixedExpense: 100000,
          variableExpense: 50000,
        },
      ];

      const kpi = calculateAnalyticsKpis(series, '2026-12');
      // 合計支出 450,001 / 3 = 150,000.333... -> floor = 150,000
      expect(kpi.periodAverageExpense).toBe(150000);
      expect(kpi.baseMonthDiffFromAverage).toBe(0);
      expect(kpi.periodTotalBalance).toBe(449999);
      expect(kpi.baseMonthSavingsRate).toBe(50);
      // 100,000 / 150,000 = 66.66... -> floor = 66
      expect(kpi.baseMonthFixedRatio).toBe(66);
      // 100,000 / 300,000 = 33.33... -> 33.3
      expect(calculateSavingsRate(300000, 100000)).toBe(33.3);
      // 赤字時の貯蓄率
      expect(calculateSavingsRate(200000, -50000)).toBe(-25);
    });

    it('ラベル整形関数が期待どおりの文字列を返す', () => {
      expect(formatMonthPeriodLabel('2026-07', '2026-12')).toBe('2026/07 〜 2026/12');
      expect(formatCompactYenAxis(0)).toBe('¥0');
      expect(formatCompactYenAxis(50000)).toBe('¥5万');
      expect(formatCompactYenAxis(125000)).toBe('¥12.5万');
      expect(formatCompactYenAxis(-20000)).toBe('-¥2万');
    });
  });
});
