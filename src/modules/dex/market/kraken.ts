import type { Candle, Timeframe } from './assets'
import { TIMEFRAMES } from './assets'

/** Fallback candle source when Binance cannot be reached. REST only, so it is polled. */
export async function fetchKrakenCandles(pair: string, tf: Timeframe): Promise<Candle[]> {
  const interval = TIMEFRAMES.find((t) => t.id === tf)?.kraken ?? 60
  const res = await fetch(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`)
  if (!res.ok) throw new Error(`Kraken responded with ${res.status}`)
  const json = (await res.json()) as { error?: string[]; result?: Record<string, unknown> }
  if (json.error?.length) throw new Error(`Kraken: ${json.error[0]}`)
  const key = Object.keys(json.result ?? {}).find((k) => k !== 'last')
  const rows = (key ? json.result?.[key] : undefined) as (string | number)[][] | undefined
  if (!rows) throw new Error('Kraken returned no candles')
  return rows.slice(-300).map((k) => ({ t: Number(k[0]) * 1000, o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]), v: Number(k[6]) }))
}
