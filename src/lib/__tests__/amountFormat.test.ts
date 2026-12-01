import { describe, expect, it } from 'vitest';
import {
  formatAmountWithCommas,
  normalizeAmountInput,
  parseAmountInput,
  stripCommas,
} from '@/lib/amountFormat';

describe('amountFormat', () => {
  describe('normalizeAmountInput', () => {
    it('半角数字はそのまま返す', () => {
      expect(normalizeAmountInput('12345')).toBe('12345');
      expect(normalizeAmountInput('0')).toBe('0');
    });

    it('全角数字を半角数字へ正規化する', () => {
      expect(normalizeAmountInput('１２３４５')).toBe('12345');
      expect(normalizeAmountInput('１２,３４５')).toBe('12345');
      expect(normalizeAmountInput('１００，０００円')).toBe('100000');
    });

    it('カンマや記号・英字・空白・マイナス記号など数字以外の文字を除去する', () => {
      expect(normalizeAmountInput('12,345')).toBe('12345');
      expect(normalizeAmountInput(' ¥1,200 ')).toBe('1200');
      expect(normalizeAmountInput('-500abc')).toBe('500');
      expect(normalizeAmountInput('abc')).toBe('');
      expect(normalizeAmountInput('')).toBe('');
    });
  });

  describe('stripCommas', () => {
    it('半角・全角カンマを除去する', () => {
      expect(stripCommas('1,234,567')).toBe('1234567');
      expect(stripCommas('1，234')).toBe('1234');
      expect(stripCommas('')).toBe('');
    });
  });

  describe('formatAmountWithCommas', () => {
    it('有効な数字文字列に3桁カンマを付与する', () => {
      expect(formatAmountWithCommas('0')).toBe('0');
      expect(formatAmountWithCommas('999')).toBe('999');
      expect(formatAmountWithCommas('1000')).toBe('1,000');
      expect(formatAmountWithCommas('1234567')).toBe('1,234,567');
    });

    it('カンマ付きや全角数字も正規化して3桁カンマ整形する', () => {
      expect(formatAmountWithCommas('12,345')).toBe('12,345');
      expect(formatAmountWithCommas('１２０００')).toBe('12,000');
      expect(formatAmountWithCommas('001200')).toBe('1,200');
    });

    it('空文字や数字を含まない不正入力は空文字を返す', () => {
      expect(formatAmountWithCommas('')).toBe('');
      expect(formatAmountWithCommas('   ')).toBe('');
      expect(formatAmountWithCommas('abc')).toBe('');
    });
  });

  describe('parseAmountInput', () => {
    it('数字文字列・カンマ付き・全角数字を安全な非負整数に変換する', () => {
      expect(parseAmountInput('0')).toBe(0);
      expect(parseAmountInput('1200')).toBe(1200);
      expect(parseAmountInput('12,345')).toBe(12345);
      expect(parseAmountInput('１５０，０００')).toBe(150000);
    });

    it('空文字・不正文字列・非整数・負数は null を返す', () => {
      expect(parseAmountInput('')).toBeNull();
      expect(parseAmountInput('   ')).toBeNull();
      expect(parseAmountInput('abc')).toBeNull();
      expect(parseAmountInput('-100')).toBeNull();
      expect(parseAmountInput('12.34')).toBeNull();
      expect(parseAmountInput('12a34')).toBeNull();
    });
  });
});
