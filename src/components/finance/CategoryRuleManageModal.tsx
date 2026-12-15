"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, Filter, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  createCategoryRuleAction,
  deleteCategoryRuleAction,
  updateCategoryRuleAction,
} from "@/app/finance/actions";
import type { CategoryRuleRecord } from "@/lib/categoryRules";
import {
  MAX_CATEGORY_RULE_KEYWORD_LENGTH,
  getCategoryStyle,
} from "@/lib/finance-constants";
import type { CategoryGroupWithCategories } from "@/lib/financeCategories";
import { isImeComposing } from "@/lib/imeGuard";

interface CategoryRuleManageModalProps {
  rules: CategoryRuleRecord[];
  expenseGroups: CategoryGroupWithCategories[];
  expenseColorMap: Record<string, string>;
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
}

export default function CategoryRuleManageModal({
  rules,
  expenseGroups,
  expenseColorMap,
  open,
  onClose,
  hideTrigger = false,
}: CategoryRuleManageModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const activeGroups = useMemo(
    () => expenseGroups.filter((g) => g.categories.length > 0),
    [expenseGroups],
  );
  const allExpenseCategories = useMemo(
    () => activeGroups.flatMap((g) => g.categories.map((c) => c.name)),
    [activeGroups],
  );
  const firstCategory = allExpenseCategories[0] ?? "";

  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState(firstCategory);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const editKeywordInputRef = useRef<HTMLInputElement>(null);
  const [editKeyword, setEditKeyword] = useState("");
  const [editCategory, setEditCategory] = useState(firstCategory);

  const [pending, startTransition] = useTransition();

  const effectiveCategory = allExpenseCategories.includes(category)
    ? category
    : firstCategory;

  const filteredRules = useMemo(() => {
    const q = searchQuery.normalize("NFKC").trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.keyword.normalize("NFKC").toLowerCase().includes(q) ||
        r.category.normalize("NFKC").toLowerCase().includes(q),
    );
  }, [rules, searchQuery]);

  const closeModal = () => {
    if (pending) return;
    setEditingId(null);
    setError(null);
    if (isControlled) {
      onClose?.();
    } else {
      setInternalOpen(false);
    }
  };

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
      editKeywordInputRef.current?.focus();
    }
  }, [editingId]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await createCategoryRuleAction({
        keyword,
        category: effectiveCategory,
      });
      if (!res.ok) {
        setError(res.error ?? "振り分けルールの登録に失敗しました");
        return;
      }
      setKeyword("");
    });
  };

  const handleStartEdit = (rule: CategoryRuleRecord) => {
    setEditingId(rule.id);
    setEditKeyword(rule.keyword);
    setEditCategory(
      allExpenseCategories.includes(rule.category) ? rule.category : firstCategory,
    );
    setError(null);
  };

  const handleSaveEdit = (id: number) => {
    setError(null);
    startTransition(async () => {
      const res = await updateCategoryRuleAction(id, {
        keyword: editKeyword,
        category: editCategory,
      });
      if (!res.ok) {
        setError(res.error ?? "振り分けルールの更新に失敗しました");
        return;
      }
      setEditingId(null);
    });
  };

  const handleDelete = (id: number) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteCategoryRuleAction(id);
      if (!res.ok) {
        setError(res.error ?? "振り分けルールの削除に失敗しました");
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
          <Filter size={14} className="text-slate-500" aria-hidden="true" />
          <span>振り分けルール</span>
          {rules.length > 0 ? (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[11px] font-medium text-slate-600">
              {rules.length}
            </span>
          ) : null}
        </button>
      ) : null}

      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
              onClick={closeModal}
              role="presentation"
            >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-rule-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            {/* モーダルヘッダー */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Filter size={18} className="text-slate-600" aria-hidden="true" />
                <h2
                  id="category-rule-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  振り分けルール管理
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {rules.length} 件
                </span>
              </div>
              <button
                type="button"
                onClick={closeModal}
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
                CSV 取込時に、利用店名にキーワードが部分一致（大文字・小文字や全角・半角を区別しない）すると、指定した支出カテゴリが自動で選択されます。複数一致した場合は文字数の長いキーワードが優先されます。
              </p>

              {/* 新規ルール追加フォーム */}
              <form
                onSubmit={handleCreate}
                className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <h3 className="mb-3 text-xs font-semibold text-slate-700">
                  新しいルールを追加
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="rule-keyword"
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      キーワード（部分一致）<span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="rule-keyword"
                      type="text"
                      required
                      maxLength={MAX_CATEGORY_RULE_KEYWORD_LENGTH}
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      onKeyDown={(e) => {
                        if (isImeComposing(e) && e.key === "Enter") {
                          e.preventDefault();
                        }
                      }}
                      placeholder="例: モスバーガー / Amazon / セブン-イレブン"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="rule-category"
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      割り当てカテゴリ<span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="rule-category"
                      required
                      value={effectiveCategory}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                    >
                      {activeGroups.map((group) => (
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

                  <div className="flex items-end sm:col-span-2">
                    <button
                      type="submit"
                      disabled={pending || !effectiveCategory}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Plus size={15} aria-hidden="true" />
                      追加
                    </button>
                  </div>
                </div>

                {error ? (
                  <p className="mt-2.5 text-xs font-medium text-rose-600" role="alert">
                    {error}
                  </p>
                ) : null}
              </form>

              {/* 絞り込み検索欄 */}
              {rules.length > 0 ? (
                <div className="relative mb-3">
                  <Search
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="キーワードやカテゴリ名で絞り込み..."
                    aria-label="ルールを絞り込み"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="検索をクリア"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X size={14} />
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* ルール一覧 */}
              {rules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
                  <p className="text-sm text-slate-600">
                    登録されている振り分けルールはありません。
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    よく利用する店名やキーワードを追加すると、CSV取込時に自動でカテゴリが選択されます。
                  </p>
                </div>
              ) : filteredRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-8 text-center">
                  <p className="text-sm text-slate-500">
                    条件に一致する振り分けルールはありません。
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {filteredRules.map((rule) => {
                    const isEditing = editingId === rule.id;
                    const categoryStyle = getCategoryStyle(rule.category, expenseColorMap);

                    if (isEditing) {
                      return (
                        <li
                          key={rule.id}
                          className="flex flex-wrap items-center gap-2 bg-slate-50/80 px-4 py-3"
                        >
                          <input
                            ref={editKeywordInputRef}
                            type="text"
                            value={editKeyword}
                            maxLength={MAX_CATEGORY_RULE_KEYWORD_LENGTH}
                            onChange={(e) => setEditKeyword(e.target.value)}
                            onKeyDown={(e) => {
                              if (isImeComposing(e)) return;
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveEdit(rule.id);
                              } else if (e.key === "Escape") {
                                e.stopPropagation();
                                setEditingId(null);
                                setError(null);
                              }
                            }}
                            aria-label="キーワードを編集"
                            className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                          />
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            aria-label="カテゴリを編集"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                          >
                            {activeGroups.map((group) => (
                              <optgroup key={group.id} label={group.name}>
                                {group.categories.map((cat) => (
                                  <option key={cat.id} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleSaveEdit(rule.id)}
                              aria-label="保存"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Check size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => {
                                setEditingId(null);
                                setError(null);
                              }}
                              aria-label="キャンセル"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li
                        key={rule.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/60"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                          <span className="truncate text-sm font-medium text-slate-900">
                            {rule.keyword}
                          </span>
                          <span
                            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: categoryStyle.bgColor,
                              borderColor: categoryStyle.borderColor,
                              color: categoryStyle.textColor,
                            }}
                          >
                            {rule.category}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleStartEdit(rule)}
                            aria-label={`${rule.keyword} を編集`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleDelete(rule.id)}
                            aria-label={`${rule.keyword} を削除`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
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
