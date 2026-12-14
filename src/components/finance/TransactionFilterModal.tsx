"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import AmountInput from "@/components/finance/AmountInput";
import { parseAmountInput } from "@/lib/amountFormat";
import type { CategoryGroupWithCategories } from "@/lib/financeCategories";
import { isImeComposing } from "@/lib/imeGuard";
import type { PaymentCardRecord } from "@/lib/paymentCards";
import {
  DEFAULT_TRANSACTION_FILTER_STATE,
  PAYMENT_METHOD_FILTER_LABELS,
  RECURRING_FILTER_LABELS,
  TRANSACTION_SORT_LABELS,
  TRANSACTION_SORT_OPTIONS,
  applyCardSelection,
  applyCategoryGroupChange,
  applyPaymentMethodChange,
  applyTypeChange,
  type PaymentMethodFilter,
  type RecurringFilter,
  type TransactionFilterContext,
  type TransactionFilterState,
  type TransactionSortOption,
  type TransactionTypeFilter,
} from "@/lib/transactionFilters";

interface TransactionFilterModalProps {
  open: boolean;
  value: TransactionFilterState;
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  paymentCards: PaymentCardRecord[];
  onApply: (next: TransactionFilterState) => void;
  onClose: () => void;
}

const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodFilter[] = [
  "all",
  "credit_card",
  "e_money",
  "cash",
  "bank_transfer",
  "unset",
] as const;

const RECURRING_OPTIONS: readonly RecurringFilter[] = [
  "all",
  "recurring_only",
  "non_recurring_only",
] as const;

export default function TransactionFilterModal({
  open,
  value,
  expenseGroups,
  incomeGroups,
  paymentCards,
  onApply,
  onClose,
}: TransactionFilterModalProps) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <TransactionFilterModalContent
      initialValue={value}
      expenseGroups={expenseGroups}
      incomeGroups={incomeGroups}
      paymentCards={paymentCards}
      onApply={onApply}
      onClose={onClose}
    />,
    document.body,
  );
}

interface TransactionFilterModalContentProps {
  initialValue: TransactionFilterState;
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  paymentCards: PaymentCardRecord[];
  onApply: (next: TransactionFilterState) => void;
  onClose: () => void;
}

function TransactionFilterModalContent({
  initialValue,
  expenseGroups,
  incomeGroups,
  paymentCards,
  onApply,
  onClose,
}: TransactionFilterModalContentProps) {
  const [draft, setDraft] = useState<TransactionFilterState>(() => ({
    ...initialValue,
  }));
  const [minAmountText, setMinAmountText] = useState<string>(() =>
    initialValue.minAmount !== null ? String(initialValue.minAmount) : "",
  );
  const [maxAmountText, setMaxAmountText] = useState<string>(() =>
    initialValue.maxAmount !== null ? String(initialValue.maxAmount) : "",
  );

  const filterContext = useMemo<TransactionFilterContext>(
    () => ({ expenseGroups, incomeGroups, paymentCards }),
    [expenseGroups, incomeGroups, paymentCards],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const availableGroups = useMemo(() => {
    if (draft.type === "expense") return expenseGroups;
    if (draft.type === "income") return incomeGroups;
    return [...expenseGroups, ...incomeGroups];
  }, [draft.type, expenseGroups, incomeGroups]);

  const categoryOptionGroups = useMemo(() => {
    if (draft.categoryGroupId !== null) {
      return availableGroups.filter(
        (g) => g.id === draft.categoryGroupId && g.categories.length > 0,
      );
    }
    return availableGroups.filter((g) => g.categories.length > 0);
  }, [availableGroups, draft.categoryGroupId]);

  const handleTypeChange = (nextType: TransactionTypeFilter) => {
    setDraft((prev) => applyTypeChange(prev, nextType, filterContext));
  };

  const handleGroupChange = (raw: string) => {
    const nextGroupId = raw === "" ? null : Number.parseInt(raw, 10);
    setDraft((prev) => applyCategoryGroupChange(prev, nextGroupId, filterContext));
  };

  const handlePaymentMethodChange = (nextMethod: PaymentMethodFilter) => {
    setDraft((prev) => applyPaymentMethodChange(prev, nextMethod));
  };

  const handleCardChange = (raw: string) => {
    const nextCardId = raw === "" ? null : Number.parseInt(raw, 10);
    setDraft((prev) => applyCardSelection(prev, nextCardId));
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_TRANSACTION_FILTER_STATE });
    setMinAmountText("");
    setMaxAmountText("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedMin = minAmountText.trim() !== "" ? parseAmountInput(minAmountText) : null;
    const parsedMax = maxAmountText.trim() !== "" ? parseAmountInput(maxAmountText) : null;

    onApply({
      ...draft,
      minAmount: parsedMin,
      maxAmount: parsedMax,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-filter-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              size={17}
              className="text-slate-600"
              aria-hidden="true"
            />
            <h3
              id="transaction-filter-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              絞り込み・並び替え条件
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="モーダルを閉じる"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>

        {/* フォーム本体 */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {/* 1. 収支区分 & 並び順 */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  収支区分
                </span>
                <div
                  className="grid grid-cols-3 rounded-lg bg-slate-100 p-0.5"
                  role="group"
                  aria-label="収支区分"
                >
                  {(
                    [
                      { value: "all", label: "すべて" },
                      { value: "expense", label: "支出" },
                      { value: "income", label: "収入" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => handleTypeChange(tab.value)}
                      className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                        draft.type === tab.value
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="filter-sort"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  並び順
                </label>
                <select
                  id="filter-sort"
                  value={draft.sort}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      sort: e.target.value as TransactionSortOption,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                >
                  {TRANSACTION_SORT_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {TRANSACTION_SORT_LABELS[option]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 2. キーワード検索 */}
            <div>
              <label
                htmlFor="filter-keyword"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                キーワード（メモ・利用店名・カテゴリ・カード名）
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="filter-keyword"
                  type="search"
                  value={draft.keyword}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, keyword: e.target.value }))
                  }
                  placeholder="例: Amazon、スターバックス、食費..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* 3. カテゴリグループ & カテゴリ */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="filter-category-group"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  カテゴリグループ
                </label>
                <select
                  id="filter-category-group"
                  value={
                    draft.categoryGroupId !== null ? String(draft.categoryGroupId) : ""
                  }
                  onChange={(e) => handleGroupChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                >
                  <option value="">すべてのグループ</option>
                  {draft.type === "all" ? (
                    <>
                      {expenseGroups.length > 0 ? (
                        <optgroup label="支出グループ">
                          {expenseGroups.map((group) => (
                            <option key={`exp-group-${group.id}`} value={String(group.id)}>
                              {group.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {incomeGroups.length > 0 ? (
                        <optgroup label="収入グループ">
                          {incomeGroups.map((group) => (
                            <option key={`inc-group-${group.id}`} value={String(group.id)}>
                              {group.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                    </>
                  ) : (
                    availableGroups.map((group) => (
                      <option key={`group-${group.id}`} value={String(group.id)}>
                        {group.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-category"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  カテゴリ
                </label>
                <select
                  id="filter-category"
                  value={draft.category ?? ""}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      category: e.target.value !== "" ? e.target.value : null,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                >
                  <option value="">すべてのカテゴリ</option>
                  {categoryOptionGroups.map((group) => (
                    <optgroup
                      key={`cat-opt-${group.id}`}
                      label={
                        draft.type === "all"
                          ? `[${group.type === "expense" ? "支出" : "収入"}] ${group.name}`
                          : group.name
                      }
                    >
                      {group.categories.map((cat) => (
                        <option key={`cat-${cat.id}`} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            {/* 4. 支払い方法 & 所持カード */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="filter-payment-method"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  支払い方法
                </label>
                <select
                  id="filter-payment-method"
                  value={draft.paymentMethod}
                  onChange={(e) =>
                    handlePaymentMethodChange(e.target.value as PaymentMethodFilter)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                >
                  {PAYMENT_METHOD_OPTIONS.map((method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_FILTER_LABELS[method]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-payment-card"
                  className="mb-1.5 block text-xs font-medium text-slate-600"
                >
                  所持カード
                </label>
                <select
                  id="filter-payment-card"
                  value={draft.paymentCardId !== null ? String(draft.paymentCardId) : ""}
                  onChange={(e) => handleCardChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                >
                  <option value="">すべて</option>
                  {paymentCards.map((card) => (
                    <option key={card.id} value={String(card.id)}>
                      {card.isActive ? card.name : `${card.name}（停止中）`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 5. 明細区分（固定費） */}
            <div>
              <label
                htmlFor="filter-recurring"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                明細区分（固定費）
              </label>
              <select
                id="filter-recurring"
                value={draft.recurring}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    recurring: e.target.value as RecurringFilter,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
              >
                {RECURRING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {RECURRING_FILTER_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>

            {/* 6. 金額範囲 */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                金額範囲（円）
              </span>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <AmountInput
                    value={minAmountText}
                    onValueChange={setMinAmountText}
                    placeholder="下限なし"
                    aria-label="最小金額（円以上）"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-12 pl-3 text-right text-xs text-slate-800 tabular-nums placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400">
                    円以上
                  </span>
                </div>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  〜
                </span>
                <div className="relative flex-1">
                  <AmountInput
                    value={maxAmountText}
                    onValueChange={setMaxAmountText}
                    placeholder="上限なし"
                    aria-label="最大金額（円以下）"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-12 pl-3 text-right text-xs text-slate-800 tabular-nums placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400">
                    円以下
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* フッター */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
            >
              <RotateCcw size={13} aria-hidden="true" />
              条件をリセット
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                この条件で絞り込む
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
