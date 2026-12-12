'use client';

import { useTransition } from 'react';
import { Star } from 'lucide-react';
import { setPrimaryGasStationAction } from '@/app/gas-forecast/actions';
import {
  GAS_FUEL_LABELS,
  formatGasPriceYen,
  type GasStationWithLatestPrice,
} from '@/lib/gasForecastTypes';

interface StationComparisonTableProps {
  stations: GasStationWithLatestPrice[];
  nationalRegularAvg: number | null;
  forecastDate: string | null;
}

export default function StationComparisonTable({
  stations,
  nationalRegularAvg,
  forecastDate,
}: StationComparisonTableProps) {
  const [isPending, startTransition] = useTransition();

  const handleSetPrimary = (id: number) => {
    startTransition(async () => {
      await setPrimaryGasStationAction(id);
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            お気に入り店舗・給油サービス別 本日の価格比較
          </h2>
          <p className="text-xs text-slate-500">
            メインに設定した店舗がホームダッシュボードのタイルに優先表示されます
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
              <th className="py-2.5 pr-4">店舗・サービス</th>
              <th className="px-3 py-2.5 text-right">レギュラー</th>
              <th className="px-3 py-2.5 text-right">ハイオク</th>
              <th className="px-3 py-2.5 text-right">軽油</th>
              <th className="px-3 py-2.5">情報基準日 / 区分</th>
              <th className="py-2.5 pl-3 text-right">メイン設定</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stations.map(({ station, latestPrice }) => (
              <tr
                key={station.id}
                className={station.isPrimary ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'}
              >
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{station.stationName}</span>
                    {station.isPrimary ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <Star size={10} className="fill-indigo-600" aria-hidden="true" />
                        メイン
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{station.brand}</span>
                    {station.area ? <span>・{station.area}</span> : null}
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      優先油種: {GAS_FUEL_LABELS[station.primaryFuel]}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
                  {formatGasPriceYen(latestPrice?.regularPrice ?? null)}
                </td>
                <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
                  {formatGasPriceYen(latestPrice?.highOctanePrice ?? null)}
                </td>
                <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
                  {formatGasPriceYen(latestPrice?.dieselPrice ?? null)}
                </td>
                <td className="px-3 py-3 text-xs text-slate-500">
                  {latestPrice ? (
                    <div>
                      <p className="tabular-nums">{latestPrice.fetchedDate}</p>
                      {latestPrice.sourceNote ? (
                        <p className="text-[11px] text-slate-400">{latestPrice.sourceNote}</p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-slate-400">未取得</span>
                  )}
                </td>
                <td className="py-3 pl-3 text-right">
                  {station.isPrimary ? (
                    <span className="text-xs font-medium text-indigo-600">表示中</span>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSetPrimary(station.id)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                    >
                      メインに設定
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {nationalRegularAvg !== null ? (
              <tr className="bg-slate-50/70 text-slate-600">
                <td className="py-3 pr-4">
                  <span className="font-medium text-slate-700">参考統計（全国平均目安）</span>
                  <p className="text-xs text-slate-400">経済産業省 資源エネルギー庁 調査目安</p>
                </td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">
                  {formatGasPriceYen(nationalRegularAvg)}
                </td>
                <td className="px-3 py-3 text-right text-slate-400">—</td>
                <td className="px-3 py-3 text-right text-slate-400">—</td>
                <td className="px-3 py-3 text-xs text-slate-500 tabular-nums">
                  {forecastDate ?? '—'}
                </td>
                <td className="py-3 pl-3 text-right text-xs text-slate-400">参考値</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
