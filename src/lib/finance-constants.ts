export const TRANSACTION_TYPES = ['expense', 'income'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const RECURRING_FREQUENCIES = ['monthly', 'yearly'] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const PAYMENT_METHODS = ['credit_card', 'cash', 'e_money', 'bank_transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  credit_card: 'クレジットカード',
  cash: '現金',
  e_money: '電子マネー・QR',
  bank_transfer: '銀行振込・口座振替',
};

export const CARD_ISSUERS = ['amex', 'rakuten', 'other'] as const;
export type CardIssuer = (typeof CARD_ISSUERS)[number];

export const CARD_ISSUER_LABELS: Record<CardIssuer, string> = {
  amex: 'AMEX',
  rakuten: '楽天カード',
  other: 'その他',
};

export const EXPENSE_CATEGORIES = [
  '食費',
  '日用品',
  '交通費',
  '住居・光熱通信',
  '趣味・娯楽',
  '医療・健康',
  '衣服・美容',
  '交際費',
  'その他',
] as const;

export const INCOME_CATEGORIES = [
  '給与',
  '賞与・副収入',
  '臨時収入',
  'その他',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type FinanceCategory = ExpenseCategory | IncomeCategory;

export const MAX_NOTE_LENGTH = 100;
export const MAX_RECURRING_TITLE_LENGTH = 60;
export const MAX_CATEGORY_GROUP_NAME_LENGTH = 30;
export const MAX_CATEGORY_NAME_LENGTH = 30;
export const MAX_PAYMENT_CARD_NAME_LENGTH = 50;
export const MAX_CATEGORY_RULE_KEYWORD_LENGTH = 100;
export const MIN_TRANSACTION_AMOUNT = 1;
export const MAX_FINANCE_AMOUNT = 100_000_000;
export const MIN_DAY_OF_MONTH = 1;
export const MAX_DAY_OF_MONTH = 28;
export const MIN_MONTH_OF_YEAR = 1;
export const MAX_MONTH_OF_YEAR = 12;

export interface CategoryStyle {
  badgeClass: string;
  barClass: string;
  strokeColor: string;
  /** 正規化済み 6 桁 HEX カラー（例: `#E11D48`） */
  hex: string;
  /** バッジ用の淡色ティント背景色 */
  bgColor: string;
  /** バッジ用の枠線色 */
  borderColor: string;
  /** 白・淡色背景上で視認性を確保した文字色 */
  textColor: string;
}

export const LEGACY_CATEGORY_COLOR_KEYS = [
  'orange',
  'amber',
  'sky',
  'indigo',
  'violet',
  'rose',
  'pink',
  'teal',
  'emerald',
  'green',
  'cyan',
  'slate',
] as const;

export type LegacyCategoryColorKey = (typeof LEGACY_CATEGORY_COLOR_KEYS)[number];

export const CATEGORY_COLOR_TONES = ['vivid', 'deep', 'pastel'] as const;
export type CategoryColorTone = (typeof CATEGORY_COLOR_TONES)[number];

export const PRESET_CATEGORY_COLOR_KEYS = [
  // 原色（8色）
  'vivid-red',
  'vivid-orange',
  'vivid-yellow',
  'vivid-green',
  'vivid-cyan',
  'vivid-blue',
  'vivid-violet',
  'vivid-pink',
  // ディープ（8色）
  'deep-crimson',
  'deep-terracotta',
  'deep-olive',
  'deep-forest',
  'deep-ocean',
  'deep-navy',
  'deep-plum',
  'deep-charcoal',
  // パステル（8色）
  'pastel-rose',
  'pastel-peach',
  'pastel-lemon',
  'pastel-mint',
  'pastel-sky',
  'pastel-indigo',
  'pastel-lavender',
  'pastel-pink',
] as const;

export type PresetCategoryColorKey = (typeof PRESET_CATEGORY_COLOR_KEYS)[number];

export const CATEGORY_COLOR_KEYS = [
  ...LEGACY_CATEGORY_COLOR_KEYS,
  ...PRESET_CATEGORY_COLOR_KEYS,
] as const;

export type CategoryColorKey = (typeof CATEGORY_COLOR_KEYS)[number];

export const DEFAULT_CATEGORY_COLOR_KEY: CategoryColorKey = 'slate';

export interface CategoryColorPreset extends CategoryStyle {
  key: CategoryColorKey;
  label: string;
  tone?: CategoryColorTone;
}

export interface CategoryColorToneGroup {
  tone: CategoryColorTone;
  label: string;
  presets: readonly CategoryColorPreset[];
}

const HEX_COLOR_PATTERN = /^#?([0-9A-Fa-f]{6})$/;
/** 白背景（L=1.0）に対して WCAG AA（4.5:1）以上を保つための相対輝度上限 */
const TARGET_MAX_TEXT_LUMINANCE = 0.175;

/**
 * `#` あり・なしの 6 桁 HEX カラーコードを大文字 `#RRGGBB` 形式へ正規化する。
 * 不正な文字列の場合は `null` を返す。
 */
export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  const match = HEX_COLOR_PATTERN.exec(trimmed);
  if (!match) return null;
  return `#${match[1].toUpperCase()}`;
}

export function isValidHexColor(value: string): boolean {
  return normalizeHexColor(value) !== null;
}

function parseHexToRgb(normalizedHex: string): [number, number, number] {
  const r = parseInt(normalizedHex.slice(1, 3), 16);
  const g = parseInt(normalizedHex.slice(3, 5), 16);
  const b = parseInt(normalizedHex.slice(5, 7), 16);
  return [r, g, b];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * 明るい色でもライトモードの白背景・淡色ティント背景上で文字が沈まないよう、
 * 相対輝度が上限を超える場合のみ明度を暗く補正した `rgb(r, g, b)` を返す。
 */
function buildAccessibleTextColor(r: number, g: number, b: number): string {
  if (relativeLuminance(r, g, b) <= TARGET_MAX_TEXT_LUMINANCE) {
    return `rgb(${r}, ${g}, ${b})`;
  }

  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    const mr = Math.round(r * mid);
    const mg = Math.round(g * mid);
    const mb = Math.round(b * mid);
    if (relativeLuminance(mr, mg, mb) <= TARGET_MAX_TEXT_LUMINANCE) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const cr = Math.round(r * low);
  const cg = Math.round(g * low);
  const cb = Math.round(b * low);
  return `rgb(${cr}, ${cg}, ${cb})`;
}

function buildDynamicCategoryStyle(normalizedHex: string): CategoryStyle {
  const [r, g, b] = parseHexToRgb(normalizedHex);
  return {
    badgeClass: '',
    barClass: '',
    strokeColor: normalizedHex,
    hex: normalizedHex,
    bgColor: `rgba(${r}, ${g}, ${b}, 0.10)`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.28)`,
    textColor: buildAccessibleTextColor(r, g, b),
  };
}

function createTonePreset(
  key: PresetCategoryColorKey,
  label: string,
  hex: string,
  tone: CategoryColorTone,
): CategoryColorPreset {
  const normalized = normalizeHexColor(hex) ?? '#334155';
  return {
    key,
    label,
    tone,
    ...buildDynamicCategoryStyle(normalized),
  };
}

const LEGACY_CATEGORY_COLOR_PALETTE: Record<LegacyCategoryColorKey, CategoryColorPreset> = {
  orange: {
    key: 'orange',
    label: 'オレンジ',
    badgeClass: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200',
    barClass: 'bg-orange-400',
    strokeColor: '#fb923c',
    hex: '#FB923C',
    bgColor: '#FFF7ED',
    borderColor: '#FED7AA',
    textColor: '#C2410C',
  },
  amber: {
    key: 'amber',
    label: 'アンバー',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    barClass: 'bg-amber-400',
    strokeColor: '#fbbf24',
    hex: '#FBBF24',
    bgColor: '#FFFBEB',
    borderColor: '#FDE68A',
    textColor: '#B45309',
  },
  sky: {
    key: 'sky',
    label: 'スカイ',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    barClass: 'bg-sky-400',
    strokeColor: '#38bdf8',
    hex: '#38BDF8',
    bgColor: '#F0F9FF',
    borderColor: '#BAE6FD',
    textColor: '#0369A1',
  },
  indigo: {
    key: 'indigo',
    label: 'インディゴ',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    barClass: 'bg-indigo-400',
    strokeColor: '#818cf8',
    hex: '#818CF8',
    bgColor: '#EEF2FF',
    borderColor: '#C7D2FE',
    textColor: '#4338CA',
  },
  violet: {
    key: 'violet',
    label: 'バイオレット',
    badgeClass: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
    barClass: 'bg-violet-400',
    strokeColor: '#a78bfa',
    hex: '#A78BFA',
    bgColor: '#F5F3FF',
    borderColor: '#DDD6FE',
    textColor: '#6D28D9',
  },
  rose: {
    key: 'rose',
    label: 'ローズ',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    barClass: 'bg-rose-400',
    strokeColor: '#fb7185',
    hex: '#FB7185',
    bgColor: '#FFF1F2',
    borderColor: '#FECDD3',
    textColor: '#BE123C',
  },
  pink: {
    key: 'pink',
    label: 'ピンク',
    badgeClass: 'bg-pink-50 text-pink-700 ring-1 ring-pink-200',
    barClass: 'bg-pink-400',
    strokeColor: '#f472b6',
    hex: '#F472B6',
    bgColor: '#FDF2F8',
    borderColor: '#FBCFE8',
    textColor: '#BE185D',
  },
  teal: {
    key: 'teal',
    label: 'ティール',
    badgeClass: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
    barClass: 'bg-teal-400',
    strokeColor: '#2dd4bf',
    hex: '#2DD4BF',
    bgColor: '#F0FDFA',
    borderColor: '#99F6E4',
    textColor: '#0F766E',
  },
  emerald: {
    key: 'emerald',
    label: 'エメラルド',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    barClass: 'bg-emerald-500',
    strokeColor: '#10b981',
    hex: '#10B981',
    bgColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    textColor: '#047857',
  },
  green: {
    key: 'green',
    label: 'グリーン',
    badgeClass: 'bg-green-50 text-green-700 ring-1 ring-green-200',
    barClass: 'bg-green-500',
    strokeColor: '#22c55e',
    hex: '#22C55E',
    bgColor: '#F0FDF4',
    borderColor: '#BBF7D0',
    textColor: '#15803D',
  },
  cyan: {
    key: 'cyan',
    label: 'シアン',
    badgeClass: 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200',
    barClass: 'bg-cyan-500',
    strokeColor: '#06b6d4',
    hex: '#06B6D4',
    bgColor: '#ECFEFF',
    borderColor: '#A5F3FC',
    textColor: '#0E7490',
  },
  slate: {
    key: 'slate',
    label: 'スレート',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    barClass: 'bg-slate-400',
    strokeColor: '#94a3b8',
    hex: '#94A3B8',
    bgColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    textColor: '#334155',
  },
};

export const CATEGORY_COLOR_TONE_GROUPS: readonly CategoryColorToneGroup[] = [
  {
    tone: 'vivid',
    label: '原色',
    presets: [
      createTonePreset('vivid-red', 'レッド', '#EF4444', 'vivid'),
      createTonePreset('vivid-orange', 'オレンジ', '#F97316', 'vivid'),
      createTonePreset('vivid-yellow', 'イエロー', '#EAB308', 'vivid'),
      createTonePreset('vivid-green', 'グリーン', '#22C55E', 'vivid'),
      createTonePreset('vivid-cyan', 'シアン', '#06B6D4', 'vivid'),
      createTonePreset('vivid-blue', 'ブルー', '#3B82F6', 'vivid'),
      createTonePreset('vivid-violet', 'バイオレット', '#8B5CF6', 'vivid'),
      createTonePreset('vivid-pink', 'ピンク', '#EC4899', 'vivid'),
    ],
  },
  {
    tone: 'deep',
    label: 'ディープ',
    presets: [
      createTonePreset('deep-crimson', 'クリムゾン', '#9F1239', 'deep'),
      createTonePreset('deep-terracotta', 'テラコッタ', '#B45309', 'deep'),
      createTonePreset('deep-olive', 'オリーブ', '#4D7C0F', 'deep'),
      createTonePreset('deep-forest', 'フォレスト', '#15803D', 'deep'),
      createTonePreset('deep-ocean', 'オーシャン', '#0369A1', 'deep'),
      createTonePreset('deep-navy', 'ネイビー', '#1E40AF', 'deep'),
      createTonePreset('deep-plum', 'プラム', '#6B21A8', 'deep'),
      createTonePreset('deep-charcoal', 'チャコール', '#334155', 'deep'),
    ],
  },
  {
    tone: 'pastel',
    label: 'パステル',
    presets: [
      createTonePreset('pastel-rose', 'パステルローズ', '#FDA4AF', 'pastel'),
      createTonePreset('pastel-peach', 'パステルピーチ', '#FDBA74', 'pastel'),
      createTonePreset('pastel-lemon', 'パステルレモン', '#FDE047', 'pastel'),
      createTonePreset('pastel-mint', 'パステルミント', '#6EE7B7', 'pastel'),
      createTonePreset('pastel-sky', 'パステルスカイ', '#7DD3FC', 'pastel'),
      createTonePreset('pastel-indigo', 'パステルインディゴ', '#A5B4FC', 'pastel'),
      createTonePreset('pastel-lavender', 'パステルラベンダー', '#D8B4FE', 'pastel'),
      createTonePreset('pastel-pink', 'パステルピンク', '#F9A8D4', 'pastel'),
    ],
  },
];

export const CATEGORY_COLOR_LIST: readonly CategoryColorPreset[] =
  CATEGORY_COLOR_TONE_GROUPS.flatMap((group) => group.presets);

const PRESET_CATEGORY_COLOR_PALETTE: Record<PresetCategoryColorKey, CategoryColorPreset> =
  Object.fromEntries(
    CATEGORY_COLOR_LIST.map((preset) => [preset.key, preset]),
  ) as Record<PresetCategoryColorKey, CategoryColorPreset>;

export const CATEGORY_COLOR_PALETTE: Record<CategoryColorKey, CategoryColorPreset> = {
  ...LEGACY_CATEGORY_COLOR_PALETTE,
  ...PRESET_CATEGORY_COLOR_PALETTE,
};

export const DEFAULT_CATEGORY_STYLE: CategoryStyle = CATEGORY_COLOR_PALETTE.slate;

export interface DefaultCategorySeedItem {
  name: string;
  colorKey: CategoryColorKey;
}

export interface DefaultCategorySeedGroup {
  type: TransactionType;
  name: string;
  categories: readonly DefaultCategorySeedItem[];
}

export const DEFAULT_CATEGORY_SEED_GROUPS: readonly DefaultCategorySeedGroup[] = [
  {
    type: 'expense',
    name: '生活基本費',
    categories: [
      { name: '食費', colorKey: 'orange' },
      { name: '日用品', colorKey: 'amber' },
      { name: '医療・健康', colorKey: 'rose' },
    ],
  },
  {
    type: 'expense',
    name: '固定・インフラ',
    categories: [
      { name: '住居・光熱通信', colorKey: 'indigo' },
      { name: '交通費', colorKey: 'sky' },
    ],
  },
  {
    type: 'expense',
    name: 'ゆとり・自己投資',
    categories: [
      { name: '趣味・娯楽', colorKey: 'violet' },
      { name: '衣服・美容', colorKey: 'pink' },
      { name: '交際費', colorKey: 'teal' },
    ],
  },
  {
    type: 'expense',
    name: 'その他',
    categories: [{ name: 'その他', colorKey: 'slate' }],
  },
  {
    type: 'income',
    name: '定期収入',
    categories: [{ name: '給与', colorKey: 'emerald' }],
  },
  {
    type: 'income',
    name: '臨時・その他収入',
    categories: [
      { name: '賞与・副収入', colorKey: 'green' },
      { name: '臨時収入', colorKey: 'cyan' },
      { name: 'その他', colorKey: 'slate' },
    ],
  },
];

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  食費: CATEGORY_COLOR_PALETTE.orange,
  日用品: CATEGORY_COLOR_PALETTE.amber,
  交通費: CATEGORY_COLOR_PALETTE.sky,
  '住居・光熱通信': CATEGORY_COLOR_PALETTE.indigo,
  '趣味・娯楽': CATEGORY_COLOR_PALETTE.violet,
  '医療・健康': CATEGORY_COLOR_PALETTE.rose,
  '衣服・美容': CATEGORY_COLOR_PALETTE.pink,
  交際費: CATEGORY_COLOR_PALETTE.teal,
  給与: CATEGORY_COLOR_PALETTE.emerald,
  '賞与・副収入': CATEGORY_COLOR_PALETTE.green,
  臨時収入: CATEGORY_COLOR_PALETTE.cyan,
  その他: DEFAULT_CATEGORY_STYLE,
};

export function isValidTransactionType(value: string): value is TransactionType {
  return (TRANSACTION_TYPES as readonly string[]).includes(value);
}

export function isValidRecurringFrequency(value: string): value is RecurringFrequency {
  return (RECURRING_FREQUENCIES as readonly string[]).includes(value);
}

export function isPresetCategoryColorKey(value: string): value is CategoryColorKey {
  return (CATEGORY_COLOR_KEYS as readonly string[]).includes(value);
}

/**
 * プリセットキー（旧12色・新24色）または有効な6桁HEXコードを正規化して返す。
 * 無効な値の場合は `null` を返す。
 */
export function normalizeCategoryColorKey(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isPresetCategoryColorKey(trimmed)) {
    return trimmed;
  }
  return normalizeHexColor(trimmed);
}

export function isValidCategoryColorKey(value: string): boolean {
  return normalizeCategoryColorKey(value) !== null;
}

export function isValidPaymentMethod(value: string): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function isValidCardIssuer(value: string): value is CardIssuer {
  return (CARD_ISSUERS as readonly string[]).includes(value);
}

export function getCategoriesForType(type: TransactionType): readonly string[] {
  return type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
}

export function isValidCategoryForType(type: TransactionType, category: string): boolean {
  return getCategoriesForType(type).includes(category);
}

/**
 * プリセットキー（旧12色・新24色）またはカスタムHEXカラーコードから表示用スタイルを解決する。
 * 未定義・不正な値の場合はデフォルト（スレート系）へ安全にフォールバックする。
 */
export function resolveCategoryColorStyle(colorKey: string | null | undefined): CategoryStyle {
  if (!colorKey) return DEFAULT_CATEGORY_STYLE;
  const trimmed = colorKey.trim();
  if (!trimmed) return DEFAULT_CATEGORY_STYLE;
  if (isPresetCategoryColorKey(trimmed)) {
    return CATEGORY_COLOR_PALETTE[trimmed];
  }
  const normalizedHex = normalizeHexColor(trimmed);
  if (normalizedHex) {
    return buildDynamicCategoryStyle(normalizedHex);
  }
  return DEFAULT_CATEGORY_STYLE;
}

export function getCategoryStyleByColorKey(colorKey: string | null | undefined): CategoryStyle {
  return resolveCategoryColorStyle(colorKey);
}

export function getCategoryStyle(
  category: string,
  colorKeyMap?: Readonly<Record<string, string>>,
): CategoryStyle {
  if (colorKeyMap && Object.prototype.hasOwnProperty.call(colorKeyMap, category)) {
    return getCategoryStyleByColorKey(colorKeyMap[category]);
  }
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}

export function formatYen(amount: number): string {
  const truncated = Math.trunc(amount);
  const abs = Math.abs(truncated).toLocaleString('ja-JP');
  return truncated < 0 ? `-¥${abs}` : `¥${abs}`;
}

export function formatSignedYen(amount: number): string {
  const truncated = Math.trunc(amount);
  if (truncated > 0) return `+¥${truncated.toLocaleString('ja-JP')}`;
  return formatYen(truncated);
}

/** 年払い金額の月換算額（端数切り捨て）。 */
export function toMonthlyEquivalent(yearlyAmount: number): number {
  return Math.floor(yearlyAmount / 12);
}

export interface RecurringTotalTarget {
  amount: number;
  frequency: RecurringFrequency;
  isActive: boolean;
}

/**
 * 有効な固定費の実質月額合計を算出する。
 * 月払いはそのまま加算し、年払いは 12 で割って切り捨て（Math.floor）した値を加算する。
 */
export function calculateEffectiveMonthlyTotal(items: readonly RecurringTotalTarget[]): number {
  let total = 0;
  for (const item of items) {
    if (!item.isActive) continue;
    total += item.frequency === 'yearly' ? toMonthlyEquivalent(item.amount) : item.amount;
  }
  return total;
}
