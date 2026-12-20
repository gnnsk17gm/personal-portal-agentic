'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import {
  bulkCreateTransactions,
  classifyAmexImportRows,
  createRecurringExpense,
  createTransaction,
  deleteRecurringExpense,
  deleteTransaction,
  toggleRecurringExpenseActive,
  updateRecurringExpense,
  updateTransaction,
  upsertMonthlyBudget,
  type BulkCreateTransactionItem,
  type ClassifiedAmexRow,
} from '@/lib/finance';
import {
  createCategoryGroup,
  createFinanceCategory,
  deleteCategoryGroup,
  deleteFinanceCategory,
  reorderCategoriesInGroup,
  reorderCategoryGroups,
  updateCategoryGroup,
  updateFinanceCategory,
} from '@/lib/financeCategories';
import {
  isValidPaymentMethod,
  isValidRecurringFrequency,
  isValidTransactionType,
  type CardIssuer,
  type PaymentMethod,
  type RecurringFrequency,
  type TransactionType,
} from '@/lib/finance-constants';
import {
  createCategoryRule,
  deleteCategoryRule,
  updateCategoryRule,
} from '@/lib/categoryRules';
import {
  createPaymentCard,
  deletePaymentCard,
  togglePaymentCardActive,
  updatePaymentCard,
} from '@/lib/paymentCards';
import {
  FINANCE_ANALYTICS_TILES_COOKIE,
  FINANCE_ANALYTICS_TILES_MAX_AGE,
  sanitizeFinanceAnalyticsTiles,
  serializeFinanceAnalyticsTiles,
  type FinanceAnalyticsTileId,
} from '@/lib/financeAnalyticsTiles';

export interface FinanceActionResult {
  ok: boolean;
  error: string | null;
}

export interface FinanceFormState {
  ok: boolean;
  error: string | null;
  nonce: number;
}

function parseStrictInt(raw: FormDataEntryValue | null): number {
  if (typeof raw !== 'string') return Number.NaN;
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return Number.NaN;
  return Number.parseInt(trimmed, 10);
}

function parseOptionalPaymentMethod(raw: FormDataEntryValue | null): PaymentMethod | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  return isValidPaymentMethod(trimmed) ? trimmed : null;
}

function parseOptionalPositiveInt(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return parsed > 0 ? parsed : null;
}

function revalidateFinance(): void {
  revalidatePath('/finance');
}

export async function createTransactionAction(
  prev: FinanceFormState,
  formData: FormData,
): Promise<FinanceFormState> {
  const rawType = formData.get('type');
  const rawCategory = formData.get('category');
  const rawDate = formData.get('date');
  const rawNote = formData.get('note');
  const amount = parseStrictInt(formData.get('amount'));
  const paymentMethod = parseOptionalPaymentMethod(formData.get('paymentMethod'));
  const paymentCardId = parseOptionalPositiveInt(formData.get('paymentCardId'));

  const type = typeof rawType === 'string' && isValidTransactionType(rawType) ? rawType : null;
  if (!type) {
    return { ok: false, error: '収支種別が不正です', nonce: prev.nonce + 1 };
  }

  try {
    createTransaction({
      type,
      amount,
      category: typeof rawCategory === 'string' ? rawCategory : '',
      date: typeof rawDate === 'string' ? rawDate : '',
      note: typeof rawNote === 'string' ? rawNote : '',
      paymentMethod,
      paymentCardId,
    });
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '収支の登録に失敗しました',
      nonce: prev.nonce + 1,
    };
  }

  revalidateFinance();
  return { ok: true, error: null, nonce: prev.nonce + 1 };
}

export async function updateTransactionAction(
  id: number,
  input: {
    type?: TransactionType;
    amount: number;
    category: string;
    date: string;
    note: string;
    paymentMethod?: PaymentMethod | null;
    paymentCardId?: number | null;
  },
): Promise<FinanceActionResult> {
  try {
    const updated = updateTransaction(id, input);
    if (!updated) {
      return { ok: false, error: '対象の明細が見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '明細の更新に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export async function deleteTransactionAction(id: number): Promise<FinanceActionResult> {
  try {
    const deleted = deleteTransaction(id);
    if (!deleted) {
      return { ok: false, error: '対象の明細が見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '明細の削除に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export async function upsertMonthlyBudgetAction(
  month: string,
  amount: number,
): Promise<FinanceActionResult> {
  try {
    upsertMonthlyBudget(month, amount);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '月間予算の保存に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export async function createRecurringExpenseAction(
  prev: FinanceFormState,
  formData: FormData,
): Promise<FinanceFormState> {
  const rawTitle = formData.get('title');
  const rawCategory = formData.get('category');
  const rawFrequency = formData.get('frequency');
  const amount = parseStrictInt(formData.get('amount'));
  const dayOfMonth = parseStrictInt(formData.get('dayOfMonth'));
  const paymentMethod = parseOptionalPaymentMethod(formData.get('paymentMethod'));
  const paymentCardId = parseOptionalPositiveInt(formData.get('paymentCardId'));
  const frequency: RecurringFrequency =
    typeof rawFrequency === 'string' && isValidRecurringFrequency(rawFrequency)
      ? rawFrequency
      : 'monthly';
  const monthOfYear =
    frequency === 'yearly' ? parseStrictInt(formData.get('monthOfYear')) : null;

  try {
    createRecurringExpense({
      title: typeof rawTitle === 'string' ? rawTitle : '',
      amount,
      category: typeof rawCategory === 'string' ? rawCategory : '',
      frequency,
      monthOfYear,
      dayOfMonth,
      paymentMethod,
      paymentCardId,
    });
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '固定費の登録に失敗しました',
      nonce: prev.nonce + 1,
    };
  }

  revalidateFinance();
  return { ok: true, error: null, nonce: prev.nonce + 1 };
}

export async function updateRecurringExpenseAction(
  id: number,
  input: {
    title: string;
    amount: number;
    category: string;
    frequency?: RecurringFrequency;
    monthOfYear?: number | null;
    dayOfMonth: number;
    paymentMethod?: PaymentMethod | null;
    paymentCardId?: number | null;
    isActive?: boolean;
  },
): Promise<FinanceActionResult> {
  try {
    const updated = updateRecurringExpense(id, input);
    if (!updated) {
      return { ok: false, error: '対象の固定費が見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '固定費の更新に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export async function toggleRecurringExpenseAction(
  id: number,
  isActive?: boolean,
): Promise<FinanceActionResult> {
  try {
    const updated = toggleRecurringExpenseActive(id, isActive);
    if (!updated) {
      return { ok: false, error: '対象の固定費が見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '固定費の状態切替に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export async function deleteRecurringExpenseAction(id: number): Promise<FinanceActionResult> {
  try {
    const deleted = deleteRecurringExpense(id);
    if (!deleted) {
      return { ok: false, error: '対象の固定費が見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '固定費の削除に失敗しました',
    };
  }

  revalidateFinance();
  return { ok: true, error: null };
}

export interface PreviewCardCsvResult {
  ok: boolean;
  rows: ClassifiedAmexRow[];
  error: string | null;
}

export type PreviewAmexCsvResult = PreviewCardCsvResult;

export interface ImportCardTransactionsResult {
  ok: boolean;
  insertedCount: number;
  months: string[];
  error: string | null;
}

export type ImportAmexTransactionsResult = ImportCardTransactionsResult;

interface RawPreviewRow {
  rowIndex: number;
  date: string;
  note: string;
  amount: number;
}

function isRawPreviewRow(value: unknown): value is RawPreviewRow {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.rowIndex === 'number' &&
    Number.isInteger(obj.rowIndex) &&
    typeof obj.date === 'string' &&
    typeof obj.note === 'string' &&
    typeof obj.amount === 'number' &&
    Number.isSafeInteger(obj.amount)
  );
}

function isBulkCreateItem(value: unknown): value is BulkCreateTransactionItem {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.date === 'string' &&
    typeof obj.amount === 'number' &&
    Number.isSafeInteger(obj.amount) &&
    typeof obj.category === 'string' &&
    typeof obj.note === 'string'
  );
}

export async function previewCardCsvAction(
  rawRows: unknown,
): Promise<PreviewCardCsvResult> {
  if (!Array.isArray(rawRows) || !rawRows.every(isRawPreviewRow)) {
    return { ok: false, rows: [], error: 'プレビューデータの形式が不正です' };
  }

  try {
    const classified = classifyAmexImportRows(rawRows);
    return { ok: true, rows: classified, error: null };
  } catch (e) {
    return {
      ok: false,
      rows: [],
      error: e instanceof Error ? e.message : 'プレビューの生成に失敗しました',
    };
  }
}

export async function previewAmexCsvAction(
  rawRows: unknown,
): Promise<PreviewAmexCsvResult> {
  return previewCardCsvAction(rawRows);
}

export async function importCardTransactionsAction(
  rawItems: unknown,
  paymentCardId?: number | null,
): Promise<ImportCardTransactionsResult> {
  if (!Array.isArray(rawItems) || !rawItems.every(isBulkCreateItem)) {
    return {
      ok: false,
      insertedCount: 0,
      months: [],
      error: '登録データの形式が不正です',
    };
  }

  if (rawItems.length === 0) {
    return {
      ok: false,
      insertedCount: 0,
      months: [],
      error: '取り込む明細を1件以上選択してください',
    };
  }

  const normalizedCardId =
    paymentCardId === undefined || paymentCardId === null ? null : paymentCardId;
  if (normalizedCardId !== null && (!Number.isInteger(normalizedCardId) || normalizedCardId <= 0)) {
    return {
      ok: false,
      insertedCount: 0,
      months: [],
      error: '選択されたカードIDが不正です',
    };
  }

  try {
    const inserted = bulkCreateTransactions(rawItems, undefined, {
      paymentMethod: 'credit_card',
      paymentCardId: normalizedCardId,
    });
    const months = Array.from(new Set(inserted.map((tx) => tx.date.slice(0, 7)))).sort();
    revalidateFinance();
    revalidatePath('/');
    return {
      ok: true,
      insertedCount: inserted.length,
      months,
      error: null,
    };
  } catch (e) {
    return {
      ok: false,
      insertedCount: 0,
      months: [],
      error: e instanceof Error ? e.message : '一括登録に失敗しました',
    };
  }
}

export async function importAmexTransactionsAction(
  rawItems: unknown,
  paymentCardId?: number | null,
): Promise<ImportAmexTransactionsResult> {
  return importCardTransactionsAction(rawItems, paymentCardId);
}

// ---------------------------------------------------------------------------
// カテゴリグループ & カテゴリ管理 Server Actions
// ---------------------------------------------------------------------------

function revalidateFinanceAndHome(): void {
  revalidatePath('/finance');
  revalidatePath('/');
}

export async function createCategoryGroupAction(input: {
  type: TransactionType;
  name: string;
}): Promise<FinanceActionResult> {
  try {
    createCategoryGroup(input);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリグループの作成に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function updateCategoryGroupAction(
  id: number,
  input: { name: string },
): Promise<FinanceActionResult> {
  try {
    const updated = updateCategoryGroup(id, input);
    if (!updated) {
      return { ok: false, error: '対象のカテゴリグループが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリグループの更新に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function deleteCategoryGroupAction(id: number): Promise<FinanceActionResult> {
  try {
    const deleted = deleteCategoryGroup(id);
    if (!deleted) {
      return { ok: false, error: '対象のカテゴリグループが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリグループの削除に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function reorderCategoryGroupsAction(
  type: TransactionType,
  orderedGroupIds: number[],
): Promise<FinanceActionResult> {
  try {
    reorderCategoryGroups(type, orderedGroupIds);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリグループの並び替えに失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function createFinanceCategoryAction(input: {
  groupId: number;
  name: string;
  colorKey: string;
}): Promise<FinanceActionResult> {
  try {
    createFinanceCategory(input);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリの作成に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function updateFinanceCategoryAction(
  id: number,
  input: { groupId?: number; name?: string; colorKey?: string },
): Promise<FinanceActionResult> {
  try {
    const updated = updateFinanceCategory(id, input);
    if (!updated) {
      return { ok: false, error: '対象のカテゴリが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリの更新に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function deleteFinanceCategoryAction(
  id: number,
  migrateToCategoryId?: number | null,
): Promise<FinanceActionResult> {
  try {
    const deleted = deleteFinanceCategory(id, { migrateToCategoryId });
    if (!deleted) {
      return { ok: false, error: '対象のカテゴリが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリの削除に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function reorderCategoriesInGroupAction(
  groupId: number,
  orderedCategoryIds: number[],
): Promise<FinanceActionResult> {
  try {
    reorderCategoriesInGroup(groupId, orderedCategoryIds);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カテゴリの並び替えに失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

// ---------------------------------------------------------------------------
// 所持カードマスタ管理 Server Actions
// ---------------------------------------------------------------------------

export async function createPaymentCardAction(input: {
  name: string;
  issuer: CardIssuer;
  isActive?: boolean;
}): Promise<FinanceActionResult> {
  try {
    createPaymentCard(input);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カードの登録に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function updatePaymentCardAction(
  id: number,
  input: {
    name: string;
    issuer: CardIssuer;
    isActive?: boolean;
  },
): Promise<FinanceActionResult> {
  try {
    const updated = updatePaymentCard(id, input);
    if (!updated) {
      return { ok: false, error: '対象のカードが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カードの更新に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function togglePaymentCardActiveAction(
  id: number,
  isActive?: boolean,
): Promise<FinanceActionResult> {
  try {
    const updated = togglePaymentCardActive(id, isActive);
    if (!updated) {
      return { ok: false, error: '対象のカードが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カードの状態切替に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function deletePaymentCardAction(id: number): Promise<FinanceActionResult> {
  try {
    const deleted = deletePaymentCard(id);
    if (!deleted) {
      return { ok: false, error: '対象のカードが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'カードの削除に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

// ---------------------------------------------------------------------------
// 自動振り分けルールマスタ管理 Server Actions
// ---------------------------------------------------------------------------

export async function createCategoryRuleAction(input: {
  keyword: string;
  category: string;
}): Promise<FinanceActionResult> {
  try {
    createCategoryRule(input);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '振り分けルールの登録に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function updateCategoryRuleAction(
  id: number,
  input: {
    keyword: string;
    category: string;
  },
): Promise<FinanceActionResult> {
  try {
    const updated = updateCategoryRule(id, input);
    if (!updated) {
      return { ok: false, error: '対象の振り分けルールが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '振り分けルールの更新に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function deleteCategoryRuleAction(id: number): Promise<FinanceActionResult> {
  try {
    const deleted = deleteCategoryRule(id);
    if (!deleted) {
      return { ok: false, error: '対象の振り分けルールが見つかりませんでした' };
    }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : '振り分けルールの削除に失敗しました',
    };
  }

  revalidateFinanceAndHome();
  return { ok: true, error: null };
}

export async function updateFinanceAnalyticsTilesAction(
  tileIds: FinanceAnalyticsTileId[],
): Promise<FinanceAnalyticsTileId[]> {
  const sanitized = sanitizeFinanceAnalyticsTiles(tileIds);
  const cookieStore = await cookies();
  cookieStore.set(
    FINANCE_ANALYTICS_TILES_COOKIE,
    serializeFinanceAnalyticsTiles(sanitized),
    {
      path: '/',
      maxAge: FINANCE_ANALYTICS_TILES_MAX_AGE,
      sameSite: 'lax',
    },
  );
  revalidatePath('/finance');
  revalidatePath('/finance/analytics');
  return sanitized;
}
