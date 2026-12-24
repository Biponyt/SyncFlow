import type { Candle, Ticker, Timeframe } from './assets'
import { TIMEFRAMES } from './assets'

/** Binance's market-data-only hosts: public, keyless, and open to browsers. */
const REST = 'https://data-api.binance.vision'
const WS = 'wss://data-stream.binance.vision'

const num = (v: unknown) => Number(v)

export async function fetchBinanceTickers(symbols: string[]): Promise<Ticker[]> {
  const res = await fetch(`${REST}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(symbols))}`)
  if (!res.ok) throw new Error(`Binance responded with ${res.status}`)
  const rows = (await res.json()) as Record<string, string | number>[]
  return rows.map((r) => ({
    symbol: String(r.symbol),
    price: num(r.lastPrice),
    open24h: num(r.openPrice),
    high24h: num(r.highPrice),
    low24h: num(r.lowPrice),
    quoteVolume24h: num(r.quoteVolume),
    updatedAt: Number(r.closeTime) || Date.now(),
  }))
}

export async function fetchBinanceCandles(symbol: string, tf: Timeframe, limit = 300): Promise<Candle[]> {
  const interval = TIMEFRAMES.find((t) => t.id === tf)?.binance ?? '1h'
  const res = await fetch(`${REST}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`)
  if (!res.ok) throw new Error(`Binance responded with ${res.status}`)
  const rows = (await res.json()) as (string | number)[][]
  return rows.map((k) => ({ t: Number(k[0]), o: num(k[1]), h: num(k[2]), l: num(k[3]), c: num(k[4]), v: num(k[5]) }))
}

export type StreamState = 'connecting' | 'open' | 'reconnecting'

/** A combined Binance stream with automatic reconnects. Returns a function that closes it. */
export function openBinanceStream(streams: string[], onData: (data: Record<string, unknown>) => void, onState: (state: StreamState) => void): () => void {
  let ws: WebSocket | undefined
  let closed = false
  let attempt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const connect = () => {
    onState(attempt === 0 ? 'connecting' : 'reconnecting')
    ws = new WebSocket(`${WS}/stream?streams=${streams.join('/')}`)
    ws.onopen = () => {
      attempt = 0
      onState('open')
    }
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data)) as { data?: Record<string, unknown> }
        if (msg.data) onData(msg.data)
      } catch {
        // Ignore malformed frames.
      }
    }
    ws.onclose = () => {
      if (closed) return
      attempt += 1
      onState('reconnecting')
      timer = setTimeout(connect, Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4)))
    }
    ws.onerror = () => ws?.close()
  }
  connect()

  return () => {
    closed = true
    if (timer) clearTimeout(timer)
    const socket = ws
    if (!socket) return
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
    // Closing a socket that is still connecting logs a browser error, so let it open first.
    if (socket.readyState === WebSocket.CONNECTING) socket.onopen = () => socket.close()
    else socket.close()
  }
}
