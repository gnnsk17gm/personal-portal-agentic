"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { X } from "lucide-react";
import type { FinanceAnalyticsTileId } from "@/lib/financeAnalyticsTiles";
import {
  LONG_PRESS_DELAY_MS,
  hasExceededMoveTolerance,
  isInteractiveTarget,
  type Point,
} from "@/lib/longPress";

interface AnalyticsChartTileProps {
  id: FinanceAnalyticsTileId;
  title: string;
  children: ReactNode;
  isEditing: boolean;
  jiggleVariant: 0 | 1 | 2;
  onEnterEditMode: () => void;
  onRemove: () => void;
}

const JIGGLE_CLASS: Record<0 | 1 | 2, string> = {
  0: "animate-tile-jiggle",
  1: "animate-tile-jiggle-alt-1",
  2: "animate-tile-jiggle-alt-2",
};

/**
 * 家計簿グラフ分析画面用のドラッグ並び替え対応タイル枠。
 * - 通常モード: タイルを 500ms 長押しすることで編集モードへ移行（ボタン・棒グラフ等のインタラクティブ要素は除外）。
 * - 編集モード: @dnd-kit/sortable によるリアルタイム並び替え、iPhone風の振動アニメーション、左上の円形「×」削除バッジを提供。
 */
export default function AnalyticsChartTile({
  id,
  title,
  children,
  isEditing,
  jiggleVariant,
  onEnterEditMode,
  onRemove,
}: AnalyticsChartTileProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPointRef = useRef<Point | null>(null);
  const suppressNextClickRef = useRef(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled: !isEditing,
  });

  const cancelLongPress = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPointRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isEditing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (isInteractiveTarget(event.target)) return;

    cancelLongPress();
    startPointRef.current = { x: event.clientX, y: event.clientY };
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      startPointRef.current = null;
      suppressNextClickRef.current = true;
      onEnterEditMode();
    }, LONG_PRESS_DELAY_MS);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isEditing || !startPointRef.current) return;
    if (hasExceededMoveTolerance(startPointRef.current, { x: event.clientX, y: event.clientY })) {
      cancelLongPress();
    }
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const sortableStyle = isEditing
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined;

  const wrapperClass = isDragging
    ? "relative z-50 h-full scale-[1.02] opacity-90"
    : "relative h-full";

  const frameClass = isEditing
    ? isDragging
      ? "h-full touch-none select-none cursor-grabbing overflow-hidden rounded-xl border-2 border-indigo-400 bg-white shadow-xl ring-2 ring-indigo-200"
      : "h-full touch-none select-none cursor-grab active:cursor-grabbing overflow-hidden rounded-xl border-2 border-dashed border-indigo-300 bg-white shadow-sm ring-2 ring-indigo-50 transition-shadow hover:shadow-md"
    : "h-full select-none";

  const innerJiggleClass = isEditing && !isDragging ? JIGGLE_CLASS[jiggleVariant] : "";

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      data-tile-surface="true"
      className={wrapperClass}
    >
      <div className={`relative h-full ${innerJiggleClass}`}>
        {isEditing ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`${title} を非表示にする`}
            title="削除（非表示）"
            className="absolute -top-2.5 -left-2.5 z-20 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}

        <div
          {...(isEditing
            ? { ...attributes, ...listeners }
            : {
                onPointerDown: handlePointerDown,
                onPointerMove: handlePointerMove,
                onPointerUp: cancelLongPress,
                onPointerCancel: cancelLongPress,
              })}
          onClickCapture={handleClickCapture}
          onContextMenu={(e) => {
            if (isEditing || timerRef.current !== null) {
              e.preventDefault();
            }
          }}
          className={frameClass}
        >
          <div
            className={
              isEditing
                ? "pointer-events-none h-full select-none opacity-75 [&>section]:border-transparent [&>section]:shadow-none"
                : "h-full"
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
