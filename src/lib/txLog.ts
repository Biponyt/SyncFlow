import { useSyncExternalStore } from 'react'
import type { Hex } from 'viem'

/**
 * Per-wallet record of payments submitted from this browser. It lets the history show
 * pending and failed payments, which the explorer's transfer index never lists.
 */
export interface LocalTx {
  hash: Hex
  kind: 'send' | 'split'
  from: string
  /** Recipient address for a send, or a summary label for a split. */
  to: string
  recipients: number
  /** Raw 6-decimal USDC amount as a string. */
  amountRaw: string
  status: 'pending' | 'success' | 'failed'
  timestamp: number
}

const KEY = 'syncflow:txlog:v1'
const MAX_ENTRIES = 50
const EMPTY: LocalTx[] = []

const cache = new Map<string, LocalTx[]>()
const listeners = new Set<() => void>()

const keyFor = (address: string) => `${KEY}:${address.toLowerCase()}`

function load(address: string): LocalTx[] {
  const k = address.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let parsed: LocalTx[] = EMPTY
  try {
    const raw = localStorage.getItem(keyFor(address))
    if (raw) parsed = JSON.parse(raw) as LocalTx[]
  } catch {
    parsed = EMPTY
  }
  cache.set(k, parsed)
  return parsed
}

function save(address: string, entries: LocalTx[]) {
  const trimmed = entries.slice(0, MAX_ENTRIES)
  cache.set(address.toLowerCase(), trimmed)
  try {
    localStorage.setItem(keyFor(address), JSON.stringify(trimmed))
  } catch {
    // Storage may be unavailable (private mode); the in-memory copy still works for this session.
  }
  listeners.forEach((l) => l())
}

export function addLocalTx(tx: LocalTx) {
  const current = load(tx.from).filter((t) => t.hash !== tx.hash)
  save(tx.from, [tx, ...current])
}

export function updateLocalTx(address: string, hash: Hex, status: LocalTx['status']) {
  save(
    address,
    load(address).map((t) => (t.hash === hash ? { ...t, status } : t)),
  )
}

export function useLocalTxs(address: string | undefined): LocalTx[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (address ? load(address) : EMPTY),
    () => EMPTY,
  )
}
