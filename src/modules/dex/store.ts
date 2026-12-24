import { useSyncExternalStore } from 'react'

export type TradeStatus = 'pending' | 'completed' | 'failed'

/** A trade started from this browser. Status is confirmed against the chain receipt. */
export interface TradeRecord {
  id: string
  account: string
  tokenIn: string
  tokenOut: string
  amountIn: string
  amountOut?: string
  slippageBps: number
  txHash?: string
  status: TradeStatus
  error?: string
  createdAt: number
}

const KEY = 'syncflow:dex:v1'
const listeners = new Set<() => void>()
const cache = new Map<string, TradeRecord[]>()
const EMPTY: TradeRecord[] = []

const storageKey = (account: string) => `${KEY}:${account.toLowerCase()}`

function load(account: string): TradeRecord[] {
  const k = account.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let list: TradeRecord[] = []
  try {
    const raw = localStorage.getItem(storageKey(account))
    if (raw) list = JSON.parse(raw) as TradeRecord[]
  } catch {
    list = []
  }
  cache.set(k, list)
  return list
}

function save(account: string, list: TradeRecord[]) {
  cache.set(account.toLowerCase(), list)
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(list.slice(0, 100)))
  } catch {
    // Storage may be unavailable; records then live only for this visit.
  }
  listeners.forEach((l) => l())
}

export const newTradeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function addTradeRecord(record: TradeRecord) {
  save(record.account, [record, ...load(record.account)])
}

export function patchTradeRecord(account: string, id: string, patch: Partial<TradeRecord>) {
  const list = load(account)
  const idx = list.findIndex((r) => r.id === id)
  if (idx === -1) return
  const next = list.slice()
  next[idx] = { ...next[idx], ...patch }
  save(account, next)
}

export function useTradeRecords(account: string | undefined): TradeRecord[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => (account ? load(account) : EMPTY),
    () => EMPTY,
  )
}
