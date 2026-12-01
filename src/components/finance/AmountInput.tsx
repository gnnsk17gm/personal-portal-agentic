"use client";

import { useState, type InputHTMLAttributes } from "react";
import {
  formatAmountWithCommas,
  normalizeAmountInput,
  stripCommas,
} from "@/lib/amountFormat";

export interface AmountInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange" | "inputMode"
  > {
  /** カンマなしの生数字文字列（例: "12000" または ""） */
  value: string;
  /** 入力変更時にカンマなし半角数字文字列を通知する */
  onValueChange: (rawDigits: string) => void;
}

/**
 * フォーカス中はカンマなし数字で編集し、フォーカスアウト時に 3 桁カンマ区切りへ整形する共通金額入力コンポーネント。
 * name が指定された場合はカンマなしの生数字を hidden input で送信する。
 */
export default function AmountInput({
  value,
  onValueChange,
  name,
  onFocus,
  onBlur,
  autoComplete = "off",
  ...rest
}: AmountInputProps) {
  const [isFocused, setIsFocused] = useState(false);

  const normalizedValue = normalizeAmountInput(value);
  const displayValue = isFocused
    ? stripCommas(value)
    : formatAmountWithCommas(normalizedValue);

  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete={autoComplete}
        value={displayValue}
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          if (value !== normalizedValue) {
            onValueChange(normalizedValue);
          }
          onBlur?.(e);
        }}
        onChange={(e) => {
          onValueChange(normalizeAmountInput(e.target.value));
        }}
      />
      {name ? <input type="hidden" name={name} value={normalizedValue} /> : null}
    </>
  );
}
