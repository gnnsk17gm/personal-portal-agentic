"use client";

import { useState } from "react";
import { Check, Pipette } from "lucide-react";
import {
  CATEGORY_COLOR_TONE_GROUPS,
  isValidHexColor,
  normalizeHexColor,
  resolveCategoryColorStyle,
} from "@/lib/finance-constants";

export interface CategoryColorPickerProps {
  value: string;
  onChange: (colorKey: string) => void;
  previewLabel?: string;
  disabled?: boolean;
}

export function CategoryColorPicker({
  value,
  onChange,
  previewLabel,
  disabled = false,
}: CategoryColorPickerProps) {
  const [hexDraft, setHexDraft] = useState<string | null>(null);

  const resolvedStyle = resolveCategoryColorStyle(value);
  const displayedHex = hexDraft ?? resolvedStyle.hex;
  const isDraftInvalid = hexDraft !== null && hexDraft.trim().length > 0 && !isValidHexColor(hexDraft);
  const badgeText = previewLabel?.trim() ? previewLabel.trim() : "カテゴリプレビュー";

  const handleSelectPreset = (presetKey: string) => {
    setHexDraft(null);
    onChange(presetKey);
  };

  const handleNativeColorChange = (rawHex: string) => {
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) return;
    setHexDraft(null);
    onChange(normalized);
  };

  const handleHexInputChange = (rawValue: string) => {
    setHexDraft(rawValue);
    const normalized = normalizeHexColor(rawValue);
    if (normalized) {
      onChange(normalized);
    }
  };

  const handleHexInputBlur = () => {
    if (hexDraft === null) return;
    const normalized = normalizeHexColor(hexDraft);
    if (normalized) {
      onChange(normalized);
    }
    setHexDraft(null);
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
      {/* 現在選択中の色プレビュー */}
      <div className="flex items-center border-b border-slate-100 pb-2">
        <span
          className="inline-flex max-w-[200px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
          style={{
            backgroundColor: resolvedStyle.bgColor,
            borderColor: resolvedStyle.borderColor,
            color: resolvedStyle.textColor,
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: resolvedStyle.hex }}
            aria-hidden="true"
          />
          <span className="truncate">{badgeText}</span>
        </span>
      </div>

      {/* 24色プリセットスウォッチ（原色・ディープ・パステル 各8色） */}
      <div className="space-y-1.5" role="radiogroup" aria-label="カラーパレット">
        {CATEGORY_COLOR_TONE_GROUPS.map((group) => (
          <div key={group.tone} className="grid grid-cols-8 gap-1.5">
            {group.presets.map((preset) => {
              const isSelected =
                value === preset.key || normalizeHexColor(value) === preset.hex;
              const isPastel = group.tone === "pastel";
              return (
                <button
                  key={preset.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${preset.label} (${preset.hex})`}
                  title={`${preset.label} (${preset.hex})`}
                  disabled={disabled}
                  onClick={() => handleSelectPreset(preset.key)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? "scale-110 border-slate-900 ring-2 ring-slate-900 ring-offset-1"
                      : "border-black/10 hover:scale-105"
                  }`}
                  style={{ backgroundColor: preset.hex }}
                >
                  {isSelected ? (
                    <Check
                      size={13}
                      strokeWidth={3}
                      className={
                        isPastel
                          ? "text-slate-900"
                          : "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                      }
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* カスタムカラー指定エリア */}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
        <label
          className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 ${
            disabled ? "pointer-events-none opacity-50" : ""
          }`}
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-black/15"
            style={{ backgroundColor: resolvedStyle.hex }}
            aria-hidden="true"
          />
          <Pipette size={13} className="text-slate-500" aria-hidden="true" />
          <span>ピッカーで選ぶ</span>
          <input
            type="color"
            value={resolvedStyle.hex.toLowerCase()}
            disabled={disabled}
            onChange={(e) => handleNativeColorChange(e.target.value)}
            aria-label="カスタムカラーピッカー"
            className="sr-only"
          />
        </label>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={displayedHex}
            disabled={disabled}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => handleHexInputChange(e.target.value)}
            onBlur={handleHexInputBlur}
            placeholder="#3B82F6"
            aria-label="HEXカラーコード直接入力"
            aria-invalid={isDraftInvalid}
            className={`w-24 rounded-md border bg-white px-2 py-1.5 font-mono text-xs uppercase text-slate-900 focus:outline-none ${
              isDraftInvalid
                ? "border-rose-400 focus:border-rose-500"
                : "border-slate-300 focus:border-slate-500"
            }`}
          />
          {isDraftInvalid ? (
            <span className="text-[11px] text-rose-600">#RRGGBB 形式で入力</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
