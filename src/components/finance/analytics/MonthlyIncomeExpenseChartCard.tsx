"use client";

import { useState } from "react";
import { formatSignedYen, formatYen } from "@/lib/finance-constants";
import {
  calculateSavingsRate,
  formatAxisMonthLabel,
  formatCompactYenAxis,
  formatFullMonthLabel,
  formatMonthPeriodLabel,
  type MonthlyAnalyticsPoint,
} from "@/lib/financeAnalytics";

interface MonthlyIncomeExpenseChartCardProps {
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

const INCOME_COLOR = "#10b981";
const EXPENSE_COLOR = "#f43f5e";
const BALANCE_COLOR = "#4f46e5";

function computeNiceAxisRange(minRaw: number, maxRaw: number): {
  min: number;
  max: number;
  ticks: number[];
} {
  const safeMin = Math.min(0, minRaw);
  const safeMax = Math.max(0, maxRaw);

  if (safeMin === 0 && safeMax === 0) {
    return {
      min: 0,
      max: 100_000,
      ticks: [0, 25_000, 50_000, 75_000, 100_000],
    };
  }

  const rawSpan = safeMax - safeMin;
  const roughStep = rawSpan / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let stepMultiplier = 10;
  if (normalized <= 1) stepMultiplier = 1;
  else if (normalized <= 2) stepMultiplier = 2;
  else if (normalized <= 5) stepMultiplier = 5;

  const step = stepMultiplier * magnitude;
  const min = Math.floor(safeMin / step) * step;
  const max = Math.ceil(safeMax / step) * step;

  const ticks: number[] = [];
  for (let v = min; v <= max + step * 0.01; v += step) {
    ticks.push(Math.round(v));
  }
  return { min, max, ticks };
}

export default function MonthlyIncomeExpenseChartCard({
  series,
  baseMonth,
}: MonthlyIncomeExpenseChartCardProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(baseMonth);

  const activePoint =
    series.find((p) => p.month === selectedMonth) ??
    series.find((p) => p.month === baseMonth) ??
    series[series.length - 1] ??
    null;

  const periodLabel =
    series.length > 0
      ? formatMonthPeriodLabel(series[0].month, series[series.length - 1].month)
      : "";

  const allValues = series.flatMap((p) => [p.income, p.expense, p.balance]);
  const minVal = allValues.length > 0 ? Math.min(...allValues) : 0;
  const maxVal = allValues.length > 0 ? Math.max(...allValues) : 0;
  const axis = computeNiceAxisRange(minVal, maxVal);
  const span = Math.max(1, axis.max - axis.min);

  const getY = (value: number): number =>
    PAD_TOP + PLOT_HEIGHT - ((value - axis.min) / span) * PLOT_HEIGHT;

  const zeroY = getY(0);
  const count = Math.max(1, series.length);
  const slotWidth = PLOT_WIDTH / count;
  const isDense = series.length >= 10;
  const barWidth = isDense
    ? Math.max(7, Math.min(14, slotWidth * 0.34))
    : Math.max(12, Math.min(22, slotWidth * 0.3));
  const barGap = isDense ? 2 : 4;

  const lineCoords = series.map((point, index) => ({
    month: point.month,
    x: PAD_LEFT + slotWidth * index + slotWidth / 2,
    y: getY(point.balance),
  }));

  const linePath = lineCoords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const activeSavingsRate = activePoint
    ? calculateSavingsRate(activePoint.income, activePoint.balance)
    : null;

  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            月次収支の推移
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
              style={{ backgroundColor: INCOME_COLOR }}
              aria-hidden="true"
            />
            収入
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: EXPENSE_COLOR }}
              aria-hidden="true"
            />
            支出
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0.5 w-3.5 rounded-full"
              style={{ backgroundColor: BALANCE_COLOR }}
              aria-hidden="true"
            />
            収支差額
          </span>
        </div>
      </div>

      {/* コンボ SVG チャート */}
      <div className="mb-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-auto w-full min-w-[300px]"
          role="img"
          aria-label={`月次収支の推移 ${periodLabel}`}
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

          {/* 月別グループ（選択背景 + 並列棒） */}
          {series.map((point, index) => {
            const slotX = PAD_LEFT + slotWidth * index;
            const centerX = slotX + slotWidth / 2;
            const isSelected = activePoint?.month === point.month;
            const incomeY = getY(point.income);
            const incomeH = Math.max(0, zeroY - incomeY);
            const expenseY = getY(point.expense);
            const expenseH = Math.max(0, zeroY - expenseY);
            const prevMonth = index > 0 ? series[index - 1].month : null;
            const includeYear =
              index === 0 || (prevMonth !== null && prevMonth.slice(0, 4) !== point.month.slice(0, 4));

            return (
              <g
                key={point.month}
                role="button"
                tabIndex={0}
                aria-label={`${formatFullMonthLabel(point.month)}: 収入 ${formatYen(point.income)}, 支出 ${formatYen(point.expense)}, 差額 ${formatSignedYen(point.balance)}`}
                onClick={() => setSelectedMonth(point.month)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedMonth(point.month);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* クリック領域 & 選択ハイライト */}
                <rect
                  x={slotX + 2}
                  y={PAD_TOP - 4}
                  width={Math.max(4, slotWidth - 4)}
                  height={PLOT_HEIGHT + 8}
                  rx={6}
                  fill={isSelected ? "#f1f5f9" : "transparent"}
                  className="transition-colors hover:fill-slate-50"
                />

                {/* 収入バー */}
                {incomeH > 0 ? (
                  <rect
                    x={centerX - barWidth - barGap / 2}
                    y={incomeY}
                    width={barWidth}
                    height={incomeH}
                    rx={3}
                    fill={INCOME_COLOR}
                    opacity={isSelected ? 1 : 0.85}
                  />
                ) : null}

                {/* 支出バー */}
                {expenseH > 0 ? (
                  <rect
                    x={centerX + barGap / 2}
                    y={expenseY}
                    width={barWidth}
                    height={expenseH}
                    rx={3}
                    fill={EXPENSE_COLOR}
                    opacity={isSelected ? 1 : 0.85}
                  />
                ) : null}

                {/* X軸月ラベル */}
                <text
                  x={centerX}
                  y={CHART_HEIGHT - 9}
                  textAnchor="middle"
                  className={`text-[10px] tabular-nums ${
                    isSelected
                      ? "fill-slate-900 font-semibold"
                      : "fill-slate-500 font-medium"
                  }`}
                >
                  {formatAxisMonthLabel(point.month, includeYear)}
                </text>
              </g>
            );
          })}

          {/* 収支差額の折れ線 */}
          {lineCoords.length > 1 ? (
            <path
              d={linePath}
              fill="none"
              stroke={BALANCE_COLOR}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none"
            />
          ) : null}

          {/* 収支差額のドット */}
          {lineCoords.map((pt) => {
            const isSelected = activePoint?.month === pt.month;
            return (
              <circle
                key={pt.month}
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 5 : 3.5}
                fill={isSelected ? BALANCE_COLOR : "#ffffff"}
                stroke={BALANCE_COLOR}
                strokeWidth="2"
                className="pointer-events-none transition-all"
              />
            );
          })}
        </svg>
      </div>

      {/* クリック月の詳細サマリーバー */}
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
              収入{" "}
              <strong className="font-semibold text-emerald-700">
                {formatYen(activePoint.income)}
              </strong>
            </span>
            <span className="text-slate-500">
              支出{" "}
              <strong className="font-semibold text-rose-600">
                {formatYen(activePoint.expense)}
              </strong>
            </span>
            <span className="text-slate-500">
              収支差額{" "}
              <strong
                className={`font-semibold ${
                  activePoint.balance > 0
                    ? "text-indigo-700"
                    : activePoint.balance < 0
                      ? "text-rose-600"
                      : "text-slate-700"
                }`}
              >
                {formatSignedYen(activePoint.balance)}
              </strong>
            </span>
            <span className="text-slate-500">
              貯蓄率{" "}
              <strong className="font-semibold text-slate-800">
                {activeSavingsRate !== null
                  ? `${activeSavingsRate.toFixed(1)}%`
                  : "—"}
              </strong>
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
