import { MAX_NOTE_LENGTH } from '@/lib/finance-constants';

export type CardType = 'amex' | 'rakuten';

export interface ParsedCardRow {
  rowIndex: number;
  date: string;
  rawNote: string;
  note: string;
  amount: number;
  isNegativeOrZero: boolean;
}

/** 後方互換用エイリアス */
export type ParsedAmexRow = ParsedCardRow;

export interface ParseCardCsvResult {
  cardType: CardType;
  rows: ParsedCardRow[];
  skippedCount: number;
}

export interface ParseAmexCsvResult {
  rows: ParsedAmexRow[];
  skippedCount: number;
}

/**
 * ArrayBuffer / Uint8Array を UTF-8（厳密モード）でデコードし、
 * 失敗した場合は Shift_JIS にフォールバックする。先頭 BOM は除去する。
 */
export function decodeCsvBuffer(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('shift_jis').decode(bytes);
  }
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

/**
 * RFC 4180 準拠の CSV パーサー。
 * ダブルクォーテーション囲み、クォート内のカンマ・改行、`""` エスケープを正しく扱う。
 */
export function parseCsv(rawText: string): string[][] {
  const text = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

/**
 * 加盟店名（ご利用内容）を NFKC 正規化し、連続空白を半角スペース 1 つへ整形・前後トリム、
 * 最大 100 文字に切り詰める。
 */
export function normalizeMerchantNote(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_LENGTH);
}

/**
 * AMEX の日付文字列（YYYY/MM/DD 等）を内部標準の YYYY-MM-DD へ変換する。
 */
export function normalizeAmexDate(raw: string): string | null {
  const trimmed = raw.normalize('NFKC').trim();
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * AMEX の金額文字列（`"1,308"`, `"-50,000"` 等）からカンマを除去して整数値へ変換する。
 */
export function parseAmexAmount(raw: string): number | null {
  const cleaned = raw.normalize('NFKC').replace(/[,¥￥\s]/g, '');
  if (!/^-?\d+$/.test(cleaned)) {
    return null;
  }
  const value = Number.parseInt(cleaned, 10);
  if (!Number.isSafeInteger(value)) {
    return null;
  }
  return value;
}

const CARD_COLUMN_MAPPINGS: Record<
  CardType,
  { date: string; note: string; amount: string }
> = {
  amex: {
    date: 'ご利用日',
    note: 'ご利用内容',
    amount: '金額',
  },
  rakuten: {
    date: '利用日',
    note: '利用店名・商品名',
    amount: '利用金額',
  },
};

/**
 * CSV のヘッダー行からカード種別（AMEX / 楽天カード）を自動判別する。
 * 対応外フォーマットの場合は null を返す。
 */
export function detectCardType(headerCells: readonly string[]): CardType | null {
  const normalized = headerCells.map((cell) => cell.normalize('NFKC').trim());
  const headerSet = new Set(normalized);

  if (
    headerSet.has(CARD_COLUMN_MAPPINGS.amex.date) &&
    headerSet.has(CARD_COLUMN_MAPPINGS.amex.note) &&
    headerSet.has(CARD_COLUMN_MAPPINGS.amex.amount)
  ) {
    return 'amex';
  }

  if (
    headerSet.has(CARD_COLUMN_MAPPINGS.rakuten.date) &&
    headerSet.has(CARD_COLUMN_MAPPINGS.rakuten.note) &&
    headerSet.has(CARD_COLUMN_MAPPINGS.rakuten.amount)
  ) {
    return 'rakuten';
  }

  return null;
}

function parseRowsByColumnIndices(
  records: string[][],
  dateIdx: number,
  noteIdx: number,
  amountIdx: number,
): { rows: ParsedCardRow[]; skippedCount: number } {
  const rows: ParsedCardRow[] = [];
  let skippedCount = 0;

  for (let i = 1; i < records.length; i += 1) {
    const cols = records[i];
    const date = normalizeAmexDate(cols[dateIdx] ?? '');
    const amount = parseAmexAmount(cols[amountIdx] ?? '');
    const rawNote = cols[noteIdx] ?? '';

    if (date === null || amount === null) {
      skippedCount += 1;
      continue;
    }

    const note = normalizeMerchantNote(rawNote);
    rows.push({
      rowIndex: i,
      date,
      rawNote,
      note,
      amount,
      isNegativeOrZero: amount <= 0,
    });
  }

  return { rows, skippedCount };
}

/**
 * クレジットカード利用明細 CSV（AMEX / 楽天カード）を自動判別して解析し、
 * カード種別と正規化済み明細行の配列を返す。
 */
export function parseCardCsv(csvText: string): ParseCardCsvResult {
  const records = parseCsv(csvText);
  if (records.length === 0) {
    throw new Error('CSV ファイルが空です');
  }

  const header = records[0].map((cell) => cell.normalize('NFKC').trim());
  const cardType = detectCardType(header);
  if (cardType === null) {
    throw new Error(
      '対応していないCSV形式です（AMEX または 楽天カードの利用明細CSVを選択してください）',
    );
  }

  const columns = CARD_COLUMN_MAPPINGS[cardType];
  const dateIdx = header.findIndex((h) => h === columns.date);
  const noteIdx = header.findIndex((h) => h === columns.note);
  const amountIdx = header.findIndex((h) => h === columns.amount);

  const { rows, skippedCount } = parseRowsByColumnIndices(records, dateIdx, noteIdx, amountIdx);
  return { cardType, rows, skippedCount };
}

/**
 * AMEX 利用明細 CSV テキストを解析し、正規化済み明細行の配列を返す（後方互換用）。
 */
export function parseAmexCsv(csvText: string): ParseAmexCsvResult {
  const records = parseCsv(csvText);
  if (records.length === 0) {
    throw new Error('CSV ファイルが空です');
  }

  const header = records[0].map((cell) => cell.normalize('NFKC').trim());
  const dateIdx = header.findIndex((h) => h === CARD_COLUMN_MAPPINGS.amex.date);
  const noteIdx = header.findIndex((h) => h === CARD_COLUMN_MAPPINGS.amex.note);
  const amountIdx = header.findIndex((h) => h === CARD_COLUMN_MAPPINGS.amex.amount);

  if (dateIdx === -1 || noteIdx === -1 || amountIdx === -1) {
    throw new Error(
      'AMEX 利用明細のヘッダー（ご利用日・ご利用内容・金額）が見つかりませんでした',
    );
  }

  return parseRowsByColumnIndices(records, dateIdx, noteIdx, amountIdx);
}
