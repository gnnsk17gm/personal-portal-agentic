"use client";

import {
  useMemo,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { BarChart3, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { updateFinanceAnalyticsTilesAction } from "@/app/finance/actions";
import { FinanceBackToTrackerButton } from "@/components/finance/FinanceHorizontalViewport";
import AnalyticsChartTile from "@/components/finance/analytics/AnalyticsChartTile";
import FixedVariableTrendChartCard from "@/components/finance/analytics/FixedVariableTrendChartCard";
import FullCategoryBreakdownCard from "@/components/finance/analytics/FullCategoryBreakdownCard";
import MonthlyIncomeExpenseChartCard from "@/components/finance/analytics/MonthlyIncomeExpenseChartCard";
import PaymentBreakdownCard from "@/components/finance/analytics/PaymentBreakdownCard";
import type { CategoryBreakdownItem } from "@/lib/finance";
import {
  DEFAULT_ANALYTICS_RANGE_MONTHS,
  formatFullMonthLabel,
  type AnalyticsRangeMonths,
  type MonthlyAnalyticsPoint,
  type PaymentBreakdownItem,
} from "@/lib/financeAnalytics";
import {
  addFinanceAnalyticsTile,
  getAvailableFinanceAnalyticsTilesToAdd,
  isFinanceAnalyticsTileId,
  removeFinanceAnalyticsTile,
  reorderFinanceAnalyticsTiles,
  type FinanceAnalyticsTileId,
} from "@/lib/financeAnalyticsTiles";
import { buildFinanceAnalyticsHref } from "@/lib/financeBreakdownView";
import type { GroupBreakdownItem } from "@/lib/financeCategories";
import { isInteractiveTarget } from "@/lib/longPress";

interface FinanceAnalyticsPanelProps {
  month: string;
  currentMonth: string;
  prevMonth: string;
  nextMonth: string;
  series12Months: MonthlyAnalyticsPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  groupBreakdown: GroupBreakdownItem[];
  expenseColorMap: Record<string, string>;
  paymentBreakdown: PaymentBreakdownItem[];
  totalExpense: number;
  initialTiles: FinanceAnalyticsTileId[];
}

const RANGE_OPTIONS: ReadonlyArray<{ value: AnalyticsRangeMonths; label: string }> = [
  { value: 6, label: "直近6ヶ月" },
  { value: 12, label: "直近12ヶ月" },
];

export default function FinanceAnalyticsPanel({
  month,
  currentMonth,
  prevMonth,
  nextMonth,
  series12Months,
  categoryBreakdown,
  groupBreakdown,
  expenseColorMap,
  paymentBreakdown,
  totalExpense,
  initialTiles,
}: FinanceAnalyticsPanelProps) {
  const [rangeMonths, setRangeMonths] = useState<AnalyticsRangeMonths>(
    DEFAULT_ANALYTICS_RANGE_MONTHS,
  );
  const [tiles, setTiles] = useState<FinanceAnalyticsTileId[]>(initialTiles);
  const [isEditing, setIsEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const suppressBackgroundClickRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const visibleSeries = useMemo(
    () => (rangeMonths === 6 ? series12Months.slice(-6) : series12Months),
    [rangeMonths, series12Months],
  );

  const availableTiles = getAvailableFinanceAnalyticsTilesToAdd(tiles);

  const persistTiles = (nextTiles: FinanceAnalyticsTileId[]) => {
    setTiles(nextTiles);
    startTransition(async () => {
      await updateFinanceAnalyticsTilesAction(nextTiles);
    });
  };

  const suppressNextBackgroundClick = () => {
    suppressBackgroundClickRef.current = true;
    setTimeout(() => {
      suppressBackgroundClickRef.current = false;
    }, 0);
  };

  const handleRemove = (id: FinanceAnalyticsTileId) => {
    persistTiles(removeFinanceAnalyticsTile(tiles, id));
  };

  const handleAdd = (id: FinanceAnalyticsTileId) => {
    persistTiles(addFinanceAnalyticsTile(tiles, id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    suppressNextBackgroundClick();

    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    if (!isFinanceAnalyticsTileId(activeId) || !isFinanceAnalyticsTileId(overId)) {
      return;
    }

    const fromIndex = tiles.indexOf(activeId);
    const toIndex = tiles.indexOf(overId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
      return;
    }

    persistTiles(reorderFinanceAnalyticsTiles(tiles, fromIndex, toIndex));
  };

  const handleDragCancel = () => {
    suppressNextBackgroundClick();
  };

  const handleBackgroundClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!isEditing) return;
    if (suppressBackgroundClickRef.current) return;

    const target = event.target;
    if (target instanceof Element && target.closest('[data-tile-surface="true"]')) {
      return;
    }
    if (isInteractiveTarget(target)) {
      return;
    }

    setIsEditing(false);
  };

  const tileSlots: Record<FinanceAnalyticsTileId, { title: string; content: ReactNode }> = {
    "income-expense": {
      title: "月次収支の推移",
      content: (
        <MonthlyIncomeExpenseChartCard
          key={`income-expense-${month}`}
          series={visibleSeries}
          baseMonth={month}
        />
      ),
    },
    "fixed-variable": {
      title: "固定費・変動費の月次推移",
      content: (
        <FixedVariableTrendChartCard
          key={`fixed-variable-${month}`}
          series={visibleSeries}
          baseMonth={month}
        />
      ),
    },
    "category-breakdown": {
      title: "支出内訳",
      content: (
        <FullCategoryBreakdownCard
          items={categoryBreakdown}
          groupItems={groupBreakdown}
          colorMap={expenseColorMap}
          totalExpense={totalExpense}
        />
      ),
    },
    "payment-breakdown": {
      title: "支払い方法・所持カード別内訳",
      content: (
        <PaymentBreakdownCard
          items={paymentBreakdown}
          totalExpense={totalExpense}
        />
      ),
    },
  };

  const isCurrentMonth = month === currentMonth;

  return (
    <div
      onClick={handleBackgroundClick}
      className={`space-y-4 ${isEditing ? "min-h-[60vh] pb-12" : ""}`}
    >
      {/* ヘッダーナビゲーション & 基準月スイッチャー & 期間切替トグル */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div onClickCapture={() => setIsEditing(false)}>
            <FinanceBackToTrackerButton />
          </div>

          <div className="flex items-center gap-2">
            <BarChart3 size={16} className="text-slate-500" aria-hidden="true" />
            <h1 className="text-sm font-semibold text-slate-900">
              家計簿グラフ
            </h1>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {formatFullMonthLabel(month)}
            </span>
            {isCurrentMonth ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                今月
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <nav className="flex items-center gap-1.5" aria-label="対象月の切り替え">
            <Link
              href={buildFinanceAnalyticsHref(prevMonth)}
              aria-label="前月へ"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              前月
            </Link>
            {!isCurrentMonth ? (
              <Link
                href={buildFinanceAnalyticsHref(currentMonth)}
                className="rounded-lg border border-slate-200 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                今月
              </Link>
            ) : null}
            <Link
              href={buildFinanceAnalyticsHref(nextMonth)}
              aria-label="次月へ"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              次月
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </nav>

          {/* 直近6ヶ月 / 直近12ヶ月 トグル */}
          <div
            className="inline-flex rounded-lg bg-slate-100 p-0.5"
            role="tablist"
            aria-label="推移グラフの集計期間"
          >
            {RANGE_OPTIONS.map((option) => {
              const isSelected = rangeMonths === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setRangeMonths(option.value)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* グラフタイルグリッド（長押しで編集モード・ドラッグ並び替え・非表示/再追加） */}
      {!isEditing && tiles.length === 0 ? (
        <div
          data-tile-surface="true"
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center"
        >
          <p className="text-sm font-medium text-slate-700">表示中のグラフがありません</p>
          <p className="mt-1 text-xs text-slate-400">
            下のボタンから表示したいグラフを追加できます。
          </p>
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            <Plus size={14} aria-hidden="true" />
            <span>グラフを追加する</span>
          </button>
        </div>
      ) : (
        <DndContext
          id="finance-analytics-tile-dnd"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <SortableContext items={tiles} strategy={rectSortingStrategy}>
            <div
              className={`grid grid-cols-1 gap-4 xl:grid-cols-2 ${
                isEditing ? "px-3 pt-3" : ""
              }`}
            >
              {tiles.map((id, index) => {
                const slot = tileSlots[id];
                if (!slot) return null;
                return (
                  <AnalyticsChartTile
                    key={id}
                    id={id}
                    title={slot.title}
                    isEditing={isEditing}
                    jiggleVariant={(index % 3) as 0 | 1 | 2}
                    onEnterEditMode={() => setIsEditing(true)}
                    onRemove={() => handleRemove(id)}
                  >
                    {slot.content}
                  </AnalyticsChartTile>
                );
              })}

              {isEditing ? (
                <section
                  aria-label="グラフを追加"
                  data-tile-surface="true"
                  className="flex min-h-[260px] flex-col rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5"
                >
                  <div className="mb-3 flex shrink-0 items-center gap-2 text-sm font-semibold text-slate-700">
                    <Plus size={16} className="text-indigo-600" aria-hidden="true" />
                    <span>グラフを追加</span>
                  </div>
                  {availableTiles.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center text-center">
                      <p className="text-sm font-medium text-slate-500">
                        すべてのグラフが配置済みです
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        不要なグラフを非表示にすると、ここから再追加できます。
                      </p>
                    </div>
                  ) : (
                    <ul className="flex-1 space-y-2.5 overflow-y-auto">
                      {availableTiles.map((tile) => (
                        <li
                          key={tile.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-2xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-800">
                              {tile.title}
                            </p>
                            <p className="truncate text-xs text-slate-400">
                              {tile.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAdd(tile.id)}
                            disabled={isPending}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
                          >
                            <Plus size={13} aria-hidden="true" />
                            <span>追加</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
