import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { getDb, type AppDb } from '@/db';
import { categoryRules } from '@/db/schema';
import { MAX_CATEGORY_RULE_KEYWORD_LENGTH } from '@/lib/finance-constants';
import { isCategoryRegisteredForType } from '@/lib/financeCategories';

export type CategoryRuleRecord = typeof categoryRules.$inferSelect;

export interface CreateCategoryRuleInput {
  keyword: string;
  category: string;
}

export interface UpdateCategoryRuleInput {
  keyword: string;
  category: string;
}

/**
 * キーワード保存用の正規化（NFKC 正規化 + 前後空白トリム）。
 * 表示用に大文字・小文字は保持する。
 */
export function normalizeRuleKeyword(raw: string): string {
  return raw.normalize('NFKC').trim();
}

/**
 * マッチング・重複判定用の正規化（NFKC 正規化 + 前後空白トリム + 小文字化）。
 */
export function normalizeForRuleMatch(raw: string): string {
  return raw.normalize('NFKC').trim().toLowerCase();
}

function validateRuleKeyword(raw: string): string {
  const normalized = normalizeRuleKeyword(raw);
  if (normalized.length === 0) {
    throw new Error('キーワードを入力してください');
  }
  if (normalized.length > MAX_CATEGORY_RULE_KEYWORD_LENGTH) {
    throw new Error(
      `キーワードは ${MAX_CATEGORY_RULE_KEYWORD_LENGTH} 文字以内で入力してください`,
    );
  }
  return normalized;
}

function validateExpenseCategory(category: string, db: AppDb): string {
  const trimmed = category.trim();
  if (!trimmed || !isCategoryRegisteredForType('expense', trimmed, db)) {
    throw new Error('有効な支出カテゴリを選択してください');
  }
  return trimmed;
}

/**
 * 登録済みの振り分けルール一覧を取得する（新規登録が上に来るよう id 降順）。
 * 初回自動シードは行わない。
 */
export function listCategoryRules(db: AppDb = getDb()): CategoryRuleRecord[] {
  return db.select().from(categoryRules).orderBy(desc(categoryRules.id)).all();
}

export function createCategoryRule(
  input: CreateCategoryRuleInput,
  db: AppDb = getDb(),
): CategoryRuleRecord {
  const keyword = validateRuleKeyword(input.keyword);
  const category = validateExpenseCategory(input.category, db);
  const lowerKeyword = keyword.toLowerCase();

  const duplicate = db
    .select({ id: categoryRules.id })
    .from(categoryRules)
    .where(sql`lower(${categoryRules.keyword}) = ${lowerKeyword}`)
    .limit(1)
    .get();

  if (duplicate) {
    throw new Error('同じキーワードのルールがすでに登録されています');
  }

  const now = new Date().toISOString();
  return db
    .insert(categoryRules)
    .values({
      keyword,
      category,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export function updateCategoryRule(
  id: number,
  input: UpdateCategoryRuleInput,
  db: AppDb = getDb(),
): CategoryRuleRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;

  const existing = db
    .select()
    .from(categoryRules)
    .where(eq(categoryRules.id, id))
    .get();
  if (!existing) return null;

  const keyword = validateRuleKeyword(input.keyword);
  const category = validateExpenseCategory(input.category, db);
  const lowerKeyword = keyword.toLowerCase();

  const duplicate = db
    .select({ id: categoryRules.id })
    .from(categoryRules)
    .where(
      and(
        sql`lower(${categoryRules.keyword}) = ${lowerKeyword}`,
        ne(categoryRules.id, id),
      ),
    )
    .limit(1)
    .get();

  if (duplicate) {
    throw new Error('同じキーワードのルールがすでに登録されています');
  }

  const now = new Date().toISOString();
  return db
    .update(categoryRules)
    .set({
      keyword,
      category,
      updatedAt: now,
    })
    .where(eq(categoryRules.id, id))
    .returning()
    .get();
}

export function deleteCategoryRule(id: number, db: AppDb = getDb()): boolean {
  if (!Number.isInteger(id) || id <= 0) return false;

  const deleted = db
    .delete(categoryRules)
    .where(eq(categoryRules.id, id))
    .returning({ id: categoryRules.id })
    .get();

  return Boolean(deleted);
}

/**
 * 利用店名（note）に対し、ルール一覧から最長部分一致（大文字小文字・全角半角無視）で支出カテゴリを決定する。
 * いずれにも一致しない場合は「その他」（または有効カテゴリ一覧の先頭）を返す。
 */
export function matchCategoryRule(
  note: string,
  rules: readonly Pick<CategoryRuleRecord, 'keyword' | 'category'>[],
  validCategories?: ReadonlySet<string>,
): string {
  const normalizedNote = normalizeForRuleMatch(note);

  let bestCategory: string | null = null;
  let bestLength = 0;

  if (normalizedNote.length > 0) {
    for (const rule of rules) {
      if (validCategories && !validCategories.has(rule.category)) {
        continue;
      }
      const normalizedKeyword = normalizeForRuleMatch(rule.keyword);
      if (normalizedKeyword.length === 0) {
        continue;
      }
      if (
        normalizedNote.includes(normalizedKeyword) &&
        normalizedKeyword.length > bestLength
      ) {
        bestCategory = rule.category;
        bestLength = normalizedKeyword.length;
      }
    }
  }

  if (bestCategory !== null) {
    return bestCategory;
  }

  if (validCategories && !validCategories.has('その他')) {
    const first = validCategories.values().next().value;
    if (typeof first === 'string') {
      return first;
    }
  }

  return 'その他';
}
