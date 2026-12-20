export type FinanceAnalyticsTileId =
  | 'income-expense'
  | 'fixed-variable'
  | 'category-breakdown'
  | 'payment-breakdown';

export interface FinanceAnalyticsTileDefinition {
  id: FinanceAnalyticsTileId;
  title: string;
  description: string;
}

export const FINANCE_ANALYTICS_TILES_COOKIE = 'finance_analytics_tiles';
export const FINANCE_ANALYTICS_TILES_MAX_AGE = 60 * 60 * 24 * 365;

/** 利用可能な家計簿グラフタイルのマスターレジストリ */
export const FINANCE_ANALYTICS_TILE_REGISTRY: readonly FinanceAnalyticsTileDefinition[] = [
  {
    id: 'income-expense',
    title: '月次収支の推移',
    description: '収入・支出と収支差額の月次推移グラフ',
  },
  {
    id: 'fixed-variable',
    title: '固定費・変動費の月次推移',
    description: '固定費と変動費の積み上げ推移グラフ',
  },
  {
    id: 'category-breakdown',
    title: '支出内訳（グループ別・カテゴリ別）',
    description: '基準月の支出構成ドーナツグラフと全件リスト',
  },
  {
    id: 'payment-breakdown',
    title: '支払い方法・所持カード別内訳',
    description: '決済手段・所持カード別の支出構成',
  },
] as const;

/** 初回（Cookie未設定時）のデフォルト配置 */
export const DEFAULT_FINANCE_ANALYTICS_TILES: readonly FinanceAnalyticsTileId[] = [
  'income-expense',
  'fixed-variable',
  'category-breakdown',
  'payment-breakdown',
] as const;

const VALID_TILE_IDS = new Set<string>(
  FINANCE_ANALYTICS_TILE_REGISTRY.map((tile) => tile.id),
);

/** 未知の値が有効な FinanceAnalyticsTileId かどうかを判定する Type Guard */
export function isFinanceAnalyticsTileId(value: unknown): value is FinanceAnalyticsTileId {
  return typeof value === 'string' && VALID_TILE_IDS.has(value);
}

/** 任意の配列から有効なタイルIDのみを抽出し、重複を除去（初出順を維持）する */
export function sanitizeFinanceAnalyticsTiles(
  ids: readonly unknown[],
): FinanceAnalyticsTileId[] {
  const seen = new Set<FinanceAnalyticsTileId>();
  const result: FinanceAnalyticsTileId[] = [];

  for (const id of ids) {
    if (isFinanceAnalyticsTileId(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  return result;
}

/**
 * Cookie の生文字列（JSON配列）を安全な FinanceAnalyticsTileId 配列にパースする。
 * - 未設定（undefined / null / 空文字）または不正なJSONの場合はデフォルト4種を返す。
 * - 空配列 "[]" が明示的に保存されている場合はそのまま [] を返す。
 * - 不正なIDや重複は安全にフィルタリングする。
 */
export function parseFinanceAnalyticsTiles(
  raw: string | null | undefined,
): FinanceAnalyticsTileId[] {
  if (raw === undefined || raw === null || raw === '') {
    return [...DEFAULT_FINANCE_ANALYTICS_TILES];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_FINANCE_ANALYTICS_TILES];
    }
    return sanitizeFinanceAnalyticsTiles(parsed);
  } catch {
    return [...DEFAULT_FINANCE_ANALYTICS_TILES];
  }
}

/** タイルID配列を Cookie 保存用の JSON 文字列にシリアライズする */
export function serializeFinanceAnalyticsTiles(
  tiles: readonly FinanceAnalyticsTileId[],
): string {
  return JSON.stringify(sanitizeFinanceAnalyticsTiles(tiles));
}

/**
 * 任意のインデックス間でタイルを移動した新しい配列を返す（イミュータブル）。
 * - fromIndex が範囲外または非整数のときは元配列のコピーをそのまま返す。
 * - toIndex が範囲外のときは 0 〜 length - 1 に丸める（clamp）。
 */
export function reorderFinanceAnalyticsTiles(
  tiles: readonly FinanceAnalyticsTileId[],
  fromIndex: number,
  toIndex: number,
): FinanceAnalyticsTileId[] {
  if (
    tiles.length === 0 ||
    !Number.isInteger(fromIndex) ||
    fromIndex < 0 ||
    fromIndex >= tiles.length
  ) {
    return [...tiles];
  }

  const clampedTo = Math.max(0, Math.min(tiles.length - 1, Math.trunc(toIndex)));
  if (fromIndex === clampedTo) {
    return [...tiles];
  }

  const next = [...tiles];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(clampedTo, 0, moved);
  return next;
}

/** 指定したタイルを配列から削除した新しい配列を返す */
export function removeFinanceAnalyticsTile(
  tiles: readonly FinanceAnalyticsTileId[],
  id: FinanceAnalyticsTileId,
): FinanceAnalyticsTileId[] {
  return tiles.filter((tileId) => tileId !== id);
}

/** 指定したタイルを配列末尾に追加した新しい配列を返す（重複および不正IDは追加しない） */
export function addFinanceAnalyticsTile(
  tiles: readonly FinanceAnalyticsTileId[],
  id: FinanceAnalyticsTileId,
): FinanceAnalyticsTileId[] {
  if (!isFinanceAnalyticsTileId(id) || tiles.includes(id)) {
    return [...tiles];
  }
  return [...tiles, id];
}

/** 現在未配置で追加可能なグラフタイル定義一覧を返す */
export function getAvailableFinanceAnalyticsTilesToAdd(
  tiles: readonly FinanceAnalyticsTileId[],
): FinanceAnalyticsTileDefinition[] {
  const activeSet = new Set<FinanceAnalyticsTileId>(tiles);
  return FINANCE_ANALYTICS_TILE_REGISTRY.filter((tile) => !activeSet.has(tile.id));
}
