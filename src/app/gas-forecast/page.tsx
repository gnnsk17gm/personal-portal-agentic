import Link from 'next/link';
import { ArrowLeft, Fuel } from 'lucide-react';
import ForecastSummaryCard from '@/components/gas/ForecastSummaryCard';
import FuelPriceCards from '@/components/gas/FuelPriceCards';
import GasHeaderActions from '@/components/gas/GasHeaderActions';
import PriceTrendChart from '@/components/gas/PriceTrendChart';
import StationComparisonTable from '@/components/gas/StationComparisonTable';
import { getGasDetailViewData } from '@/lib/gasForecast';

export const dynamic = 'force-dynamic';

export default function GasForecastPage() {
  const data = getGasDetailViewData();

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* 上部ナビゲーション＆アクション */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            ホームへ戻る
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Fuel size={20} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                ガソリン料金・給油タイミング予報
              </h1>
              <p className="text-xs text-slate-500">
                お気に入り店舗の3油種目安価格と来週の昇降予測を確認できます
              </p>
            </div>
          </div>
        </div>

        <GasHeaderActions stations={data.stations.map((s) => s.station)} />
      </div>

      {/* セクション 1: お気に入り店舗の「今日の料金」＆ 3油種カード */}
      <FuelPriceCards
        primaryStation={data.primaryStation}
        latestPrice={data.primaryLatestPrice}
        fuels={data.fuels}
        trend={data.latestForecast?.trend ?? null}
      />

      {/* セクション 2: 来週の価格昇降予測・給油アドバイス ＆ 直近推移グラフ */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ForecastSummaryCard
          forecast={data.latestForecast}
          hasGeminiApiKey={data.hasGeminiApiKey}
        />
        <PriceTrendChart
          history={data.primaryPriceHistory}
          initialFuel={data.primaryStation.primaryFuel}
          expectedDeltaYen={data.latestForecast?.expectedDeltaYen ?? null}
        />
      </div>

      {/* セクション 3: 登録済みお気に入り店舗・給油サービス別 本日の価格比較テーブル */}
      <StationComparisonTable
        stations={data.stations}
        nationalRegularAvg={data.latestForecast?.nationalRegularAvg ?? null}
        forecastDate={data.latestForecast?.forecastDate ?? null}
      />
    </div>
  );
}
