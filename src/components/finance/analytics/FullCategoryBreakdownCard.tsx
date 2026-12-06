"use client";

import { useState } from "react";
import type { CategoryBreakdownItem } from "@/lib/finance";
import type { GroupBreakdownItem } from "@/lib/financeCategories";
import {
  formatYen,
  getCategoryStyle,
  getCategoryStyleByColorKey,
} from "@/lib/finance-constants";

interface FullCategoryBreakdownCardProps {
  items: CategoryBreakdownItem[];
  groupItems: GroupBreakdownItem[];
  colorMap: Record<string, string>;
  totalExpense: number;
}

type BreakdownMode = "category" | "group";

const CHART_SIZE = 220;
const BASE_STROKE_WIDTH = 30;
const ACTIVE_STROKE_WIDTH = 34;
const RADIUS = (CHART_SIZE - ACTIVE_STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function FullCategoryBreakdownCard({
  items,
  groupItems,
  colorMap,
  totalExpense,
}: FullCategoryBreakdownCardProps) {
  const [viewMode, setViewMode] = useState<BreakdownMode>("category");
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const isGroupMode = viewMode === "group";

  const chartEntries = isGroupMode
    ? groupItems.map((g) => ({
      key: g.groupId !== null ? `group-${g.groupId}` : "group-unclassified",
      label: g.groupName,
      amount: g.amount,
      percentage: g.percentage,
      count: g.count,
      color: getCategoryStyleByColorKey(g.colorKey).strokeColor,
    }))
    : items.map((c) => ({
      key: c.category,
      label: c.category,
      amount: c.amount,
      percentage: c.percentage,
      count: c.count,
      color: getCategoryStyle(c.category, colorMap).strokeColor,
    }));

  const segments = chartEntries.reduce<
    Array<{
      entry: (typeof chartEntries)[number];
      length: number;
      offset: number;
    }>
  >((acc, entry) => {
    const prevEnd =
      acc.length > 0 ? acc[acc.length - 1].offset + acc[acc.length - 1].length : 0;
    const ratio = totalExpense > 0 ? entry.amount / totalExpense : 0;
    const length = ratio * CIRCUMFERENCE;
    acc.push({
      entry,
      length,
      offset: prevEnd,
    });
    return acc;
  }, []);

  const hasExpenses = totalExpense > 0 && chartEntries.length > 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isGroupMode ? "グループ別支出内訳" : "カテゴリ別支出内訳"}
          </h2>
          {hasExpenses ? (
            <p className="mt-0.5 text-xs text-slate-500">
              全 {chartEntries.length} {isGroupMode ? "グループ" : "カテゴリ"} の支出構成
            </p>
          ) : null}
        </div>

        <div
          className="inline-flex rounded-lg bg-slate-100 p-0.5"
          role="tablist"
          aria-label="集計単位の切り替え"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isGroupMode}
            onClick={() => {
              setViewMode("category");
              setHoveredKey(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${!isGroupMode
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            カテゴリ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isGroupMode}
            onClick={() => {
              setViewMode("group");
              setHoveredKey(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${isGroupMode
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            グループ
          </button>
        </div>
      </div>

      {!hasExpenses ? (
        <p className="py-12 text-center text-sm text-slate-400">
          この月の支出データはありません
        </p>
      ) : (
        <div className="flex flex-col items-center gap-8 lg:flex-row lg:items-start">
          {/* 左側: SVG ドーナツグラフ */}
          <div className="relative flex shrink-0 items-center justify-center lg:sticky lg:top-6">
            <svg
              width={CHART_SIZE}
              height={CHART_SIZE}
              viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
              role="img"
              aria-label={`${isGroupMode ? "グループ別" : "カテゴリ別"}支出内訳 合計 ${formatYen(totalExpense)}`}
              className="overflow-visible"
            >
              {/* 背景リング */}
              <circle
                cx={CHART_SIZE / 2}
                cy={CHART_SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth={BASE_STROKE_WIDTH}
              />

              {/* セグメント（12時方向から時計回り） */}
              <g transform={`rotate(-90 ${CHART_SIZE / 2} ${CHART_SIZE / 2})`}>
                {segments.map(({ entry, length, offset }) => {
                  const isActive = hoveredKey === entry.key;
                  const isDimmed = hoveredKey !== null && hoveredKey !== entry.key;

                  return (
                    <circle
                      key={entry.key}
                      cx={CHART_SIZE / 2}
                      cy={CHART_SIZE / 2}
                      r={RADIUS}
                      fill="none"
                      stroke={entry.color}
                      strokeWidth={isActive ? ACTIVE_STROKE_WIDTH : BASE_STROKE_WIDTH}
                      strokeDasharray={`${length.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`}
                      strokeDashoffset={(-offset).toFixed(2)}
                      opacity={isDimmed ? 0.35 : 1}
                      aria-label={`${entry.label}: ${formatYen(entry.amount)} (${entry.percentage}%)`}
                      className="transition-all duration-150"
                      onMouseEnter={() => setHoveredKey(entry.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                    />
                  );
                })}
              </g>
            </svg>

            {/* ドーナツ中央: 支出合計金額 */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="text-xs font-medium text-slate-400">支出合計</span>
              <span className="mt-1 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
                {formatYen(totalExpense)}
              </span>
            </div>
          </div>

          {/* 右側: 全件リスト（色・名称・件数・金額・構成比・進捗バー） */}
          <ul className="w-full flex-1 space-y-2">
            {chartEntries.map((entry) => {
              const isHighlighted = hoveredKey === entry.key;
              const barWidth = totalExpense > 0
                ? Math.min(100, Math.max(0, (entry.amount / totalExpense) * 100))
                : 0;

              return (
                <li
                  key={entry.key}
                  onMouseEnter={() => setHoveredKey(entry.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className={`rounded-lg border px-3.5 py-2.5 transition-colors ${isHighlighted
                      ? "border-slate-300 bg-slate-50"
                      : "border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/70"
                    }`}
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-slate-800">
                        {entry.label}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {entry.count}件
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-3">
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatYen(entry.amount)}
                      </span>
                      <span className="w-10 text-right text-xs font-medium tabular-nums text-slate-500">
                        {entry.percentage}%
                      </span>
                    </div>
                  </div>

                  {/* 構成比進捗バー */}
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${barWidth.toFixed(1)}%`,
                        backgroundColor: entry.color,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
