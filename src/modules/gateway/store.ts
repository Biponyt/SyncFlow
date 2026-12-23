import { useSyncExternalStore } from 'react'

/**
 * Gateway actions started from this browser (deposits, spends, withdrawals), kept per wallet in
 * localStorage so they can be tracked after a reload. Status always comes from onchain data and
 * Circle's Gateway API (see progress.ts); this store only remembers what to look up.
 */
export type GatewayKind = 'deposit' | 'spend' | 'withdraw-start' | 'withdraw-complete'
export type GatewayStatus = 'pending' | 'completed' | 'failed'

export interface GatewayTransfer {
  id: string
  kind: GatewayKind
  /** Wallet that started the action. */
  account: string
  /** App Kit chain keys. `from` is the network the action happens on; `to` differs only for a spend. */
  from: string
  to: string
  /** Human-readable USDC amount. */
  amount: string
  recipient: string
  status: GatewayStatus
  error?: string
  createdAt: number
  /** Onchain transaction of a deposit or withdrawal step. */
  txHash?: string
  /** Gateway transfer ID of a spend, used to query its status. */
  transferId?: string
  /** Mint transaction on the destination, once a spend lands. */
  mintTx?: string
  /** Block at which a started withdrawal can be completed. */
  withdrawalBlock?: number
}

const KEY = 'syncflow:gateway:transfers:v1'
/** Earlier builds kept CCTP and Gateway transfers in one list; Gateway entries are copied once. */
const LEGACY_KEY = 'syncflow:transfers:v1'
const MAX = 50
const EMPTY: GatewayTransfer[] = []

const cache = new Map<string, GatewayTransfer[]>()
const listeners = new Set<() => void>()
const storageKey = (account: string, base = KEY) => `${base}:${account.toLowerCase()}`

interface LegacyEntry extends Omit<GatewayTransfer, 'kind' | 'txHash'> {
  kind?: string
  depositTx?: string
}

function readLegacy(account: string): GatewayTransfer[] {
  try {
    const raw = localStorage.getItem(storageKey(account, LEGACY_KEY))
    if (!raw) return EMPTY
    const all = JSON.parse(raw) as LegacyEntry[]
    return all
      .filter((t) => t.kind === 'gateway-deposit' || t.kind === 'gateway-spend')
      .map((t) => {
        const { depositTx, kind, ...rest } = t
        return { ...rest, kind: kind === 'gateway-deposit' ? ('deposit' as const) : ('spend' as const), txHash: depositTx }
      })
  } catch {
    return EMPTY
  }
}

function load(account: string): GatewayTransfer[] {
  const k = account.toLowerCase()
  const hit = cache.get(k)
  if (hit) return hit
  let parsed: GatewayTransfer[] = EMPTY
  try {
    const raw = localStorage.getItem(storageKey(account))
    parsed = raw ? (JSON.parse(raw) as GatewayTransfer[]) : readLegacy(account)
  } catch {
    parsed = EMPTY
  }
  cache.set(k, parsed)
  return parsed
}

function save(account: string, entries: GatewayTransfer[]) {
  const trimmed = entries.slice(0, MAX)
  cache.set(account.toLowerCase(), trimmed)
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(trimmed))
  } catch {
    // Storage can be unavailable (private mode); the in-memory copy still serves this session.
  }
  listeners.forEach((l) => l())
}

export function addGatewayTransfer(t: GatewayTransfer) {
  save(t.account, [t, ...load(t.account)])
}

export function patchGatewayTransfer(account: string, id: string, patch: Partial<GatewayTransfer>) {
  const current = load(account)
  const target = current.find((t) => t.id === id)
  if (!target) return
  // Skip no-op writes so polling effects never trigger render loops.
  const changed = (Object.keys(patch) as (keyof GatewayTransfer)[]).some((k) => target[k] !== patch[k])
  if (!changed) return
  save(
    account,
    current.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  )
}

export function useGatewayTransfers(account: string | undefined): GatewayTransfer[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (account ? load(account) : EMPTY),
    () => EMPTY,
  )
}

export const newGatewayId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `gw-${Date.now()}-${Math.random().toString(16).slice(2)}`
