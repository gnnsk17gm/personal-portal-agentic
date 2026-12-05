"use client";

import { useEffect, useId, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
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
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  Check,
  GripVertical,
  Pencil,
  Plus,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import {
  createCategoryGroupAction,
  createFinanceCategoryAction,
  deleteCategoryGroupAction,
  deleteFinanceCategoryAction,
  reorderCategoriesInGroupAction,
  reorderCategoryGroupsAction,
  updateCategoryGroupAction,
  updateFinanceCategoryAction,
} from "@/app/finance/actions";
import type {
  CategoryGroupWithCategories,
  FinanceCategoryWithUsage,
} from "@/lib/financeCategories";
import { isImeComposing } from "@/lib/imeGuard";
import {
  CATEGORY_COLOR_LIST,
  DEFAULT_CATEGORY_COLOR_KEY,
  MAX_CATEGORY_GROUP_NAME_LENGTH,
  MAX_CATEGORY_NAME_LENGTH,
  getCategoryStyleByColorKey,
  type TransactionType,
} from "@/lib/finance-constants";

interface CategoryManageModalProps {
  expenseGroups: CategoryGroupWithCategories[];
  incomeGroups: CategoryGroupWithCategories[];
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
}

function ColorPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (colorKey: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="カラー選択">
      {CATEGORY_COLOR_LIST.map((preset) => {
        const isSelected = value === preset.key;
        return (
          <button
            key={preset.key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={preset.label}
            title={preset.label}
            disabled={disabled}
            onClick={() => onChange(preset.key)}
            className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${
              isSelected
                ? "scale-110 ring-2 ring-slate-900 ring-offset-1"
                : "hover:scale-105"
            }`}
          >
            <span className={`h-4 w-4 rounded-full ${preset.barClass}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

interface SortableCategoryRowProps {
  category: FinanceCategoryWithUsage;
  allGroupsOfType: readonly CategoryGroupWithCategories[];
  isEditing: boolean;
  isDeleting: boolean;
  pending: boolean;
  onStartEdit: (cat: FinanceCategoryWithUsage) => void;
  onCancelEdit: () => void;
  onSaveEdit: (
    id: number,
    input: { groupId: number; name: string; colorKey: string },
  ) => void;
  onStartDelete: (cat: FinanceCategoryWithUsage) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (id: number, migrateToCategoryId: number | null) => void;
}

function CategoryEditForm({
  category,
  allGroupsOfType,
  pending,
  onCancel,
  onSave,
}: {
  category: FinanceCategoryWithUsage;
  allGroupsOfType: readonly CategoryGroupWithCategories[];
  pending: boolean;
  onCancel: () => void;
  onSave: (id: number, input: { groupId: number; name: string; colorKey: string }) => void;
}) {
  const [editName, setEditName] = useState(category.name);
  const [editGroupId, setEditGroupId] = useState(String(category.groupId));
  const [editColorKey, setEditColorKey] = useState(category.colorKey);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-300 bg-slate-50/90 p-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600">
            カテゴリ名
          </label>
          <input
            ref={nameInputRef}
            type="text"
            maxLength={MAX_CATEGORY_NAME_LENGTH}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onKeyDown={(e) => {
              if (isImeComposing(e)) return;
              if (e.key === "Enter") {
                e.preventDefault();
                onSave(category.id, {
                  groupId: Number(editGroupId),
                  name: editName,
                  colorKey: editColorKey,
                });
              } else if (e.key === "Escape") {
                e.stopPropagation();
                onCancel();
              }
            }}
            aria-label="カテゴリ名"
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600">
            所属グループ
          </label>
          <select
            value={editGroupId}
            onChange={(e) => setEditGroupId(e.target.value)}
            aria-label="所属グループ"
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-500 focus:outline-none"
          >
            {allGroupsOfType.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-medium text-slate-600">カラー</span>
        <ColorPicker value={editColorKey} onChange={setEditColorKey} disabled={pending} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-[11px] text-slate-500">
          ※ 名前を変更すると既存の明細・固定費も自動で新名称へ更新されます
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              onSave(category.id, {
                groupId: Number(editGroupId),
                name: editName,
                colorKey: editColorKey,
              })
            }
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Check size={13} />
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

function CategoryDeletePanel({
  category,
  allGroupsOfType,
  pending,
  onCancel,
  onConfirm,
}: {
  category: FinanceCategoryWithUsage;
  allGroupsOfType: readonly CategoryGroupWithCategories[];
  pending: boolean;
  onCancel: () => void;
  onConfirm: (id: number, migrateToCategoryId: number | null) => void;
}) {
  const migrationCandidates = useMemo(
    () =>
      allGroupsOfType
        .map((g) => ({
          ...g,
          categories: g.categories.filter((c) => c.id !== category.id),
        }))
        .filter((g) => g.categories.length > 0),
    [allGroupsOfType, category.id],
  );

  const defaultMigrateId = migrationCandidates[0]?.categories[0]?.id ?? null;
  const [migrateToId, setMigrateToId] = useState<string>(
    defaultMigrateId !== null ? String(defaultMigrateId) : "",
  );

  const isInUse = category.usageCount > 0;
  const hasMigrationTarget = migrationCandidates.length > 0 && migrateToId !== "";

  return (
    <div className="space-y-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3">
      <div className="flex items-start gap-2 text-xs text-rose-800">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">「{category.name}」を削除しますか？</p>
          {isInUse ? (
            <p className="text-rose-700">
              このカテゴリは明細 {category.transactionCount}件
              {category.recurringCount > 0 ? `・固定費 ${category.recurringCount}件` : ""}
              で使用中です。既存データを引き継ぐ移行先カテゴリを選択してください。
            </p>
          ) : (
            <p className="text-rose-700">
              このカテゴリは未使用のため、そのまま削除できます。
            </p>
          )}
        </div>
      </div>

      {isInUse ? (
        hasMigrationTarget ? (
          <div>
            <label className="mb-1 block text-[11px] font-medium text-rose-800">
              移行先カテゴリ
            </label>
            <select
              value={migrateToId}
              onChange={(e) => setMigrateToId(e.target.value)}
              aria-label="移行先カテゴリ"
              className="w-full rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
            >
              {migrationCandidates.map((group) => (
                <optgroup key={group.id} label={group.name}>
                  {group.categories.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {cand.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        ) : (
          <p className="rounded-md bg-white px-2.5 py-1.5 text-xs text-rose-700">
            移行先となる別カテゴリが存在しないため削除できません。先に移行先カテゴリを作成してください。
          </p>
        )
      ) : null}

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={pending}
          onClick={onCancel}
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          キャンセル
        </button>
        <button
          type="button"
          disabled={pending || (isInUse && !hasMigrationTarget)}
          onClick={() => onConfirm(category.id, isInUse ? Number(migrateToId) : null)}
          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-3 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
        >
          <Trash2 size={13} />
          {isInUse ? "移行して削除" : "削除する"}
        </button>
      </div>
    </div>
  );
}

function SortableCategoryRow({
  category,
  allGroupsOfType,
  isEditing,
  isDeleting,
  pending,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onStartDelete,
  onCancelDelete,
  onConfirmDelete,
}: SortableCategoryRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
    disabled: isEditing || isDeleting || pending,
  });

  const style = getCategoryStyleByColorKey(category.colorKey);

  const sortableStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isEditing) {
    return (
      <div ref={setNodeRef} style={sortableStyle}>
        <CategoryEditForm
          category={category}
          allGroupsOfType={allGroupsOfType}
          pending={pending}
          onCancel={onCancelEdit}
          onSave={onSaveEdit}
        />
      </div>
    );
  }

  if (isDeleting) {
    return (
      <div ref={setNodeRef} style={sortableStyle}>
        <CategoryDeletePanel
          category={category}
          allGroupsOfType={allGroupsOfType}
          pending={pending}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      className={`flex items-center justify-between gap-2 rounded-lg border bg-white px-2.5 py-2 transition-shadow ${
        isDragging ? "z-10 border-slate-400 shadow-md" : "border-slate-200"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`${category.name}をドラッグして並び替え`}
          className="inline-flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
        >
          <GripVertical size={14} aria-hidden="true" />
        </button>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${style.badgeClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${style.barClass}`} aria-hidden="true" />
          <span className="truncate">{category.name}</span>
        </span>
        {category.usageCount > 0 ? (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {category.transactionCount > 0 ? `明細${category.transactionCount}` : ""}
            {category.transactionCount > 0 && category.recurringCount > 0 ? " / " : ""}
            {category.recurringCount > 0 ? `固定費${category.recurringCount}` : ""}
          </span>
        ) : (
          <span className="shrink-0 text-[11px] text-slate-300">未使用</span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => onStartEdit(category)}
          aria-label={`${category.name}を編集`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => onStartDelete(category)}
          aria-label={`${category.name}を削除`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

interface SortableGroupCardProps {
  group: CategoryGroupWithCategories;
  allGroupsOfType: readonly CategoryGroupWithCategories[];
  editingCategoryId: number | null;
  deletingCategoryId: number | null;
  pending: boolean;
  onRenameGroup: (groupId: number, name: string) => void;
  onDeleteGroup: (groupId: number) => void;
  onCreateCategory: (groupId: number, name: string, colorKey: string) => Promise<boolean>;
  onStartEditCategory: (cat: FinanceCategoryWithUsage) => void;
  onCancelEditCategory: () => void;
  onSaveEditCategory: (
    id: number,
    input: { groupId: number; name: string; colorKey: string },
  ) => void;
  onStartDeleteCategory: (cat: FinanceCategoryWithUsage) => void;
  onCancelDeleteCategory: () => void;
  onConfirmDeleteCategory: (id: number, migrateToCategoryId: number | null) => void;
  onReorderCategories: (groupId: number, orderedIds: number[]) => void;
}

function SortableGroupCard({
  group,
  allGroupsOfType,
  editingCategoryId,
  deletingCategoryId,
  pending,
  onRenameGroup,
  onDeleteGroup,
  onCreateCategory,
  onStartEditCategory,
  onCancelEditCategory,
  onSaveEditCategory,
  onStartDeleteCategory,
  onCancelDeleteCategory,
  onConfirmDeleteCategory,
  onReorderCategories,
}: SortableGroupCardProps) {
  const categoryDndId = useId();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: group.id,
    disabled: pending,
  });

  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState(group.name);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState<string>(DEFAULT_CATEGORY_COLOR_KEY);

  const groupNameInputRef = useRef<HTMLInputElement>(null);
  const newCatInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditingGroup) {
      groupNameInputRef.current?.focus();
    }
  }, [isEditingGroup]);

  useEffect(() => {
    if (isAddingCategory) {
      newCatInputRef.current?.focus();
    }
  }, [isAddingCategory]);

  const categorySensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const sortableStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const hasCategories = group.categories.length > 0;

  const handleCategoryDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = group.categories.findIndex((c) => c.id === active.id);
    const newIndex = group.categories.findIndex((c) => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(group.categories, oldIndex, newIndex);
    onReorderCategories(
      group.id,
      reordered.map((c) => c.id),
    );
  };

  const handleGroupRenameSubmit = () => {
    onRenameGroup(group.id, groupNameDraft);
    setIsEditingGroup(false);
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreateCategory(group.id, newCatName, newCatColor);
    if (ok) {
      setNewCatName("");
      setNewCatColor(DEFAULT_CATEGORY_COLOR_KEY);
      setIsAddingCategory(false);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      className={`rounded-xl border bg-slate-50/60 p-3.5 transition-shadow ${
        isDragging ? "z-20 border-slate-400 bg-white shadow-lg" : "border-slate-200"
      }`}
    >
      {/* グループヘッダー */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`グループ「${group.name}」をドラッグして並び替え`}
            className="inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing"
          >
            <GripVertical size={15} aria-hidden="true" />
          </button>

          {isEditingGroup ? (
            <div className="flex flex-1 items-center gap-1.5">
              <input
                ref={groupNameInputRef}
                type="text"
                maxLength={MAX_CATEGORY_GROUP_NAME_LENGTH}
                value={groupNameDraft}
                onChange={(e) => setGroupNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (isImeComposing(e)) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleGroupRenameSubmit();
                  } else if (e.key === "Escape") {
                    e.stopPropagation();
                    setIsEditingGroup(false);
                    setGroupNameDraft(group.name);
                  }
                }}
                aria-label="グループ名"
                className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-900 focus:border-slate-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={pending}
                onClick={handleGroupRenameSubmit}
                aria-label="グループ名を保存"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingGroup(false);
                  setGroupNameDraft(group.name);
                }}
                aria-label="キャンセル"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-slate-900">{group.name}</h3>
              <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                {group.categories.length}
              </span>
            </div>
          )}
        </div>

        {!isEditingGroup ? (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setGroupNameDraft(group.name);
                setIsEditingGroup(true);
              }}
              aria-label={`グループ「${group.name}」の名前を編集`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              disabled={pending || hasCategories}
              onClick={() => onDeleteGroup(group.id)}
              title={
                hasCategories
                  ? "配下にカテゴリが残っているため削除できません。先にカテゴリを移動または削除してください"
                  : `グループ「${group.name}」を削除`
              }
              aria-label={`グループ「${group.name}」を削除`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ) : null}
      </div>

      {/* 配下カテゴリ一覧（ドラッグ＆ドロップ並び替え対応） */}
      <DndContext
        id={categoryDndId}
        sensors={categorySensors}
        collisionDetection={closestCenter}
        onDragEnd={handleCategoryDragEnd}
      >
        <SortableContext
          items={group.categories.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-1.5 pl-2">
            {group.categories.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-2.5 text-xs text-slate-400">
                カテゴリがありません（右下のボタンから追加するか、空のままグループを削除できます）
              </p>
            ) : (
              group.categories.map((cat) => (
                <SortableCategoryRow
                  key={cat.id}
                  category={cat}
                  allGroupsOfType={allGroupsOfType}
                  isEditing={editingCategoryId === cat.id}
                  isDeleting={deletingCategoryId === cat.id}
                  pending={pending}
                  onStartEdit={onStartEditCategory}
                  onCancelEdit={onCancelEditCategory}
                  onSaveEdit={onSaveEditCategory}
                  onStartDelete={onStartDeleteCategory}
                  onCancelDelete={onCancelDeleteCategory}
                  onConfirmDelete={onConfirmDeleteCategory}
                />
              ))
            )}
          </div>
        </SortableContext>
      </DndContext>

      {/* カテゴリ追加フォーム / トグルボタン */}
      <div className="mt-2.5 pl-2">
        {isAddingCategory ? (
          <form
            onSubmit={handleAddCategorySubmit}
            className="space-y-2.5 rounded-lg border border-slate-300 bg-white p-3"
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                新しいカテゴリ名
              </label>
              <input
                ref={newCatInputRef}
                type="text"
                required
                maxLength={MAX_CATEGORY_NAME_LENGTH}
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (isImeComposing(e)) return;
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setIsAddingCategory(false);
                    setNewCatName("");
                  }
                }}
                placeholder="例: カフェ・外食"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-500 focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-slate-600">カラー</span>
              <ColorPicker value={newCatColor} onChange={setNewCatColor} disabled={pending} />
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setIsAddingCategory(false);
                  setNewCatName("");
                }}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus size={13} />
                追加
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => setIsAddingCategory(true)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800"
          >
            <Plus size={13} aria-hidden="true" />
            カテゴリを追加
          </button>
        )}
      </div>
    </div>
  );
}

export default function CategoryManageModal({
  expenseGroups,
  incomeGroups,
  open,
  onClose,
  hideTrigger = false,
}: CategoryManageModalProps) {
  const groupDndId = useId();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const [activeTab, setActiveTab] = useState<TransactionType>("expense");

  // 楽観的並び替え用の状態（トランザクション完了後にサーバー props と自動同期）
  const [optimisticExpenseGroups, setOptimisticExpenseGroups] = useOptimistic(
    expenseGroups,
    (_current: CategoryGroupWithCategories[], next: CategoryGroupWithCategories[]) => next,
  );
  const [optimisticIncomeGroups, setOptimisticIncomeGroups] = useOptimistic(
    incomeGroups,
    (_current: CategoryGroupWithCategories[], next: CategoryGroupWithCategories[]) => next,
  );

  const [newGroupName, setNewGroupName] = useState("");
  const newGroupInputRef = useRef<HTMLInputElement>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [deletingCategoryId, setDeletingCategoryId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      if (event.key === "Escape") {
        setEditingCategoryId(null);
        setDeletingCategoryId(null);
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

  const groupSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const currentGroups =
    activeTab === "expense" ? optimisticExpenseGroups : optimisticIncomeGroups;
  const setOptimisticCurrentGroups =
    activeTab === "expense" ? setOptimisticExpenseGroups : setOptimisticIncomeGroups;

  const handleClose = () => {
    setEditingCategoryId(null);
    setDeletingCategoryId(null);
    setError(null);
    if (isControlled) {
      onClose?.();
    } else {
      setInternalOpen(false);
    }
  };

  const handleTabChange = (nextTab: TransactionType) => {
    setActiveTab(nextTab);
    setEditingCategoryId(null);
    setDeletingCategoryId(null);
    setError(null);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = newGroupName.trim();
    if (!name) {
      setError("グループ名を入力してください");
      newGroupInputRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const res = await createCategoryGroupAction({ type: activeTab, name });
      if (!res.ok) {
        setError(res.error ?? "カテゴリグループの作成に失敗しました");
        return;
      }
      setNewGroupName("");
    });
  };

  const handleRenameGroup = (groupId: number, name: string) => {
    setError(null);
    startTransition(async () => {
      const res = await updateCategoryGroupAction(groupId, { name });
      if (!res.ok) {
        setError(res.error ?? "カテゴリグループの更新に失敗しました");
      }
    });
  };

  const handleDeleteGroup = (groupId: number) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteCategoryGroupAction(groupId);
      if (!res.ok) {
        setError(res.error ?? "カテゴリグループの削除に失敗しました");
      }
    });
  };

  const handleGroupDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = currentGroups.findIndex((g) => g.id === active.id);
    const newIndex = currentGroups.findIndex((g) => g.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(currentGroups, oldIndex, newIndex);
    setError(null);

    startTransition(async () => {
      setOptimisticCurrentGroups(reordered);
      const res = await reorderCategoryGroupsAction(
        activeTab,
        reordered.map((g) => g.id),
      );
      if (!res.ok) {
        setError(res.error ?? "グループの並び替えに失敗しました");
      }
    });
  };

  const handleCreateCategory = async (
    groupId: number,
    name: string,
    colorKey: string,
  ): Promise<boolean> => {
    setError(null);
    const res = await createFinanceCategoryAction({ groupId, name, colorKey });
    if (!res.ok) {
      setError(res.error ?? "カテゴリの作成に失敗しました");
      return false;
    }
    return true;
  };

  const handleSaveEditCategory = (
    id: number,
    input: { groupId: number; name: string; colorKey: string },
  ) => {
    setError(null);
    startTransition(async () => {
      const res = await updateFinanceCategoryAction(id, input);
      if (!res.ok) {
        setError(res.error ?? "カテゴリの更新に失敗しました");
        return;
      }
      setEditingCategoryId(null);
    });
  };

  const handleConfirmDeleteCategory = (id: number, migrateToCategoryId: number | null) => {
    setError(null);
    startTransition(async () => {
      const res = await deleteFinanceCategoryAction(id, migrateToCategoryId);
      if (!res.ok) {
        setError(res.error ?? "カテゴリの削除に失敗しました");
        return;
      }
      setDeletingCategoryId(null);
    });
  };

  const handleReorderCategories = (groupId: number, orderedIds: number[]) => {
    const nextGroups = currentGroups.map((group) => {
      if (group.id !== groupId) return group;
      const byId = new Map(group.categories.map((c) => [c.id, c]));
      const nextCats = orderedIds
        .map((id) => byId.get(id))
        .filter((c): c is FinanceCategoryWithUsage => c !== undefined);
      return { ...group, categories: nextCats };
    });
    setError(null);

    startTransition(async () => {
      setOptimisticCurrentGroups(nextGroups);
      const res = await reorderCategoriesInGroupAction(groupId, orderedIds);
      if (!res.ok) {
        setError(res.error ?? "カテゴリの並び替えに失敗しました");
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
          <Tags size={14} className="text-slate-500" aria-hidden="true" />
          <span>カテゴリ管理</span>
        </button>
      ) : null}

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={handleClose}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-manage-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            {/* モーダルヘッダー */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Tags size={18} className="text-slate-600" aria-hidden="true" />
                <h2
                  id="category-manage-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  カテゴリ管理
                </h2>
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

            {/* タブ & グループ追加バー */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3">
              <div
                className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
                role="tablist"
                aria-label="収支種別"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "expense"}
                  onClick={() => handleTabChange("expense")}
                  className={`rounded-md px-3.5 py-1 text-xs font-medium transition-colors ${
                    activeTab === "expense"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  支出
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "income"}
                  onClick={() => handleTabChange("income")}
                  className={`rounded-md px-3.5 py-1 text-xs font-medium transition-colors ${
                    activeTab === "income"
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  収入
                </button>
              </div>

              <form onSubmit={handleCreateGroup} className="flex flex-1 items-center justify-end gap-2">
                <input
                  ref={newGroupInputRef}
                  type="text"
                  maxLength={MAX_CATEGORY_GROUP_NAME_LENGTH}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="新しいグループ名..."
                  aria-label="新しいグループ名"
                  className="w-full max-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus size={14} aria-hidden="true" />
                  グループ追加
                </button>
              </form>
            </div>

            {/* モーダル本文 */}
            <div className="overflow-y-auto px-6 py-4">
              <p className="mb-3 text-[11px] text-slate-500">
                左端のハンドルをドラッグしてグループ順・グループ内のカテゴリ順を並び替えられます。
              </p>

              {error ? (
                <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">
                  {error}
                </p>
              ) : null}

              {currentGroups.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  カテゴリグループがありません。上のフォームから追加してください。
                </p>
              ) : (
                <DndContext
                  id={groupDndId}
                  sensors={groupSensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleGroupDragEnd}
                >
                  <SortableContext
                    items={currentGroups.map((g) => g.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-3">
                      {currentGroups.map((group) => (
                        <SortableGroupCard
                          key={group.id}
                          group={group}
                          allGroupsOfType={currentGroups}
                          editingCategoryId={editingCategoryId}
                          deletingCategoryId={deletingCategoryId}
                          pending={pending}
                          onRenameGroup={handleRenameGroup}
                          onDeleteGroup={handleDeleteGroup}
                          onCreateCategory={handleCreateCategory}
                          onStartEditCategory={(cat) => {
                            setDeletingCategoryId(null);
                            setEditingCategoryId(cat.id);
                            setError(null);
                          }}
                          onCancelEditCategory={() => setEditingCategoryId(null)}
                          onSaveEditCategory={handleSaveEditCategory}
                          onStartDeleteCategory={(cat) => {
                            setEditingCategoryId(null);
                            setDeletingCategoryId(cat.id);
                            setError(null);
                          }}
                          onCancelDeleteCategory={() => setDeletingCategoryId(null)}
                          onConfirmDeleteCategory={handleConfirmDeleteCategory}
                          onReorderCategories={handleReorderCategories}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
