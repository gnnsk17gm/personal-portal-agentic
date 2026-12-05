import { and, asc, eq, max } from 'drizzle-orm';
import { getDb, type AppDb } from '@/db';
import { paymentCards } from '@/db/schema';
import {
  MAX_PAYMENT_CARD_NAME_LENGTH,
  isValidCardIssuer,
  type CardIssuer,
} from '@/lib/finance-constants';

export type PaymentCardRecord = typeof paymentCards.$inferSelect;

export interface CreatePaymentCardInput {
  name: string;
  issuer: CardIssuer;
  isActive?: boolean;
}

export interface UpdatePaymentCardInput {
  name: string;
  issuer: CardIssuer;
  isActive?: boolean;
}

function validateCardName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new Error('カード名を入力してください');
  }
  if (trimmed.length > MAX_PAYMENT_CARD_NAME_LENGTH) {
    throw new Error(`カード名は ${MAX_PAYMENT_CARD_NAME_LENGTH} 文字以内で入力してください`);
  }
  return trimmed;
}

function validateCardIssuer(issuer: string): CardIssuer {
  if (!isValidCardIssuer(issuer)) {
    throw new Error('カード会社区分が不正です');
  }
  return issuer;
}

export function listPaymentCards(db: AppDb = getDb()): PaymentCardRecord[] {
  return db
    .select()
    .from(paymentCards)
    .orderBy(asc(paymentCards.sortOrder), asc(paymentCards.id))
    .all();
}

export function listActivePaymentCards(db: AppDb = getDb()): PaymentCardRecord[] {
  return db
    .select()
    .from(paymentCards)
    .where(eq(paymentCards.isActive, true))
    .orderBy(asc(paymentCards.sortOrder), asc(paymentCards.id))
    .all();
}

export function listActivePaymentCardsByIssuer(
  issuer: CardIssuer,
  db: AppDb = getDb(),
): PaymentCardRecord[] {
  const validIssuer = validateCardIssuer(issuer);
  return db
    .select()
    .from(paymentCards)
    .where(and(eq(paymentCards.isActive, true), eq(paymentCards.issuer, validIssuer)))
    .orderBy(asc(paymentCards.sortOrder), asc(paymentCards.id))
    .all();
}

export function getPaymentCardById(
  id: number,
  db: AppDb = getDb(),
): PaymentCardRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = db
    .select()
    .from(paymentCards)
    .where(eq(paymentCards.id, id))
    .get();
  return row ?? null;
}

export function createPaymentCard(
  input: CreatePaymentCardInput,
  db: AppDb = getDb(),
): PaymentCardRecord {
  const name = validateCardName(input.name);
  const issuer = validateCardIssuer(input.issuer);

  const maxRow = db
    .select({ maxSort: max(paymentCards.sortOrder) })
    .from(paymentCards)
    .get();
  const nextSortOrder =
    maxRow && typeof maxRow.maxSort === 'number' ? maxRow.maxSort + 1 : 0;

  const now = new Date().toISOString();
  return db
    .insert(paymentCards)
    .values({
      name,
      issuer,
      isActive: input.isActive ?? true,
      sortOrder: nextSortOrder,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export function updatePaymentCard(
  id: number,
  input: UpdatePaymentCardInput,
  db: AppDb = getDb(),
): PaymentCardRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  const existing = getPaymentCardById(id, db);
  if (!existing) return null;

  const name = validateCardName(input.name);
  const issuer = validateCardIssuer(input.issuer);

  return db
    .update(paymentCards)
    .set({
      name,
      issuer,
      isActive: input.isActive ?? existing.isActive,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(paymentCards.id, id))
    .returning()
    .get();
}

export function togglePaymentCardActive(
  id: number,
  isActive?: boolean,
  db: AppDb = getDb(),
): PaymentCardRecord | null {
  if (!Number.isInteger(id) || id <= 0) return null;
  const existing = getPaymentCardById(id, db);
  if (!existing) return null;

  const nextActive = isActive ?? !existing.isActive;
  return db
    .update(paymentCards)
    .set({
      isActive: nextActive,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(paymentCards.id, id))
    .returning()
    .get();
}

export function deletePaymentCard(id: number, db: AppDb = getDb()): boolean {
  if (!Number.isInteger(id) || id <= 0) return false;
  const result = db
    .delete(paymentCards)
    .where(eq(paymentCards.id, id))
    .run();
  return result.changes > 0;
}
