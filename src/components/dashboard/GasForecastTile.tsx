import {
  formatGasDiffYen,
  formatGasPriceYen,
  type GasForecastTrend,
  type GasTileSummary,
} from '@/lib/gasForecastTypes';

interface GasForecastTileProps {
  summary: GasTileSummary;
}

function getActionBarStyle(trend: GasForecastTrend | null): {
  barClass: string;
  symbol: string;
} {
  switch (trend) {
    case 'up':
      return {
        barClass: 'border-rose-200 bg-rose-50 text-rose-800',
        symbol: '↗',
      };
    case 'down':
      return {
        barClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        symbol: '↘',
      };
    case 'flat':
      return {
        barClass: 'border-slate-200 bg-slate-100 text-slate-700',
        symbol: '→',
      };
    default:
      return {
        barClass: 'border-slate-200 bg-slate-50 text-slate-500',
        symbol: '•',
      };
  }
}

function getDiffBadgeClass(diff: number | null): string {
  if (diff === null || diff === 0) {
    return 'bg-slate-100 text-slate-500';
  }
  if (diff > 0) {
    return 'bg-rose-50 text-rose-700';
  }
  return 'bg-emerald-50 text-emerald-700';
}

/**
 * ホームダッシュボード 1:1 正方形タイル内のガソリン予報表示（案A ミニマルレイアウト / Server Component）。
 * - 英語ラベルや予測根拠の長文テキストは表示しない。
 * - メイン油種の本日目安価格・先週比・給油アクション推奨・来週予想・3油種ミニ比較のみを配置する。
 */
export default function GasForecastTile({ summary }: GasForecastTileProps) {
  const actionStyle = getActionBarStyle(summary.trend);

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-3">
      {/* メイン価格エリア */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
            {summary.primaryFuelLabel}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${getDiffBadgeClass(summary.primaryDiff)}`}
          >
            先週比 {formatGasDiffYen(summary.primaryDiff)}
          </span>
        </div>

        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatGasPriceYen(summary.primaryPrice)}
          </span>
          <span className="text-xs font-medium text-slate-500">/ L</span>
        </div>
      </div>

      {/* 給油アクション判定バッジ */}
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${actionStyle.barClass}`}
      >
        <span className="truncate">
          {actionStyle.symbol} {summary.actionLabel}
        </span>
        {summary.nextWeekPrimaryPrice !== null ? (
          <span className="shrink-0 text-[11px] font-medium tabular-nums opacity-90">
            来週予想 {formatGasPriceYen(summary.nextWeekPrimaryPrice)}
          </span>
        ) : null}
      </div>

      {/* フッター: 3油種クイック比較 */}
      <div className="grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5">
        {summary.fuels.map((fuel) => {
          const isPrimary = fuel.fuel === summary.primaryFuel;
          return (
            <div
              key={fuel.fuel}
              className={
                isPrimary
                  ? 'rounded-lg bg-indigo-50/70 px-2 py-1.5 text-center'
                  : 'rounded-lg bg-slate-50 px-2 py-1.5 text-center'
              }
            >
              <p className="truncate text-[10px] font-medium text-slate-500">{fuel.label}</p>
              <p
                className={
                  isPrimary
                    ? 'mt-0.5 text-xs font-bold text-indigo-700 tabular-nums'
                    : 'mt-0.5 text-xs font-semibold text-slate-800 tabular-nums'
                }
              >
                {formatGasPriceYen(fuel.todayPrice)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
