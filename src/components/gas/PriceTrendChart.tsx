'use client';

import { useState } from 'react';
import {
  GAS_FUEL_LABELS,
  GAS_FUEL_TYPES,
  formatShortMonthDay,
  type GasFuelType,
  type GasStationPriceRecord,
} from '@/lib/gasForecastTypes';

interface PriceTrendChartProps {
  history: GasStationPriceRecord[];
  initialFuel: GasFuelType;
  expectedDeltaYen: number | null;
}

interface ChartPoint {
  label: string;
  price: number;
  isForecast: boolean;
}

function getPriceByFuel(record: GasStationPriceRecord, fuel: GasFuelType): number | null {
  switch (fuel) {
    case 'regular':
      return record.regularPrice;
    case 'high_octane':
      return record.highOctanePrice;
    case 'diesel':
      return record.dieselPrice;
  }
}

export default function PriceTrendChart({
  history,
  initialFuel,
  expectedDeltaYen,
}: PriceTrendChartProps) {
  const [selectedFuel, setSelectedFuel] = useState<GasFuelType>(initialFuel);

  const actualPoints: ChartPoint[] = history
    .map((item) => {
      const price = getPriceByFuel(item, selectedFuel);
      if (price === null || !Number.isFinite(price)) return null;
      return {
        label: formatShortMonthDay(item.fetchedDate),
        price: Math.trunc(price),
        isForecast: false,
      };
    })
    .filter((p): p is ChartPoint => p !== null);

  const allPoints: ChartPoint[] = [...actualPoints];
  if (actualPoints.length > 0 && expectedDeltaYen !== null) {
    const last = actualPoints[actualPoints.length - 1];
    allPoints.push({
      label: '来週予想',
      price: Math.trunc(last.price + expectedDeltaYen),
      isForecast: true,
    });
  }

  const width = 460;
  const height = 200;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const prices = allPoints.map((p) => p.price);
  const rawMin = prices.length > 0 ? Math.min(...prices) : 150;
  const rawMax = prices.length > 0 ? Math.max(...prices) : 180;
  const minVal = Math.floor((rawMin - 3) / 2) * 2;
  const maxVal = Math.ceil((rawMax + 3) / 2) * 2;
  const span = Math.max(4, maxVal - minVal);

  const getX = (index: number): number => {
    if (allPoints.length <= 1) return padLeft + plotW / 2;
    return padLeft + (plotW * index) / (allPoints.length - 1);
  };

  const getY = (price: number): number => {
    return padTop + plotH - ((price - minVal) / span) * plotH;
  };

  const actualCoords = actualPoints.map((p, idx) => ({
    ...p,
    x: getX(idx),
    y: getY(p.price),
  }));

  const forecastPoint =
    allPoints.length > actualPoints.length
      ? {
          ...allPoints[allPoints.length - 1],
          x: getX(allPoints.length - 1),
          y: getY(allPoints[allPoints.length - 1].price),
        }
      : null;

  const solidPath = actualCoords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const dashedSegment =
    actualCoords.length > 0 && forecastPoint
      ? `M ${actualCoords[actualCoords.length - 1].x.toFixed(1)} ${actualCoords[actualCoords.length - 1].y.toFixed(1)} L ${forecastPoint.x.toFixed(1)} ${forecastPoint.y.toFixed(1)}`
      : '';

  const yTicks = [minVal, Math.trunc((minVal + maxVal) / 2), maxVal];

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">価格推移 ＆ 来週予測</h2>
          <p className="text-xs text-slate-500">実線: 取得履歴 / 破線: 来週予想</p>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
          role="tablist"
          aria-label="油種切替"
        >
          {GAS_FUEL_TYPES.map((fuel) => {
            const active = fuel === selectedFuel;
            return (
              <button
                key={fuel}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedFuel(fuel)}
                className={
                  active
                    ? 'rounded-md bg-white px-2.5 py-1 font-semibold text-slate-900 shadow-xs'
                    : 'rounded-md px-2.5 py-1 font-medium text-slate-500 hover:text-slate-800'
                }
              >
                {GAS_FUEL_LABELS[fuel]}
              </button>
            );
          })}
        </div>
      </div>

      {allPoints.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center">
          <p className="text-sm font-medium text-slate-500">価格履歴データがまだありません</p>
          <p className="mt-1 text-xs text-slate-400">
            日次バッチまたは「最新情報に更新」でデータが蓄積されます
          </p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[320px]"
            role="img"
            aria-label={`${GAS_FUEL_LABELS[selectedFuel]}の価格推移および来週予測グラフ`}
          >
            {/* 水平グリッド線とY軸ラベル */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] tabular-nums"
                  >
                    ¥{tick}
                  </text>
                </g>
              );
            })}

            {/* 実線（過去〜本日） */}
            {actualCoords.length > 1 ? (
              <path
                d={solidPath}
                fill="none"
                stroke="#4f46e5"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {/* 破線（本日→来週予想） */}
            {dashedSegment ? (
              <path
                d={dashedSegment}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.5"
                strokeDasharray="5 4"
                strokeLinecap="round"
              />
            ) : null}

            {/* 実績ポイント */}
            {actualCoords.map((pt, idx) => (
              <g key={`${pt.label}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill="#ffffff"
                  stroke="#4f46e5"
                  strokeWidth="2.5"
                />
                <text
                  x={pt.x}
                  y={pt.y - 9}
                  textAnchor="middle"
                  className="fill-slate-700 text-[10px] font-semibold tabular-nums"
                >
                  ¥{pt.price}
                </text>
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] tabular-nums"
                >
                  {pt.label}
                </text>
              </g>
            ))}

            {/* 来週予想ポイント */}
            {forecastPoint ? (
              <g>
                <circle
                  cx={forecastPoint.x}
                  cy={forecastPoint.y}
                  r="4.5"
                  fill="#fef3c7"
                  stroke="#d97706"
                  strokeWidth="2.5"
                />
                <text
                  x={forecastPoint.x}
                  y={forecastPoint.y - 10}
                  textAnchor="middle"
                  className="fill-amber-700 text-[10px] font-bold tabular-nums"
                >
                  ¥{forecastPoint.price}
                </text>
                <text
                  x={forecastPoint.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-amber-700 text-[10px] font-semibold"
                >
                  {forecastPoint.label}
                </text>
              </g>
            ) : null}
          </svg>
        </div>
      )}
    </section>
  );
}
