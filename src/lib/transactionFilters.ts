import type { FinanceTransactionRecord } from '@/lib/finance';
import type { CategoryGroupWithCategories } from '@/lib/financeCategories';
import {
  PAYMENT_METHOD_LABELS,
  formatYen,
  type PaymentMethod,
  type TransactionType,
} from '@/lib/finance-constants';
import type { PaymentCardRecord } from '@/lib/paymentCards';

export type TransactionTypeFilter = 'all' | TransactionType;

export type TransactionSortOption =
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc';

export type PaymentMethodFilter = 'all' | PaymentMethod | 'unset';

export type RecurringFilter = 'all' | 'recurring_only' | 'non_recurring_only';

export interface TransactionFilterState {
  type: TransactionTypeFilter;
  sort: TransactionSortOption;
  keyword: string;
  categoryGroupId: number | null;
  category: string | null;
  paymentMethod: PaymentMethodFilter;
  paymentCardId: number | null;
  recurring: RecurringFilter;
  minAmount: number | null;
  maxAmount: number | null;
}

export interface TransactionFilterContext {
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  paymentCards: PaymentCardRecord[];
}

export interface TransactionSummary {
  count: number;
  expenseTotal: number;
  incomeTotal: number;
}

export type FilterChipKey =
  | 'type'
  | 'keyword'
  | 'categoryGroupId'
  | 'category'
  | 'paymentMethod'
  | 'paymentCardId'
  | 'recurring'
  | 'amountRange'
  | 'sort';

export interface ActiveFilterChip {
  key: FilterChipKey;
  label: string;
}

export const TRANSACTION_SORT_OPTIONS: readonly TransactionSortOption[] = [
  'date_desc',
  'date_asc',
  'amount_desc',
  'amount_asc',
] as const;

export const TRANSACTION_SORT_LABELS: Record<TransactionSortOption, string> = {
  date_desc: '日付の新しい順',
  date_asc: '日付の古い順',
  amount_desc: '金額の大きい順',
  amount_asc: '金額の小さい順',
};

export const PAYMENT_METHOD_FILTER_LABELS: Record<PaymentMethodFilter, string> = {
  all: 'すべて',
  credit_card: PAYMENT_METHOD_LABELS.credit_card,
  e_money: PAYMENT_METHOD_LABELS.e_money,
  cash: PAYMENT_METHOD_LABELS.cash,
  bank_transfer: PAYMENT_METHOD_LABELS.bank_transfer,
  unset: '未指定',
};

export const RECURRING_FILTER_LABELS: Record<RecurringFilter, string> = {
  all: 'すべて（通常＋固定費）',
  recurring_only: '固定費（自動計上）のみ',
  non_recurring_only: '通常明細のみ',
};

export const DEFAULT_TRANSACTION_FILTER_STATE: TransactionFilterState = {
  type: 'all',
  sort: 'date_desc',
  keyword: '',
  categoryGroupId: null,
  category: null,
  paymentMethod: 'all',
  paymentCardId: null,
  recurring: 'all',
  minAmount: null,
  maxAmount: null,
};

/**
 * 検索用の正規化（NFKC・前後空白除去・小文字化）。
 */
export function normalizeSearchText(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase();
}

function buildLookupMaps(context: TransactionFilterContext) {
  const categoryToGroup = new Map<string, { id: number; name: string }>();
  const groupById = new Map<number, CategoryGroupWithCategories>();

  for (const group of context.expenseGroups) {
    groupById.set(group.id, group);
    for (const cat of group.categories) {
      categoryToGroup.set(`expense:${cat.name}`, { id: group.id, name: group.name });
    }
  }
  for (const group of context.incomeGroups) {
    groupById.set(group.id, group);
    for (const cat of group.categories) {
      categoryToGroup.set(`income:${cat.name}`, { id: group.id, name: group.name });
    }
  }

  const cardById = new Map<number, PaymentCardRecord>();
  for (const card of context.paymentCards) {
    cardById.set(card.id, card);
  }

  return { categoryToGroup, groupById, cardById };
}

/**
 * 指定されたフィルタ条件で収支明細を絞り込む。
 */
export function filterTransactions(
  transactions: readonly FinanceTransactionRecord[],
  filter: TransactionFilterState,
  context: TransactionFilterContext,
): FinanceTransactionRecord[] {
  const { categoryToGroup, cardById } = buildLookupMaps(context);
  const normalizedKeyword = normalizeSearchText(filter.keyword);

  return transactions.filter((tx) => {
    if (filter.type !== 'all' && tx.type !== filter.type) {
      return false;
    }

    const groupInfo = categoryToGroup.get(`${tx.type}:${tx.category}`);

    if (filter.categoryGroupId !== null) {
      if (!groupInfo || groupInfo.id !== filter.categoryGroupId) {
        return false;
      }
    }

    if (filter.category !== null && filter.category !== '') {
      if (tx.category !== filter.category) {
        return false;
      }
    }

    if (filter.paymentMethod === 'unset') {
      if (tx.paymentMethod !== null) {
        return false;
      }
    } else if (filter.paymentMethod !== 'all') {
      if (tx.paymentMethod !== filter.paymentMethod) {
        return false;
      }
    }

    if (filter.paymentCardId !== null) {
      if (tx.paymentCardId !== filter.paymentCardId) {
        return false;
      }
    }

    if (filter.recurring === 'recurring_only' && tx.billingMonth === null) {
      return false;
    }
    if (filter.recurring === 'non_recurring_only' && tx.billingMonth !== null) {
      return false;
    }

    if (filter.minAmount !== null && tx.amount < filter.minAmount) {
      return false;
    }
    if (filter.maxAmount !== null && tx.amount > filter.maxAmount) {
      return false;
    }

    if (normalizedKeyword !== '') {
      const cardName =
        tx.paymentCardId !== null ? (cardById.get(tx.paymentCardId)?.name ?? '') : '';
      const groupName = groupInfo?.name ?? '';
      const haystack = [tx.note, tx.category, groupName, cardName];
      const matched = haystack.some((field) =>
        normalizeSearchText(field).includes(normalizedKeyword),
      );
      if (!matched) {
        return false;
      }
    }

    return true;
  });
}

/**
 * 指定された並び順で収支明細をソートした新しい配列を返す。
 */
export function sortTransactions(
  transactions: readonly FinanceTransactionRecord[],
  sort: TransactionSortOption,
): FinanceTransactionRecord[] {
  const copy = [...transactions];
  copy.sort((a, b) => {
    switch (sort) {
      case 'date_desc':
        return b.date.localeCompare(a.date) || b.id - a.id;
      case 'date_asc':
        return a.date.localeCompare(b.date) || a.id - b.id;
      case 'amount_desc':
        return b.amount - a.amount || b.date.localeCompare(a.date) || b.id - a.id;
      case 'amount_asc':
        return a.amount - b.amount || b.date.localeCompare(a.date) || b.id - a.id;
    }
  });
  return copy;
}

/**
 * フィルタリングとソートを一括適用する。
 */
export function applyTransactionFilters(
  transactions: readonly FinanceTransactionRecord[],
  filter: TransactionFilterState,
  context: TransactionFilterContext,
): FinanceTransactionRecord[] {
  const filtered = filterTransactions(transactions, filter, context);
  return sortTransactions(filtered, filter.sort);
}

/**
 * 明細配列から件数・支出合計・収入合計を集計する。
 */
export function summarizeTransactions(
  transactions: readonly FinanceTransactionRecord[],
): TransactionSummary {
  let expenseTotal = 0;
  let incomeTotal = 0;
  for (const tx of transactions) {
    if (tx.type === 'expense') {
      expenseTotal += tx.amount;
    } else {
      incomeTotal += tx.amount;
    }
  }
  return {
    count: transactions.length,
    expenseTotal,
    incomeTotal,
  };
}

/**
 * 所持カード選択時の連動制御（カード選択時は支払い方法を credit_card に揃える）。
 */
export function applyCardSelection(
  state: TransactionFilterState,
  paymentCardId: number | null,
): TransactionFilterState {
  if (paymentCardId !== null) {
    return {
      ...state,
      paymentMethod: 'credit_card',
      paymentCardId,
    };
  }
  return {
    ...state,
    paymentCardId: null,
  };
}

/**
 * 支払い方法変更時の連動制御（credit_card 以外に変更した場合はカード選択をクリアする）。
 */
export function applyPaymentMethodChange(
  state: TransactionFilterState,
  paymentMethod: PaymentMethodFilter,
): TransactionFilterState {
  if (paymentMethod !== 'credit_card') {
    return {
      ...state,
      paymentMethod,
      paymentCardId: null,
    };
  }
  return {
    ...state,
    paymentMethod,
  };
}

/**
 * 収支区分変更時の連動制御（新しい区分に属さないグループ・カテゴリ選択をクリアする）。
 */
export function applyTypeChange(
  state: TransactionFilterState,
  type: TransactionTypeFilter,
  context: TransactionFilterContext,
): TransactionFilterState {
  const targetGroups =
    type === 'expense'
      ? context.expenseGroups
      : type === 'income'
        ? context.incomeGroups
        : [...context.expenseGroups, ...context.incomeGroups];

  const validGroupIds = new Set(targetGroups.map((g) => g.id));
  const nextGroupId =
    state.categoryGroupId !== null && validGroupIds.has(state.categoryGroupId)
      ? state.categoryGroupId
      : null;

  const candidateGroups =
    nextGroupId !== null
      ? targetGroups.filter((g) => g.id === nextGroupId)
      : targetGroups;
  const validCategoryNames = new Set(
    candidateGroups.flatMap((g) => g.categories.map((c) => c.name)),
  );
  const nextCategory =
    state.category !== null && validCategoryNames.has(state.category)
      ? state.category
      : null;

  return {
    ...state,
    type,
    categoryGroupId: nextGroupId,
    category: nextCategory,
  };
}

/**
 * カテゴリグループ変更時の連動制御（選択中カテゴリが新グループ配下になければクリアする）。
 */
export function applyCategoryGroupChange(
  state: TransactionFilterState,
  categoryGroupId: number | null,
  context: TransactionFilterContext,
): TransactionFilterState {
  if (categoryGroupId === null) {
    return {
      ...state,
      categoryGroupId: null,
    };
  }

  const allGroups = [...context.expenseGroups, ...context.incomeGroups];
  const group = allGroups.find((g) => g.id === categoryGroupId);
  const validCategoryNames = new Set(group?.categories.map((c) => c.name) ?? []);
  const nextCategory =
    state.category !== null && validCategoryNames.has(state.category)
      ? state.category
      : null;

  return {
    ...state,
    categoryGroupId,
    category: nextCategory,
  };
}

/**
 * 現在のフィルタ状態から「適用中フィルターチップ」一覧を構築する。
 */
export function buildActiveFilterChips(
  state: TransactionFilterState,
  context: TransactionFilterContext,
): ActiveFilterChip[] {
  const { groupById, cardById } = buildLookupMaps(context);
  const chips: ActiveFilterChip[] = [];

  if (state.type !== 'all') {
    chips.push({
      key: 'type',
      label: `種別: ${state.type === 'expense' ? '支出' : '収入'}`,
    });
  }

  const trimmedKeyword = state.keyword.trim();
  if (trimmedKeyword !== '') {
    chips.push({
      key: 'keyword',
      label: `キーワード: ${trimmedKeyword}`,
    });
  }

  if (state.categoryGroupId !== null) {
    const groupName = groupById.get(state.categoryGroupId)?.name ?? '不明なグループ';
    chips.push({
      key: 'categoryGroupId',
      label: `グループ: ${groupName}`,
    });
  }

  if (state.category !== null && state.category !== '') {
    chips.push({
      key: 'category',
      label: `カテゴリ: ${state.category}`,
    });
  }

  if (state.paymentCardId !== null) {
    const cardName = cardById.get(state.paymentCardId)?.name ?? '不明なカード';
    chips.push({
      key: 'paymentCardId',
      label: `カード: ${cardName}`,
    });
  } else if (state.paymentMethod !== 'all') {
    chips.push({
      key: 'paymentMethod',
      label: `支払: ${PAYMENT_METHOD_FILTER_LABELS[state.paymentMethod]}`,
    });
  }

  if (state.recurring === 'recurring_only') {
    chips.push({
      key: 'recurring',
      label: '区分: 固定費のみ',
    });
  } else if (state.recurring === 'non_recurring_only') {
    chips.push({
      key: 'recurring',
      label: '区分: 通常明細のみ',
    });
  }

  if (state.minAmount !== null && state.maxAmount !== null) {
    chips.push({
      key: 'amountRange',
      label: `金額: ${formatYen(state.minAmount)}〜${formatYen(state.maxAmount)}`,
    });
  } else if (state.minAmount !== null) {
    chips.push({
      key: 'amountRange',
      label: `金額: ${formatYen(state.minAmount)}以上`,
    });
  } else if (state.maxAmount !== null) {
    chips.push({
      key: 'amountRange',
      label: `金額: ${formatYen(state.maxAmount)}以下`,
    });
  }

  if (state.sort !== 'date_desc') {
    chips.push({
      key: 'sort',
      label: `並び順: ${TRANSACTION_SORT_LABELS[state.sort]}`,
    });
  }

  return chips;
}

/**
 * 指定キーのフィルタ条件を個別解除した新しい状態を返す。
 */
export function removeFilter(
  state: TransactionFilterState,
  key: FilterChipKey,
): TransactionFilterState {
  switch (key) {
    case 'type':
      return { ...state, type: 'all' };
    case 'keyword':
      return { ...state, keyword: '' };
    case 'categoryGroupId':
      return { ...state, categoryGroupId: null };
    case 'category':
      return { ...state, category: null };
    case 'paymentMethod':
      return { ...state, paymentMethod: 'all', paymentCardId: null };
    case 'paymentCardId':
      return { ...state, paymentCardId: null, paymentMethod: 'all' };
    case 'recurring':
      return { ...state, recurring: 'all' };
    case 'amountRange':
      return { ...state, minAmount: null, maxAmount: null };
    case 'sort':
      return { ...state, sort: 'date_desc' };
  }
}

/**
 * すべてのフィルタ条件を初期状態に戻す。
 */
export function clearAllFilters(): TransactionFilterState {
  return { ...DEFAULT_TRANSACTION_FILTER_STATE };
}
