import type { FinanceTransactionRecord } from '@/lib/finance';
import type { PaymentCardRecord } from '@/lib/paymentCards';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function shiftMonthPure(month: string, delta: number): string {
  if (!MONTH_PATTERN.test(month)) {
    throw new Error('対象月の形式が不正です（YYYY-MM）');
  }
  const [yearStr, monthStr] = month.split('-');
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export type AnalyticsRangeMonths = 6 | 12;

export const DEFAULT_ANALYTICS_RANGE_MONTHS: AnalyticsRangeMonths = 6;

export interface MonthlyAnalyticsPoint {
  month: string;
  income: number;
  expense: number;
  balance: number;
  fixedExpense: number;
  variableExpense: number;
}

export type PaymentBreakdownKind =
  | 'credit_card'
  | 'bank_transfer'
  | 'e_money'
  | 'cash'
  | 'unspecified';

export interface PaymentBreakdownItem {
  key: string;
  kind: PaymentBreakdownKind;
  badgeLabel: string;
  label: string;
  amount: number;
  percentage: number;
  count: number;
  isInactiveCard: boolean;
}

export interface AnalyticsKpiSummary {
  baseMonth: string;
  baseMonthIncome: number;
  baseMonthExpense: number;
  baseMonthBalance: number;
  baseMonthSavingsRate: number | null;
  periodMonths: number;
  periodAverageExpense: number;
  baseMonthDiffFromAverage: number;
  periodTotalBalance: number;
  baseMonthFixedExpense: number;
  baseMonthVariableExpense: number;
  baseMonthFixedRatio: number;
}

/**
 * 基準月（終点）から過去 count ヶ月分の連続した YYYY-MM 配列を昇順（古い順）で生成する。
 */
export function generateMonthRange(baseMonth: string, count: number): string[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  const months: string[] = [];
  for (let offset = -(safeCount - 1); offset <= 0; offset += 1) {
    months.push(shiftMonthPure(baseMonth, offset));
  }
  return months;
}

/**
 * 貯蓄率（%）を小数第1位まで切り捨てで算出する。収入 0 円以下の場合は null を返す。
 */
export function calculateSavingsRate(income: number, balance: number): number | null {
  if (income <= 0) return null;
  return Math.trunc((balance * 1000) / income) / 10;
}

/**
 * 固定費比率（%）を切り捨てで算出する。支出 0 円以下の場合は 0 を返す。
 */
export function calculateFixedRatio(fixedExpense: number, totalExpense: number): number {
  if (totalExpense <= 0) return 0;
  return Math.floor((fixedExpense * 100) / totalExpense);
}

/**
 * 基準月を終点とした直近 N ヶ月分の月次推移データを生成する。
 * 取引が存在しない月も 0 埋めで連続配列に含める。
 * 固定費は `billingMonth !== null`、変動費は `billingMonth === null` の支出として分類する。
 */
export function buildMonthlyAnalyticsSeries(
  baseMonth: string,
  transactions: readonly FinanceTransactionRecord[],
  rangeMonths: AnalyticsRangeMonths = 12,
): MonthlyAnalyticsPoint[] {
  const months = generateMonthRange(baseMonth, rangeMonths);
  const bucketMap = new Map<string, MonthlyAnalyticsPoint>();

  for (const month of months) {
    bucketMap.set(month, {
      month,
      income: 0,
      expense: 0,
      balance: 0,
      fixedExpense: 0,
      variableExpense: 0,
    });
  }

  for (const tx of transactions) {
    const txMonth = tx.date.slice(0, 7);
    const point = bucketMap.get(txMonth);
    if (!point) continue;

    if (tx.type === 'income') {
      point.income += tx.amount;
    } else {
      point.expense += tx.amount;
      if (tx.billingMonth !== null) {
        point.fixedExpense += tx.amount;
      } else {
        point.variableExpense += tx.amount;
      }
    }
  }

  return months.map((month) => {
    const point = bucketMap.get(month)!;
    return {
      ...point,
      balance: point.income - point.expense,
    };
  });
}

function resolvePaymentBucket(
  tx: FinanceTransactionRecord,
  cardById: ReadonlyMap<number, PaymentCardRecord>,
): {
  key: string;
  kind: PaymentBreakdownKind;
  badgeLabel: string;
  label: string;
  isInactiveCard: boolean;
} {
  switch (tx.paymentMethod) {
    case 'credit_card': {
      if (tx.paymentCardId !== null) {
        const card = cardById.get(tx.paymentCardId);
        if (card) {
          return {
            key: `card:${card.id}`,
            kind: 'credit_card',
            badgeLabel: 'クレカ',
            label: card.isActive ? card.name : `${card.name}（停止中）`,
            isInactiveCard: !card.isActive,
          };
        }
      }
      return {
        key: 'method:credit_card',
        kind: 'credit_card',
        badgeLabel: 'クレカ',
        label: 'クレジットカード（未選択）',
        isInactiveCard: false,
      };
    }
    case 'bank_transfer':
      return {
        key: 'method:bank_transfer',
        kind: 'bank_transfer',
        badgeLabel: '振替',
        label: '銀行振込・口座振替',
        isInactiveCard: false,
      };
    case 'e_money':
      return {
        key: 'method:e_money',
        kind: 'e_money',
        badgeLabel: '電子',
        label: '電子マネー・QR',
        isInactiveCard: false,
      };
    case 'cash':
      return {
        key: 'method:cash',
        kind: 'cash',
        badgeLabel: '現金',
        label: '現金',
        isInactiveCard: false,
      };
    default:
      return {
        key: 'unspecified',
        kind: 'unspecified',
        badgeLabel: '未指定',
        label: '未指定',
        isInactiveCard: false,
      };
  }
}

/**
 * 基準月の支出明細を支払い方法・所持カード別に集計し、金額降順で返す。
 * 構成比は切り捨て（Math.floor）で算出する。
 */
export function calculatePaymentBreakdown(
  transactions: readonly FinanceTransactionRecord[],
  paymentCards: readonly PaymentCardRecord[],
): PaymentBreakdownItem[] {
  const cardById = new Map<number, PaymentCardRecord>();
  for (const card of paymentCards) {
    cardById.set(card.id, card);
  }

  const buckets = new Map<
    string,
    {
      kind: PaymentBreakdownKind;
      badgeLabel: string;
      label: string;
      amount: number;
      count: number;
      isInactiveCard: boolean;
    }
  >();

  let totalExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    totalExpense += tx.amount;

    const info = resolvePaymentBucket(tx, cardById);
    const prev = buckets.get(info.key);
    if (prev) {
      prev.amount += tx.amount;
      prev.count += 1;
    } else {
      buckets.set(info.key, {
        kind: info.kind,
        badgeLabel: info.badgeLabel,
        label: info.label,
        amount: tx.amount,
        count: 1,
        isInactiveCard: info.isInactiveCard,
      });
    }
  }

  if (totalExpense === 0) {
    return [];
  }

  return Array.from(buckets.entries())
    .map(([key, item]) => ({
      key,
      kind: item.kind,
      badgeLabel: item.badgeLabel,
      label: item.label,
      amount: item.amount,
      percentage: Math.floor((item.amount * 100) / totalExpense),
      count: item.count,
      isInactiveCard: item.isInactiveCard,
    }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'ja'));
}

/**
 * 選択期間（6 / 12 ヶ月）の月次集計配列からサマリー KPI を算出する。
 * 配列末尾を基準月として扱う。
 */
export function calculateAnalyticsKpis(
  series: readonly MonthlyAnalyticsPoint[],
  baseMonthFallback: string,
): AnalyticsKpiSummary {
  const periodMonths = series.length;
  if (periodMonths === 0) {
    return {
      baseMonth: baseMonthFallback,
      baseMonthIncome: 0,
      baseMonthExpense: 0,
      baseMonthBalance: 0,
      baseMonthSavingsRate: null,
      periodMonths: 0,
      periodAverageExpense: 0,
      baseMonthDiffFromAverage: 0,
      periodTotalBalance: 0,
      baseMonthFixedExpense: 0,
      baseMonthVariableExpense: 0,
      baseMonthFixedRatio: 0,
    };
  }

  const basePoint = series[series.length - 1];
  let totalExpense = 0;
  let totalBalance = 0;

  for (const point of series) {
    totalExpense += point.expense;
    totalBalance += point.balance;
  }

  const periodAverageExpense = Math.floor(totalExpense / periodMonths);
  const baseMonthDiffFromAverage = basePoint.expense - periodAverageExpense;

  return {
    baseMonth: basePoint.month,
    baseMonthIncome: basePoint.income,
    baseMonthExpense: basePoint.expense,
    baseMonthBalance: basePoint.balance,
    baseMonthSavingsRate: calculateSavingsRate(basePoint.income, basePoint.balance),
    periodMonths,
    periodAverageExpense,
    baseMonthDiffFromAverage,
    periodTotalBalance: totalBalance,
    baseMonthFixedExpense: basePoint.fixedExpense,
    baseMonthVariableExpense: basePoint.variableExpense,
    baseMonthFixedRatio: calculateFixedRatio(basePoint.fixedExpense, basePoint.expense),
  };
}

/**
 * `2026-07` / `2026-12` を `2026/07 〜 2026/12` の形式へ整形する。
 */
export function formatMonthPeriodLabel(startMonth: string, endMonth: string): string {
  return `${startMonth.replace('-', '/')} 〜 ${endMonth.replace('-', '/')}`;
}

/**
 * グラフ横軸用の短い月ラベル（例: `7月`、1月または先頭月は `26/1` など）を返す。
 */
export function formatAxisMonthLabel(month: string, includeYear: boolean): string {
  const [year, m] = month.split('-');
  const monthNum = Number(m);
  if (includeYear) {
    return `${year.slice(2)}/${monthNum}月`;
  }
  return `${monthNum}月`;
}

/**
 * `2026-12` を `2026年12月` の形式へ整形する。
 */
export function formatFullMonthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${year}年${Number(m)}月`;
}

/**
 * Y 軸用のコンパクトな金額ラベル（例: `¥0`, `¥5万`, `¥12.5万`）を返す。
 */
export function formatCompactYenAxis(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs === 0) return '¥0';
  if (abs >= 10_000) {
    const man = abs / 10_000;
    const formatted = Number.isInteger(man) ? String(man) : man.toFixed(1).replace(/\.0$/, '');
    return `${sign}¥${formatted}万`;
  }
  return `${sign}¥${Math.trunc(abs).toLocaleString('ja-JP')}`;
}
