import { cookies } from 'next/headers';
import {
  FINANCE_ANALYTICS_TILES_COOKIE,
  parseFinanceAnalyticsTiles,
  type FinanceAnalyticsTileId,
} from '@/lib/financeAnalyticsTiles';

/** サーバー側で Cookie から現在の家計簿グラフタイル配列を取得する。 */
export async function getFinanceAnalyticsTiles(): Promise<FinanceAnalyticsTileId[]> {
  const cookieStore = await cookies();
  return parseFinanceAnalyticsTiles(
    cookieStore.get(FINANCE_ANALYTICS_TILES_COOKIE)?.value,
  );
}
