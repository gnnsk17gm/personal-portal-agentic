import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type AppDb } from '@/db';
import {
  createPaymentCard,
  deletePaymentCard,
  getPaymentCardById,
  listActivePaymentCardsByIssuer,
  listPaymentCards,
  togglePaymentCardActive,
  updatePaymentCard,
} from '@/lib/paymentCards';
import {
  createRecurringExpense,
  createTransaction,
  listRecurringExpenses,
  listTransactionsByMonth,
} from '@/lib/finance';

describe('paymentCards domain logic', () => {
  let db: AppDb;

  beforeEach(() => {
    db = createTestDb();
  });

  describe('所持カードマスタ CRUD', () => {
    it('カードの登録・一覧取得・更新・有効/停止切替・削除ができる', () => {
      const card1 = createPaymentCard(
        { name: 'アメックスゴールドプリファード', issuer: 'amex' },
        db,
      );
      const card2 = createPaymentCard(
        { name: '楽天カード', issuer: 'rakuten' },
        db,
      );

      expect(card1.isActive).toBe(true);
      expect(card1.issuer).toBe('amex');
      expect(card1.sortOrder).toBe(0);
      expect(card2.sortOrder).toBe(1);

      const all = listPaymentCards(db);
      expect(all.map((c) => c.name)).toEqual(['アメックスゴールドプリファード', '楽天カード']);

      const updated = updatePaymentCard(
        card1.id,
        { name: 'ANAアメックスゴールド', issuer: 'amex', isActive: false },
        db,
      );
      expect(updated?.name).toBe('ANAアメックスゴールド');
      expect(updated?.isActive).toBe(false);

      const toggled = togglePaymentCardActive(card1.id, true, db);
      expect(toggled?.isActive).toBe(true);

      const fetched = getPaymentCardById(card1.id, db);
      expect(fetched?.name).toBe('ANAアメックスゴールド');

      expect(deletePaymentCard(card2.id, db)).toBe(true);
      expect(deletePaymentCard(99999, db)).toBe(false);
      expect(listPaymentCards(db)).toHaveLength(1);
    });

    it('カード名が空または長すぎる場合・不正なカード会社の場合は例外になる', () => {
      expect(() => createPaymentCard({ name: '   ', issuer: 'amex' }, db)).toThrow();
      expect(() =>
        createPaymentCard({ name: 'あ'.repeat(51), issuer: 'amex' }, db),
      ).toThrow();
      expect(() =>
        createPaymentCard(
          { name: 'テストカード', issuer: 'visa' as unknown as 'amex' },
          db,
        ),
      ).toThrow();
    });
  });

  describe('issuer 別フィルタリング', () => {
    it('issuer に一致する有効なカードのみを返す', () => {
      const amex1 = createPaymentCard({ name: 'アメックスゴールドプリファード', issuer: 'amex' }, db);
      const amex2 = createPaymentCard({ name: 'ANAアメックスゴールド', issuer: 'amex' }, db);
      const amexInactive = createPaymentCard(
        { name: '解約済みAMEX', issuer: 'amex', isActive: false },
        db,
      );
      const rakuten = createPaymentCard({ name: '楽天カード', issuer: 'rakuten' }, db);
      createPaymentCard({ name: '三井住友NL', issuer: 'other' }, db);

      expect(amexInactive.isActive).toBe(false);

      const amexCards = listActivePaymentCardsByIssuer('amex', db);
      expect(amexCards.map((c) => c.id)).toEqual([amex1.id, amex2.id]);

      const rakutenCards = listActivePaymentCardsByIssuer('rakuten', db);
      expect(rakutenCards.map((c) => c.id)).toEqual([rakuten.id]);
    });
  });

  describe('カード削除時の参照保護（ON DELETE SET NULL）', () => {
    it('明細や固定費に紐づくカードを削除しても明細・固定費は消えず paymentCardId のみ NULL になる', () => {
      const card = createPaymentCard({ name: 'ANAアメックスゴールド', issuer: 'amex' }, db);

      const tx = createTransaction(
        {
          type: 'expense',
          amount: 4500,
          category: '食費',
          date: '2026-12-01',
          note: 'ディナー',
          paymentMethod: 'credit_card',
          paymentCardId: card.id,
        },
        db,
      );
      const recurring = createRecurringExpense(
        {
          title: 'インターネット回線',
          amount: 5500,
          category: '住居・光熱通信',
          dayOfMonth: 10,
          paymentMethod: 'credit_card',
          paymentCardId: card.id,
        },
        db,
      );

      expect(tx.paymentCardId).toBe(card.id);
      expect(recurring.paymentCardId).toBe(card.id);

      expect(deletePaymentCard(card.id, db)).toBe(true);

      const remainingTxs = listTransactionsByMonth('2026-12', db);
      expect(remainingTxs).toHaveLength(1);
      expect(remainingTxs[0].id).toBe(tx.id);
      expect(remainingTxs[0].paymentMethod).toBe('credit_card');
      expect(remainingTxs[0].paymentCardId).toBeNull();

      const remainingRecurring = listRecurringExpenses(db);
      expect(remainingRecurring).toHaveLength(1);
      expect(remainingRecurring[0].id).toBe(recurring.id);
      expect(remainingRecurring[0].paymentMethod).toBe('credit_card');
      expect(remainingRecurring[0].paymentCardId).toBeNull();
    });
  });
});
