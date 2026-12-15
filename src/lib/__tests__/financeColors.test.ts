import { describe, expect, it } from 'vitest';
import {
  CATEGORY_COLOR_LIST,
  CATEGORY_COLOR_TONE_GROUPS,
  DEFAULT_CATEGORY_STYLE,
  LEGACY_CATEGORY_COLOR_KEYS,
  getCategoryStyle,
  getCategoryStyleByColorKey,
  isValidCategoryColorKey,
  isValidHexColor,
  normalizeCategoryColorKey,
  normalizeHexColor,
  resolveCategoryColorStyle,
} from '@/lib/finance-constants';

/**
 * `rgb(r, g, b)` 文字列から WCAG 2.x 相対輝度を計算するテスト用ヘルパー。
 */
function relativeLuminanceFromRgbString(rgb: string): number {
  const match = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(rgb);
  if (!match) {
    throw new Error(`Invalid rgb string: ${rgb}`);
  }
  const channels = [Number(match[1]), Number(match[2]), Number(match[3])].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

describe('finance-constants: 24色プリセット ＆ カスタムHEXカラー解決', () => {
  describe('24色プリセットパレット定義', () => {
    it('3トーン × 8色 = 計24色が重複なく定義され、全件有効な #RRGGBB を持つ', () => {
      expect(CATEGORY_COLOR_TONE_GROUPS).toHaveLength(3);
      for (const group of CATEGORY_COLOR_TONE_GROUPS) {
        expect(group.presets).toHaveLength(8);
      }

      expect(CATEGORY_COLOR_LIST).toHaveLength(24);

      const keys = CATEGORY_COLOR_LIST.map((p) => p.key);
      expect(new Set(keys).size).toBe(24);

      const hexes = CATEGORY_COLOR_LIST.map((p) => p.hex);
      expect(new Set(hexes).size).toBe(24);

      for (const preset of CATEGORY_COLOR_LIST) {
        expect(preset.hex).toMatch(/^#[0-9A-F]{6}$/);
        expect(preset.strokeColor).toBe(preset.hex);
        expect(preset.label.length).toBeGreaterThan(0);
        expect(isValidCategoryColorKey(preset.key)).toBe(true);
      }
    });
  });

  describe('旧12色キーの後方互換性', () => {
    it('旧12色キーすべてが有効と判定され、既存スタイルへ解決される', () => {
      expect(LEGACY_CATEGORY_COLOR_KEYS).toHaveLength(12);

      for (const legacyKey of LEGACY_CATEGORY_COLOR_KEYS) {
        expect(isValidCategoryColorKey(legacyKey)).toBe(true);
        expect(normalizeCategoryColorKey(legacyKey)).toBe(legacyKey);

        const style = resolveCategoryColorStyle(legacyKey);
        expect(style.hex).toMatch(/^#[0-9A-F]{6}$/);
        expect(style.strokeColor).toBeTruthy();
        expect(style.badgeClass.length).toBeGreaterThan(0);
        expect(style.barClass.length).toBeGreaterThan(0);
        expect(style.bgColor).toBeTruthy();
        expect(style.borderColor).toBeTruthy();
        expect(style.textColor).toBeTruthy();

        expect(getCategoryStyleByColorKey(legacyKey)).toEqual(style);
      }
    });

    it('既存の主要キー（rose / sky / orange）が従来の strokeColor を維持している', () => {
      expect(resolveCategoryColorStyle('orange').strokeColor).toBe('#fb923c');
      expect(resolveCategoryColorStyle('rose').strokeColor).toBe('#fb7185');
      expect(resolveCategoryColorStyle('sky').strokeColor).toBe('#38bdf8');
    });
  });

  describe('HEX カラーコードの正規化・バリデーション', () => {
    it('#あり・#なしの小文字/大文字6桁HEXを大文字 #RRGGBB に正規化する', () => {
      expect(normalizeHexColor('#3b82f6')).toBe('#3B82F6');
      expect(normalizeHexColor('3b82f6')).toBe('#3B82F6');
      expect(normalizeHexColor('  #a1B2c3  ')).toBe('#A1B2C3');
      expect(normalizeHexColor('00ff99')).toBe('#00FF99');

      expect(isValidHexColor('#3b82f6')).toBe(true);
      expect(isValidHexColor('3b82f6')).toBe(true);
      expect(isValidCategoryColorKey('#3b82f6')).toBe(true);
      expect(isValidCategoryColorKey('3b82f6')).toBe(true);
      expect(normalizeCategoryColorKey('3b82f6')).toBe('#3B82F6');
    });

    it('不正なHEX文字列（桁数不足・7桁・16進数以外・空文字）を拒否する', () => {
      const invalidInputs = ['', '   ', '#', '#fff', 'fff', '#12345', '#1234567', '#GGGGGG', 'red', 'unknown-key'];
      for (const input of invalidInputs) {
        expect(normalizeHexColor(input)).toBeNull();
        expect(isValidHexColor(input)).toBe(false);
        expect(isValidCategoryColorKey(input)).toBe(false);
        expect(normalizeCategoryColorKey(input)).toBeNull();
      }
    });
  });

  describe('resolveCategoryColorStyle: 動的スタイル生成と輝度コントラスト補正', () => {
    it('カスタムHEXから hex / bgColor / borderColor / textColor を動的算出する', () => {
      const style = resolveCategoryColorStyle('#3b82f6');
      expect(style.hex).toBe('#3B82F6');
      expect(style.strokeColor).toBe('#3B82F6');
      expect(style.bgColor).toBe('rgba(59, 130, 246, 0.10)');
      expect(style.borderColor).toBe('rgba(59, 130, 246, 0.28)');
      expect(style.textColor).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    });

    it('明るいカスタム色（例: #FEF08A / #FFFFFF）でも白背景上で十分なコントラスト比を持つ文字色に自動補正する', () => {
      const brightSamples = ['#FEF08A', '#FFFF00', '#E0F2FE', '#FFFFFF', '#A7F3D0'];
      for (const hex of brightSamples) {
        const style = resolveCategoryColorStyle(hex);
        const luminance = relativeLuminanceFromRgbString(style.textColor);
        // 白背景 (L=1.0) に対して WCAG AA (4.5:1) 以上を満たすこと
        const contrastRatio = (1.0 + 0.05) / (luminance + 0.05);
        expect(contrastRatio).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('もともと十分に暗い色（例: #1E40AF）は不要に暗くせずそのままの色を維持する', () => {
      const style = resolveCategoryColorStyle('#1E40AF');
      expect(style.textColor).toBe('rgb(30, 64, 175)');
    });

    it('未定義キーや不正な値・null/undefined はデフォルトスタイルへ安全にフォールバックする', () => {
      expect(resolveCategoryColorStyle(null)).toEqual(DEFAULT_CATEGORY_STYLE);
      expect(resolveCategoryColorStyle(undefined)).toEqual(DEFAULT_CATEGORY_STYLE);
      expect(resolveCategoryColorStyle('')).toEqual(DEFAULT_CATEGORY_STYLE);
      expect(resolveCategoryColorStyle('invalid-color')).toEqual(DEFAULT_CATEGORY_STYLE);
      expect(resolveCategoryColorStyle('#ZZZZZZ')).toEqual(DEFAULT_CATEGORY_STYLE);
    });

    it('getCategoryStyle が colorKeyMap 経由のカスタムHEXや新24色プリセットを正しく解決する', () => {
      const colorMap = {
        カフェ: '#3B82F6',
        投資: 'deep-navy',
      };
      expect(getCategoryStyle('カフェ', colorMap).hex).toBe('#3B82F6');
      expect(getCategoryStyle('投資', colorMap).hex).toBe('#1E40AF');
    });
  });
});
