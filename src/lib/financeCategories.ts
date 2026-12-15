import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { getDb, type AppDb } from '@/db';
import {
  categoryRules,
  financeCategories,
  financeCategoryGroups,
  financeTransactions,
  recurringExpenses,
} from '@/db/schema';
import {
  DEFAULT_CATEGORY_COLOR_KEY,
  DEFAULT_CATEGORY_SEED_GROUPS,
  MAX_CATEGORY_GROUP_NAME_LENGTH,
  MAX_CATEGORY_NAME_LENGTH,
  isValidTransactionType,
  normalizeCategoryColorKey,
  type TransactionType,
} from '@/lib/finance-constants';

export type FinanceCategoryGroupRecord = typeof financeCategoryGroups.$inferSelect;
export type FinanceCategoryRecord = typeof financeCategories.$inferSelect;
export type FinanceTransactionLike = {
  type: TransactionType;
  amount: number;
  category: string;
};

export interface FinanceCategoryWithUsage extends FinanceCategoryRecord {
  transactionCount: number;
  recurringCount: number;
  usageCount: number;
}

export interface CategoryGroupWithCategories extends FinanceCategoryGroupRecord {
  categories: FinanceCategoryWithUsage[];
}

export interface FinanceCategoryCatalog {
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  expenseColorMap: Record<string, string>;
  incomeColorMap: Record<string, string>;
  colorMap: Record<string, string>;
}

export interface GroupBreakdownItem {
  groupId: number | null;
  groupName: string;
  colorKey: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface CreateCategoryGroupInput {
  type: TransactionType;
  name: string;
}

export interface UpdateCategoryGroupInput {
  name: string;
}

export interface CreateFinanceCategoryInput {
  groupId: number;
  name: string;
  colorKey: string;
}

export interface UpdateFinanceCategoryInput {
  groupId?: number;
  name?: string;
  colorKey?: string;
}

export interface DeleteFinanceCategoryOptions {
  migrateToCategoryId?: number | null;
}

function validateGroupName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new Error('グループ名を入力してください');
  }
  if (trimmed.length > MAX_CATEGORY_GROUP_NAME_LENGTH) {
    throw new Error(`グループ名は${MAX_CATEGORY_GROUP_NAME_LENGTH}文字以内で入力してください`);
  }
  return trimmed;
}

function validateCategoryName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new Error('カテゴリ名を入力してください');
  }
  if (trimmed.length > MAX_CATEGORY_NAME_LENGTH) {
    throw new Error(`カテゴリ名は${MAX_CATEGORY_NAME_LENGTH}文字以内で入力してください`);
  }
  return trimmed;
}

/**
 * 初回アクセス時（グループテーブルが空のとき）にデフォルトのグループとカテゴリを冪等にシードする。
 */
export function ensureDefaultFinanceCategories(db: AppDb = getDb()): void {
  const existing = db
    .select({ id: financeCategoryGroups.id })
    .from(financeCategoryGroups)
    .limit(1)
    .all();

  if (existing.length > 0) {
    return;
  }

  const now = new Date().toISOString();
  const sortOrderByType: Record<TransactionType, number> = {
    expense: 0,
    income: 0,
  };

  db.transaction((tx) => {
    // トランザクション内でも再チェックして冪等性を保証
    const recheck = tx
      .select({ id: financeCategoryGroups.id })
      .from(financeCategoryGroups)
      .limit(1)
      .all();
    if (recheck.length > 0) {
      return;
    }

    for (const seedGroup of DEFAULT_CATEGORY_SEED_GROUPS) {
      const groupSortOrder = sortOrderByType[seedGroup.type];
      sortOrderByType[seedGroup.type] += 1;

      const insertedGroup = tx
        .insert(financeCategoryGroups)
        .values({
          type: seedGroup.type,
          name: seedGroup.name,
          sortOrder: groupSortOrder,
          createdAt: now,
        })
        .returning()
        .get();

      seedGroup.categories.forEach((cat, idx) => {
        tx.insert(financeCategories)
          .values({
            groupId: insertedGroup.id,
            type: seedGroup.type,
            name: cat.name,
            colorKey: cat.colorKey,
            sortOrder: idx,
            createdAt: now,
          })
          .run();
      });
    }
  });
}

export function listCategoryGroupsWithCategories(
  type: TransactionType,
  db: AppDb = getDb(),
): CategoryGroupWithCategories[] {
  if (!isValidTransactionType(type)) {
    throw new Error('収支種別が不正です');
  }
  ensureDefaultFinanceCategories(db);

  const groups = db
    .select()
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.type, type))
    .orderBy(asc(financeCategoryGroups.sortOrder), asc(financeCategoryGroups.id))
    .all();

  const categories = db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.type, type))
    .orderBy(asc(financeCategories.sortOrder), asc(financeCategories.id))
    .all();

  const txCountRows = db
    .select({
      category: financeTransactions.category,
      count: sql<number>`count(*)`,
    })
    .from(financeTransactions)
    .where(eq(financeTransactions.type, type))
    .groupBy(financeTransactions.category)
    .all();

  const txCountMap = new Map<string, number>();
  for (const row of txCountRows) {
    txCountMap.set(row.category, Number(row.count));
  }

  const recurringCountMap = new Map<string, number>();
  const ruleCountMap = new Map<string, number>();
  if (type === 'expense') {
    const recCountRows = db
      .select({
        category: recurringExpenses.category,
        count: sql<number>`count(*)`,
      })
      .from(recurringExpenses)
      .groupBy(recurringExpenses.category)
      .all();

    for (const row of recCountRows) {
      recurringCountMap.set(row.category, Number(row.count));
    }

    const ruleCountRows = db
      .select({
        category: categoryRules.category,
        count: sql<number>`count(*)`,
      })
      .from(categoryRules)
      .groupBy(categoryRules.category)
      .all();

    for (const row of ruleCountRows) {
      ruleCountMap.set(row.category, Number(row.count));
    }
  }

  const categoriesByGroup = new Map<number, FinanceCategoryWithUsage[]>();
  for (const cat of categories) {
    const transactionCount = txCountMap.get(cat.name) ?? 0;
    const recurringCount = recurringCountMap.get(cat.name) ?? 0;
    const ruleCount = ruleCountMap.get(cat.name) ?? 0;
    const item: FinanceCategoryWithUsage = {
      ...cat,
      transactionCount,
      recurringCount,
      usageCount: transactionCount + recurringCount + ruleCount,
    };
    const list = categoriesByGroup.get(cat.groupId) ?? [];
    list.push(item);
    categoriesByGroup.set(cat.groupId, list);
  }

  return groups.map((group) => ({
    ...group,
    categories: categoriesByGroup.get(group.id) ?? [],
  }));
}

export function getFinanceCategoryCatalog(db: AppDb = getDb()): FinanceCategoryCatalog {
  const expenseGroups = listCategoryGroupsWithCategories('expense', db);
  const incomeGroups = listCategoryGroupsWithCategories('income', db);

  const expenseColorMap: Record<string, string> = {};
  const incomeColorMap: Record<string, string> = {};
  const colorMap: Record<string, string> = {};

  for (const group of incomeGroups) {
    for (const cat of group.categories) {
      incomeColorMap[cat.name] = cat.colorKey;
      colorMap[cat.name] = cat.colorKey;
    }
  }

  for (const group of expenseGroups) {
    for (const cat of group.categories) {
      expenseColorMap[cat.name] = cat.colorKey;
      colorMap[cat.name] = cat.colorKey;
    }
  }

  return {
    expenseGroups,
    incomeGroups,
    expenseColorMap,
    incomeColorMap,
    colorMap,
  };
}

export function listCategoryNamesByType(type: TransactionType, db: AppDb = getDb()): string[] {
  const groups = listCategoryGroupsWithCategories(type, db);
  return groups.flatMap((g) => g.categories.map((c) => c.name));
}

export function isCategoryRegisteredForType(
  type: TransactionType,
  category: string,
  db: AppDb = getDb(),
): boolean {
  if (!isValidTransactionType(type)) return false;
  ensureDefaultFinanceCategories(db);

  const found = db
    .select({ id: financeCategories.id })
    .from(financeCategories)
    .where(and(eq(financeCategories.type, type), eq(financeCategories.name, category)))
    .limit(1)
    .get();

  return Boolean(found);
}

export function createCategoryGroup(
  input: CreateCategoryGroupInput,
  db: AppDb = getDb(),
): FinanceCategoryGroupRecord {
  if (!isValidTransactionType(input.type)) {
    throw new Error('収支種別が不正です');
  }
  ensureDefaultFinanceCategories(db);

  const name = validateGroupName(input.name);

  const duplicate = db
    .select({ id: financeCategoryGroups.id })
    .from(financeCategoryGroups)
    .where(and(eq(financeCategoryGroups.type, input.type), eq(financeCategoryGroups.name, name)))
    .limit(1)
    .get();

  if (duplicate) {
    throw new Error('同じ名前のカテゴリグループがすでに存在します');
  }

  const maxOrderRow = db
    .select({ maxOrder: sql<number | null>`max(${financeCategoryGroups.sortOrder})` })
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.type, input.type))
    .get();

  const nextSortOrder =
    maxOrderRow && maxOrderRow.maxOrder !== null ? Number(maxOrderRow.maxOrder) + 1 : 0;

  return db
    .insert(financeCategoryGroups)
    .values({
      type: input.type,
      name,
      sortOrder: nextSortOrder,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();
}

export function updateCategoryGroup(
  id: number,
  input: UpdateCategoryGroupInput,
  db: AppDb = getDb(),
): FinanceCategoryGroupRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  ensureDefaultFinanceCategories(db);

  const existing = db
    .select()
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.id, id))
    .get();

  if (!existing) return null;

  const name = validateGroupName(input.name);

  if (name !== existing.name) {
    const duplicate = db
      .select({ id: financeCategoryGroups.id })
      .from(financeCategoryGroups)
      .where(
        and(
          eq(financeCategoryGroups.type, existing.type),
          eq(financeCategoryGroups.name, name),
          ne(financeCategoryGroups.id, id),
        ),
      )
      .limit(1)
      .get();

    if (duplicate) {
      throw new Error('同じ名前のカテゴリグループがすでに存在します');
    }
  }

  return db
    .update(financeCategoryGroups)
    .set({ name })
    .where(eq(financeCategoryGroups.id, id))
    .returning()
    .get();
}

export function deleteCategoryGroup(id: number, db: AppDb = getDb()): boolean {
  if (!Number.isInteger(id) || id <= 0) return false;
  ensureDefaultFinanceCategories(db);

  const existing = db
    .select()
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.id, id))
    .get();

  if (!existing) return false;

  const child = db
    .select({ id: financeCategories.id })
    .from(financeCategories)
    .where(eq(financeCategories.groupId, id))
    .limit(1)
    .get();

  if (child) {
    throw new Error(
      'このグループにはカテゴリが残っているため削除できません。先にカテゴリを移動または削除してください',
    );
  }

  const deleted = db
    .delete(financeCategoryGroups)
    .where(eq(financeCategoryGroups.id, id))
    .returning({ id: financeCategoryGroups.id })
    .get();

  return Boolean(deleted);
}

export function reorderCategoryGroups(
  type: TransactionType,
  orderedGroupIds: readonly number[],
  db: AppDb = getDb(),
): void {
  if (!isValidTransactionType(type)) {
    throw new Error('収支種別が不正です');
  }
  ensureDefaultFinanceCategories(db);

  const currentGroups = db
    .select({ id: financeCategoryGroups.id })
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.type, type))
    .all();

  const currentIds = new Set(currentGroups.map((g) => g.id));
  const uniqueRequested = new Set(orderedGroupIds);

  if (
    orderedGroupIds.length !== currentIds.size ||
    uniqueRequested.size !== currentIds.size ||
    orderedGroupIds.some((id) => !currentIds.has(id))
  ) {
    throw new Error('並び替え対象のグループIDが一致しません');
  }

  db.transaction((tx) => {
    orderedGroupIds.forEach((groupId, index) => {
      tx.update(financeCategoryGroups)
        .set({ sortOrder: index })
        .where(eq(financeCategoryGroups.id, groupId))
        .run();
    });
  });
}

export function createFinanceCategory(
  input: CreateFinanceCategoryInput,
  db: AppDb = getDb(),
): FinanceCategoryRecord {
  ensureDefaultFinanceCategories(db);

  if (!Number.isInteger(input.groupId) || input.groupId <= 0) {
    throw new Error('所属グループを選択してください');
  }

  const group = db
    .select()
    .from(financeCategoryGroups)
    .where(eq(financeCategoryGroups.id, input.groupId))
    .get();

  if (!group) {
    throw new Error('指定されたカテゴリグループが見つかりません');
  }

  const name = validateCategoryName(input.name);
  const normalizedColorKey = normalizeCategoryColorKey(input.colorKey);
  if (!normalizedColorKey) {
    throw new Error('無効なカラーが指定されています');
  }

  const duplicate = db
    .select({ id: financeCategories.id })
    .from(financeCategories)
    .where(and(eq(financeCategories.type, group.type), eq(financeCategories.name, name)))
    .limit(1)
    .get();

  if (duplicate) {
    throw new Error('同じ名前のカテゴリがすでに存在します');
  }

  const maxOrderRow = db
    .select({ maxOrder: sql<number | null>`max(${financeCategories.sortOrder})` })
    .from(financeCategories)
    .where(eq(financeCategories.groupId, group.id))
    .get();

  const nextSortOrder =
    maxOrderRow && maxOrderRow.maxOrder !== null ? Number(maxOrderRow.maxOrder) + 1 : 0;

  return db
    .insert(financeCategories)
    .values({
      groupId: group.id,
      type: group.type,
      name,
      colorKey: normalizedColorKey,
      sortOrder: nextSortOrder,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();
}

export function updateFinanceCategory(
  id: number,
  input: UpdateFinanceCategoryInput,
  db: AppDb = getDb(),
): FinanceCategoryRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  ensureDefaultFinanceCategories(db);

  const existing = db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.id, id))
    .get();

  if (!existing) return null;

  const nextName = input.name !== undefined ? validateCategoryName(input.name) : existing.name;
  const rawNextColorKey = input.colorKey !== undefined ? input.colorKey : existing.colorKey;
  const nextColorKey = normalizeCategoryColorKey(rawNextColorKey);
  if (!nextColorKey) {
    throw new Error('無効なカラーが指定されています');
  }

  let nextGroupId = existing.groupId;
  let nextSortOrder = existing.sortOrder;

  if (input.groupId !== undefined && input.groupId !== existing.groupId) {
    const targetGroup = db
      .select()
      .from(financeCategoryGroups)
      .where(eq(financeCategoryGroups.id, input.groupId))
      .get();

    if (!targetGroup) {
      throw new Error('移動先のカテゴリグループが見つかりません');
    }
    if (targetGroup.type !== existing.type) {
      throw new Error('同じ収支種別のグループにのみ移動できます');
    }

    nextGroupId = targetGroup.id;
    const maxOrderRow = db
      .select({ maxOrder: sql<number | null>`max(${financeCategories.sortOrder})` })
      .from(financeCategories)
      .where(eq(financeCategories.groupId, targetGroup.id))
      .get();

    nextSortOrder =
      maxOrderRow && maxOrderRow.maxOrder !== null ? Number(maxOrderRow.maxOrder) + 1 : 0;
  }

  const isRenamed = nextName !== existing.name;
  if (isRenamed) {
    const duplicate = db
      .select({ id: financeCategories.id })
      .from(financeCategories)
      .where(
        and(
          eq(financeCategories.type, existing.type),
          eq(financeCategories.name, nextName),
          ne(financeCategories.id, id),
        ),
      )
      .limit(1)
      .get();

    if (duplicate) {
      throw new Error('同じ名前のカテゴリがすでに存在します');
    }
  }

  return db.transaction((tx) => {
    const updated = tx
      .update(financeCategories)
      .set({
        groupId: nextGroupId,
        name: nextName,
        colorKey: nextColorKey,
        sortOrder: nextSortOrder,
      })
      .where(eq(financeCategories.id, id))
      .returning()
      .get();

    if (isRenamed) {
      tx.update(financeTransactions)
        .set({ category: nextName })
        .where(
          and(
            eq(financeTransactions.type, existing.type),
            eq(financeTransactions.category, existing.name),
          ),
        )
        .run();

      if (existing.type === 'expense') {
        const now = new Date().toISOString();
        tx.update(recurringExpenses)
          .set({ category: nextName, updatedAt: now })
          .where(eq(recurringExpenses.category, existing.name))
          .run();

        tx.update(categoryRules)
          .set({ category: nextName, updatedAt: now })
          .where(eq(categoryRules.category, existing.name))
          .run();
      }
    }

    return updated;
  });
}

export function deleteFinanceCategory(
  id: number,
  options?: DeleteFinanceCategoryOptions,
  db: AppDb = getDb(),
): boolean {
  if (!Number.isInteger(id) || id <= 0) return false;
  ensureDefaultFinanceCategories(db);

  const existing = db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.id, id))
    .get();

  if (!existing) return false;

  const txCountRow = db
    .select({ count: sql<number>`count(*)` })
    .from(financeTransactions)
    .where(
      and(
        eq(financeTransactions.type, existing.type),
        eq(financeTransactions.category, existing.name),
      ),
    )
    .get();
  const txCount = Number(txCountRow?.count ?? 0);

  let recCount = 0;
  let ruleCount = 0;
  if (existing.type === 'expense') {
    const recCountRow = db
      .select({ count: sql<number>`count(*)` })
      .from(recurringExpenses)
      .where(eq(recurringExpenses.category, existing.name))
      .get();
    recCount = Number(recCountRow?.count ?? 0);

    const ruleCountRow = db
      .select({ count: sql<number>`count(*)` })
      .from(categoryRules)
      .where(eq(categoryRules.category, existing.name))
      .get();
    ruleCount = Number(ruleCountRow?.count ?? 0);
  }

  const totalUsage = txCount + recCount + ruleCount;

  if (totalUsage === 0) {
    const deleted = db
      .delete(financeCategories)
      .where(eq(financeCategories.id, id))
      .returning({ id: financeCategories.id })
      .get();
    return Boolean(deleted);
  }

  const migrateToId = options?.migrateToCategoryId;
  if (typeof migrateToId !== 'number' || !Number.isInteger(migrateToId) || migrateToId === id) {
    throw new Error('使用中のカテゴリを削除するには、別の移行先カテゴリを選択してください');
  }

  const targetCategory = db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.id, migrateToId))
    .get();

  if (!targetCategory) {
    throw new Error('移行先カテゴリが見つかりません');
  }

  if (targetCategory.type !== existing.type) {
    throw new Error('同じ収支種別のカテゴリを移行先に選択してください');
  }

  return db.transaction((tx) => {
    tx.update(financeTransactions)
      .set({ category: targetCategory.name })
      .where(
        and(
          eq(financeTransactions.type, existing.type),
          eq(financeTransactions.category, existing.name),
        ),
      )
      .run();

    if (existing.type === 'expense') {
      const now = new Date().toISOString();
      tx.update(recurringExpenses)
        .set({ category: targetCategory.name, updatedAt: now })
        .where(eq(recurringExpenses.category, existing.name))
        .run();

      tx.update(categoryRules)
        .set({ category: targetCategory.name, updatedAt: now })
        .where(eq(categoryRules.category, existing.name))
        .run();
    }

    const deleted = tx
      .delete(financeCategories)
      .where(eq(financeCategories.id, id))
      .returning({ id: financeCategories.id })
      .get();

    return Boolean(deleted);
  });
}

export function reorderCategoriesInGroup(
  groupId: number,
  orderedCategoryIds: readonly number[],
  db: AppDb = getDb(),
): void {
  if (!Number.isInteger(groupId) || groupId <= 0) {
    throw new Error('カテゴリグループIDが不正です');
  }
  ensureDefaultFinanceCategories(db);

  const currentCats = db
    .select({ id: financeCategories.id })
    .from(financeCategories)
    .where(eq(financeCategories.groupId, groupId))
    .all();

  const currentIds = new Set(currentCats.map((c) => c.id));
  const uniqueRequested = new Set(orderedCategoryIds);

  if (
    orderedCategoryIds.length !== currentIds.size ||
    uniqueRequested.size !== currentIds.size ||
    orderedCategoryIds.some((id) => !currentIds.has(id))
  ) {
    throw new Error('並び替え対象のカテゴリIDが一致しません');
  }

  db.transaction((tx) => {
    orderedCategoryIds.forEach((catId, index) => {
      tx.update(financeCategories)
        .set({ sortOrder: index })
        .where(eq(financeCategories.id, catId))
        .run();
    });
  });
}

/**
 * 支出明細をカテゴリグループ単位で集計する（端数は切り捨て）。
 */
export function calculateGroupBreakdown(
  transactions: readonly FinanceTransactionLike[],
  expenseGroups: readonly CategoryGroupWithCategories[],
): GroupBreakdownItem[] {
  const categoryToGroup = new Map<
    string,
    { groupId: number; groupName: string; colorKey: string }
  >();

  for (const group of expenseGroups) {
    const groupColorKey = group.categories[0]?.colorKey ?? DEFAULT_CATEGORY_COLOR_KEY;
    for (const cat of group.categories) {
      categoryToGroup.set(cat.name, {
        groupId: group.id,
        groupName: group.name,
        colorKey: groupColorKey,
      });
    }
  }

  const totals = new Map<
    string,
    { groupId: number | null; groupName: string; colorKey: string; amount: number; count: number }
  >();
  let totalExpense = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    totalExpense += tx.amount;

    const mapped = categoryToGroup.get(tx.category);
    const key = mapped ? `group:${mapped.groupId}` : 'group:unclassified';
    const prev = totals.get(key) ?? {
      groupId: mapped ? mapped.groupId : null,
      groupName: mapped ? mapped.groupName : '未分類',
      colorKey: mapped ? mapped.colorKey : DEFAULT_CATEGORY_COLOR_KEY,
      amount: 0,
      count: 0,
    };

    totals.set(key, {
      ...prev,
      amount: prev.amount + tx.amount,
      count: prev.count + 1,
    });
  }

  if (totalExpense === 0) {
    return [];
  }

  return Array.from(totals.values())
    .map((entry) => ({
      groupId: entry.groupId,
      groupName: entry.groupName,
      colorKey: entry.colorKey,
      amount: entry.amount,
      percentage: Math.floor((entry.amount * 100) / totalExpense),
      count: entry.count,
    }))
    .sort((a, b) => b.amount - a.amount || a.groupName.localeCompare(b.groupName, 'ja'));
}
