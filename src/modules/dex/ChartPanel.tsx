import { ChevronDown } from 'lucide-react'
import { CandleChart, fmtPrice } from './CandleChart'
import { DataStatus } from './DataStatus'
import { ASSETS, EUR_REFERENCE, TIMEFRAMES, assetBySymbol, type Ticker, type Timeframe } from './market/assets'
import { useCandleFeed } from './market/useMarketData'

interface ChartPanelProps {
  symbol: string
  onSymbol: (symbol: string) => void
  tf: Timeframe
  onTf: (tf: Timeframe) => void
  ticker?: Ticker
}

/** A global-market candlestick chart. Mainnet reference data, never an Arc Testnet price. */
export function ChartPanel({ symbol, onSymbol, tf, onTf, ticker }: ChartPanelProps) {
  const asset = assetBySymbol(symbol)
  const feed = useCandleFeed(asset, tf)
  const change = ticker && ticker.open24h ? (ticker.price / ticker.open24h - 1) * 100 : null
  const price = ticker?.price ?? feed.candles[feed.candles.length - 1]?.c
  const up = (change ?? 0) >= 0

  return (
    <section className="card min-w-0 p-5 sm:p-6" aria-label="Global market chart">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inner relative">
              <label htmlFor="dex-instrument" className="sr-only">
                Instrument
              </label>
              <select
                id="dex-instrument"
                value={symbol}
                onChange={(e) => onSymbol(e.target.value)}
                className="min-h-[40px] cursor-pointer appearance-none bg-transparent pl-3 pr-8 text-sm font-semibold outline-none"
              >
                {ASSETS.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol}/USDT
                  </option>
                ))}
                <option value={EUR_REFERENCE.symbol}>EUR/USD</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            </div>
            <span className="chip !text-[10px]">Global market (Mainnet reference)</span>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="display text-3xl font-bold tabular-nums" data-testid="dex-chart-price">
              {price !== undefined ? `$${fmtPrice(price)}` : '-'}
            </span>
            {change !== null && (
              <span className={`text-sm font-semibold tabular-nums ${up ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                {up ? '+' : ''}
                {change.toFixed(2)}% (24h)
              </span>
            )}
          </div>
        </div>
        <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Timeframe">
          {TIMEFRAMES.map((t) => (
            <button key={t.id} type="button" className="seg-btn !px-3" aria-pressed={tf === t.id} onClick={() => onTf(t.id)}>
              {t.id}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <DataStatus status={feed.status} label="Candles" />
      </div>

      <div className="mt-2">
        {feed.loading ? (
          <div className="skeleton h-[374px] w-full" aria-label="Loading chart" />
        ) : feed.candles.length === 0 ? (
          <div className="flex h-[374px] flex-col items-center justify-center gap-1 rounded-2xl bg-[var(--surface-muted)] px-4 text-center">
            <p className="display text-lg font-semibold">Live chart data is unavailable</p>
            <p className="max-w-[40ch] text-sm text-[var(--muted)]">{feed.status.error ?? 'The market data provider did not respond.'} It will retry automatically when you pick another timeframe.</p>
          </div>
        ) : (
          <CandleChart candles={feed.candles} tf={tf} ariaLabel={`${asset.symbol} candlestick chart, ${tf} candles, global market reference data`} />
        )}
      </div>
      <p className="mt-2 text-xs text-[var(--subtle)]">
        Real global spot data from {feed.status.provider}. Candles are not Arc Testnet prices: Arc Testnet has no public candle data, and its test tokens trade at their own thin-liquidity prices.
      </p>
    </section>
  )
}
