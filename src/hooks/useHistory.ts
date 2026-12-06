import { useCallback, useEffect, useRef, useState } from 'react'
import { usePublicClient } from 'wagmi'
import { parseAbiItem, type Address, type Hex } from 'viem'
import { Amount, gasTokenToUsdc } from '@/onchain-money'
import { ARC_CHAIN_ID, SYSTEM_EMITTER } from '@/lib/arc'

export type TxStatus = 'confirmed' | 'pending' | 'failed'

export interface HistoryEntry {
  id: string
  hash: Hex
  blockNumber: bigint
  logIndex: number
  direction: 'sent' | 'received'
  counterparty: Address
  /** USDC amount in 6-decimal raw units. */
  amount: bigint
  timestamp: number | null
  status: TxStatus
}

const TRANSFER = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)')

/** The RPC rejects eth_getLogs ranges above 5,000 blocks. */
const CHUNK = 5000n
const INITIAL_CHUNKS = 36
const MORE_CHUNKS = 48
const POLL_MS = 10_000
const GAP_MS = 200

interface State {
  owner?: Address
  entries: HistoryEntry[]
  loading: boolean
  error: string | null
  reachedStart: boolean
  scannedBack: { block: bigint; time: number | null } | null
}

const EMPTY: State = { entries: [], loading: false, error: null, reachedStart: false, scannedBack: null }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const sortEntries = (map: Map<string, HistoryEntry>) =>
  [...map.values()].sort((a, b) =>
    a.blockNumber === b.blockNumber ? b.logIndex - a.logIndex : a.blockNumber > b.blockNumber ? -1 : 1,
  )

/**
 * Sent and received USDC for one wallet, read from Arc's native USDC system
 * emitter (covers native sends and ERC-20 transfers, 18 decimals). History is
 * scanned backwards from the chain head in bounded ranges, never from genesis.
 */
export function useHistory(address?: Address) {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  const gen = useRef(0)
  const [state, setState] = useState<State>({ ...EMPTY, owner: undefined })

  // State belongs to one wallet; anything left over from another wallet is ignored.
  const patch = useCallback(
    (g: number, next: Partial<State>) => {
      if (g !== gen.current) return
      setState((prev) => ({ ...(prev.owner === address ? prev : EMPTY), ...next, owner: address }))
    },
    [address],
  )

  const seen = useRef(new Map<string, HistoryEntry>())
  const times = useRef(new Map<bigint, number>())
  const cursor = useRef<bigint | null>(null) // next toBlock for the backward scan
  const head = useRef<bigint | null>(null) // newest block already scanned
  const busy = useRef(false)

  const blockTime = useCallback(
    async (n: bigint) => {
      const hit = times.current.get(n)
      if (hit !== undefined) return hit
      if (!client) return null
      const block = await client.getBlock({ blockNumber: n })
      const t = Number(block.timestamp)
      times.current.set(n, t)
      return t
    },
    [client],
  )

  const fetchRange = useCallback(
    async (from: bigint, to: bigint, g: number) => {
      if (!client || !address) return
      const base = { address: SYSTEM_EMITTER, event: TRANSFER, fromBlock: from, toBlock: to } as const
      const outgoing = await client.getLogs({ ...base, args: { from: address } })
      await sleep(GAP_MS)
      const incoming = await client.getLogs({ ...base, args: { to: address } })
      if (g !== gen.current) return
      const added: HistoryEntry[] = []
      for (const log of [...outgoing, ...incoming]) {
        if (log.blockNumber === null || log.logIndex === null || !log.transactionHash) continue
        const { from: a, to: b, value } = log.args
        if (!a || !b || value === undefined) continue
        const usdc = gasTokenToUsdc(ARC_CHAIN_ID, Amount.fromRaw(value, 18)).raw
        if (usdc === 0n) continue // sub-cent dust below USDC's 6 decimals
        const sent = a.toLowerCase() === address.toLowerCase()
        const id = `${log.transactionHash}:${log.logIndex}`
        if (seen.current.has(id)) continue
        const entry: HistoryEntry = {
          id,
          hash: log.transactionHash,
          blockNumber: log.blockNumber,
          logIndex: log.logIndex,
          direction: sent ? 'sent' : 'received',
          counterparty: sent ? b : a,
          amount: usdc,
          timestamp: null,
          status: 'confirmed',
        }
        seen.current.set(id, entry)
        added.push(entry)
      }
      for (const n of new Set(added.map((e) => e.blockNumber))) {
        const t = await blockTime(n)
        if (g !== gen.current) return
        for (const e of added) if (e.blockNumber === n) e.timestamp = t
      }
      if (added.length) patch(g, { entries: sortEntries(seen.current) })
    },
    [client, address, blockTime, patch],
  )

  const scanBack = useCallback(
    async (chunks: number, g: number) => {
      if (busy.current || cursor.current === null) return
      busy.current = true
      patch(g, { loading: true, error: null })
      try {
        for (let i = 0; i < chunks; i++) {
          const to: bigint | null = cursor.current
          if (to === null || to < 0n) {
            patch(g, { reachedStart: true })
            break
          }
          const from: bigint = to + 1n > CHUNK ? to - CHUNK + 1n : 0n
          await fetchRange(from, to, g)
          if (g !== gen.current) return
          cursor.current = from - 1n
          const t = await blockTime(from)
          if (g !== gen.current) return
          patch(g, { scannedBack: { block: from, time: t } })
          if (from === 0n) {
            patch(g, { reachedStart: true })
            break
          }
          await sleep(GAP_MS)
        }
      } catch {
        patch(g, { error: 'Could not load all history. Check your connection and retry.' })
      } finally {
        busy.current = false
        patch(g, { loading: false })
      }
    },
    [fetchRange, blockTime, patch],
  )

  const refreshNewest = useCallback(async () => {
    const g = gen.current
    if (!client || head.current === null || busy.current) return
    busy.current = true
    try {
      const latest = await client.getBlockNumber()
      let from = head.current + 1n
      while (from <= latest && g === gen.current) {
        const to = from + CHUNK - 1n < latest ? from + CHUNK - 1n : latest
        await fetchRange(from, to, g)
        from = to + 1n
      }
      if (g === gen.current && latest > head.current) head.current = latest
    } catch {
      // transient; the next poll retries
    } finally {
      busy.current = false
    }
  }, [client, fetchRange])

  // (Re)start whenever the wallet changes.
  useEffect(() => {
    const g = ++gen.current
    seen.current = new Map()
    cursor.current = null
    head.current = null
    busy.current = false
    if (!client || !address) return
    client
      .getBlockNumber()
      .then((n) => {
        if (g !== gen.current) return
        head.current = n
        cursor.current = n
        return scanBack(INITIAL_CHUNKS, g)
      })
      .catch(() => patch(g, { loading: false, error: 'Could not reach the Arc RPC. Check your connection and retry.' }))
    return () => {
      gen.current++
    }
  }, [client, address, scanBack, patch])

  // Keep the newest blocks fresh.
  useEffect(() => {
    if (!address) return
    const id = setInterval(() => {
      if (!document.hidden) void refreshNewest()
    }, POLL_MS)
    return () => clearInterval(id)
  }, [address, refreshNewest])

  const loadOlder = useCallback(() => {
    const g = gen.current
    if (cursor.current !== null) {
      void scanBack(MORE_CHUNKS, g)
      return
    }
    // The initial head lookup failed: start over.
    if (!client) return
    patch(g, { loading: true, error: null })
    client
      .getBlockNumber()
      .then((n) => {
        head.current = n
        cursor.current = n
        return scanBack(INITIAL_CHUNKS, g)
      })
      .catch(() => patch(g, { loading: false, error: 'Could not reach the Arc RPC. Check your connection and retry.' }))
  }, [client, scanBack, patch])

  const view = state.owner === address ? state : EMPTY
  const loading = view.loading || (!!address && !!client && state.owner !== address)
  return { ...view, loading, loadOlder, refresh: refreshNewest }
}
