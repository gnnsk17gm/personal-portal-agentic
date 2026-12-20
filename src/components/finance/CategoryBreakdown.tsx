"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { ChevronRight } from "lucide-react";
import { useFinanceViewNavigation } from "@/components/finance/FinanceHorizontalViewport";
import type { GroupBreakdownItem } from "@/lib/financeCategories";
import {
  buildFinanceAnalyticsHref,
  limitBreakdownEntries,
} from "@/lib/financeBreakdownView";
import {
  formatYen,
  getCategoryStyleByColorKey,
} from "@/lib/finance-constants";

interface CategoryBreakdownProps {
  month: string;
  groupItems: GroupBreakdownItem[];
  totalExpense: number;
}

const CHART_SIZE = 188;
const BASE_STROKE_WIDTH = 26;
const ACTIVE_STROKE_WIDTH = 30;
const RADIUS = (CHART_SIZE - ACTIVE_STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function CategoryBreakdown({
  month,
  groupItems,
  totalExpense,
}: CategoryBreakdownProps) {
  const router = useRouter();
  const viewNavigation = useFinanceViewNavigation();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const chartEntries = groupItems.map((g) => ({
    key: g.groupId !== null ? `group-${g.groupId}` : "group-unclassified",
    label: g.groupName,
    amount: g.amount,
    percentage: g.percentage,
    count: g.count,
    color: getCategoryStyleByColorKey(g.colorKey).strokeColor,
  }));

  const highlightedKey = hoveredKey;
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
            グループ別支出内訳
          </h2>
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
              aria-label={`グループ別支出内訳 合計 ${formatYen(totalExpense)}`}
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
                const isHighlighted = highlightedKey === entry.key;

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
                    </div>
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
