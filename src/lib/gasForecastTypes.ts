import type {
  gasFavoriteStations,
  gasMarketForecasts,
  gasStationPrices,
} from '@/db/schema';

export type GasFuelType = 'regular' | 'high_octane' | 'diesel';
export type GasForecastTrend = 'up' | 'flat' | 'down';

export const GAS_FUEL_TYPES: readonly GasFuelType[] = [
  'regular',
  'high_octane',
  'diesel',
] as const;

export const GAS_FUEL_LABELS: Readonly<Record<GasFuelType, string>> = {
  regular: 'レギュラー',
  high_octane: 'ハイオク',
  diesel: '軽油',
};

export const GAS_BRAND_PRESETS = [
  'コスモ石油',
  'ENEOS',
  'apollostation',
  'その他',
] as const;

export const DEFAULT_GEMINI_MODEL = 'gemini-3-flash-preview';

export type GasFavoriteStationRecord = typeof gasFavoriteStations.$inferSelect;
export type GasStationPriceRecord = typeof gasStationPrices.$inferSelect;
export type GasMarketForecastRecord = typeof gasMarketForecasts.$inferSelect;

export interface GasForecastSource {
  title: string;
  url: string;
}

export interface FuelPriceSnapshot {
  fuel: GasFuelType;
  label: string;
  todayPrice: number | null;
  diffYen: number | null;
  nextWeekPrice: number | null;
}

export interface GasTileSummary {
  stationId: number;
  stationName: string;
  brand: string;
  area: string;
  primaryFuel: GasFuelType;
  primaryFuelLabel: string;
  updatedDate: string | null;
  updatedDateLabel: string;
  primaryPrice: number | null;
  primaryDiff: number | null;
  trend: GasForecastTrend | null;
  actionLabel: string;
  expectedDeltaYen: number | null;
  nextWeekPrimaryPrice: number | null;
  fuels: FuelPriceSnapshot[];
  hasData: boolean;
}

export interface GasStationWithLatestPrice {
  station: GasFavoriteStationRecord;
  latestPrice: GasStationPriceRecord | null;
}

export interface GasMarketForecastView extends GasMarketForecastRecord {
  sources: GasForecastSource[];
}

export interface GasDetailViewData {
  primaryStation: GasFavoriteStationRecord;
  stations: GasStationWithLatestPrice[];
  primaryLatestPrice: GasStationPriceRecord | null;
  primaryPriceHistory: GasStationPriceRecord[];
  latestForecast: GasMarketForecastView | null;
  fuels: FuelPriceSnapshot[];
  hasGeminiApiKey: boolean;
}

export interface GasCollectionResult {
  ok: boolean;
  skippedReason?: 'missing_api_key';
  message: string;
  forecastDate?: string;
  updatedStationsCount?: number;
}

export function isValidGasFuelType(value: unknown): value is GasFuelType {
  return value === 'regular' || value === 'high_octane' || value === 'diesel';
}

export function isValidGasForecastTrend(value: unknown): value is GasForecastTrend {
  return value === 'up' || value === 'flat' || value === 'down';
}

export function defaultActionLabelForTrend(trend: GasForecastTrend): string {
  switch (trend) {
    case 'up':
      return '今週給油推奨';
    case 'down':
      return '様子見推奨';
    case 'flat':
    default:
      return '通常どおり';
  }
}

export function formatGasPriceYen(price: number | null): string {
  if (price === null || !Number.isFinite(price)) {
    return '—';
  }
  const rounded = Math.trunc(price);
  return `¥${rounded}`;
}

export function formatGasDiffYen(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) {
    return '—';
  }
  const truncated = Math.trunc(diff);
  if (truncated > 0) return `+${truncated}円`;
  if (truncated < 0) return `${truncated}円`;
  return '±0円';
}

export function formatShortMonthDay(dateStr: string | null): string {
  if (!dateStr) return '未取得';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${month}/${day}`;
}
