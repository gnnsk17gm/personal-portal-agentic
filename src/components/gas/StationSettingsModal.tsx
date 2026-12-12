'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import {
  createGasStationAction,
  deleteGasStationAction,
  setPrimaryGasStationAction,
  updateGasStationAction,
} from '@/app/gas-forecast/actions';
import {
  GAS_BRAND_PRESETS,
  GAS_FUEL_LABELS,
  GAS_FUEL_TYPES,
  type GasFavoriteStationRecord,
  type GasFuelType,
} from '@/lib/gasForecastTypes';

interface StationSettingsModalProps {
  open: boolean;
  onClose: () => void;
  stations: GasFavoriteStationRecord[];
  onNotify: (message: string, isError?: boolean) => void;
}

const PRESET_BRAND_LIST = GAS_BRAND_PRESETS.filter((b) => b !== 'その他');

export default function StationSettingsModal({
  open,
  onClose,
  stations,
  onNotify,
}: StationSettingsModalProps) {
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [brandChoice, setBrandChoice] = useState<string>('コスモ石油');
  const [customBrand, setCustomBrand] = useState<string>('');
  const [stationName, setStationName] = useState<string>('');
  const [area, setArea] = useState<string>('');
  const [primaryFuel, setPrimaryFuel] = useState<GasFuelType>('regular');
  const [isPrimary, setIsPrimary] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setBrandChoice('コスモ石油');
    setCustomBrand('');
    setStationName('');
    setArea('');
    setPrimaryFuel('regular');
    setIsPrimary(true);
    setFormError(null);
  };

  const startEdit = (station: GasFavoriteStationRecord) => {
    setEditingId(station.id);
    if ((PRESET_BRAND_LIST as readonly string[]).includes(station.brand)) {
      setBrandChoice(station.brand);
      setCustomBrand('');
    } else {
      setBrandChoice('その他');
      setCustomBrand(station.brand);
    }
    setStationName(station.stationName);
    setArea(station.area);
    setPrimaryFuel(station.primaryFuel);
    setIsPrimary(station.isPrimary);
    setFormError(null);
  };

  const resolvedBrand = brandChoice === 'その他' ? customBrand.trim() : brandChoice;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!resolvedBrand) {
      setFormError('給油サービス（ブランド名）を入力してください。');
      return;
    }
    setFormError(null);

    startTransition(async () => {
      const payload = {
        brand: resolvedBrand,
        stationName: stationName.trim(),
        area: area.trim(),
        primaryFuel,
        isPrimary,
      };
      const result =
        editingId !== null
          ? await updateGasStationAction(editingId, payload)
          : await createGasStationAction(payload);

      if (result.ok) {
        onNotify(result.message, false);
        resetForm();
      } else {
        setFormError(result.message);
      }
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      const result = await deleteGasStationAction(id);
      if (result.ok) {
        if (editingId === id) resetForm();
        onNotify(result.message, false);
      } else {
        onNotify(result.message, true);
      }
    });
  };

  const handleSetPrimary = (id: number) => {
    startTransition(async () => {
      const result = await setPrimaryGasStationAction(id);
      onNotify(result.message, !result.ok);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="お気に入り店舗・油種設定"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">お気に入り店舗・油種設定</h2>
            <p className="text-xs text-slate-500">
              よく利用する給油サービス・店舗とメイン油種を管理します
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        {/* 登録済み一覧 */}
        <div className="mb-6">
          <p className="mb-2 text-xs font-semibold text-slate-600">
            登録済みのお気に入り店舗（{stations.length}件）
          </p>
          <ul className="space-y-2">
            {stations.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {s.stationName}
                    </span>
                    {s.isPrimary ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <Star size={10} className="fill-indigo-600" />
                        メイン
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">
                    {s.brand}
                    {s.area ? ` / ${s.area}` : ''} / 優先油種: {GAS_FUEL_LABELS[s.primaryFuel]}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!s.isPrimary ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSetPrimary(s.id)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
                    >
                      メインにする
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => startEdit(s)}
                    aria-label={`${s.stationName} を編集`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDelete(s.id)}
                    aria-label={`${s.stationName} を削除`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* 新規追加 / 編集フォーム */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {editingId !== null ? '店舗設定を編集' : '新しいお気に入り店舗を追加'}
            </h3>
            {editingId !== null ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                新規追加へ戻す
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                給油サービス（ブランド）
              </label>
              <select
                value={brandChoice}
                onChange={(e) => setBrandChoice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                {GAS_BRAND_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>

            {brandChoice === 'その他' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  ブランド名（自由入力）
                </label>
                <input
                  type="text"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="例: キグナス石油"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  メイン油種
                </label>
                <select
                  value={primaryFuel}
                  onChange={(e) => setPrimaryFuel(e.target.value as GasFuelType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  {GAS_FUEL_TYPES.map((fuel) => (
                    <option key={fuel} value={fuel}>
                      {GAS_FUEL_LABELS[fuel]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {brandChoice === 'その他' ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">メイン油種</label>
              <select
                value={primaryFuel}
                onChange={(e) => setPrimaryFuel(e.target.value as GasFuelType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                {GAS_FUEL_TYPES.map((fuel) => (
                  <option key={fuel} value={fuel}>
                    {GAS_FUEL_LABELS[fuel]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                店舗名（任意）
              </label>
              <input
                type="text"
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="例: コスモ石油 セルフ練馬SS"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                空欄の場合は「{resolvedBrand || 'ブランド'} エリア目安」になります
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                エリア（任意）
              </label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="例: 東京都練馬区"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            ダッシュボードに優先表示する（メイン店舗）
          </label>

          {formError ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              閉じる
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus size={14} />
              {editingId !== null ? '変更を保存' : '店舗を追加'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
