import { formatYen } from "@/lib/finance-constants";
import type {
  PaymentBreakdownItem,
  PaymentBreakdownKind,
} from "@/lib/financeAnalytics";

interface PaymentBreakdownCardProps {
  items: PaymentBreakdownItem[];
  totalExpense: number;
}

const KIND_STYLES: Record<
  PaymentBreakdownKind,
  { badgeClass: string; barColor: string }
> = {
  credit_card: {
    badgeClass: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
    barColor: "#6366f1",
  },
  bank_transfer: {
    badgeClass: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
    barColor: "#0284c7",
  },
  e_money: {
    badgeClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    barColor: "#10b981",
  },
  cash: {
    badgeClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    barColor: "#f59e0b",
  },
  unspecified: {
    badgeClass: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
    barColor: "#94a3b8",
  },
};

export default function PaymentBreakdownCard({
  items,
  totalExpense,
}: PaymentBreakdownCardProps) {
  const hasExpenses = totalExpense > 0 && items.length > 0;

  return (
    <section className="h-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            支払い方法・所持カード別内訳
          </h2>
          {hasExpenses ? (
            <p className="mt-0.5 text-[11px] text-slate-500">
              全 {items.length} 件の決済区分（合計 {formatYen(totalExpense)}）
            </p>
          ) : null}
        </div>
      </div>

      {!hasExpenses ? (
        <p className="py-10 text-center text-xs text-slate-400">
          この月の支出データはありません
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => {
            const style = KIND_STYLES[item.kind];
            const barWidth =
              totalExpense > 0
                ? Math.min(100, Math.max(0, (item.amount / totalExpense) * 100))
                : 0;

            return (
              <li
                key={item.key}
                className="rounded-lg border border-slate-100 bg-white px-3 py-2 transition-colors hover:border-slate-200 hover:bg-slate-50/70"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${style.badgeClass}`}
                    >
                      {item.badgeLabel}
                    </span>
                    <span
                      className={`truncate font-medium ${
                        item.isInactiveCard ? "text-slate-500" : "text-slate-800"
                      }`}
                    >
                      {item.label}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {item.count}件
                    </span>
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2.5">
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatYen(item.amount)}
                    </span>
                    <span className="w-9 text-right text-[11px] font-medium text-slate-500 tabular-nums">
                      {item.percentage}%
                    </span>
                  </div>
                </div>

                {/* 構成比進捗バー */}
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${barWidth.toFixed(1)}%`,
                      backgroundColor: style.barColor,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
