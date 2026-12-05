export const TRANSACTION_TYPES = ['expense', 'income'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const RECURRING_FREQUENCIES = ['monthly', 'yearly'] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const PAYMENT_METHODS = ['credit_card', 'cash', 'e_money', 'bank_transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  credit_card: 'クレジットカード',
  cash: '現金',
  e_money: '電子マネー・QR',
  bank_transfer: '銀行振込・口座振替',
};

export const CARD_ISSUERS = ['amex', 'rakuten', 'other'] as const;
export type CardIssuer = (typeof CARD_ISSUERS)[number];

export const CARD_ISSUER_LABELS: Record<CardIssuer, string> = {
  amex: 'AMEX',
  rakuten: '楽天カード',
  other: 'その他',
};

export const EXPENSE_CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '住居・光熱通信',
  '趣味・娯楽',
  '医療・健康',
  '衣服・美容',
  '交際費',
  'その他',
] as const;

export const INCOME_CATEGORIES = [
  '給与',
  '賞与・副収入',
  '臨時収入',
  'その他',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type FinanceCategory = ExpenseCategory | IncomeCategory;

export const MAX_NOTE_LENGTH = 100;
export const MAX_RECURRING_TITLE_LENGTH = 60;
export const MAX_CATEGORY_GROUP_NAME_LENGTH = 30;
export const MAX_CATEGORY_NAME_LENGTH = 30;
export const MAX_PAYMENT_CARD_NAME_LENGTH = 50;
export const MAX_CATEGORY_RULE_KEYWORD_LENGTH = 100;
export const MIN_TRANSACTION_AMOUNT = 1;
export const MAX_FINANCE_AMOUNT = 100_000_000;
export const MIN_DAY_OF_MONTH = 1;
export const MAX_DAY_OF_MONTH = 28;
export const MIN_MONTH_OF_YEAR = 1;
export const MAX_MONTH_OF_YEAR = 12;

export interface CategoryStyle {
  badgeClass: string;
  barClass: string;
  strokeColor: string;
}

export const CATEGORY_COLOR_KEYS = [
  'orange',
  'amber',
  'sky',
  'indigo',
  'violet',
  'rose',
  'pink',
  'teal',
  'emerald',
  'green',
  'cyan',
  'slate',
] as const;

export type CategoryColorKey = (typeof CATEGORY_COLOR_KEYS)[number];

export const DEFAULT_CATEGORY_COLOR_KEY: CategoryColorKey = 'slate';

export interface CategoryColorPreset extends CategoryStyle {
  key: CategoryColorKey;
  label: string;
}

export const CATEGORY_COLOR_PALETTE: Record<CategoryColorKey, CategoryColorPreset> = {
  orange: {
    key: 'orange',
    label: 'オレンジ',
    badgeClass: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200',
    barClass: 'bg-orange-400',
    strokeColor: '#fb923c',
  },
  amber: {
    key: 'amber',
    label: 'アンバー',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    barClass: 'bg-amber-400',
    strokeColor: '#fbbf24',
  },
  sky: {
    key: 'sky',
    label: 'スカイ',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    barClass: 'bg-sky-400',
    strokeColor: '#38bdf8',
  },
  indigo: {
    key: 'indigo',
    label: 'インディゴ',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    barClass: 'bg-indigo-400',
    strokeColor: '#818cf8',
  },
  violet: {
    key: 'violet',
    label: 'バイオレット',
    badgeClass: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
    barClass: 'bg-violet-400',
    strokeColor: '#a78bfa',
  },
  rose: {
    key: 'rose',
    label: 'ローズ',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    barClass: 'bg-rose-400',
    strokeColor: '#fb7185',
  },
  pink: {
    key: 'pink',
    label: 'ピンク',
    badgeClass: 'bg-pink-50 text-pink-700 ring-1 ring-pink-200',
    barClass: 'bg-pink-400',
    strokeColor: '#f472b6',
  },
  teal: {
    key: 'teal',
    label: 'ティール',
    badgeClass: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
    barClass: 'bg-teal-400',
    strokeColor: '#2dd4bf',
  },
  emerald: {
    key: 'emerald',
    label: 'エメラルド',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    barClass: 'bg-emerald-500',
    strokeColor: '#10b981',
  },
  green: {
    key: 'green',
    label: 'グリーン',
    badgeClass: 'bg-green-50 text-green-700 ring-1 ring-green-200',
    barClass: 'bg-green-500',
    strokeColor: '#22c55e',
  },
  cyan: {
    key: 'cyan',
    label: 'シアン',
    badgeClass: 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200',
    barClass: 'bg-cyan-500',
    strokeColor: '#06b6d4',
  },
  slate: {
    key: 'slate',
    label: 'スレート',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    barClass: 'bg-slate-400',
    strokeColor: '#94a3b8',
  },
};

export const CATEGORY_COLOR_LIST: readonly CategoryColorPreset[] = CATEGORY_COLOR_KEYS.map(
  (key) => CATEGORY_COLOR_PALETTE[key],
);

export const DEFAULT_CATEGORY_STYLE: CategoryStyle = CATEGORY_COLOR_PALETTE.slate;

export interface DefaultCategorySeedItem {
  name: string;
  colorKey: CategoryColorKey;
}

export interface DefaultCategorySeedGroup {
  type: TransactionType;
  name: string;
  categories: readonly DefaultCategorySeedItem[];
}

export const DEFAULT_CATEGORY_SEED_GROUPS: readonly DefaultCategorySeedGroup[] = [
  {
    type: 'expense',
    name: '生活基本費',
    categories: [
      { name: '食費', colorKey: 'orange' },
      { name: '日用品', colorKey: 'amber' },
      { name: '医療・健康', colorKey: 'rose' },
    ],
  },
  {
    type: 'expense',
    name: '固定・インフラ',
    categories: [
      { name: '住居・光熱通信', colorKey: 'indigo' },
      { name: '交通費', colorKey: 'sky' },
    ],
  },
  {
    type: 'expense',
    name: 'ゆとり・自己投資',
    categories: [
      { name: '趣味・娯楽', colorKey: 'violet' },
      { name: '衣服・美容', colorKey: 'pink' },
      { name: '交際費', colorKey: 'teal' },
    ],
  },
  {
    type: 'expense',
    name: 'その他',
    categories: [{ name: 'その他', colorKey: 'slate' }],
  },
  {
    type: 'income',
    name: '定期収入',
    categories: [{ name: '給与', colorKey: 'emerald' }],
  },
  {
    type: 'income',
    name: '臨時・その他収入',
    categories: [
      { name: '賞与・副収入', colorKey: 'green' },
      { name: '臨時収入', colorKey: 'cyan' },
      { name: 'その他', colorKey: 'slate' },
    ],
  },
];

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  食費: CATEGORY_COLOR_PALETTE.orange,
  日用品: CATEGORY_COLOR_PALETTE.amber,
  交通費: CATEGORY_COLOR_PALETTE.sky,
  '住居・光熱通信': CATEGORY_COLOR_PALETTE.indigo,
  '趣味・娯楽': CATEGORY_COLOR_PALETTE.violet,
  '医療・健康': CATEGORY_COLOR_PALETTE.rose,
  '衣服・美容': CATEGORY_COLOR_PALETTE.pink,
  交際費: CATEGORY_COLOR_PALETTE.teal,
  給与: CATEGORY_COLOR_PALETTE.emerald,
  '賞与・副収入': CATEGORY_COLOR_PALETTE.green,
  臨時収入: CATEGORY_COLOR_PALETTE.cyan,
  その他: DEFAULT_CATEGORY_STYLE,
};

export function isValidTransactionType(value: string): value is TransactionType {
  return (TRANSACTION_TYPES as readonly string[]).includes(value);
}

export function isValidRecurringFrequency(value: string): value is RecurringFrequency {
  return (RECURRING_FREQUENCIES as readonly string[]).includes(value);
}

export function isValidCategoryColorKey(value: string): value is CategoryColorKey {
  return (CATEGORY_COLOR_KEYS as readonly string[]).includes(value);
}

export function isValidPaymentMethod(value: string): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function isValidCardIssuer(value: string): value is CardIssuer {
  return (CARD_ISSUERS as readonly string[]).includes(value);
}

export function getCategoriesForType(type: TransactionType): readonly string[] {
  return type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
}

export function isValidCategoryForType(type: TransactionType, category: string): boolean {
  return getCategoriesForType(type).includes(category);
}

export function getCategoryStyleByColorKey(colorKey: string | null | undefined): CategoryStyle {
  if (colorKey && isValidCategoryColorKey(colorKey)) {
    return CATEGORY_COLOR_PALETTE[colorKey];
  }
  return DEFAULT_CATEGORY_STYLE;
}

export function getCategoryStyle(
  category: string,
  colorKeyMap?: Readonly<Record<string, string>>,
): CategoryStyle {
  if (colorKeyMap && Object.prototype.hasOwnProperty.call(colorKeyMap, category)) {
    return getCategoryStyleByColorKey(colorKeyMap[category]);
  }
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}

export function formatYen(amount: number): string {
  const truncated = Math.trunc(amount);
  const abs = Math.abs(truncated).toLocaleString('ja-JP');
  return truncated < 0 ? `-¥${abs}` : `¥${abs}`;
}

export function formatSignedYen(amount: number): string {
  const truncated = Math.trunc(amount);
  if (truncated > 0) return `+¥${truncated.toLocaleString('ja-JP')}`;
  return formatYen(truncated);
}

/** 年払い金額の月換算額（端数切り捨て）。 */
export function toMonthlyEquivalent(yearlyAmount: number): number {
  return Math.floor(yearlyAmount / 12);
}

export interface RecurringTotalTarget {
  amount: number;
  frequency: RecurringFrequency;
  isActive: boolean;
}

/**
 * 有効な固定費の実質月額合計を算出する。
 * 月払いはそのまま加算し、年払いは 12 で割って切り捨て（Math.floor）した値を加算する。
 */
export function calculateEffectiveMonthlyTotal(items: readonly RecurringTotalTarget[]): number {
  let total = 0;
  for (const item of items) {
    if (!item.isActive) continue;
    total += item.frequency === 'yearly' ? toMonthlyEquivalent(item.amount) : item.amount;
  }
  return total;
}
