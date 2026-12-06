import Link from "next/link";
import { BarChart3, Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import CategoryBreakdown from "@/components/finance/CategoryBreakdown";
import FinanceHorizontalViewport, {
  FinanceBackToTrackerButton,
} from "@/components/finance/FinanceHorizontalViewport";
import FinanceSummaryCards from "@/components/finance/FinanceSummaryCards";
import MasterManageMenu from "@/components/finance/MasterManageMenu";
import QuickTransactionForm from "@/components/finance/QuickTransactionForm";
import TransactionList from "@/components/finance/TransactionList";
import FullCategoryBreakdownCard from "@/components/finance/analytics/FullCategoryBreakdownCard";
import {
  ensureRecurringTransactionsForMonth,
  getCurrentMonth,
  getMonthlyFinanceOverview,
  getTodayDateString,
  normalizeMonthParam,
} from "@/lib/finance";
import { buildFinanceAnalyticsHref } from "@/lib/financeBreakdownView";
import type { FinanceView } from "@/lib/financeViewRoute";

interface FinanceViewShellProps {
  initialView: FinanceView;
  searchParams: { [key: string]: string | string[] | undefined };
}

function formatMonthHeading(month: string): string {
  const [year, m] = month.split("-");
  return `${year}年${Number(m)}月`;
}

export default function FinanceViewShell({
  initialView,
  searchParams,
}: FinanceViewShellProps) {
  const now = new Date();
  const currentMonth = getCurrentMonth(now);
  const month = normalizeMonthParam(searchParams.month, now);

  // 左右ペインの集計を一致させるため、当月アクセス時は固定費をオンデマンドでスナップショット計上
  ensureRecurringTransactionsForMonth(month, { currentMonth, now });

  const overview = getMonthlyFinanceOverview(month);
  const rawCategory = Array.isArray(searchParams.category)
    ? searchParams.category[0]
    : searchParams.category;
  const selectedCategory =
    typeof rawCategory === "string" && rawCategory.trim() !== ""
      ? rawCategory.trim()
      : null;

  const todayDate = getTodayDateString(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayDate = getTodayDateString(yesterday);

  const isCurrentMonth = month === currentMonth;

  const trackerPane = (
    <div className="space-y-6">
      {/* 対象月ナビゲーション */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-2">
          <Calendar size={18} className="text-slate-500" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            {formatMonthHeading(month)} の家計簿
          </h2>
          {isCurrentMonth ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              今月
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex items-center gap-1.5" aria-label="対象月の切り替え">
            <Link
              href={`/finance?month=${overview.prevMonth}`}
              aria-label="前月へ"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              前月
            </Link>
            {!isCurrentMonth ? (
              <Link
                href={`/finance?month=${currentMonth}`}
                className="rounded-lg border border-slate-200 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                今月へ戻る
              </Link>
            ) : null}
            <Link
              href={`/finance?month=${overview.nextMonth}`}
              aria-label="次月へ"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              次月
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </nav>

          {/* マスタ管理ドロップダウンメニュー（固定費・カード・カテゴリ・振り分けルール） */}
          <MasterManageMenu
            recurringList={overview.recurringList}
            expenseGroups={overview.categoryCatalog.expenseGroups}
            incomeGroups={overview.categoryCatalog.incomeGroups}
            expenseColorMap={overview.categoryCatalog.expenseColorMap}
            paymentCards={overview.paymentCards}
            categoryRules={overview.categoryRules}
          />
        </div>
      </div>

      {/* 月次サマリー & 予算管理 */}
      <FinanceSummaryCards summary={overview.summary} />

      {/* 収支入力 & カテゴリ別内訳 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <QuickTransactionForm
          currentMonth={month}
          todayDate={todayDate}
          yesterdayDate={yesterdayDate}
          expenseGroups={overview.categoryCatalog.expenseGroups}
          incomeGroups={overview.categoryCatalog.incomeGroups}
          paymentCards={overview.paymentCards}
        />
        <CategoryBreakdown
          month={month}
          items={overview.categoryBreakdown}
          groupItems={overview.groupBreakdown}
          colorMap={overview.categoryCatalog.expenseColorMap}
          totalExpense={overview.summary.totalExpense}
          selectedCategory={selectedCategory}
        />
      </div>

      {/* 収支明細一覧 */}
      <TransactionList
        month={month}
        transactions={overview.transactions}
        selectedCategory={selectedCategory}
        expenseGroups={overview.categoryCatalog.expenseGroups}
        incomeGroups={overview.categoryCatalog.incomeGroups}
        expenseColorMap={overview.categoryCatalog.expenseColorMap}
        incomeColorMap={overview.categoryCatalog.incomeColorMap}
        paymentCards={overview.paymentCards}
      />
    </div>
  );

  const analyticsPane = (
    <div className="space-y-6">
      {/* ヘッダーナビゲーション & 対象月スイッチャー */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <FinanceBackToTrackerButton />

          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-slate-500" aria-hidden="true" />
            <h1 className="text-base font-semibold text-slate-900">
              家計簿グラフ
            </h1>
            <span className="text-sm font-medium text-slate-500">
              {formatMonthHeading(month)}
            </span>
            {isCurrentMonth ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                今月
              </span>
            ) : null}
          </div>
        </div>

        <nav className="flex items-center gap-1.5" aria-label="対象月の切り替え">
          <Link
            href={buildFinanceAnalyticsHref(overview.prevMonth)}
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
            href={buildFinanceAnalyticsHref(overview.nextMonth)}
            aria-label="次月へ"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            次月
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </div>

      {/* 分析カード群（将来の月次推移・支払方法別グラフ追加を見据えたコンテナ） */}
      <div className="grid grid-cols-1 gap-6">
        <FullCategoryBreakdownCard
          items={overview.categoryBreakdown}
          groupItems={overview.groupBreakdown}
          colorMap={overview.categoryCatalog.expenseColorMap}
          totalExpense={overview.summary.totalExpense}
        />
      </div>
    </div>
  );

  return (
    <FinanceHorizontalViewport
      key={initialView}
      initialView={initialView}
      month={month}
      selectedCategory={selectedCategory}
      trackerPane={trackerPane}
      analyticsPane={analyticsPane}
    />
  );
}
