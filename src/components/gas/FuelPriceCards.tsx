import { ArrowDownRight, ArrowRight, ArrowUpRight, Fuel, MapPin } from 'lucide-react';
import {
  formatGasDiffYen,
  formatGasPriceYen,
  type FuelPriceSnapshot,
  type GasFavoriteStationRecord,
  type GasForecastTrend,
  type GasStationPriceRecord,
} from '@/lib/gasForecastTypes';

interface FuelPriceCardsProps {
  primaryStation: GasFavoriteStationRecord;
  latestPrice: GasStationPriceRecord | null;
  fuels: FuelPriceSnapshot[];
  trend: GasForecastTrend | null;
}

function TrendIcon({ trend }: { trend: GasForecastTrend | null }) {
  if (trend === 'up') {
    return <ArrowUpRight size={14} className="text-rose-600" aria-hidden="true" />;
  }
  if (trend === 'down') {
    return <ArrowDownRight size={14} className="text-emerald-600" aria-hidden="true" />;
  }
  return <ArrowRight size={14} className="text-slate-500" aria-hidden="true" />;
}

function getDiffBadgeClass(diff: number | null): string {
  if (diff === null || diff === 0) {
    return 'bg-slate-100 text-slate-600';
  }
  if (diff > 0) {
    return 'bg-rose-50 text-rose-700';
  }
  return 'bg-emerald-50 text-emerald-700';
}

export default function FuelPriceCards({
  primaryStation,
  latestPrice,
  fuels,
  trend,
}: FuelPriceCardsProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Fuel size={18} aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {primaryStation.stationName}
              </h2>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                メイン店舗
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {primaryStation.brand}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {primaryStation.area ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} aria-hidden="true" />
                  {primaryStation.area}
                </span>
              ) : null}
              <span>
                基準日: {latestPrice ? latestPrice.fetchedDate : '未取得'}
                {latestPrice?.sourceNote ? `（${latestPrice.sourceNote}）` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {fuels.map((item) => {
          const isPrimaryFuel = item.fuel === primaryStation.primaryFuel;
          return (
            <div
              key={item.fuel}
              className={
                isPrimaryFuel
                  ? 'rounded-xl border-2 border-indigo-300 bg-indigo-50/30 p-4 shadow-xs'
                  : 'rounded-xl border border-slate-200 bg-slate-50/40 p-4'
              }
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{item.label}</span>
                  {isPrimaryFuel ? (
                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      メイン油種
                    </span>
                  ) : null}
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${getDiffBadgeClass(item.diffYen)}`}
                >
                  先週比 {formatGasDiffYen(item.diffYen)}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatGasPriceYen(item.todayPrice)}
                </span>
                <span className="text-xs font-medium text-slate-500">/ L</span>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs">
                <span className="text-slate-500">来週予想</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                  <TrendIcon trend={trend} />
                  {item.nextWeekPrice !== null ? `${formatGasPriceYen(item.nextWeekPrice)} / L` : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
