import { describe, expect, it } from 'vitest';
import type { FinanceTransactionRecord } from '@/lib/finance';
import type { CategoryGroupWithCategories } from '@/lib/financeCategories';
import type { PaymentCardRecord } from '@/lib/paymentCards';
import {
  DEFAULT_TRANSACTION_FILTER_STATE,
  applyCardSelection,
  applyCategoryGroupChange,
  applyPaymentMethodChange,
  applyTransactionFilters,
  applyTypeChange,
  buildActiveFilterChips,
  clearAllFilters,
  filterTransactions,
  normalizeSearchText,
  removeFilter,
  sortTransactions,
  summarizeTransactions,
  type TransactionFilterContext,
  type TransactionFilterState,
} from '@/lib/transactionFilters';

const NOW = '2026-12-01T00:00:00.000Z';

const expenseGroups: CategoryGroupWithCategories[] = [
  {
    id: 1,
    type: 'expense',
    name: '生活費',
    sortOrder: 1,
    createdAt: NOW,
    categories: [
      {
        id: 101,
        type: 'expense',
        groupId: 1,
        name: '食費',
        colorKey: 'emerald',
        sortOrder: 1,
        createdAt: NOW,
        transactionCount: 0,
        recurringCount: 0,
        usageCount: 0,
      },
      {
        id: 102,
        type: 'expense',
        groupId: 1,
        name: '日用品',
        colorKey: 'emerald',
        sortOrder: 2,
        createdAt: NOW,
        transactionCount: 0,
        recurringCount: 0,
        usageCount: 0,
      },
    ],
  },
  {
    id: 2,
    type: 'expense',
    name: '固定・住居',
    sortOrder: 2,
    createdAt: NOW,
    categories: [
      {
        id: 103,
        type: 'expense',
        groupId: 2,
        name: '住居・光熱通信',
        colorKey: 'sky',
        sortOrder: 1,
        createdAt: NOW,
        transactionCount: 0,
        recurringCount: 0,
        usageCount: 0,
      },
    ],
  },
];

const incomeGroups: CategoryGroupWithCategories[] = [
  {
    id: 10,
    type: 'income',
    name: '基本収入',
    sortOrder: 1,
    createdAt: NOW,
    categories: [
      {
        id: 201,
        type: 'income',
        groupId: 10,
        name: '給与',
        colorKey: 'teal',
        sortOrder: 1,
        createdAt: NOW,
        transactionCount: 0,
        recurringCount: 0,
        usageCount: 0,
      },
    ],
  },
];

const paymentCards: PaymentCardRecord[] = [
  {
    id: 1,
    name: 'ANAアメックスゴールド',
    issuer: 'amex',
    isActive: true,
    sortOrder: 1,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 2,
    name: '楽天カード',
    issuer: 'rakuten',
    isActive: false,
    sortOrder: 2,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const context: TransactionFilterContext = {
  expenseGroups,
  incomeGroups,
  paymentCards,
};

const transactions: FinanceTransactionRecord[] = [
  {
    id: 1,
    type: 'expense',
    amount: 1200,
    category: '食費',
    date: '2026-12-05',
    note: 'Starbucks 渋谷店',
    paymentMethod: 'credit_card',
    paymentCardId: 1,
    recurringId: null,
    billingMonth: null,
    createdAt: NOW,
  },
  {
    id: 2,
    type: 'expense',
    amount: 85000,
    category: '住居・光熱通信',
    date: '2026-12-01',
    note: '家賃引き落とし',
    paymentMethod: 'bank_transfer',
    paymentCardId: null,
    recurringId: 5,
    billingMonth: '2026-12',
    createdAt: NOW,
  },
  {
    id: 3,
    type: 'expense',
    amount: 4500,
    category: '日用品',
    date: '2026-12-10',
    note: 'ＡＭＡＺＯＮ 日用品まとめ買い',
    paymentMethod: 'credit_card',
    paymentCardId: 2,
    recurringId: null,
    billingMonth: null,
    createdAt: NOW,
  },
  {
    id: 4,
    type: 'expense',
    amount: 500,
    category: '食費',
    date: '2026-12-10',
    note: '自販機',
    paymentMethod: null,
    paymentCardId: null,
    recurringId: null,
    billingMonth: null,
    createdAt: NOW,
  },
  {
    id: 5,
    type: 'income',
    amount: 320000,
    category: '給与',
    date: '2026-12-25',
    note: '12月分給与',
    paymentMethod: null,
    paymentCardId: null,
    recurringId: null,
    billingMonth: null,
    createdAt: NOW,
  },
];

function makeFilter(
  overrides: Partial<TransactionFilterState>,
): TransactionFilterState {
  return {
    ...DEFAULT_TRANSACTION_FILTER_STATE,
    ...overrides,
  };
}

describe('normalizeSearchText', () => {
  it('NFKC 正規化・前後空白除去・小文字化を行う', () => {
    expect(normalizeSearchText('  ＡＭＡＺＯＮ　123 ')).toBe('amazon 123');
    expect(normalizeSearchText('ｱﾅｱﾒｯｸｽ')).toBe('アナアメックス');
  });
});

describe('filterTransactions', () => {
  it('初期状態ではすべての明細を返す', () => {
    const result = filterTransactions(
      transactions,
      DEFAULT_TRANSACTION_FILTER_STATE,
      context,
    );
    expect(result.map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('収支区分で絞り込める', () => {
    expect(
      filterTransactions(transactions, makeFilter({ type: 'expense' }), context).map(
        (t) => t.id,
      ),
    ).toEqual([1, 2, 3, 4]);
    expect(
      filterTransactions(transactions, makeFilter({ type: 'income' }), context).map(
        (t) => t.id,
      ),
    ).toEqual([5]);
  });

  it('キーワード検索で NFKC 正規化・大文字小文字無視によりメモ・カテゴリ・グループ・カード名を横断検索できる', () => {
    // 全角英字メモを半角小文字で検索
    expect(
      filterTransactions(
        transactions,
        makeFilter({ keyword: 'amazon' }),
        context,
      ).map((t) => t.id),
    ).toEqual([3]);

    // 大文字混在メモを全角で検索
    expect(
      filterTransactions(
        transactions,
        makeFilter({ keyword: 'ＳＴＡＲＢＵＣＫＳ' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1]);

    // カテゴリグループ名で検索
    expect(
      filterTransactions(
        transactions,
        makeFilter({ keyword: '生活費' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 3, 4]);

    // カード名（半角カナ入力）で検索
    expect(
      filterTransactions(
        transactions,
        makeFilter({ keyword: 'ｱﾒｯｸｽ' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1]);
  });

  it('カテゴリグループ・カテゴリで絞り込める', () => {
    expect(
      filterTransactions(
        transactions,
        makeFilter({ categoryGroupId: 1 }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 3, 4]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ categoryGroupId: 1, category: '食費' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 4]);
  });

  it('支払い方法（unset 含む）と所持カードで絞り込める', () => {
    expect(
      filterTransactions(
        transactions,
        makeFilter({ paymentMethod: 'credit_card' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 3]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ paymentMethod: 'unset' }),
        context,
      ).map((t) => t.id),
    ).toEqual([4, 5]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ paymentMethod: 'credit_card', paymentCardId: 2 }),
        context,
      ).map((t) => t.id),
    ).toEqual([3]);
  });

  it('固定費区分（固定費のみ / 通常明細のみ）で絞り込める', () => {
    expect(
      filterTransactions(
        transactions,
        makeFilter({ recurring: 'recurring_only' }),
        context,
      ).map((t) => t.id),
    ).toEqual([2]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ recurring: 'non_recurring_only' }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 3, 4, 5]);
  });

  it('金額範囲（最小・最大・両方）で絞り込める', () => {
    expect(
      filterTransactions(
        transactions,
        makeFilter({ minAmount: 4500 }),
        context,
      ).map((t) => t.id),
    ).toEqual([2, 3, 5]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ maxAmount: 1200 }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 4]);

    expect(
      filterTransactions(
        transactions,
        makeFilter({ minAmount: 1000, maxAmount: 5000 }),
        context,
      ).map((t) => t.id),
    ).toEqual([1, 3]);
  });

  it('複合条件（種別 + グループ + カード + 金額範囲）で絞り込める', () => {
    const result = filterTransactions(
      transactions,
      makeFilter({
        type: 'expense',
        categoryGroupId: 1,
        paymentMethod: 'credit_card',
        paymentCardId: 1,
        minAmount: 1000,
        maxAmount: 3000,
        recurring: 'non_recurring_only',
      }),
      context,
    );
    expect(result.map((t) => t.id)).toEqual([1]);
  });
});

describe('sortTransactions', () => {
  it('4 種類のソート順を正しく適用する', () => {
    expect(sortTransactions(transactions, 'date_desc').map((t) => t.id)).toEqual([
      5, 4, 3, 1, 2,
    ]);
    expect(sortTransactions(transactions, 'date_asc').map((t) => t.id)).toEqual([
      2, 1, 3, 4, 5,
    ]);
    expect(sortTransactions(transactions, 'amount_desc').map((t) => t.id)).toEqual([
      5, 2, 3, 1, 4,
    ]);
    expect(sortTransactions(transactions, 'amount_asc').map((t) => t.id)).toEqual([
      4, 1, 3, 2, 5,
    ]);
  });

  it('applyTransactionFilters で絞り込み後にソートが適用される', () => {
    const result = applyTransactionFilters(
      transactions,
      makeFilter({ type: 'expense', sort: 'amount_desc' }),
      context,
    );
    expect(result.map((t) => t.id)).toEqual([2, 3, 1, 4]);
  });
});

describe('summarizeTransactions', () => {
  it('件数・支出合計・収入合計を正確に集計する', () => {
    expect(summarizeTransactions(transactions)).toEqual({
      count: 5,
      expenseTotal: 1200 + 85000 + 4500 + 500,
      incomeTotal: 320000,
    });

    const expensesOnly = filterTransactions(
      transactions,
      makeFilter({ type: 'expense', categoryGroupId: 1 }),
      context,
    );
    expect(summarizeTransactions(expensesOnly)).toEqual({
      count: 3,
      expenseTotal: 1200 + 4500 + 500,
      incomeTotal: 0,
    });
  });
});

describe('連動制御ヘルパー', () => {
  it('所持カード選択で支払い方法が credit_card に揃い、credit_card 以外への変更でカードがクリアされる', () => {
    const withCard = applyCardSelection(DEFAULT_TRANSACTION_FILTER_STATE, 1);
    expect(withCard.paymentMethod).toBe('credit_card');
    expect(withCard.paymentCardId).toBe(1);

    const switchedToCash = applyPaymentMethodChange(withCard, 'cash');
    expect(switchedToCash.paymentMethod).toBe('cash');
    expect(switchedToCash.paymentCardId).toBeNull();

    const keptCreditCard = applyPaymentMethodChange(withCard, 'credit_card');
    expect(keptCreditCard.paymentCardId).toBe(1);
  });

  it('種別変更やグループ変更で不整合なグループ・カテゴリがクリアされる', () => {
    const state = makeFilter({
      type: 'expense',
      categoryGroupId: 1,
      category: '食費',
    });

    const changedToIncome = applyTypeChange(state, 'income', context);
    expect(changedToIncome.categoryGroupId).toBeNull();
    expect(changedToIncome.category).toBeNull();

    const changedGroup = applyCategoryGroupChange(state, 2, context);
    expect(changedGroup.categoryGroupId).toBe(2);
    expect(changedGroup.category).toBeNull();
  });
});

describe('buildActiveFilterChips / removeFilter / clearAllFilters', () => {
  it('初期状態ではチップが空配列になる', () => {
    expect(buildActiveFilterChips(DEFAULT_TRANSACTION_FILTER_STATE, context)).toEqual(
      [],
    );
  });

  it('適用中条件からチップを生成し、個別解除とすべてクリアが動作する', () => {
    const state = makeFilter({
      type: 'expense',
      keyword: 'スターバックス',
      categoryGroupId: 1,
      category: '食費',
      paymentMethod: 'credit_card',
      paymentCardId: 1,
      recurring: 'recurring_only',
      minAmount: 3000,
      sort: 'amount_desc',
    });

    const chips = buildActiveFilterChips(state, context);
    expect(chips).toEqual([
      { key: 'type', label: '種別: 支出' },
      { key: 'keyword', label: 'キーワード: スターバックス' },
      { key: 'categoryGroupId', label: 'グループ: 生活費' },
      { key: 'category', label: 'カテゴリ: 食費' },
      { key: 'paymentCardId', label: 'カード: ANAアメックスゴールド' },
      { key: 'recurring', label: '区分: 固定費のみ' },
      { key: 'amountRange', label: '金額: ¥3,000以上' },
      { key: 'sort', label: '並び順: 金額の大きい順' },
    ]);

    const afterRemoveCard = removeFilter(state, 'paymentCardId');
    expect(afterRemoveCard.paymentCardId).toBeNull();
    expect(afterRemoveCard.paymentMethod).toBe('all');

    const afterRemoveSort = removeFilter(afterRemoveCard, 'sort');
    expect(afterRemoveSort.sort).toBe('date_desc');

    const cleared = clearAllFilters();
    expect(cleared).toEqual(DEFAULT_TRANSACTION_FILTER_STATE);
    expect(buildActiveFilterChips(cleared, context)).toEqual([]);
  });

  it('金額範囲の最大のみ・最小最大両方のチップ表記が正しい', () => {
    expect(
      buildActiveFilterChips(makeFilter({ maxAmount: 5000 }), context),
    ).toEqual([{ key: 'amountRange', label: '金額: ¥5,000以下' }]);

    expect(
      buildActiveFilterChips(
        makeFilter({ minAmount: 1000, maxAmount: 5000 }),
        context,
      ),
    ).toEqual([{ key: 'amountRange', label: '金額: ¥1,000〜¥5,000' }]);
  });

  it('カード未指定で支払い方法のみ指定した場合は支払チップが表示される', () => {
    expect(
      buildActiveFilterChips(makeFilter({ paymentMethod: 'unset' }), context),
    ).toEqual([{ key: 'paymentMethod', label: '支払: 未指定' }]);
  });
});
