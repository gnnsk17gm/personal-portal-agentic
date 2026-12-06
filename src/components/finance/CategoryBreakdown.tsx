"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { ChevronRight, X } from "lucide-react";
import { useFinanceViewNavigation } from "@/components/finance/FinanceHorizontalViewport";
import type { CategoryBreakdownItem } from "@/lib/finance";
import type { GroupBreakdownItem } from "@/lib/financeCategories";
import {
  buildFinanceAnalyticsHref,
  limitBreakdownEntries,
} from "@/lib/financeBreakdownView";
import {
  formatYen,
  getCategoryStyle,
  getCategoryStyleByColorKey,
} from "@/lib/finance-constants";

interface CategoryBreakdownProps {
  month: string;
  items: CategoryBreakdownItem[];
  groupItems: GroupBreakdownItem[];
  colorMap: Record<string, string>;
  totalExpense: number;
  selectedCategory: string | null;
}

type BreakdownMode = "category" | "group";

function buildCategoryHref(month: string, category: string | null): string {
  const params = new URLSearchParams({ month });
  if (category) {
    params.set("category", category);
  }
  return `/finance?${params.toString()}`;
}

const CHART_SIZE = 188;
const BASE_STROKE_WIDTH = 26;
const ACTIVE_STROKE_WIDTH = 30;
const RADIUS = (CHART_SIZE - ACTIVE_STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function CategoryBreakdown({
  month,
  items,
  groupItems,
  colorMap,
  totalExpense,
  selectedCategory,
}: CategoryBreakdownProps) {
  const router = useRouter();
  const viewNavigation = useFinanceViewNavigation();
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

  const highlightedKey = hoveredKey ?? (!isGroupMode ? selectedCategory : null);
  const analyticsHref = buildFinanceAnalyticsHref(month);
  const { visibleEntries, hiddenCount } = limitBreakdownEntries(chartEntries);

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

  const handleSegmentClick = (
    event: MouseEvent<SVGCircleElement>,
    category: string,
  ) => {
    if (isGroupMode) return;
    event.stopPropagation();
    const nextCategory = selectedCategory === category ? null : category;
    router.push(buildCategoryHref(month, nextCategory), { scroll: false });
  };

  const openAnalytics = () => {
    if (viewNavigation) {
      viewNavigation.navigateTo("analytics");
      return;
    }
    router.push(analyticsHref);
  };

  const handlePanelClick = () => {
    openAnalytics();
  };

  const handleAnalyticsLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation();
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (viewNavigation) {
      event.preventDefault();
      viewNavigation.navigateTo("analytics");
    }
  };

  return (
    <section
      onClick={handlePanelClick}
      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            {isGroupMode ? "グループ別支出内訳" : "カテゴリ別支出内訳"}
          </h2>
          {!isGroupMode && selectedCategory ? (
            <Link
              href={buildCategoryHref(month, null)}
              scroll={false}
              onClick={(event) => event.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200"
            >
              <X size={12} aria-hidden="true" />
              {selectedCategory}
            </Link>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex rounded-lg bg-slate-100 p-0.5"
            role="tablist"
            aria-label="集計単位の切り替え"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isGroupMode}
              onClick={(event) => {
                event.stopPropagation();
                setViewMode("category");
                setHoveredKey(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${!isGroupMode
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
              onClick={(event) => {
                event.stopPropagation();
                setViewMode("group");
                setHoveredKey(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${isGroupMode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
                }`}
            >
              グループ
            </button>
          </div>

          <Link
            href={analyticsHref}
            onClick={handleAnalyticsLinkClick}
            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            詳細表示
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {chartEntries.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">
          この月の支出データはまだありません
        </p>
      ) : (
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {/* 左側: SVG ドーナツグラフ */}
          <div className="relative flex shrink-0 items-center justify-center">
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
                  const isActive = highlightedKey === entry.key;
                  const isDimmed =
                    highlightedKey !== null && highlightedKey !== entry.key;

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
                      className="cursor-pointer transition-all duration-150"
                      onMouseEnter={() => setHoveredKey(entry.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={(event) => handleSegmentClick(event, entry.key)}
                    />
                  );
                })}
              </g>
            </svg>

            {/* ドーナツ中央: 支出合計金額 */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="text-[11px] font-medium text-slate-400">支出合計</span>
              <span className="mt-0.5 text-base font-bold tracking-tight text-slate-900 tabular-nums">
                {formatYen(totalExpense)}
              </span>
            </div>
          </div>

          {/* 右側: 凡例リスト（上位 5 件 + 他 ●件） */}
          <div className="w-full flex-1">
            <ul className="space-y-1.5">
              {visibleEntries.map((entry) => {
                const isSelected = !isGroupMode && selectedCategory === entry.key;
                const isHighlighted = highlightedKey === entry.key;

                const rowInner = (
                  <>
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-slate-800">{entry.label}</span>
                      <span className="shrink-0 text-xs text-slate-400">{entry.count}件</span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2.5">
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatYen(entry.amount)}
                      </span>
                      <span className="w-9 text-right text-xs tabular-nums text-slate-500">
                        {entry.percentage}%
                      </span>
                    </div>
                  </>
                );

                if (isGroupMode) {
                  return (
                    <li key={entry.key}>
                      <div
                        onMouseEnter={() => setHoveredKey(entry.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${isHighlighted
                            ? "border-slate-200 bg-slate-50"
                            : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
                          }`}
                      >
                        {rowInner}
                      </div>
                    </li>
                  );
                }

                const nextHref = buildCategoryHref(month, isSelected ? null : entry.key);
                return (
                  <li key={entry.key}>
                    <Link
                      href={nextHref}
                      scroll={false}
                      onClick={(event) => event.stopPropagation()}
                      onMouseEnter={() => setHoveredKey(entry.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${isSelected
                          ? "border-slate-900 bg-slate-50"
                          : isHighlighted
                            ? "border-slate-200 bg-slate-50"
                            : "border-transparent hover:border-slate-200 hover:bg-slate-50/70"
                        }`}
                    >
                      {rowInner}
                    </Link>
                  </li>
                );
              })}
            </ul>

            {hiddenCount > 0 ? (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
                <span>他 {hiddenCount}件</span>
                <span className="inline-flex items-center gap-0.5 text-slate-600">
                  すべて表示
                  <ChevronRight size={13} aria-hidden="true" />
                </span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
