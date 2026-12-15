"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, CreditCard, Pencil, SlidersHorizontal, Trash2, X } from "lucide-react";
import { deleteTransactionAction, updateTransactionAction } from "@/app/finance/actions";
import AmountInput from "@/components/finance/AmountInput";
import TransactionFilterModal from "@/components/finance/TransactionFilterModal";
import { parseAmountInput } from "@/lib/amountFormat";
import type { FinanceTransactionRecord } from "@/lib/finance";
import type { CategoryGroupWithCategories } from "@/lib/financeCategories";
import {
  MAX_NOTE_LENGTH,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatYen,
  getCategoryStyle,
  type PaymentMethod,
} from "@/lib/finance-constants";
import type { PaymentCardRecord } from "@/lib/paymentCards";
import {
  DEFAULT_TRANSACTION_FILTER_STATE,
  applyTransactionFilters,
  buildActiveFilterChips,
  clearAllFilters,
  removeFilter,
  summarizeTransactions,
  type TransactionFilterContext,
  type TransactionFilterState,
} from "@/lib/transactionFilters";

interface TransactionListProps {
  transactions: FinanceTransactionRecord[];
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  expenseColorMap: Record<string, string>;
  incomeColorMap: Record<string, string>;
  paymentCards: PaymentCardRecord[];
}

export default function TransactionList({
  transactions,
  expenseGroups,
  incomeGroups,
  expenseColorMap,
  incomeColorMap,
  paymentCards,
}: TransactionListProps) {
  const [filter, setFilter] = useState<TransactionFilterState>(
    DEFAULT_TRANSACTION_FILTER_STATE,
  );
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod | "">("");
  const [editPaymentCardId, setEditPaymentCardId] = useState<string>("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const cardById = useMemo(() => {
    const map = new Map<number, PaymentCardRecord>();
    for (const card of paymentCards) {
      map.set(card.id, card);
    }
    return map;
  }, [paymentCards]);

  const activeCards = useMemo(
    () => paymentCards.filter((card) => card.isActive),
    [paymentCards],
  );

  const filterContext = useMemo<TransactionFilterContext>(
    () => ({ expenseGroups, incomeGroups, paymentCards }),
    [expenseGroups, incomeGroups, paymentCards],
  );

  const filtered = useMemo(
    () => applyTransactionFilters(transactions, filter, filterContext),
    [transactions, filter, filterContext],
  );

  const summary = useMemo(() => summarizeTransactions(filtered), [filtered]);

  const activeChips = useMemo(
    () => buildActiveFilterChips(filter, filterContext),
    [filter, filterContext],
  );

  const hasFilterCriteria = activeChips.some((chip) => chip.key !== "sort");

  const handleStartEdit = (tx: FinanceTransactionRecord) => {
    setEditingId(tx.id);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category);
    setEditDate(tx.date);
    setEditNote(tx.note);
    setEditPaymentMethod(tx.paymentMethod ?? "");
    setEditPaymentCardId(tx.paymentCardId !== null ? String(tx.paymentCardId) : "");
    setActionError(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setActionError(null);
  };

  const handleSaveEdit = (tx: FinanceTransactionRecord) => {
    const parsedAmount = parseAmountInput(editAmount);
    if (parsedAmount === null || parsedAmount < 1) {
      setActionError("金額は1円以上の整数で入力してください");
      return;
    }

    const nextPaymentMethod: PaymentMethod | null =
      tx.type === "expense" && editPaymentMethod !== "" ? editPaymentMethod : null;
    const nextPaymentCardId: number | null =
      nextPaymentMethod === "credit_card" && editPaymentCardId !== ""
        ? Number.parseInt(editPaymentCardId, 10)
        : null;

    setActionError(null);
    startTransition(async () => {
      const res = await updateTransactionAction(tx.id, {
        type: tx.type,
        amount: parsedAmount,
        category: editCategory,
        date: editDate,
        note: editNote,
        paymentMethod: nextPaymentMethod,
        paymentCardId: nextPaymentCardId,
      });
      if (!res.ok) {
        setActionError(res.error ?? "明細の更新に失敗しました");
        return;
      }
      setEditingId(null);
    });
  };

  const handleDelete = (id: number) => {
    setActionError(null);
    startTransition(async () => {
      const res = await deleteTransactionAction(id);
      if (!res.ok) {
        setActionError(res.error ?? "明細の削除に失敗しました");
      }
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            {hasFilterCriteria
              ? `収支明細（${filtered.length}件 / 全${transactions.length}件）`
              : `収支明細（${filtered.length}件）`}
          </h2>

          <button
            type="button"
            onClick={() => setIsFilterModalOpen(true)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              activeChips.length > 0
                ? "border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            条件を変更
            {activeChips.length > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-semibold text-white tabular-nums">
                {activeChips.length}
              </span>
            ) : null}
          </button>

          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-slate-700"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={() => setFilter((prev) => removeFilter(prev, chip.key))}
                aria-label={`${chip.label}を解除`}
                className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900"
              >
                <X size={11} aria-hidden="true" />
              </button>
            </span>
          ))}

          {activeChips.length > 0 ? (
            <button
              type="button"
              onClick={() => setFilter(clearAllFilters())}
              className="cursor-pointer px-1 text-xs font-medium text-slate-500 underline-offset-2 transition-colors hover:text-slate-900 hover:underline"
            >
              すべてクリア
            </button>
          ) : null}
        </div>

        <div
          className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums"
          aria-label="絞り込み結果の合計金額"
        >
          {filter.type !== "income" ? (
            <span>
              支出合計:{" "}
              <span className="font-semibold text-slate-900">
                {formatYen(summary.expenseTotal)}
              </span>
            </span>
          ) : null}
          {filter.type === "all" ? (
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
          ) : null}
          {filter.type !== "expense" ? (
            <span>
              収入合計:{" "}
              <span className="font-semibold text-emerald-700">
                {formatYen(summary.incomeTotal)}
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">
          {actionError}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <p className="text-sm text-slate-500">
            {activeChips.length > 0
              ? "条件に一致する収支明細が見つかりませんでした"
              : "この月の収支明細はまだありません"}
          </p>
          {activeChips.length > 0 ? (
            <button
              type="button"
              onClick={() => setFilter(clearAllFilters())}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              フィルターをすべてクリア
            </button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filtered.map((tx) => {
            const isEditing = editingId === tx.id;
            const style = getCategoryStyle(
              tx.category,
              tx.type === "expense" ? expenseColorMap : incomeColorMap,
            );
            const isRecurring = tx.billingMonth !== null;

            if (isEditing) {
              const groups = (tx.type === "expense" ? expenseGroups : incomeGroups).filter(
                (g) => g.categories.length > 0,
              );
              const knownNames = new Set(
                groups.flatMap((g) => g.categories.map((c) => c.name)),
              );
              const currentLinkedCard =
                tx.paymentCardId !== null ? cardById.get(tx.paymentCardId) : undefined;
              const editCardOptions =
                currentLinkedCard && !currentLinkedCard.isActive
                  ? [...activeCards, currentLinkedCard]
                  : activeCards;

              return (
                <div
                  key={tx.id}
                  className="space-y-2 bg-slate-50/80 px-2 py-3"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      aria-label="日付"
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 sm:col-span-2"
                    />
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      aria-label="カテゴリ"
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 sm:col-span-3"
                    >
                      {!knownNames.has(editCategory) && editCategory ? (
                        <option value={editCategory}>{editCategory}（未登録）</option>
                      ) : null}
                      {groups.map((group) => (
                        <optgroup key={group.id} label={group.name}>
                          {group.categories.map((cat) => (
                            <option key={cat.id} value={cat.name}>
                              {cat.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={MAX_NOTE_LENGTH}
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="メモ"
                      aria-label="メモ"
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 sm:col-span-3"
                    />
                    <AmountInput
                      value={editAmount}
                      onValueChange={setEditAmount}
                      aria-label="金額"
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs text-slate-900 sm:col-span-2"
                    />
                    <div className="flex items-center justify-end gap-1 sm:col-span-2">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleSaveEdit(tx)}
                        aria-label="保存"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        aria-label="キャンセル"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  {tx.type === "expense" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editPaymentMethod}
                        onChange={(e) => {
                          const next = e.target.value as PaymentMethod | "";
                          setEditPaymentMethod(next);
                          if (next !== "credit_card") {
                            setEditPaymentCardId("");
                          }
                        }}
                        aria-label="支払い方法"
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                      >
                        <option value="">支払い方法: 未指定</option>
                        {PAYMENT_METHODS.map((method) => (
                          <option key={method} value={method}>
                            {PAYMENT_METHOD_LABELS[method]}
                          </option>
                        ))}
                      </select>

                      {editPaymentMethod === "credit_card" ? (
                        <select
                          value={editPaymentCardId}
                          onChange={(e) => setEditPaymentCardId(e.target.value)}
                          aria-label="利用カード"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                        >
                          <option value="">カード未指定</option>
                          {editCardOptions.map((card) => (
                            <option key={card.id} value={String(card.id)}>
                              {card.isActive ? card.name : `${card.name}（停止中）`}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            }

            const linkedCard =
              tx.paymentCardId !== null ? cardById.get(tx.paymentCardId) : undefined;
            const paymentBadgeLabel =
              tx.type === "expense" && tx.paymentMethod
                ? tx.paymentMethod === "credit_card" && linkedCard
                  ? linkedCard.name
                  : PAYMENT_METHOD_LABELS[tx.paymentMethod]
                : null;

            return (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                  <time className="w-24 shrink-0 text-xs tabular-nums text-slate-500">
                    {tx.date}
                  </time>
                  <span
                    className="inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: style.bgColor,
                      borderColor: style.borderColor,
                      color: style.textColor,
                    }}
                  >
                    {tx.category}
                  </span>
                  {isRecurring ? (
                    <span className="inline-flex shrink-0 items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      固定費
                    </span>
                  ) : null}
                  {paymentBadgeLabel ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      {tx.paymentMethod === "credit_card" ? (
                        <CreditCard size={11} className="text-slate-400" aria-hidden="true" />
                      ) : null}
                      {paymentBadgeLabel}
                    </span>
                  ) : null}
                  <span className="truncate text-slate-700">
                    {tx.note || <span className="text-slate-300">（メモなし）</span>}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`font-semibold tabular-nums ${
                      tx.type === "income" ? "text-emerald-700" : "text-slate-900"
                    }`}
                  >
                    {tx.type === "income" ? `+${formatYen(tx.amount)}` : formatYen(tx.amount)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleStartEdit(tx)}
                      aria-label={`${tx.note || tx.category}を編集`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleDelete(tx.id)}
                      aria-label={`${tx.note || tx.category}を削除`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TransactionFilterModal
        open={isFilterModalOpen}
        value={filter}
        expenseGroups={expenseGroups}
        incomeGroups={incomeGroups}
        paymentCards={paymentCards}
        onApply={setFilter}
        onClose={() => setIsFilterModalOpen(false)}
      />
    </section>
  );
}
