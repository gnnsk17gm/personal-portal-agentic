import type React from 'react';

/**
 * 日本語などの IME 変換中（確定の Enter / キャンセルの Escape を含む）かどうかを判定する。
 * ブラウザ間の差異を吸収するため nativeEvent.isComposing と keyCode === 229 の両方を検査する。
 */
export function isImeComposing(event: React.KeyboardEvent | KeyboardEvent): boolean {
  const nativeEvent = 'nativeEvent' in event ? event.nativeEvent : event;
  return nativeEvent.isComposing || nativeEvent.keyCode === 229;
}
