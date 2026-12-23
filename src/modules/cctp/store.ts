import { useSyncExternalStore } from 'react'

/**
 * CCTP V2 transfers started from this browser, kept per wallet in localStorage so they can
 * be tracked after a reload. Status always comes from onchain data and Circle's attestation
 * API (see progress.ts); this store only remembers what to look up.
 */
export type CctpStatus = 'pending' | 'completed' | 'failed'

export interface CctpTransfer {
  id: string
  /** Wallet that started the transfer. */
  account: string
  /** App Kit chain keys (Arc_Testnet, Base_Sepolia, ...). */
  from: string
  to: string
  /** Human-readable USDC amount. */
  amount: string
  recipient: string
  status: CctpStatus
  error?: string
  createdAt: number
  approveTx?: string
  burnTx?: string
  mintTx?: string
}

const KEY = 'syncflow:cctp:transfers:v1'
/** Earlier builds kept CCTP and Gateway transfers in one list; CCTP entries are copied once. */
const LEGACY_KEY = 'syncflow:transfers:v1'
const MAX = 50
const EMPTY: CctpTransfer[] = []

const cache = new Map<string, CctpTransfer[]>()
const listeners = new Set<() => void>()
const storageKey = (account: string, base = KEY) => `${base}:${account.toLowerCase()}`

function readLegacy(account: string): CctpTransfer[] {
  try {
    const raw = localStorage.getItem(storageKey(account, LEGACY_KEY))
    if (!raw) return EMPTY
    const all = JSON.parse(raw) as (CctpTransfer & { kind?: string })[]
    return all.filter((t) => t.kind === 'cctp').map(({ kind: _kind, ...rest }) => rest)
  } catch {
    return EMPTY
  }
}

function load(account: string): CctpTransfer[] {
  const k = account.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let parsed: CctpTransfer[] = EMPTY
  try {
    const raw = localStorage.getItem(storageKey(account))
    parsed = raw ? (JSON.parse(raw) as CctpTransfer[]) : readLegacy(account)
  } catch {
    parsed = EMPTY
  }
  cache.set(k, parsed)
  return parsed
}

function save(account: string, entries: CctpTransfer[]) {
  const trimmed = entries.slice(0, MAX)
  cache.set(account.toLowerCase(), trimmed)
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(trimmed))
  } catch {
    // Storage can be unavailable (private mode); the in-memory copy still serves this session.
  }
  listeners.forEach((l) => l())
}

export function addCctpTransfer(t: CctpTransfer) {
  save(t.account, [t, ...load(t.account)])
}

export function patchCctpTransfer(account: string, id: string, patch: Partial<CctpTransfer>) {
  const current = load(account)
  const target = current.find((t) => t.id === id)
  if (!target) return
  // Skip no-op writes so polling effects never trigger render loops.
  const changed = (Object.keys(patch) as (keyof CctpTransfer)[]).some((k) => target[k] !== patch[k])
  if (!changed) return
  save(
    account,
    current.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  )
}

export function useCctpTransfers(account: string | undefined): CctpTransfer[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (account ? load(account) : EMPTY),
    () => EMPTY,
  )
}

export const newCctpId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `cctp-${Date.now()}-${Math.random().toString(16).slice(2)}`
