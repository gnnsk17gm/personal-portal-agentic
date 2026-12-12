'use client';

import { useState, useTransition } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { refreshGasForecastAction } from '@/app/gas-forecast/actions';
import StationSettingsModal from '@/components/gas/StationSettingsModal';
import type { GasFavoriteStationRecord } from '@/lib/gasForecastTypes';

interface GasHeaderActionsProps {
  stations: GasFavoriteStationRecord[];
}

export default function GasHeaderActions({ stations }: GasHeaderActionsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  const showToast = (message: string, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 5000);
  };

  const handleRefresh = () => {
    startRefreshTransition(async () => {
      const result = await refreshGasForecastAction();
      showToast(result.message, !result.ok);
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
        >
          <Star size={14} className="text-amber-500" aria-hidden="true" />
          お気に入り店舗・油種設定
        </button>

        <button
          type="button"
          disabled={isRefreshing}
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw
            size={14}
            className={isRefreshing ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          {isRefreshing ? '最新情報を取得中...' : '最新情報に更新'}
        </button>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.isError
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {toast.message}
        </div>
      ) : null}

      <StationSettingsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        stations={stations}
        onNotify={showToast}
      />
    </>
  );
}
