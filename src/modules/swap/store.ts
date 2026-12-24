import { useSyncExternalStore } from 'react'

export type SwapStatus = 'pending' | 'completed' | 'failed'

/** A swap started from this browser. Status is confirmed against the chain receipt. */
export interface SwapRecord {
  id: string
  account: string
  tokenIn: string
  tokenOut: string
  amountIn: string
  amountOut?: string
  slippageBps: number
  txHash?: string
  status: SwapStatus
  error?: string
  createdAt: number
}

const KEY = 'syncflow:swap:v1'
const listeners = new Set<() => void>()
const cache = new Map<string, SwapRecord[]>()
const EMPTY: SwapRecord[] = []

const storageKey = (account: string) => `${KEY}:${account.toLowerCase()}`

function load(account: string): SwapRecord[] {
  const k = account.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let list: SwapRecord[] = []
  try {
    const raw = localStorage.getItem(storageKey(account))
    if (raw) list = JSON.parse(raw) as SwapRecord[]
  } catch {
    list = []
  }
  cache.set(k, list)
  return list
}

function save(account: string, list: SwapRecord[]) {
  cache.set(account.toLowerCase(), list)
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(list.slice(0, 100)))
  } catch {
    // Storage may be unavailable; records then live only for this visit.
  }
  listeners.forEach((l) => l())
}

export const newSwapId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function addSwapRecord(record: SwapRecord) {
  save(record.account, [record, ...load(record.account)])
}

export function patchSwapRecord(account: string, id: string, patch: Partial<SwapRecord>) {
  const list = load(account)
  const idx = list.findIndex((r) => r.id === id)
  if (idx === -1) return
  const next = list.slice()
  next[idx] = { ...next[idx], ...patch }
  save(account, next)
}

export function useSwapRecords(account: string | undefined): SwapRecord[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => (account ? load(account) : EMPTY),
    () => EMPTY,
  )
}
