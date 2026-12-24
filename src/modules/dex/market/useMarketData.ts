import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ASSETS, TIMEFRAMES, type Candle, type MarketAsset, type Ticker, type Timeframe } from './assets'
import { fetchBinanceCandles, fetchBinanceTickers, openBinanceStream } from './binance'
import { fetchCoinMarkets } from './coingecko'
import { fetchKrakenCandles } from './kraken'

export type FeedMode = 'connecting' | 'live' | 'reconnecting' | 'polling' | 'down'

export interface FeedStatus {
  provider: string
  mode: FeedMode
  /** When data last arrived from the provider, in milliseconds. */
  lastUpdate?: number
  error?: string
}

const BINANCE = 'Binance spot (USDT)'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** A clock that ticks every second, for "updated 3s ago" labels. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/**
 * Live 24h tickers from Binance: a WebSocket stream, with the REST endpoint as the official fallback
 * while the socket is reconnecting. Updates are batched once per second.
 */
export function useLiveTickers(symbols: string[]) {
  const key = symbols.join(',')
  const [state, setState] = useState<{ tickers: Record<string, Ticker>; status: FeedStatus }>({ tickers: {}, status: { provider: BINANCE, mode: 'connecting' } })

  useEffect(() => {
    const list = key.split(',')
    const ctl = { alive: true, open: false, dirty: false }
    const buf: Record<string, Ticker> = {}

    const ingest = (rows: Ticker[]) => {
      rows.forEach((t) => {
        buf[t.symbol] = t
      })
      ctl.dirty = true
    }
    const poll = () =>
      fetchBinanceTickers(list)
        .then((rows) => ctl.alive && ingest(rows))
        .catch((e) => ctl.alive && setState((s) => (Object.keys(s.tickers).length === 0 ? { ...s, status: { provider: BINANCE, mode: 'down', error: errMsg(e) } } : s)))

    const flush = setInterval(() => {
      if (!ctl.alive || !ctl.dirty) return
      ctl.dirty = false
      setState(() => ({ tickers: { ...buf }, status: { provider: BINANCE, mode: ctl.open ? 'live' : 'polling', lastUpdate: Date.now(), error: undefined } }))
    }, 1000)
    const repoll = setInterval(() => {
      if (!ctl.open) void poll()
    }, 10_000)

    void poll()
    const stop = openBinanceStream(
      list.map((s) => `${s.toLowerCase()}@miniTicker`),
      (d) => {
        if (d.e !== '24hrMiniTicker') return
        const symbol = String(d.s)
        ingest([
          {
            symbol,
            price: Number(d.c),
            open24h: Number(d.o),
            high24h: Number(d.h),
            low24h: Number(d.l),
            quoteVolume24h: Number(d.q),
            updatedAt: Number(d.E) || Date.now(),
          },
        ])
      },
      (st) => {
        ctl.open = st === 'open'
        if (ctl.alive && st === 'reconnecting') setState((s) => ({ ...s, status: { ...s.status, mode: 'reconnecting' } }))
      },
    )
    return () => {
      ctl.alive = false
      clearInterval(flush)
      clearInterval(repoll)
      stop()
    }
  }, [key])

  return state
}

/** Rank, market cap and global volume from CoinGecko, refreshed every 90 seconds. Keeps the last good data if a refresh fails. */
export function useCoinMarkets() {
  return useQuery({
    queryKey: ['dex-coingecko'],
    queryFn: () => fetchCoinMarkets(ASSETS.map((a) => a.coingeckoId)),
    staleTime: 60_000,
    refetchInterval: 90_000,
    retry: 1,
  })
}

interface Feed {
  key: string
  candles: Candle[]
  status: FeedStatus
}

/**
 * Candles for one instrument and timeframe. Binance history plus its live kline stream; if Binance cannot be
 * reached, Kraken candles polled every 10 seconds (where Kraken lists the asset). Otherwise reports the outage.
 */
export function useCandleFeed(asset: MarketAsset, tf: Timeframe) {
  const key = `${asset.symbol}-${tf}`
  const [feed, setFeed] = useState<Feed | null>(null)

  useEffect(() => {
    const life: { alive: boolean; stop?: () => void; timer?: ReturnType<typeof setInterval> } = { alive: true }
    const interval = TIMEFRAMES.find((t) => t.id === tf)?.binance ?? '1h'
    const set = (candles: Candle[], status: FeedStatus) => life.alive && setFeed({ key, candles, status })

    const run = async () => {
      try {
        const candles = await fetchBinanceCandles(asset.binance, tf)
        set(candles, { provider: BINANCE, mode: 'connecting', lastUpdate: Date.now() })
        life.stop = openBinanceStream(
          [`${asset.binance.toLowerCase()}@kline_${interval}`],
          (d) => {
            if (d.e !== 'kline') return
            const k = d.k as Record<string, string | number>
            const c: Candle = { t: Number(k.t), o: Number(k.o), h: Number(k.h), l: Number(k.l), c: Number(k.c), v: Number(k.v) }
            if (!life.alive) return
            setFeed((prev) => {
              if (!prev || prev.key !== key) return prev
              const last = prev.candles[prev.candles.length - 1]
              const next = last && last.t === c.t ? [...prev.candles.slice(0, -1), c] : [...prev.candles.slice(-499), c]
              return { ...prev, candles: next, status: { provider: BINANCE, mode: 'live', lastUpdate: Date.now() } }
            })
          },
          (st) => {
            if (life.alive && st !== 'open') setFeed((prev) => (prev && prev.key === key ? { ...prev, status: { ...prev.status, mode: st === 'reconnecting' ? 'reconnecting' : 'connecting' } } : prev))
          },
        )
      } catch (binanceError) {
        if (!asset.kraken) {
          set([], { provider: BINANCE, mode: 'down', error: errMsg(binanceError) })
          return
        }
        const pair = asset.kraken
        const load = async () => {
          try {
            set(await fetchKrakenCandles(pair, tf), { provider: 'Kraken spot (fallback)', mode: 'polling', lastUpdate: Date.now() })
          } catch (krakenError) {
            setFeed((prev) => (prev && prev.key === key ? { ...prev, status: { ...prev.status, mode: 'down', error: errMsg(krakenError) } } : life.alive ? { key, candles: [], status: { provider: 'Kraken spot (fallback)', mode: 'down', error: errMsg(krakenError) } } : prev))
          }
        }
        await load()
        life.timer = setInterval(() => void load(), 10_000)
      }
    }
    void run()

    return () => {
      life.alive = false
      life.stop?.()
      if (life.timer) clearInterval(life.timer)
    }
  }, [asset, tf, key])

  const current = feed && feed.key === key ? feed : null
  return { candles: current?.candles ?? [], status: current?.status ?? ({ provider: BINANCE, mode: 'connecting' }), loading: current === null }
}
