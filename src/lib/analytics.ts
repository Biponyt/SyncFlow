import type { HistoryItem } from '@/hooks/useHistory'

export type Range = 'today' | '7d' | '30d' | 'all'

export const RANGE_LABEL: Record<Range, string> = {
  today: 'today',
  '7d': 'the last 7 days',
  '30d': 'the last 30 days',
  all: 'all loaded history',
}

const DAY_MS = 86_400_000

const isSelf = (t: HistoryItem) => t.from.toLowerCase() === t.to.toLowerCase()

/** Start of the local calendar day containing `now`. */
function startOfDay(now: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Transfers inside the range. Transfers from a wallet to itself are left out: they move no money. */
export function inRange(items: HistoryItem[], range: Range, now = Date.now()): HistoryItem[] {
  const since = range === 'today' ? startOfDay(now) : range === '7d' ? now - 7 * DAY_MS : range === '30d' ? now - 30 * DAY_MS : 0
  return items.filter((t) => !isSelf(t) && new Date(t.timestamp).getTime() >= since)
}

export interface Summary {
  sentRaw: bigint
  receivedRaw: bigint
  netRaw: bigint
  count: number
  sentCount: number
  receivedCount: number
  averageRaw: bigint
  largestSent: HistoryItem | null
  largestReceived: HistoryItem | null
  /** Payments made through the SyncFlow split contract (one per transaction). */
  splitPayments: number
  counterparties: number
  last: HistoryItem | null
}

export function summarize(items: HistoryItem[], me: string): Summary {
  let sentRaw = 0n
  let receivedRaw = 0n
  let sentCount = 0
  let receivedCount = 0
  let largestSent: HistoryItem | null = null
  let largestReceived: HistoryItem | null = null
  const splitHashes = new Set<string>()
  const others = new Set<string>()
  let last: HistoryItem | null = null
  const lower = me.toLowerCase()

  for (const t of items) {
    const out = t.from.toLowerCase() === lower
    if (out) {
      sentRaw += t.amountRaw
      sentCount += 1
      if (!largestSent || t.amountRaw > largestSent.amountRaw) largestSent = t
      if (t.method === 'splitPay') splitHashes.add(t.hash)
      others.add(t.to.toLowerCase())
    } else {
      receivedRaw += t.amountRaw
      receivedCount += 1
      if (!largestReceived || t.amountRaw > largestReceived.amountRaw) largestReceived = t
      others.add(t.from.toLowerCase())
    }
    if (!last || new Date(t.timestamp) > new Date(last.timestamp)) last = t
  }

  const count = sentCount + receivedCount
  return {
    sentRaw,
    receivedRaw,
    netRaw: receivedRaw - sentRaw,
    count,
    sentCount,
    receivedCount,
    averageRaw: count > 0 ? (sentRaw + receivedRaw) / BigInt(count) : 0n,
    largestSent,
    largestReceived,
    splitPayments: splitHashes.size,
    counterparties: others.size,
    last,
  }
}

export interface DayPoint {
  /** Local calendar day, YYYY-MM-DD. */
  day: string
  sentRaw: bigint
  receivedRaw: bigint
}

const dayKey = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** One point per local day for the last `days` days, ending today. */
export function dailySeries(items: HistoryItem[], me: string, days: number, now = Date.now()): DayPoint[] {
  const lower = me.toLowerCase()
  const points = new Map<string, DayPoint>()
  const today = startOfDay(now)
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKey(today - i * DAY_MS)
    points.set(key, { day: key, sentRaw: 0n, receivedRaw: 0n })
  }
  for (const t of items) {
    if (isSelf(t)) continue
    const p = points.get(dayKey(new Date(t.timestamp).getTime()))
    if (!p) continue
    if (t.from.toLowerCase() === lower) p.sentRaw += t.amountRaw
    else p.receivedRaw += t.amountRaw
  }
  return [...points.values()]
}

export interface Counterparty {
  address: string
  totalRaw: bigint
  count: number
}

/** The wallets you paid most (`out`) or that paid you most (`in`). */
export function topCounterparties(items: HistoryItem[], direction: 'in' | 'out', limit = 5): Counterparty[] {
  const map = new Map<string, Counterparty>()
  for (const t of items) {
    if (isSelf(t) || t.direction !== direction) continue
    const address = direction === 'out' ? t.to : t.from
    const key = address.toLowerCase()
    const entry = map.get(key) ?? { address, totalRaw: 0n, count: 0 }
    entry.totalRaw += t.amountRaw
    entry.count += 1
    map.set(key, entry)
  }
  return [...map.values()].sort((a, b) => (b.totalRaw > a.totalRaw ? 1 : b.totalRaw < a.totalRaw ? -1 : 0)).slice(0, limit)
}
