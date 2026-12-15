"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, CreditCard, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  createPaymentCardAction,
  deletePaymentCardAction,
  togglePaymentCardActiveAction,
  updatePaymentCardAction,
} from "@/app/finance/actions";
import {
  CARD_ISSUERS,
  CARD_ISSUER_LABELS,
  MAX_PAYMENT_CARD_NAME_LENGTH,
  type CardIssuer,
} from "@/lib/finance-constants";
import { isImeComposing } from "@/lib/imeGuard";
import type { PaymentCardRecord } from "@/lib/paymentCards";

interface PaymentCardManageModalProps {
  cards: PaymentCardRecord[];
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
}

const ISSUER_BADGE_CLASS: Record<CardIssuer, string> = {
  amex: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  rakuten: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  other: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
};

export default function PaymentCardManageModal({
  cards,
  open,
  onClose,
  hideTrigger = false,
}: PaymentCardManageModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState<CardIssuer>("amex");
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const editNameInputRef = useRef<HTMLInputElement>(null);
  const [editName, setEditName] = useState("");
  const [editIssuer, setEditIssuer] = useState<CardIssuer>("amex");

  const [pending, startTransition] = useTransition();

  const activeCount = cards.filter((c) => c.isActive).length;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape" && !pending) {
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
  }, [isOpen, pending, isControlled, onClose]);

  useEffect(() => {
    if (editingId !== null) {
      editNameInputRef.current?.focus();
    }
  }, [editingId]);

  const handleClose = () => {
    if (pending) return;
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

    startTransition(async () => {
      const res = await createPaymentCardAction({ name, issuer, isActive: true });
      if (!res.ok) {
        setError(res.error ?? "カードの登録に失敗しました");
        return;
      }
      setName("");
    });
  };

  const handleStartEdit = (card: PaymentCardRecord) => {
    setEditingId(card.id);
    setEditName(card.name);
    setEditIssuer(card.issuer);
    setError(null);
  };

  const handleSaveEdit = (card: PaymentCardRecord) => {
    setError(null);
    startTransition(async () => {
      const res = await updatePaymentCardAction(card.id, {
        name: editName,
        issuer: editIssuer,
        isActive: card.isActive,
      });
      if (!res.ok) {
        setError(res.error ?? "カードの更新に失敗しました");
        return;
      }
      setEditingId(null);
    });
  };

  const handleToggle = (card: PaymentCardRecord) => {
    setError(null);
    startTransition(async () => {
      const res = await togglePaymentCardActiveAction(card.id, !card.isActive);
      if (!res.ok) {
        setError(res.error ?? "カードの状態切替に失敗しました");
      }
    });
  };

  const handleDelete = (id: number) => {
    setError(null);
    startTransition(async () => {
      const res = await deletePaymentCardAction(id);
      if (!res.ok) {
        setError(res.error ?? "カードの削除に失敗しました");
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
          <CreditCard size={14} className="text-slate-500" aria-hidden="true" />
          <span>カード管理</span>
          {activeCount > 0 ? (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[11px] font-medium text-slate-600">
              {activeCount}
            </span>
          ) : null}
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
            aria-labelledby="payment-card-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            {/* モーダルヘッダー */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <CreditCard size={18} className="text-slate-600" aria-hidden="true" />
                <h2 id="payment-card-modal-title" className="text-base font-semibold text-slate-900">
                  所持カード管理
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  有効 {activeCount} 枚 / 全 {cards.length} 枚
                </span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={pending}
                aria-label="モーダルを閉じる"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {/* モーダル本文 */}
            <div className="overflow-y-auto px-6 py-5">
              <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                ※ カードを「停止中」にすると新規入力や CSV 取込の候補から隠れますが、過去明細との紐付けは保持されます。削除した場合も過去明細自体は消えず、カードの紐付けのみ解除されます。
              </p>

              {/* 新規カード登録フォーム */}
              <form
                onSubmit={handleCreate}
                className="mb-5 flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 p-3 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  required
                  maxLength={MAX_PAYMENT_CARD_NAME_LENGTH}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="カード名（例: アメックスゴールドプリファード）"
                  aria-label="カード名"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                />
                <select
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value as CardIssuer)}
                  aria-label="カード会社区分"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                >
                  {CARD_ISSUERS.map((key) => (
                    <option key={key} value={key}>
                      {CARD_ISSUER_LABELS[key]}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>追加</span>
                </button>
              </form>

              {error ? (
                <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">
                  {error}
                </p>
              ) : null}

              {cards.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  登録されているカードはまだありません
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cards.map((card) => {
                    const isEditing = editingId === card.id;

                    if (isEditing) {
                      return (
                        <div
                          key={card.id}
                          className="flex flex-col gap-2 bg-slate-50/80 px-2 py-3 sm:flex-row sm:items-center"
                        >
                          <input
                            ref={editNameInputRef}
                            type="text"
                            maxLength={MAX_PAYMENT_CARD_NAME_LENGTH}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="カード名"
                            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          />
                          <select
                            value={editIssuer}
                            onChange={(e) => setEditIssuer(e.target.value as CardIssuer)}
                            aria-label="カード会社区分"
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          >
                            {CARD_ISSUERS.map((key) => (
                              <option key={key} value={key}>
                                {CARD_ISSUER_LABELS[key]}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleSaveEdit(card)}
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
                      );
                    }

                    return (
                      <div
                        key={card.id}
                        className={`flex flex-wrap items-center justify-between gap-2 py-3 text-sm ${
                          card.isActive ? "" : "opacity-60"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-900">{card.name}</span>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${ISSUER_BADGE_CLASS[card.issuer]}`}
                          >
                            {CARD_ISSUER_LABELS[card.issuer]}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleToggle(card)}
                            aria-pressed={card.isActive}
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                              card.isActive
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                : "bg-slate-100 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-200"
                            }`}
                          >
                            {card.isActive ? "有効" : "停止中"}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleStartEdit(card)}
                              aria-label={`${card.name}を編集`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleDelete(card.id)}
                              aria-label={`${card.name}を削除`}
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
