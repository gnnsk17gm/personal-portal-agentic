import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Info,
} from 'lucide-react';
import {
  formatGasPriceYen,
  type GasForecastTrend,
  type GasMarketForecastView,
} from '@/lib/gasForecastTypes';

interface ForecastSummaryCardProps {
  forecast: GasMarketForecastView | null;
  hasGeminiApiKey: boolean;
}

function getTrendBadgeStyle(trend: GasForecastTrend): {
  wrapper: string;
  symbol: string;
} {
  switch (trend) {
    case 'up':
      return {
        wrapper: 'border-rose-200 bg-rose-50 text-rose-800',
        symbol: '↗',
      };
    case 'down':
      return {
        wrapper: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        symbol: '↘',
      };
    case 'flat':
    default:
      return {
        wrapper: 'border-slate-200 bg-slate-100 text-slate-700',
        symbol: '→',
      };
  }
}

export default function ForecastSummaryCard({
  forecast,
  hasGeminiApiKey,
}: ForecastSummaryCardProps) {
  if (!forecast) {
    return (
      <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            来週の価格昇降予測・給油アドバイス
          </h2>
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <div className="flex items-start gap-2.5">
              <Info size={18} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
              <div className="space-y-1.5">
                <p className="font-medium text-slate-800">予測データはまだ取得されていません</p>
                <p className="text-xs leading-relaxed text-slate-600">
                  右上の「最新情報に更新」ボタン、または日次バッチ（
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">
                    npm run batch:gas-forecast
                  </code>
                  ）を実行すると、最新の市況と来週の昇降予測が表示されます。
                </p>
              </div>
            </div>
          </div>

          {!hasGeminiApiKey ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertCircle
                  size={16}
                  className="mt-0.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <span className="font-semibold">GEMINI_API_KEY が未設定です。</span>
                  Google AI Studio の無料枠 API キーを{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">.env.local</code>{' '}
                  に設定すると自動収集・手動更新が利用できます（完全無課金 ¥0）。
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  const badge = getTrendBadgeStyle(forecast.trend);
  const deltaText =
    forecast.expectedDeltaYen > 0
      ? `+${forecast.expectedDeltaYen}円/L`
      : forecast.expectedDeltaYen < 0
        ? `${forecast.expectedDeltaYen}円/L`
        : '±0円/L';

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            来週の価格昇降予測・給油アドバイス
          </h2>
          <span className="text-xs text-slate-400 tabular-nums">
            予測基準日: {forecast.forecastDate}
          </span>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${badge.wrapper}`}
        >
          <div className="flex items-center gap-2 text-base font-bold">
            {forecast.trend === 'up' ? (
              <ArrowUpRight size={20} aria-hidden="true" />
            ) : forecast.trend === 'down' ? (
              <ArrowDownRight size={20} aria-hidden="true" />
            ) : (
              <ArrowRight size={20} aria-hidden="true" />
            )}
            <span>
              {badge.symbol} {forecast.actionLabel}
            </span>
          </div>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
            来週予想変動 {deltaText}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-slate-700">{forecast.summary}</p>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
          <div>
            <p className="text-slate-400">全国レギュラー平均目安</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
              {forecast.nationalRegularAvg !== null
                ? `${formatGasPriceYen(forecast.nationalRegularAvg)} / L`
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">予測トレンド</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {forecast.trend === 'up'
                ? '値上がり傾向'
                : forecast.trend === 'down'
                  ? '値下がり傾向'
                  : '横ばい傾向'}
            </p>
          </div>
        </div>

        {!hasGeminiApiKey ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            GEMINI_API_KEY が未設定のため、手動更新には .env.local への無料枠キー設定が必要です。
          </div>
        ) : null}
      </div>

      {forecast.sources.length > 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <p className="mb-1.5 text-[11px] font-medium text-slate-400">参照元ソース</p>
          <ul className="space-y-1">
            {forecast.sources.map((src) => (
              <li key={src.url} className="truncate text-xs">
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 text-indigo-600 hover:underline"
                >
                  <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{src.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
