import { useSyncExternalStore } from 'react'

/**
 * Cross-chain transfers started from this browser, kept per wallet in localStorage so
 * they can be tracked after a reload. Status always comes from onchain data and Circle's
 * APIs (see useTransferProgress); this store only remembers what to look up.
 */
export type TransferKind = 'cctp' | 'gateway-deposit' | 'gateway-spend'
export type TransferStatus = 'pending' | 'completed' | 'failed'

export interface Transfer {
  id: string
  kind: TransferKind
  /** Wallet that started the transfer. */
  account: string
  /** App Kit chain key of the source chain (Arc_Testnet, Base_Sepolia, ...). */
  from: string
  to: string
  /** Human-readable USDC amount. */
  amount: string
  recipient: string
  status: TransferStatus
  error?: string
  createdAt: number
  approveTx?: string
  burnTx?: string
  mintTx?: string
  depositTx?: string
  /** Gateway transfer ID, used to query transfer status. */
  transferId?: string
}

const KEY = 'syncflow:transfers:v1'
const MAX = 50
const EMPTY: Transfer[] = []

const cache = new Map<string, Transfer[]>()
const listeners = new Set<() => void>()
const storageKey = (account: string) => `${KEY}:${account.toLowerCase()}`

function load(account: string): Transfer[] {
  const k = account.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let parsed: Transfer[] = EMPTY
  try {
    const raw = localStorage.getItem(storageKey(account))
    if (raw) parsed = JSON.parse(raw) as Transfer[]
  } catch {
    parsed = EMPTY
  }
  cache.set(k, parsed)
  return parsed
}

function save(account: string, entries: Transfer[]) {
  const trimmed = entries.slice(0, MAX)
  cache.set(account.toLowerCase(), trimmed)
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(trimmed))
  } catch {
    // Storage can be unavailable (private mode); the in-memory copy still serves this session.
  }
  listeners.forEach((l) => l())
}

export function addTransfer(t: Transfer) {
  save(t.account, [t, ...load(t.account)])
}

export function patchTransfer(account: string, id: string, patch: Partial<Transfer>) {
  const current = load(account)
  const target = current.find((t) => t.id === id)
  if (!target) return
  // Skip no-op writes so polling effects never trigger render loops.
  const changed = (Object.keys(patch) as (keyof Transfer)[]).some((k) => target[k] !== patch[k])
  if (!changed) return
  save(
    account,
    current.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  )
}

export function useTransfers(account: string | undefined): Transfer[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (account ? load(account) : EMPTY),
    () => EMPTY,
  )
}

export const newTransferId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t-${Date.now()}-${Math.random().toString(16).slice(2)}`
