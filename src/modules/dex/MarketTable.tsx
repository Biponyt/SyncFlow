import { useMemo } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { fmtCompact, fmtPrice } from './CandleChart'
import { DataStatus } from './DataStatus'
import { ASSETS, type Ticker } from './market/assets'
import type { CoinMarket } from './market/coingecko'
import type { FeedStatus } from './market/useMarketData'

interface MarketTableProps {
  tickers: Record<string, Ticker>
  tickerStatus: FeedStatus
  coins: UseQueryResult<Record<string, CoinMarket>>
  selected: string
  onSelect: (symbol: string) => void
}

interface Row {
  symbol: string
  name: string
  rank: number | null
  price?: number
  change?: number | null
  volume?: number | null
  marketCap?: number | null
  high?: number | null
  low?: number | null
}

const usd = (n: number | null | undefined) => (n === null || n === undefined ? '-' : `$${fmtCompact(n)}`)

/** Global spot markets. Mainnet reference data only: nothing here can be traded on Arc Testnet. */
export function MarketTable({ tickers, tickerStatus, coins, selected, onSelect }: MarketTableProps) {
  const rows = useMemo<Row[]>(() => {
    const list = ASSETS.map((a): Row => {
      const t = tickers[a.binance]
      const m = coins.data?.[a.coingeckoId]
      return {
        symbol: a.symbol,
        name: a.name,
        rank: m?.rank ?? null,
        price: t?.price ?? m?.price,
        change: t && t.open24h ? (t.price / t.open24h - 1) * 100 : m?.change24hPct,
        volume: m?.volume24h ?? t?.quoteVolume24h,
        marketCap: m?.marketCap,
        high: t?.high24h ?? m?.high24h,
        low: t?.low24h ?? m?.low24h,
      }
    })
    return list.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
  }, [tickers, coins.data])

  const cgUpdated = coins.dataUpdatedAt ? new Date(coins.dataUpdatedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : undefined
  const noLive = tickerStatus.mode === 'down'

  return (
    <section className="card p-5 sm:p-6" aria-label="Global markets">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="display text-xl font-semibold">Global markets</h2>
          <p className="text-sm text-[var(--muted)]">Real Mainnet prices. Reference data only, not tradable here.</p>
        </div>
        <span className="chip !text-[10px]">Reference only</span>
      </div>
      <div className="mt-3 space-y-1">
        <DataStatus status={tickerStatus} label="Price, 24h change, high and low" />
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--muted)]" role="status">
          <span className={`chip ${coins.isError ? (coins.data ? 'chip-warn' : 'chip-danger') : 'chip-success'} !px-2 !py-0.5 !text-[10px]`}>{coins.isError ? (coins.data ? 'Stale' : 'Unavailable') : coins.isLoading ? 'Loading' : 'Updated'}</span>
          <span>
            Rank, market cap and volume: CoinGecko{cgUpdated ? ` · updated ${cgUpdated}` : ''}
            {coins.isError ? ` · ${coins.error.message}${coins.data ? '; showing the last data received' : ''}` : ' · refreshes every 90s'}
          </span>
        </p>
        {noLive && coins.data && <p className="text-xs text-[var(--warn)]">Live Binance prices are unavailable, so prices below come from CoinGecko and update about once a minute.</p>}
      </div>

      <div className="mt-4 hidden grid-cols-[2rem_minmax(0,1.4fr)_1fr_5.5rem_1fr_1fr_1.2fr] gap-3 border-b border-[var(--border)] px-2 pb-2 md:grid" aria-hidden="true">
        {['#', 'Asset', 'Price', '24h', '24h volume', 'Market cap', '24h high / low'].map((h, i) => (
          <span key={h} className={`label ${i >= 2 ? 'text-right' : ''}`}>
            {h}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {rows.map((r) => {
          const up = (r.change ?? 0) >= 0
          const active = r.symbol === selected
          return (
            <li key={r.symbol}>
              <button
                type="button"
                onClick={() => onSelect(r.symbol)}
                aria-pressed={active}
                className={`grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto_4.5rem] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-3 text-left transition hover:bg-[var(--hover)] md:grid-cols-[2rem_minmax(0,1.4fr)_1fr_5.5rem_1fr_1fr_1.2fr] ${active ? 'bg-[var(--hover)]' : ''}`}
              >
                <span className="text-xs text-[var(--subtle)] tabular-nums">{r.rank ?? '-'}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{r.symbol}</span>
                  <span className="block truncate text-xs text-[var(--subtle)]">{r.name}</span>
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">{r.price !== undefined ? `$${fmtPrice(r.price)}` : '-'}</span>
                <span className={`text-right text-sm font-semibold tabular-nums ${r.change === undefined || r.change === null ? 'text-[var(--subtle)]' : up ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                  {r.change === undefined || r.change === null ? '-' : `${up ? '+' : ''}${r.change.toFixed(2)}%`}
                </span>
                <span className="hidden text-right text-sm tabular-nums md:block">{usd(r.volume)}</span>
                <span className="hidden text-right text-sm tabular-nums md:block">{usd(r.marketCap)}</span>
                <span className="hidden text-right text-xs tabular-nums text-[var(--muted)] md:block">
                  {r.high ? fmtPrice(r.high) : '-'} / {r.low ? fmtPrice(r.low) : '-'}
                </span>
                <span className="col-span-4 text-[11px] text-[var(--subtle)] md:hidden">
                  Vol {usd(r.volume)} · MCap {usd(r.marketCap)} · H {r.high ? fmtPrice(r.high) : '-'} · L {r.low ? fmtPrice(r.low) : '-'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
