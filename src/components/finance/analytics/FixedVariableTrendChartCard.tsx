"use client";

import { useState } from "react";
import { formatYen } from "@/lib/finance-constants";
import {
  calculateFixedRatio,
  formatAxisMonthLabel,
  formatCompactYenAxis,
  formatFullMonthLabel,
  formatMonthPeriodLabel,
  type MonthlyAnalyticsPoint,
} from "@/lib/financeAnalytics";

interface FixedVariableTrendChartCardProps {
  series: MonthlyAnalyticsPoint[];
  baseMonth: string;
}

const CHART_WIDTH = 520;
const CHART_HEIGHT = 210;
const PAD_LEFT = 46;
const PAD_RIGHT = 12;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

const FIXED_COLOR = "#0284c7";
const VARIABLE_COLOR = "#fbbf24";

function computeNiceMax(maxRaw: number): { max: number; ticks: number[] } {
  if (maxRaw <= 0) {
    return {
      max: 100_000,
      ticks: [0, 25_000, 50_000, 75_000, 100_000],
    };
  }
  const roughStep = maxRaw / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let stepMultiplier = 10;
  if (normalized <= 1) stepMultiplier = 1;
  else if (normalized <= 2) stepMultiplier = 2;
  else if (normalized <= 5) stepMultiplier = 5;

  const step = stepMultiplier * magnitude;
  const max = Math.ceil(maxRaw / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.01; v += step) {
    ticks.push(Math.round(v));
  }
  return { max, ticks };
}

export default function FixedVariableTrendChartCard({
  series,
  baseMonth,
}: FixedVariableTrendChartCardProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(baseMonth);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const focusedMonth = hoveredMonth ?? selectedMonth;
  const activePoint =
    series.find((p) => p.month === focusedMonth) ??
    series.find((p) => p.month === baseMonth) ??
    series[series.length - 1] ??
    null;

  const periodLabel =
    series.length > 0
      ? formatMonthPeriodLabel(series[0].month, series[series.length - 1].month)
      : "";

  const maxExpense = series.reduce((acc, p) => Math.max(acc, p.expense), 0);
  const axis = computeNiceMax(maxExpense);

  const getY = (value: number): number =>
    PAD_TOP + PLOT_HEIGHT - (value / axis.max) * PLOT_HEIGHT;

  const baseY = getY(0);
  const count = Math.max(1, series.length);
  const slotWidth = PLOT_WIDTH / count;
  const isDense = series.length >= 10;
  const barWidth = isDense
    ? Math.max(12, Math.min(24, slotWidth * 0.56))
    : Math.max(20, Math.min(36, slotWidth * 0.48));

  const activeFixedRatio = activePoint
    ? calculateFixedRatio(activePoint.fixedExpense, activePoint.expense)
    : 0;

  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            固定費・変動費の月次推移
          </h2>
          {periodLabel ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
              {periodLabel}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: FIXED_COLOR }}
              aria-hidden="true"
            />
            固定費
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: VARIABLE_COLOR }}
              aria-hidden="true"
            />
            変動費
          </span>
        </div>
      </div>

      {/* 積み上げ棒グラフ（SVG） */}
      <div className="mb-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-auto w-full min-w-[300px]"
          role="img"
          aria-label={`固定費・変動費の月次推移 ${periodLabel}`}
        >
          {/* 水平グリッド線とY軸ラベル */}
          {axis.ticks.map((tick) => {
            const y = getY(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={CHART_WIDTH - PAD_RIGHT}
                  y2={y}
                  stroke={isZero ? "#94a3b8" : "#e2e8f0"}
                  strokeWidth={isZero ? "1.2" : "1"}
                  strokeDasharray={isZero ? undefined : "3 3"}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] tabular-nums"
                >
                  {formatCompactYenAxis(tick)}
                </text>
              </g>
            );
          })}

          {series.map((point, index) => {
            const slotX = PAD_LEFT + slotWidth * index;
            const centerX = slotX + slotWidth / 2;
            const barX = centerX - barWidth / 2;
            const isFocused = activePoint?.month === point.month;

            const fixedTopY = getY(point.fixedExpense);
            const fixedH = Math.max(0, baseY - fixedTopY);

            const totalTopY = getY(point.fixedExpense + point.variableExpense);
            const variableH = Math.max(0, fixedTopY - totalTopY);

            const prevMonth = index > 0 ? series[index - 1].month : null;
            const includeYear =
              index === 0 || (prevMonth !== null && prevMonth.slice(0, 4) !== point.month.slice(0, 4));

            return (
              <g
                key={point.month}
                role="button"
                tabIndex={0}
                aria-label={`${formatFullMonthLabel(point.month)}: 固定費 ${formatYen(point.fixedExpense)}, 変動費 ${formatYen(point.variableExpense)}, 合計 ${formatYen(point.expense)}`}
                onClick={() => setSelectedMonth(point.month)}
                onMouseEnter={() => setHoveredMonth(point.month)}
                onMouseLeave={() => setHoveredMonth(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedMonth(point.month);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={slotX + 2}
                  y={PAD_TOP - 4}
                  width={Math.max(4, slotWidth - 4)}
                  height={PLOT_HEIGHT + 8}
                  rx={6}
                  fill={isFocused ? "#f1f5f9" : "transparent"}
                  className="transition-colors"
                />

                {/* 下段: 固定費 */}
                {fixedH > 0 ? (
                  <rect
                    x={barX}
                    y={fixedTopY}
                    width={barWidth}
                    height={fixedH}
                    rx={variableH > 0 ? 0 : 3}
                    fill={FIXED_COLOR}
                    opacity={isFocused ? 1 : 0.88}
                  />
                ) : null}

                {/* 上段: 変動費 */}
                {variableH > 0 ? (
                  <rect
                    x={barX}
                    y={totalTopY}
                    width={barWidth}
                    height={variableH}
                    rx={3}
                    fill={VARIABLE_COLOR}
                    opacity={isFocused ? 1 : 0.9}
                  />
                ) : null}

                {/* X軸月ラベル */}
                <text
                  x={centerX}
                  y={CHART_HEIGHT - 9}
                  textAnchor="middle"
                  className={`text-[10px] tabular-nums ${
                    isFocused
                      ? "fill-slate-900 font-semibold"
                      : "fill-slate-500 font-medium"
                  }`}
                >
                  {formatAxisMonthLabel(point.month, includeYear)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 選択・ホバー月のサマリーバー */}
      {activePoint ? (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
            <span>{formatFullMonthLabel(activePoint.month)}</span>
            {activePoint.month === baseMonth ? (
              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                基準月
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span className="text-slate-500">
              固定費{" "}
              <strong className="font-semibold text-sky-700">
                {formatYen(activePoint.fixedExpense)}
              </strong>
            </span>
            <span className="text-slate-500">
              変動費{" "}
              <strong className="font-semibold text-amber-700">
                {formatYen(activePoint.variableExpense)}
              </strong>
            </span>
            <span className="text-slate-500">
              合計{" "}
              <strong className="font-semibold text-slate-900">
                {formatYen(activePoint.expense)}
              </strong>
            </span>
            <span className="text-slate-500">
              固定費比率{" "}
              <strong className="font-semibold text-slate-800">
                {activeFixedRatio}%
              </strong>
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
