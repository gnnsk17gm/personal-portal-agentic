"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  CreditCard,
  Filter,
  Repeat,
  SlidersHorizontal,
  Tags,
} from "lucide-react";
import CategoryManageModal from "@/components/finance/CategoryManageModal";
import CategoryRuleManageModal from "@/components/finance/CategoryRuleManageModal";
import PaymentCardManageModal from "@/components/finance/PaymentCardManageModal";
import RecurringExpenseManager from "@/components/finance/RecurringExpenseManager";
import type { CategoryRuleRecord } from "@/lib/categoryRules";
import type { RecurringExpenseRecord } from "@/lib/finance";
import type { CategoryGroupWithCategories } from "@/lib/financeCategories";
import { isImeComposing } from "@/lib/imeGuard";
import type { PaymentCardRecord } from "@/lib/paymentCards";

type ActiveModal = "recurring" | "cards" | "categories" | "rules" | null;

interface MasterManageMenuProps {
  recurringList: RecurringExpenseRecord[];
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  expenseColorMap: Record<string, string>;
  paymentCards: PaymentCardRecord[];
  categoryRules: CategoryRuleRecord[];
}

export default function MasterManageMenu({
  recurringList,
  expenseGroups,
  incomeGroups,
  expenseColorMap,
  paymentCards,
  categoryRules,
}: MasterManageMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeRecurringCount = recurringList.filter((item) => item.isActive).length;
  const activeCardCount = paymentCards.filter((card) => card.isActive).length;

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const openModal = (modal: Exclude<ActiveModal, null>) => {
    setMenuOpen(false);
    setActiveModal(modal);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
      >
        <SlidersHorizontal size={14} className="text-slate-500" aria-hidden="true" />
        <span>マスタ管理</span>
        <ChevronDown
          size={14}
          className={`text-slate-400 transition-transform ${menuOpen ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {menuOpen ? (
        <div
          role="menu"
          aria-label="マスタ管理メニュー"
          className="absolute right-0 z-40 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => openModal("recurring")}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-2">
              <Repeat size={14} className="text-slate-500" aria-hidden="true" />
              固定費管理
            </span>
            {activeRecurringCount > 0 ? (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {activeRecurringCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => openModal("cards")}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-2">
              <CreditCard size={14} className="text-slate-500" aria-hidden="true" />
              カード管理
            </span>
            {activeCardCount > 0 ? (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {activeCardCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => openModal("categories")}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-2">
              <Tags size={14} className="text-slate-500" aria-hidden="true" />
              カテゴリ管理
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => openModal("rules")}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-2">
              <Filter size={14} className="text-slate-500" aria-hidden="true" />
              振り分けルール
            </span>
            {categoryRules.length > 0 ? (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {categoryRules.length}
              </span>
            ) : null}
          </button>
        </div>
      ) : null}

      <RecurringExpenseManager
        items={recurringList}
        expenseGroups={expenseGroups}
        expenseColorMap={expenseColorMap}
        paymentCards={paymentCards}
        open={activeModal === "recurring"}
        onClose={() => setActiveModal(null)}
        hideTrigger
      />

      <PaymentCardManageModal
        cards={paymentCards}
        open={activeModal === "cards"}
        onClose={() => setActiveModal(null)}
        hideTrigger
      />

      <CategoryManageModal
        expenseGroups={expenseGroups}
        incomeGroups={incomeGroups}
        open={activeModal === "categories"}
        onClose={() => setActiveModal(null)}
        hideTrigger
      />

      <CategoryRuleManageModal
        rules={categoryRules}
        expenseGroups={expenseGroups}
        expenseColorMap={expenseColorMap}
        open={activeModal === "rules"}
        onClose={() => setActiveModal(null)}
        hideTrigger
      />
    </div>
  );
}
