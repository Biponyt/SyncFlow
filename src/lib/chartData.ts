import type { HistoryItem } from '@/hooks/useHistory'

/** Chart ranges the loaded transfer feed can honestly support. */
export type ChartRange = '1D' | '1W' | '1M' | 'ALL'

export const RANGE_MS: Record<Exclude<ChartRange, 'ALL'>, number> = {
  '1D': 24 * 3600_000,
  '1W': 7 * 24 * 3600_000,
  '1M': 30 * 24 * 3600_000,
}

export interface SeriesPoint {
  t: number
  v: number
}

export interface VolumeBar {
  t0: number
  t1: number
  v: number
}

export interface ChartData {
  start: number
  end: number
  points: SeriesPoint[]
  bars: VolumeBar[]
  totalVolume: number
  txCount: number
  /** True when the range reaches back further than the loaded transfers. */
  partial: boolean
}

const toUsdc = (raw: bigint) => Number(raw) / 1e6
const time = (i: HistoryItem) => new Date(i.timestamp).getTime()
const isSelf = (i: HistoryItem) => i.from.toLowerCase() === i.to.toLowerCase()
const net = (i: HistoryItem) => (isSelf(i) ? 0 : i.direction === 'in' ? toUsdc(i.amountRaw) : -toUsdc(i.amountRaw))

/**
 * Rebuilds the wallet's USDC balance over time from today's real balance and the transfers
 * the explorer returned, walking backwards. Network fees are not transfers, so the line can
 * drift slightly from the true balance; it is clamped at zero.
 */
export function buildChart(items: HistoryItem[], balanceRaw: bigint, range: ChartRange, truncated: boolean, now = Date.now()): ChartData {
  const sorted = [...items].sort((a, b) => time(b) - time(a)) // newest first
  const earliest = sorted.length ? time(sorted[sorted.length - 1]) : now
  const wanted = range === 'ALL' ? earliest : now - RANGE_MS[range]
  // With a truncated feed the balance before the oldest loaded transfer is unknown.
  const partial = truncated && wanted < earliest
  const start = range === 'ALL' ? Math.min(earliest, now - 3600_000) : partial ? earliest : wanted

  // Balance after each transfer, newest to oldest.
  let cur = toUsdc(balanceRaw)
  const after: SeriesPoint[] = [{ t: now, v: cur }]
  for (const item of sorted) {
    after.push({ t: time(item), v: Math.max(0, cur) })
    cur -= net(item)
  }
  const before = Math.max(0, cur) // balance before the oldest loaded transfer
  after.push({ t: earliest - 1, v: before })
  after.sort((a, b) => a.t - b.t)

  const valueAt = (t: number) => {
    let v = after[0].v
    for (const p of after) {
      if (p.t <= t) v = p.v
      else break
    }
    return v
  }

  const points: SeriesPoint[] = [{ t: start, v: valueAt(start) }]
  for (const p of after) if (p.t > start && p.t < now) points.push(p)
  points.push({ t: now, v: toUsdc(balanceRaw) })

  const inRange = sorted.filter((i) => time(i) >= start && !isSelf(i))
  const buckets = range === '1D' ? 24 : 14
  const span = Math.max(1, now - start)
  const size = span / buckets
  const bars: VolumeBar[] = Array.from({ length: buckets }, (_, k) => ({ t0: start + k * size, t1: start + (k + 1) * size, v: 0 }))
  let totalVolume = 0
  for (const i of inRange) {
    const idx = Math.min(buckets - 1, Math.max(0, Math.floor((time(i) - start) / size)))
    const v = toUsdc(i.amountRaw)
    bars[idx].v += v
    totalVolume += v
  }

  return { start, end: now, points, bars, totalVolume, txCount: inRange.length, partial }
}

/** Net change over the last 24h as a percent of the balance 24h ago. Null when there is nothing to compare. */
export function change24h(items: HistoryItem[], balanceRaw: bigint, now = Date.now()): number | null {
  const cutoff = now - 24 * 3600_000
  const recent = items.filter((i) => time(i) >= cutoff && !isSelf(i))
  if (!recent.length) return null
  const delta = recent.reduce((sum, i) => sum + net(i), 0)
  const prior = toUsdc(balanceRaw) - delta
  if (prior <= 0) return null
  return (delta / prior) * 100
}

/** Short axis label: 1.2K, 3.4M. */
export function compactNumber(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1e6) return `${(n / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`
  if (abs >= 1e3) return `${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`
  if (abs >= 100) return n.toFixed(0)
  if (abs >= 1) return n.toFixed(abs >= 10 ? 0 : 1)
  return n === 0 ? '0' : n.toFixed(2)
}

/** Rounds a maximum up to a tidy axis ceiling and returns evenly spaced ticks from zero. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1]
  const rough = max / count
  const pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? rough
  const ticks: number[] = []
  for (let v = 0; v <= max + step; v += step) {
    ticks.push(Number(v.toFixed(6)))
    if (v >= max) break
  }
  return ticks
}
