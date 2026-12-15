"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, CreditCard, Pencil, Plus, Repeat, Trash2, X } from "lucide-react";
import {
  createRecurringExpenseAction,
  deleteRecurringExpenseAction,
  toggleRecurringExpenseAction,
  updateRecurringExpenseAction,
} from "@/app/finance/actions";
import AmountInput from "@/components/finance/AmountInput";
import { parseAmountInput } from "@/lib/amountFormat";
import type { RecurringExpenseRecord } from "@/lib/finance";
import type { CategoryGroupWithCategories } from "@/lib/financeCategories";
import {
  MAX_DAY_OF_MONTH,
  MAX_MONTH_OF_YEAR,
  MAX_RECURRING_TITLE_LENGTH,
  MIN_DAY_OF_MONTH,
  MIN_MONTH_OF_YEAR,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  calculateEffectiveMonthlyTotal,
  formatYen,
  getCategoryStyle,
  toMonthlyEquivalent,
  type PaymentMethod,
  type RecurringFrequency,
} from "@/lib/finance-constants";
import { isImeComposing } from "@/lib/imeGuard";
import type { PaymentCardRecord } from "@/lib/paymentCards";

const MONTH_OPTIONS = Array.from(
  { length: MAX_MONTH_OF_YEAR - MIN_MONTH_OF_YEAR + 1 },
  (_, idx) => MIN_MONTH_OF_YEAR + idx,
);

interface RecurringExpenseManagerProps {
  items: RecurringExpenseRecord[];
  expenseGroups: CategoryGroupWithCategories[];
  expenseColorMap: Record<string, string>;
  paymentCards: PaymentCardRecord[];
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
}

export default function RecurringExpenseManager({
  items,
  expenseGroups,
  expenseColorMap,
  paymentCards,
  open,
  onClose,
  hideTrigger = false,
}: RecurringExpenseManagerProps) {
  const nonEmptyGroups = expenseGroups.filter((g) => g.categories.length > 0);
  const allExpenseNames = nonEmptyGroups.flatMap((g) => g.categories.map((c) => c.name));
  const defaultExpenseCategory = allExpenseNames.includes("住居・光熱通信")
    ? "住居・光熱通信"
    : (allExpenseNames[0] ?? "");

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>(defaultExpenseCategory);
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [monthOfYear, setMonthOfYear] = useState("1");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [paymentCardId, setPaymentCardId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState<string>(defaultExpenseCategory);
  const [editFrequency, setEditFrequency] = useState<RecurringFrequency>("monthly");
  const [editMonthOfYear, setEditMonthOfYear] = useState("1");
  const [editDay, setEditDay] = useState("1");
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod | "">("");
  const [editPaymentCardId, setEditPaymentCardId] = useState("");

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
  const effectiveCreateCardId = activeCards.some((c) => String(c.id) === paymentCardId)
    ? paymentCardId
    : "";

  const effectiveCreateCategory = allExpenseNames.includes(category)
    ? category
    : defaultExpenseCategory;

  const activeItems = items.filter((item) => item.isActive);
  const activeCount = activeItems.length;
  const effectiveMonthlyTotal = calculateEffectiveMonthlyTotal(items);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape") {
        setEditingId(null);
        setError(null);
        if (isControlled) {
          onClose?.();
        } else {
          setInternalOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isControlled, onClose]);

  useEffect(() => {
    if (editingId !== null) {
      editTitleInputRef.current?.focus();
    }
  }, [editingId]);

  const handleClose = () => {
    setEditingId(null);
    setError(null);
    if (isControlled) {
      onClose?.();
    } else {
      setInternalOpen(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const formData = new FormData();
    formData.set("title", title);
    formData.set("amount", amount);
    formData.set("category", effectiveCreateCategory);
    formData.set("frequency", frequency);
    if (frequency === "yearly") {
      formData.set("monthOfYear", monthOfYear);
    }
    formData.set("dayOfMonth", dayOfMonth);
    if (paymentMethod) {
      formData.set("paymentMethod", paymentMethod);
      if (paymentMethod === "credit_card" && effectiveCreateCardId) {
        formData.set("paymentCardId", effectiveCreateCardId);
      }
    }

    startTransition(async () => {
      const res = await createRecurringExpenseAction(
        { ok: false, error: null, nonce: 0 },
        formData,
      );
      if (!res.ok) {
        setError(res.error ?? "固定費の登録に失敗しました");
        return;
      }
      setTitle("");
      setAmount("");
      setFrequency("monthly");
      setMonthOfYear("1");
      setDayOfMonth("1");
      setPaymentMethod("");
      setPaymentCardId("");
    });
  };

  const handleStartEdit = (item: RecurringExpenseRecord) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
    setEditCategory(item.category);
    setEditFrequency(item.frequency);
    setEditMonthOfYear(String(item.monthOfYear ?? 1));
    setEditDay(String(item.dayOfMonth));
    setEditPaymentMethod(item.paymentMethod ?? "");
    setEditPaymentCardId(item.paymentCardId !== null ? String(item.paymentCardId) : "");
    setError(null);
  };

  const handleSaveEdit = (item: RecurringExpenseRecord) => {
    const parsedAmount = parseAmountInput(editAmount);
    const parsedDay = Number.parseInt(editDay.trim(), 10);
    const parsedMonth = Number.parseInt(editMonthOfYear.trim(), 10);

    if (parsedAmount === null || parsedAmount < 1) {
      setError("金額は1円以上の整数で入力してください");
      return;
    }
    if (
      editFrequency === "yearly" &&
      (Number.isNaN(parsedMonth) ||
        parsedMonth < MIN_MONTH_OF_YEAR ||
        parsedMonth > MAX_MONTH_OF_YEAR)
    ) {
      setError(`計上月は ${MIN_MONTH_OF_YEAR}〜${MAX_MONTH_OF_YEAR} 月で指定してください`);
      return;
    }
    if (
      !/^\d+$/.test(editDay.trim()) ||
      Number.isNaN(parsedDay) ||
      parsedDay < MIN_DAY_OF_MONTH ||
      parsedDay > MAX_DAY_OF_MONTH
    ) {
      setError(`計上日は ${MIN_DAY_OF_MONTH}〜${MAX_DAY_OF_MONTH} 日で指定してください`);
      return;
    }

    const nextPaymentMethod: PaymentMethod | null =
      editPaymentMethod !== "" ? editPaymentMethod : null;
    const nextPaymentCardId: number | null =
      nextPaymentMethod === "credit_card" && editPaymentCardId !== ""
        ? Number.parseInt(editPaymentCardId, 10)
        : null;

    setError(null);
    startTransition(async () => {
      const res = await updateRecurringExpenseAction(item.id, {
        title: editTitle,
        amount: parsedAmount,
        category: editCategory,
        frequency: editFrequency,
        monthOfYear: editFrequency === "yearly" ? parsedMonth : null,
        dayOfMonth: parsedDay,
        paymentMethod: nextPaymentMethod,
        paymentCardId: nextPaymentCardId,
        isActive: item.isActive,
      });
      if (!res.ok) {
        setError(res.error ?? "固定費の更新に失敗しました");
        return;
      }
      setEditingId(null);
    });
  };

  const handleToggle = (item: RecurringExpenseRecord) => {
    setError(null);
    startTransition(async () => {
      const res = await toggleRecurringExpenseAction(item.id, !item.isActive);
      if (!res.ok) {
        setError(res.error ?? "状態の切り替えに失敗しました");
      }
    });
  };

  const handleDelete = (id: number) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteRecurringExpenseAction(id);
      if (!res.ok) {
        setError(res.error ?? "固定費の削除に失敗しました");
      }
    });
  };

  return (
    <>
      {!hideTrigger ? (
        <button
          type="button"
          onClick={() => setInternalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Repeat size={14} className="text-slate-500" aria-hidden="true" />
          <span>固定費管理（有効{activeCount}件）</span>
        </button>
      ) : null}

      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
              onClick={handleClose}
              role="presentation"
            >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recurring-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            {/* モーダルヘッダー */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Repeat size={18} className="text-slate-600" aria-hidden="true" />
                <h2 id="recurring-modal-title" className="text-base font-semibold text-slate-900">
                  固定費・サブスク管理
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  実質月額合計 <strong className="text-slate-900">{formatYen(effectiveMonthlyTotal)}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="モーダルを閉じる"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* モーダル本文 */}
            <div className="overflow-y-auto px-6 py-5">
              <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                ※ マスタの変更・停止・削除は翌月以降の自動計上に適用されます。すでに計上済みの過去・当月明細は維持されます。
              </p>

              {/* 新規登録フォーム */}
              <form
                onSubmit={handleCreate}
                className="mb-5 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <input
                    type="text"
                    required
                    maxLength={MAX_RECURRING_TITLE_LENGTH}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="名称（例: 家賃, Netflix, 年会費）"
                    aria-label="固定費の名称"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none sm:col-span-5"
                  />
                  <AmountInput
                    required
                    value={amount}
                    onValueChange={setAmount}
                    placeholder="金額（円）"
                    aria-label="固定費の金額"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none sm:col-span-3"
                  />
                  <select
                    value={effectiveCreateCategory}
                    onChange={(e) => setCategory(e.target.value)}
                    aria-label="固定費のカテゴリ"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none sm:col-span-4"
                  >
                    {nonEmptyGroups.map((group) => (
                      <optgroup key={group.id} label={group.name}>
                        {group.categories.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                      aria-label="固定費の頻度"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                    >
                      <option value="monthly">毎月</option>
                      <option value="yearly">毎年</option>
                    </select>

                    {frequency === "yearly" ? (
                      <div className="flex items-center gap-1">
                        <select
                          value={monthOfYear}
                          onChange={(e) => setMonthOfYear(e.target.value)}
                          aria-label="毎年の計上月"
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                        >
                          {MONTH_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}月
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        required
                        min={MIN_DAY_OF_MONTH}
                        max={MAX_DAY_OF_MONTH}
                        step={1}
                        value={dayOfMonth}
                        onChange={(e) => setDayOfMonth(e.target.value)}
                        aria-label={frequency === "yearly" ? "毎年の計上日" : "毎月の計上日"}
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                      />
                      <span className="shrink-0 text-xs text-slate-500">日</span>
                    </div>

                    <select
                      value={paymentMethod}
                      onChange={(e) => {
                        const next = e.target.value as PaymentMethod | "";
                        setPaymentMethod(next);
                        if (next !== "credit_card") {
                          setPaymentCardId("");
                        }
                      }}
                      aria-label="固定費の支払い方法"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                    >
                      <option value="">支払い方法: 未指定</option>
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {PAYMENT_METHOD_LABELS[method]}
                        </option>
                      ))}
                    </select>

                    {paymentMethod === "credit_card" ? (
                      <select
                        value={effectiveCreateCardId}
                        onChange={(e) => setPaymentCardId(e.target.value)}
                        aria-label="固定費の利用カード"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                      >
                        <option value="">カード未指定</option>
                        {activeCards.map((card) => (
                          <option key={card.id} value={String(card.id)}>
                            {card.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={pending}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>追加</span>
                  </button>
                </div>
              </form>

              {error ? (
                <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">
                  {error}
                </p>
              ) : null}

              {items.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  登録されている固定費・サブスクはまだありません
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const isEditing = editingId === item.id;
                    const style = getCategoryStyle(item.category, expenseColorMap);

                    if (isEditing) {
                      const currentLinkedCard =
                        item.paymentCardId !== null ? cardById.get(item.paymentCardId) : undefined;
                      const editCardOptions =
                        currentLinkedCard && !currentLinkedCard.isActive
                          ? [...activeCards, currentLinkedCard]
                          : activeCards;

                      return (
                        <div
                          key={item.id}
                          className="space-y-2 bg-slate-50/80 px-2 py-3"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                            <input
                              ref={editTitleInputRef}
                              type="text"
                              maxLength={MAX_RECURRING_TITLE_LENGTH}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              aria-label="名称"
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 sm:col-span-5"
                            />
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              aria-label="カテゴリ"
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 sm:col-span-4"
                            >
                              {!allExpenseNames.includes(editCategory) && editCategory ? (
                                <option value={editCategory}>{editCategory}（未登録）</option>
                              ) : null}
                              {nonEmptyGroups.map((group) => (
                                <optgroup key={group.id} label={group.name}>
                                  {group.categories.map((cat) => (
                                    <option key={cat.id} value={cat.name}>
                                      {cat.name}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                            <AmountInput
                              value={editAmount}
                              onValueChange={setEditAmount}
                              aria-label="金額"
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs text-slate-900 sm:col-span-3"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={editFrequency}
                                onChange={(e) =>
                                  setEditFrequency(e.target.value as RecurringFrequency)
                                }
                                aria-label="頻度"
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                              >
                                <option value="monthly">毎月</option>
                                <option value="yearly">毎年</option>
                              </select>

                              {editFrequency === "yearly" ? (
                                <select
                                  value={editMonthOfYear}
                                  onChange={(e) => setEditMonthOfYear(e.target.value)}
                                  aria-label="計上月"
                                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                >
                                  {MONTH_OPTIONS.map((m) => (
                                    <option key={m} value={m}>
                                      {m}月
                                    </option>
                                  ))}
                                </select>
                              ) : null}

                              <input
                                type="number"
                                min={MIN_DAY_OF_MONTH}
                                max={MAX_DAY_OF_MONTH}
                                step={1}
                                value={editDay}
                                onChange={(e) => setEditDay(e.target.value)}
                                aria-label="計上日"
                                className="w-14 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-center text-xs text-slate-900"
                              />
                              <span className="text-xs text-slate-500">日</span>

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

                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => handleSaveEdit(item)}
                                aria-label="保存"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setError(null);
                                }}
                                aria-label="キャンセル"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const scheduleLabel =
                      item.frequency === "yearly" && item.monthOfYear !== null
                        ? `毎年 ${item.monthOfYear}月 ${item.dayOfMonth}日`
                        : `毎月 ${item.dayOfMonth}日`;
                    const linkedCard =
                      item.paymentCardId !== null ? cardById.get(item.paymentCardId) : undefined;
                    const paymentBadgeLabel = item.paymentMethod
                      ? item.paymentMethod === "credit_card" && linkedCard
                        ? linkedCard.name
                        : PAYMENT_METHOD_LABELS[item.paymentMethod]
                      : null;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-2 py-3 text-sm ${
                          item.isActive ? "" : "opacity-60"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                          <span className="font-medium text-slate-900">{item.title}</span>
                          <span
                            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: style.bgColor,
                              borderColor: style.borderColor,
                              color: style.textColor,
                            }}
                          >
                            {item.category}
                          </span>
                          <span className="text-xs text-slate-500">{scheduleLabel}</span>
                          {paymentBadgeLabel ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                              {item.paymentMethod === "credit_card" ? (
                                <CreditCard size={11} className="text-slate-400" aria-hidden="true" />
                              ) : null}
                              {paymentBadgeLabel}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-semibold tabular-nums text-slate-900">
                              {formatYen(item.amount)}
                            </span>
                            {item.frequency === "yearly" ? (
                              <span className="text-xs tabular-nums text-slate-500">
                                （月換算 {formatYen(toMonthlyEquivalent(item.amount))}）
                              </span>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleToggle(item)}
                            aria-pressed={item.isActive}
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                              item.isActive
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                : "bg-slate-100 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-200"
                            }`}
                          >
                            {item.isActive ? "有効" : "停止中"}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleStartEdit(item)}
                              aria-label={`${item.title}を編集`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleDelete(item.id)}
                              aria-label={`${item.title}を削除`}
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
            </div>
          </div>
        </div>,
            document.body,
          )
        : null}
    </>
  );
}
