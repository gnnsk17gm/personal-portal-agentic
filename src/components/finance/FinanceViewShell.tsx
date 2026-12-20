import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import CategoryBreakdown from "@/components/finance/CategoryBreakdown";
import FinanceHorizontalViewport from "@/components/finance/FinanceHorizontalViewport";
import FinanceSummaryCards from "@/components/finance/FinanceSummaryCards";
import MasterManageMenu from "@/components/finance/MasterManageMenu";
import QuickTransactionForm from "@/components/finance/QuickTransactionForm";
import TransactionList from "@/components/finance/TransactionList";
import FinanceAnalyticsPanel from "@/components/finance/analytics/FinanceAnalyticsPanel";
import {
  ensureRecurringTransactionsForMonth,
  getCurrentMonth,
  getMonthlyFinanceOverview,
  getTodayDateString,
  listTransactionsInMonthRange,
  normalizeMonthParam,
  shiftMonth,
} from "@/lib/finance";
import {
  buildMonthlyAnalyticsSeries,
  calculatePaymentBreakdown,
} from "@/lib/financeAnalytics";
import { getFinanceAnalyticsTiles } from "@/lib/financeAnalyticsTilesServer";
import type { FinanceView } from "@/lib/financeViewRoute";

interface FinanceViewShellProps {
  initialView: FinanceView;
  searchParams: { [key: string]: string | string[] | undefined };
}

function formatMonthHeading(month: string): string {
  const [year, m] = month.split("-");
  return `${year}年${Number(m)}月`;
}

export default async function FinanceViewShell({
  initialView,
  searchParams,
}: FinanceViewShellProps) {
  const initialAnalyticsTiles = await getFinanceAnalyticsTiles();
  const now = new Date();
  const currentMonth = getCurrentMonth(now);
  const month = normalizeMonthParam(searchParams.month, now);

  // 左右ペインの集計を一致させるため、当月アクセス時は固定費をオンデマンドでスナップショット計上
  ensureRecurringTransactionsForMonth(month, { currentMonth, now });

  const overview = getMonthlyFinanceOverview(month);

  // グラフ分析用: 基準月を終点とした直近12ヶ月分を一括取得し、6ヶ月表示はクライアント側で即時スライスする
  const analyticsStartMonth = shiftMonth(month, -11);
  const transactions12Months = listTransactionsInMonthRange(analyticsStartMonth, month);
  const analyticsSeries12Months = buildMonthlyAnalyticsSeries(month, transactions12Months, 12);
  const paymentBreakdown = calculatePaymentBreakdown(
    overview.transactions,
    overview.paymentCards,
  );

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

      {/* 収支入力 & グループ別支出内訳 */}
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
          groupItems={overview.groupBreakdown}
          totalExpense={overview.summary.totalExpense}
        />
      </div>

      {/* 収支明細一覧 */}
      <TransactionList
        transactions={overview.transactions}
        expenseGroups={overview.categoryCatalog.expenseGroups}
        incomeGroups={overview.categoryCatalog.incomeGroups}
        expenseColorMap={overview.categoryCatalog.expenseColorMap}
        incomeColorMap={overview.categoryCatalog.incomeColorMap}
        paymentCards={overview.paymentCards}
      />
    </div>
  );

  const analyticsPane = (
    <FinanceAnalyticsPanel
      month={month}
      currentMonth={currentMonth}
      prevMonth={overview.prevMonth}
      nextMonth={overview.nextMonth}
      series12Months={analyticsSeries12Months}
      categoryBreakdown={overview.categoryBreakdown}
      groupBreakdown={overview.groupBreakdown}
      expenseColorMap={overview.categoryCatalog.expenseColorMap}
      paymentBreakdown={paymentBreakdown}
      totalExpense={overview.summary.totalExpense}
      initialTiles={initialAnalyticsTiles}
    />
  );

  return (
    <FinanceHorizontalViewport
      key={initialView}
      initialView={initialView}
      month={month}
      trackerPane={trackerPane}
      analyticsPane={analyticsPane}
    />
  );
}
