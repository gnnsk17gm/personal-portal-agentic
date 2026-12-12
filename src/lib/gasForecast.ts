import { asc, desc, eq } from 'drizzle-orm';
import { getDb, type AppDb } from '@/db';
import {
  gasFavoriteStations,
  gasMarketForecasts,
  gasStationPrices,
} from '@/db/schema';
import {
  DEFAULT_GEMINI_MODEL,
  GAS_FUEL_LABELS,
  GAS_FUEL_TYPES,
  defaultActionLabelForTrend,
  formatShortMonthDay,
  isValidGasForecastTrend,
  isValidGasFuelType,
  type FuelPriceSnapshot,
  type GasCollectionResult,
  type GasDetailViewData,
  type GasFavoriteStationRecord,
  type GasForecastSource,
  type GasForecastTrend,
  type GasFuelType,
  type GasMarketForecastRecord,
  type GasMarketForecastView,
  type GasStationPriceRecord,
  type GasStationWithLatestPrice,
  type GasTileSummary,
} from '@/lib/gasForecastTypes';

export const DEFAULT_STATION_BRAND = 'コスモ石油';
export const DEFAULT_STATION_NAME = 'コスモ石油 エリア目安';

export interface CreateGasStationInput {
  brand: string;
  stationName?: string;
  area?: string;
  primaryFuel?: GasFuelType;
  isPrimary?: boolean;
}

export interface UpdateGasStationInput {
  brand?: string;
  stationName?: string;
  area?: string;
  primaryFuel?: GasFuelType;
  isPrimary?: boolean;
}

export interface UpsertGasStationPriceInput {
  stationId: number;
  fetchedDate: string;
  regularPrice: number | null;
  highOctanePrice: number | null;
  dieselPrice: number | null;
  regularDiff: number | null;
  highOctaneDiff: number | null;
  dieselDiff: number | null;
  sourceNote?: string;
}

export interface UpsertGasMarketForecastInput {
  forecastDate: string;
  trend: GasForecastTrend;
  actionLabel: string;
  expectedDeltaYen: number;
  summary: string;
  nationalRegularAvg: number | null;
  sources: GasForecastSource[];
}

export interface ParsedStationPricePayload {
  stationId: number;
  regularPrice: number | null;
  highOctanePrice: number | null;
  dieselPrice: number | null;
  regularDiff: number | null;
  highOctaneDiff: number | null;
  dieselDiff: number | null;
  sourceNote: string;
}

export interface ParsedGeminiGasPayload {
  trend: GasForecastTrend;
  actionLabel: string;
  expectedDeltaYen: number;
  summary: string;
  nationalRegularAvg: number | null;
  sources: GasForecastSource[];
  stationPrices: ParsedStationPricePayload[];
}

/** Asia/Tokyo 基準の YYYY-MM-DD を返す */
export function getTodayJstDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${y}-${m}-${d}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeStationName(brand: string, stationName?: string): string {
  const trimmedName = (stationName ?? '').trim();
  if (trimmedName.length > 0) return trimmedName;
  return `${brand} エリア目安`;
}

/**
 * お気に入り店舗が 0 件の場合、初期シード（コスモ石油 × レギュラー）を冪等に作成して返す。
 * 既存レコードがある場合はメイン店舗（isPrimary=true、無ければ先頭）を返す。
 */
export function ensureDefaultGasStation(db: AppDb = getDb()): GasFavoriteStationRecord {
  const existing = db
    .select()
    .from(gasFavoriteStations)
    .orderBy(
      desc(gasFavoriteStations.isPrimary),
      asc(gasFavoriteStations.sortOrder),
      asc(gasFavoriteStations.id),
    )
    .all();

  if (existing.length > 0) {
    const primary = existing.find((s) => s.isPrimary);
    if (primary) return primary;

    const first = existing[0];
    const [promoted] = db
      .update(gasFavoriteStations)
      .set({ isPrimary: true, updatedAt: nowIso() })
      .where(eq(gasFavoriteStations.id, first.id))
      .returning()
      .all();
    return promoted ?? first;
  }

  const timestamp = nowIso();
  const [inserted] = db
    .insert(gasFavoriteStations)
    .values({
      brand: DEFAULT_STATION_BRAND,
      stationName: DEFAULT_STATION_NAME,
      area: '',
      primaryFuel: 'regular',
      isPrimary: true,
      sortOrder: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()
    .all();

  return inserted;
}

/** 登録済みお気に入り店舗一覧を取得する（0件時は自動シード）。 */
export function listGasFavoriteStations(db: AppDb = getDb()): GasFavoriteStationRecord[] {
  ensureDefaultGasStation(db);
  return db
    .select()
    .from(gasFavoriteStations)
    .orderBy(
      desc(gasFavoriteStations.isPrimary),
      asc(gasFavoriteStations.sortOrder),
      asc(gasFavoriteStations.id),
    )
    .all();
}

/** お気に入り店舗を新規登録する。isPrimary=true の場合は既存メインを自動解除する。 */
export function createGasFavoriteStation(
  input: CreateGasStationInput,
  db: AppDb = getDb(),
): GasFavoriteStationRecord {
  const brand = input.brand.trim();
  if (brand.length === 0) {
    throw new Error('ブランド名を入力してください');
  }
  const primaryFuel: GasFuelType =
    input.primaryFuel && isValidGasFuelType(input.primaryFuel) ? input.primaryFuel : 'regular';
  const stationName = normalizeStationName(brand, input.stationName);
  const area = (input.area ?? '').trim();

  return db.transaction((tx) => {
    const existing = tx.select().from(gasFavoriteStations).all();
    const shouldBePrimary = existing.length === 0 || Boolean(input.isPrimary);
    const timestamp = nowIso();

    if (shouldBePrimary && existing.length > 0) {
      tx.update(gasFavoriteStations)
        .set({ isPrimary: false, updatedAt: timestamp })
        .run();
    }

    const maxSortOrder = existing.reduce((max, s) => Math.max(max, s.sortOrder), -1);
    const [created] = tx
      .insert(gasFavoriteStations)
      .values({
        brand,
        stationName,
        area,
        primaryFuel,
        isPrimary: shouldBePrimary,
        sortOrder: maxSortOrder + 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .all();

    return created;
  });
}

/** お気に入り店舗を更新する。isPrimary 変更時はメイン店舗の一意性を保つ。 */
export function updateGasFavoriteStation(
  id: number,
  input: UpdateGasStationInput,
  db: AppDb = getDb(),
): GasFavoriteStationRecord {
  return db.transaction((tx) => {
    const target = tx
      .select()
      .from(gasFavoriteStations)
      .where(eq(gasFavoriteStations.id, id))
      .get();

    if (!target) {
      throw new Error('指定された店舗が見つかりません');
    }

    const brand = input.brand !== undefined ? input.brand.trim() : target.brand;
    if (brand.length === 0) {
      throw new Error('ブランド名を入力してください');
    }
    const stationName =
      input.stationName !== undefined
        ? normalizeStationName(brand, input.stationName)
        : target.stationName;
    const area = input.area !== undefined ? input.area.trim() : target.area;
    const primaryFuel: GasFuelType =
      input.primaryFuel !== undefined && isValidGasFuelType(input.primaryFuel)
        ? input.primaryFuel
        : target.primaryFuel;

    const timestamp = nowIso();
    let nextIsPrimary = target.isPrimary;

    if (input.isPrimary === true) {
      tx.update(gasFavoriteStations)
        .set({ isPrimary: false, updatedAt: timestamp })
        .run();
      nextIsPrimary = true;
    } else if (input.isPrimary === false && target.isPrimary) {
      const others = tx
        .select()
        .from(gasFavoriteStations)
        .orderBy(asc(gasFavoriteStations.sortOrder), asc(gasFavoriteStations.id))
        .all()
        .filter((s) => s.id !== id);

      if (others.length > 0) {
        tx.update(gasFavoriteStations)
          .set({ isPrimary: true, updatedAt: timestamp })
          .where(eq(gasFavoriteStations.id, others[0].id))
          .run();
        nextIsPrimary = false;
      } else {
        nextIsPrimary = true;
      }
    }

    const [updated] = tx
      .update(gasFavoriteStations)
      .set({
        brand,
        stationName,
        area,
        primaryFuel,
        isPrimary: nextIsPrimary,
        updatedAt: timestamp,
      })
      .where(eq(gasFavoriteStations.id, id))
      .returning()
      .all();

    return updated;
  });
}

/** 指定店舗をメイン店舗に切り替える（旧メインは自動解除）。 */
export function setPrimaryGasStation(
  id: number,
  db: AppDb = getDb(),
): GasFavoriteStationRecord {
  return updateGasFavoriteStation(id, { isPrimary: true }, db);
}

/** お気に入り店舗を削除する。メイン店舗を削除した場合は他店舗を昇格し、0件時はデフォルトを再シードする。 */
export function deleteGasFavoriteStation(id: number, db: AppDb = getDb()): void {
  db.transaction((tx) => {
    const target = tx
      .select()
      .from(gasFavoriteStations)
      .where(eq(gasFavoriteStations.id, id))
      .get();

    if (!target) return;

    tx.delete(gasFavoriteStations).where(eq(gasFavoriteStations.id, id)).run();

    const remaining = tx
      .select()
      .from(gasFavoriteStations)
      .orderBy(asc(gasFavoriteStations.sortOrder), asc(gasFavoriteStations.id))
      .all();

    if (remaining.length > 0 && !remaining.some((s) => s.isPrimary)) {
      tx.update(gasFavoriteStations)
        .set({ isPrimary: true, updatedAt: nowIso() })
        .where(eq(gasFavoriteStations.id, remaining[0].id))
        .run();
    }
  });

  ensureDefaultGasStation(db);
}

/** 店舗別・日次価格スナップショットを UPSERT する（同日は上書き）。 */
export function upsertGasStationPrice(
  input: UpsertGasStationPriceInput,
  db: AppDb = getDb(),
): GasStationPriceRecord {
  const timestamp = nowIso();
  const [record] = db
    .insert(gasStationPrices)
    .values({
      stationId: input.stationId,
      fetchedDate: input.fetchedDate,
      regularPrice: input.regularPrice,
      highOctanePrice: input.highOctanePrice,
      dieselPrice: input.dieselPrice,
      regularDiff: input.regularDiff,
      highOctaneDiff: input.highOctaneDiff,
      dieselDiff: input.dieselDiff,
      sourceNote: (input.sourceNote ?? '').trim(),
      createdAt: timestamp,
    })
    .onConflictDoUpdate({
      target: [gasStationPrices.stationId, gasStationPrices.fetchedDate],
      set: {
        regularPrice: input.regularPrice,
        highOctanePrice: input.highOctanePrice,
        dieselPrice: input.dieselPrice,
        regularDiff: input.regularDiff,
        highOctaneDiff: input.highOctaneDiff,
        dieselDiff: input.dieselDiff,
        sourceNote: (input.sourceNote ?? '').trim(),
        createdAt: timestamp,
      },
    })
    .returning()
    .all();

  return record;
}

/** 市況・来週昇降予測レポートを UPSERT する（同日は上書き）。 */
export function upsertGasMarketForecast(
  input: UpsertGasMarketForecastInput,
  db: AppDb = getDb(),
): GasMarketForecastRecord {
  const timestamp = nowIso();
  const sourcesJson = JSON.stringify(input.sources);
  const [record] = db
    .insert(gasMarketForecasts)
    .values({
      forecastDate: input.forecastDate,
      trend: input.trend,
      actionLabel: input.actionLabel,
      expectedDeltaYen: Math.trunc(input.expectedDeltaYen),
      summary: input.summary,
      nationalRegularAvg: input.nationalRegularAvg,
      sourcesJson,
      updatedAt: timestamp,
    })
    .onConflictDoUpdate({
      target: gasMarketForecasts.forecastDate,
      set: {
        trend: input.trend,
        actionLabel: input.actionLabel,
        expectedDeltaYen: Math.trunc(input.expectedDeltaYen),
        summary: input.summary,
        nationalRegularAvg: input.nationalRegularAvg,
        sourcesJson,
        updatedAt: timestamp,
      },
    })
    .returning()
    .all();

  return record;
}

export function getFuelPriceFromSnapshot(
  snapshot: GasStationPriceRecord | null,
  fuel: GasFuelType,
): { price: number | null; diff: number | null } {
  if (!snapshot) return { price: null, diff: null };
  switch (fuel) {
    case 'regular':
      return { price: snapshot.regularPrice, diff: snapshot.regularDiff };
    case 'high_octane':
      return { price: snapshot.highOctanePrice, diff: snapshot.highOctaneDiff };
    case 'diesel':
      return { price: snapshot.dieselPrice, diff: snapshot.dieselDiff };
  }
}

export function buildFuelPriceSnapshots(
  latestPrice: GasStationPriceRecord | null,
  expectedDeltaYen: number | null,
): FuelPriceSnapshot[] {
  return GAS_FUEL_TYPES.map((fuel) => {
    const { price, diff } = getFuelPriceFromSnapshot(latestPrice, fuel);
    const nextWeekPrice =
      price !== null && expectedDeltaYen !== null
        ? Math.trunc(price + expectedDeltaYen)
        : null;
    return {
      fuel,
      label: GAS_FUEL_LABELS[fuel],
      todayPrice: price !== null ? Math.trunc(price) : null,
      diffYen: diff !== null ? Math.trunc(diff) : null,
      nextWeekPrice,
    };
  });
}

function parseSourcesJson(raw: string): GasForecastSource[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: GasForecastSource[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).title === 'string' &&
        typeof (item as Record<string, unknown>).url === 'string'
      ) {
        const title = ((item as Record<string, unknown>).title as string).trim();
        const url = ((item as Record<string, unknown>).url as string).trim();
        if (title.length > 0 && /^https?:\/\//i.test(url)) {
          results.push({ title, url });
        }
      }
    }
    return results;
  } catch {
    return [];
  }
}

function getLatestForecast(db: AppDb): GasMarketForecastView | null {
  const row = db
    .select()
    .from(gasMarketForecasts)
    .orderBy(desc(gasMarketForecasts.forecastDate), desc(gasMarketForecasts.id))
    .get();
  if (!row) return null;
  return {
    ...row,
    sources: parseSourcesJson(row.sourcesJson),
  };
}

function getLatestPriceForStation(
  db: AppDb,
  stationId: number,
): GasStationPriceRecord | null {
  return (
    db
      .select()
      .from(gasStationPrices)
      .where(eq(gasStationPrices.stationId, stationId))
      .orderBy(desc(gasStationPrices.fetchedDate), desc(gasStationPrices.id))
      .get() ?? null
  );
}

/** ホームダッシュボード正方形タイル（案A ミニマル表示）用のサマリーデータを取得する。 */
export function getGasTileSummary(db: AppDb = getDb()): GasTileSummary {
  const primaryStation = ensureDefaultGasStation(db);
  const latestPrice = getLatestPriceForStation(db, primaryStation.id);
  const latestForecast = getLatestForecast(db);

  const expectedDeltaYen = latestForecast ? latestForecast.expectedDeltaYen : null;
  const fuels = buildFuelPriceSnapshots(latestPrice, expectedDeltaYen);
  const primarySnapshot =
    fuels.find((f) => f.fuel === primaryStation.primaryFuel) ?? fuels[0];

  const updatedDate = latestPrice?.fetchedDate ?? latestForecast?.forecastDate ?? null;
  const updatedDateLabel = updatedDate ? `${formatShortMonthDay(updatedDate)} 更新` : '未取得';
  const hasData = latestPrice !== null || latestForecast !== null;

  return {
    stationId: primaryStation.id,
    stationName: primaryStation.stationName,
    brand: primaryStation.brand,
    area: primaryStation.area,
    primaryFuel: primaryStation.primaryFuel,
    primaryFuelLabel: GAS_FUEL_LABELS[primaryStation.primaryFuel],
    updatedDate,
    updatedDateLabel,
    primaryPrice: primarySnapshot.todayPrice,
    primaryDiff: primarySnapshot.diffYen,
    trend: latestForecast?.trend ?? null,
    actionLabel: latestForecast?.actionLabel ?? 'データ未取得',
    expectedDeltaYen,
    nextWeekPrimaryPrice: primarySnapshot.nextWeekPrice,
    fuels,
    hasData,
  };
}

/** 詳細画面（/gas-forecast）用の全データを取得する。 */
export function getGasDetailViewData(db: AppDb = getDb()): GasDetailViewData {
  const stationsList = listGasFavoriteStations(db);
  const primaryStation = stationsList.find((s) => s.isPrimary) ?? stationsList[0];

  const stations: GasStationWithLatestPrice[] = stationsList.map((station) => ({
    station,
    latestPrice: getLatestPriceForStation(db, station.id),
  }));

  const primaryLatestPrice =
    stations.find((item) => item.station.id === primaryStation.id)?.latestPrice ?? null;

  const primaryPriceHistory = db
    .select()
    .from(gasStationPrices)
    .where(eq(gasStationPrices.stationId, primaryStation.id))
    .orderBy(desc(gasStationPrices.fetchedDate))
    .limit(14)
    .all()
    .reverse();

  const latestForecast = getLatestForecast(db);
  const fuels = buildFuelPriceSnapshots(
    primaryLatestPrice,
    latestForecast ? latestForecast.expectedDeltaYen : null,
  );

  return {
    primaryStation,
    stations,
    primaryLatestPrice,
    primaryPriceHistory,
    latestForecast,
    fuels,
    hasGeminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

function sanitizeNullableNumber(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return Math.trunc(value * 10) / 10;
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Gemini API からの JSON 応答文字列を検証・正規化する純粋関数。
 * 不正値や欠損値が含まれてもクラッシュせず安全なデフォルト値へフォールバックする。
 */
export function parseGeminiGasForecastPayload(
  rawText: string,
  stations: readonly GasFavoriteStationRecord[],
  extraSources: readonly GasForecastSource[] = [],
): ParsedGeminiGasPayload {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(extractJsonString(rawText));
  } catch {
    parsed = null;
  }

  const root: Record<string, unknown> =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};

  const forecastObj: Record<string, unknown> =
    typeof root.forecast === 'object' &&
    root.forecast !== null &&
    !Array.isArray(root.forecast)
      ? (root.forecast as Record<string, unknown>)
      : root;

  const trend: GasForecastTrend = isValidGasForecastTrend(forecastObj.trend)
    ? forecastObj.trend
    : 'flat';

  const rawActionLabel =
    typeof forecastObj.actionLabel === 'string' ? forecastObj.actionLabel.trim() : '';
  const actionLabel =
    rawActionLabel.length > 0 ? rawActionLabel : defaultActionLabelForTrend(trend);

  const rawDelta = forecastObj.expectedDeltaYen;
  const expectedDeltaYen =
    typeof rawDelta === 'number' && Number.isFinite(rawDelta)
      ? Math.max(-30, Math.min(30, Math.trunc(rawDelta)))
      : 0;

  const rawSummary =
    typeof forecastObj.summary === 'string' ? forecastObj.summary.trim() : '';
  const summary =
    rawSummary.length > 0
      ? rawSummary
      : '最新の市況情報をもとに来週のガソリン価格動向を推定しています。';

  const nationalRegularAvg = sanitizeNullableNumber(
    forecastObj.nationalRegularAvg,
    80,
    400,
  );

  // 参照元の正規化 + groundingChunks の統合
  const sourceMap = new Map<string, GasForecastSource>();
  const rawSources = Array.isArray(forecastObj.sources)
    ? forecastObj.sources
    : Array.isArray(root.sources)
      ? root.sources
      : [];

  for (const item of [...rawSources, ...extraSources]) {
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      const title = typeof rec.title === 'string' ? rec.title.trim() : '';
      const url = typeof rec.url === 'string' ? rec.url.trim() : '';
      if (url.length > 0 && /^https?:\/\//i.test(url) && !sourceMap.has(url)) {
        sourceMap.set(url, { title: title || url, url });
      }
    }
  }

  // 店舗価格配列の正規化
  const rawStations = Array.isArray(root.stations) ? root.stations : [];
  const stationById = new Map<number, Record<string, unknown>>();
  for (const item of rawStations) {
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      if (typeof rec.stationId === 'number' && Number.isInteger(rec.stationId)) {
        stationById.set(rec.stationId, rec);
      }
    }
  }

  const stationPrices: ParsedStationPricePayload[] = stations.map((station) => {
    const rec = stationById.get(station.id);
    if (!rec) {
      return {
        stationId: station.id,
        regularPrice: nationalRegularAvg,
        highOctanePrice:
          nationalRegularAvg !== null ? Math.trunc((nationalRegularAvg + 11) * 10) / 10 : null,
        dieselPrice:
          nationalRegularAvg !== null ? Math.trunc((nationalRegularAvg - 20) * 10) / 10 : null,
        regularDiff: null,
        highOctaneDiff: null,
        dieselDiff: null,
        sourceNote: nationalRegularAvg !== null ? '全国平均フォールバック目安' : '未取得',
      };
    }

    const regularPrice = sanitizeNullableNumber(rec.regularPrice, 80, 400);
    const highOctanePrice = sanitizeNullableNumber(rec.highOctanePrice, 80, 450);
    const dieselPrice = sanitizeNullableNumber(rec.dieselPrice, 60, 400);
    const regularDiff = sanitizeNullableNumber(rec.regularDiff, -50, 50);
    const highOctaneDiff = sanitizeNullableNumber(rec.highOctaneDiff, -50, 50);
    const dieselDiff = sanitizeNullableNumber(rec.dieselDiff, -50, 50);
    const rawNote = typeof rec.sourceNote === 'string' ? rec.sourceNote.trim() : '';

    return {
      stationId: station.id,
      regularPrice,
      highOctanePrice,
      dieselPrice,
      regularDiff,
      highOctaneDiff,
      dieselDiff,
      sourceNote: rawNote || 'エリア・統計目安',
    };
  });

  return {
    trend,
    actionLabel,
    expectedDeltaYen,
    summary,
    nationalRegularAvg,
    sources: Array.from(sourceMap.values()).slice(0, 6),
    stationPrices,
  };
}

function buildGeminiPrompt(
  todayDate: string,
  stations: readonly GasFavoriteStationRecord[],
): string {
  const stationLines = stations.map((s) => ({
    stationId: s.id,
    brand: s.brand,
    stationName: s.stationName,
    area: s.area || '全国',
  }));

  return [
    `今日は ${todayDate}（日本時間）です。Google検索を使って日本の最新ガソリン価格と来週の価格見通しを調査し、JSON のみで回答してください。`,
    '',
    '調査要件:',
    '1. 経済産業省 資源エネルギー庁の最新「石油製品価格調査」および直近の原油価格・為替・政府補助金動向に基づき、来週のガソリン価格の昇降予測（trend: "up" | "flat" | "down"、expectedDeltaYen: 整数円、actionLabel: "今週給油推奨" | "通常どおり" | "様子見推奨"、summary: 日本語100〜180文字程度の簡潔な根拠、nationalRegularAvg: 全国レギュラー平均価格 円/L）を作成すること。',
    '2. 以下の登録店舗リストそれぞれについて、最新の公開価格（gogo.gs 等の投稿価格やエリア平均）からレギュラー・ハイオク・軽油の目安価格（円/L）と先週比（円）を調べること。個別店舗の最新価格が見つからない場合は、そのブランド・エリアの平均目安または全国平均で安全に補完し、sourceNote に "本日投稿価格" / "エリア目安" / "週次統計目安" 等を明記すること。',
    '',
    '対象店舗リスト:',
    JSON.stringify(stationLines, null, 2),
    '',
    '出力 JSON スキーマ（この形式の JSON のみを返し、前後に説明文を付けないこと）:',
    '{',
    '  "forecast": {',
    '    "trend": "up" | "flat" | "down",',
    '    "actionLabel": "今週給油推奨" | "通常どおり" | "様子見推奨",',
    '    "expectedDeltaYen": 3,',
    '    "summary": "根拠テキスト",',
    '    "nationalRegularAvg": 175.0,',
    '    "sources": [{ "title": "参照元タイトル", "url": "https://..." }]',
    '  },',
    '  "stations": [',
    '    {',
    '      "stationId": 1,',
    '      "regularPrice": 172,',
    '      "highOctanePrice": 183,',
    '      "dieselPrice": 152,',
    '      "regularDiff": 2,',
    '      "highOctaneDiff": 2,',
    '      "dieselDiff": 1,',
    '      "sourceNote": "エリア目安"',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

function extractGroundingSources(apiResponse: unknown): GasForecastSource[] {
  if (typeof apiResponse !== 'object' || apiResponse === null) return [];
  const candidates = (apiResponse as Record<string, unknown>).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const first = candidates[0] as Record<string, unknown>;
  const metadata = first.groundingMetadata as Record<string, unknown> | undefined;
  const chunks = metadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const sources: GasForecastSource[] = [];
  for (const chunk of chunks) {
    if (typeof chunk === 'object' && chunk !== null) {
      const web = (chunk as Record<string, unknown>).web as
        | Record<string, unknown>
        | undefined;
      const uri = typeof web?.uri === 'string' ? web.uri.trim() : '';
      const title = typeof web?.title === 'string' ? web.title.trim() : '';
      if (uri.length > 0 && /^https?:\/\//i.test(uri)) {
        sources.push({ title: title || uri, url: uri });
      }
    }
  }
  return sources;
}

function extractCandidateText(apiResponse: unknown): string {
  if (typeof apiResponse !== 'object' || apiResponse === null) return '';
  const candidates = (apiResponse as Record<string, unknown>).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as Record<string, unknown>;
  const content = first.content as Record<string, unknown> | undefined;
  const parts = content?.parts;
  if (!Array.isArray(parts)) return '';

  return parts
    .map((part) =>
      typeof part === 'object' &&
      part !== null &&
      typeof (part as Record<string, unknown>).text === 'string'
        ? ((part as Record<string, unknown>).text as string)
        : '',
    )
    .join('\n')
    .trim();
}

export interface RunGasForecastCollectionOptions {
  db?: AppDb;
  apiKey?: string;
  model?: string;
  todayDate?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Gemini API（Google 検索グラウンディング有効）を用いて最新のガソリン価格と来週予測を収集し、
 * SQLite（gas_market_forecasts / gas_station_prices）に保存する。
 * GEMINI_API_KEY が未設定の場合は例外を投げず安全にスキップ結果を返す。
 */
export async function runGasForecastCollection(
  options?: RunGasForecastCollectionOptions,
): Promise<GasCollectionResult> {
  const db = options?.db ?? getDb();
  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();

  if (apiKey.length === 0) {
    return {
      ok: false,
      skippedReason: 'missing_api_key',
      message:
        'GEMINI_API_KEY が未設定のため取得をスキップしました。.env.local に Google AI Studio の無料枠 API キーを設定してください。',
    };
  }

  const model = (options?.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const todayDate = options?.todayDate ?? getTodayJstDateString();
  const fetchFn = options?.fetchImpl ?? fetch;

  const stations = listGasFavoriteStations(db).slice(0, 5);
  const prompt = buildGeminiPrompt(todayDate, stations);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.2,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return {
        ok: false,
        message: `Gemini API 呼び出しに失敗しました（HTTP ${response.status}）${errorText ? `: ${errorText.slice(0, 160)}` : ''}`,
      };
    }

    const body: unknown = await response.json();
    const rawText = extractCandidateText(body);
    if (rawText.length === 0) {
      return {
        ok: false,
        message: 'Gemini API から有効な応答テキストを取得できませんでした。',
      };
    }

    const groundingSources = extractGroundingSources(body);
    const parsed = parseGeminiGasForecastPayload(rawText, stations, groundingSources);

    upsertGasMarketForecast(
      {
        forecastDate: todayDate,
        trend: parsed.trend,
        actionLabel: parsed.actionLabel,
        expectedDeltaYen: parsed.expectedDeltaYen,
        summary: parsed.summary,
        nationalRegularAvg: parsed.nationalRegularAvg,
        sources: parsed.sources,
      },
      db,
    );

    for (const sp of parsed.stationPrices) {
      upsertGasStationPrice(
        {
          stationId: sp.stationId,
          fetchedDate: todayDate,
          regularPrice: sp.regularPrice,
          highOctanePrice: sp.highOctanePrice,
          dieselPrice: sp.dieselPrice,
          regularDiff: sp.regularDiff,
          highOctaneDiff: sp.highOctaneDiff,
          dieselDiff: sp.dieselDiff,
          sourceNote: sp.sourceNote,
        },
        db,
      );
    }

    return {
      ok: true,
      message: `${todayDate} のガソリン価格・予測を更新しました（${parsed.stationPrices.length} 店舗）。`,
      forecastDate: todayDate,
      updatedStationsCount: parsed.stationPrices.length,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '不明なエラー';
    return {
      ok: false,
      message: `最新情報の取得中にエラーが発生しました: ${detail}`,
    };
  }
}
