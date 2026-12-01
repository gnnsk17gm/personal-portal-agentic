/**
 * 金額入力の正規化・3桁カンマ整形・パースを行う純粋関数群。
 */

/** 全角数字（０〜９）を半角数字（0〜9）へ変換する。 */
function toHalfWidthDigits(value: string): string {
  return value.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

/** 半角・全角カンマを除去する。 */
export function stripCommas(value: string): string {
  return value.replace(/[,，]/g, '');
}

/**
 * 入力中の金額文字列を半角数字のみの文字列へ正規化する。
 * 全角数字は半角へ変換し、カンマ・記号・空白・英字などの非数字はすべて除去する。
 */
export function normalizeAmountInput(raw: string): string {
  return toHalfWidthDigits(raw).replace(/[^0-9]/g, '');
}

/**
 * 数字文字列を 3 桁カンマ区切り表記（例: "12345" -> "12,345"）へ整形する。
 * 空文字や有効な数字が含まれない場合は空文字を返す。
 */
export function formatAmountWithCommas(raw: string): string {
  const digits = normalizeAmountInput(raw);
  if (digits === '') return '';
  const num = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(num)) return '';
  return num.toLocaleString('ja-JP');
}

/**
 * 金額入力文字列（カンマ・全角数字許容）を厳格に非負整数へパースする。
 * 負数・小数・英字混入・空文字などの不正入力は null を返す。
 */
export function parseAmountInput(raw: string): number | null {
  const halfWidth = toHalfWidthDigits(stripCommas(raw)).trim();
  if (!/^\d+$/.test(halfWidth)) return null;
  const num = Number.parseInt(halfWidth, 10);
  if (!Number.isSafeInteger(num)) return null;
  return num;
}
