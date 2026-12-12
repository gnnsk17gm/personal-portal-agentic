'use server';

import { revalidatePath } from 'next/cache';
import {
  createGasFavoriteStation,
  deleteGasFavoriteStation,
  runGasForecastCollection,
  setPrimaryGasStation,
  updateGasFavoriteStation,
  type CreateGasStationInput,
  type UpdateGasStationInput,
} from '@/lib/gasForecast';
import { isValidGasFuelType, type GasCollectionResult } from '@/lib/gasForecastTypes';

export interface GasStationActionResult {
  ok: boolean;
  message: string;
}

function revalidateGasViews(): void {
  revalidatePath('/');
  revalidatePath('/gas-forecast');
}

export async function createGasStationAction(
  input: CreateGasStationInput,
): Promise<GasStationActionResult> {
  try {
    if (!input.brand || input.brand.trim().length === 0) {
      return { ok: false, message: '給油サービス（ブランド）を入力してください。' };
    }
    if (input.primaryFuel !== undefined && !isValidGasFuelType(input.primaryFuel)) {
      return { ok: false, message: '油種の指定が不正です。' };
    }

    const created = createGasFavoriteStation(input);
    revalidateGasViews();
    return { ok: true, message: `「${created.stationName}」を登録しました。` };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '登録に失敗しました。';
    return { ok: false, message: detail };
  }
}

export async function updateGasStationAction(
  id: number,
  input: UpdateGasStationInput,
): Promise<GasStationActionResult> {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, message: '店舗IDが不正です。' };
    }
    if (input.primaryFuel !== undefined && !isValidGasFuelType(input.primaryFuel)) {
      return { ok: false, message: '油種の指定が不正です。' };
    }

    const updated = updateGasFavoriteStation(id, input);
    revalidateGasViews();
    return { ok: true, message: `「${updated.stationName}」を更新しました。` };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '更新に失敗しました。';
    return { ok: false, message: detail };
  }
}

export async function setPrimaryGasStationAction(
  id: number,
): Promise<GasStationActionResult> {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, message: '店舗IDが不正です。' };
    }
    const updated = setPrimaryGasStation(id);
    revalidateGasViews();
    return { ok: true, message: `「${updated.stationName}」をメイン店舗に設定しました。` };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'メイン店舗の切替に失敗しました。';
    return { ok: false, message: detail };
  }
}

export async function deleteGasStationAction(
  id: number,
): Promise<GasStationActionResult> {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, message: '店舗IDが不正です。' };
    }
    deleteGasFavoriteStation(id);
    revalidateGasViews();
    return { ok: true, message: 'お気に入り店舗を削除しました。' };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '削除に失敗しました。';
    return { ok: false, message: detail };
  }
}

export async function refreshGasForecastAction(): Promise<GasCollectionResult> {
  const result = await runGasForecastCollection();
  if (result.ok) {
    revalidateGasViews();
  }
  return result;
}
