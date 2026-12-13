/**
 * Transaction history for the connected wallet. Three sources, merged by tx hash:
 *  1. Explorer API (Blockscout): direct transfers + calls to the SyncFlow contract.
 *  2. SyncFlow `Transfer` events: transfers routed through the contract (explorer API, then RPC getLogs).
 *  3. Local cache: sends made in this browser, so they show up instantly (even while pending).
 * Any single source may fail; history only errors if every source fails.
 */
import { decodeEventLog, encodeEventTopics, pad, type Address, type Hex, type PublicClient } from 'viem'
import { ARC_CHAIN_ID, EXPLORER_API_URL, EXPLORER_URL } from '@/config/chain'
import { SYNCFLOW_ABI, SYNCFLOW_CONTRACT_ADDRESS } from '@/config/contract'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc } from '@/onchain-money'
import { isContractConfigured } from './format'

export type TxStatus = 'success' | 'failed' | 'pending'

export interface HistoryItem {
  hash: Hex
  type: 'sent' | 'received'
  /** ERC-20 USDC view (6 decimals). */
  amount: bigint
  counterparty: Address
  /** Milliseconds since epoch; 0 when unknown. */
  timestamp: number
  status: TxStatus
  memo?: string
}

const lower = (s: string) => s.toLowerCase()

// ---------- local cache (sends made from this browser) ----------

interface CachedItem extends Omit<HistoryItem, 'amount'> {
  amount: string
}
const cacheKey = (me: string) => `syncflow:history:${ARC_CHAIN_ID}:${lower(me)}`

export function loadCache(me: string): HistoryItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(me)) ?? '[]') as CachedItem[]
    return raw.map((i) => ({ ...i, amount: BigInt(i.amount) }))
  } catch {
    return []
  }
}

/** Insert or update one item (matched by hash). Keeps the newest 50. */
export function saveCacheItem(me: string, item: HistoryItem): void {
  const items = loadCache(me).filter((i) => i.hash !== item.hash)
  items.unshift(item)
  const serial: CachedItem[] = items.slice(0, 50).map((i) => ({ ...i, amount: i.amount.toString() }))
  try {
    localStorage.setItem(cacheKey(me), JSON.stringify(serial))
  } catch {
    // storage full or unavailable: the cache is only an optimisation
  }
}

// ---------- source 1: explorer transactions ----------

interface ExplorerTx {
  hash: Hex
  value: string
  status: string | null
  timestamp: string | null
  from: { hash: Address }
  to: { hash: Address } | null
}

async function fetchExplorerTxs(me: Address): Promise<HistoryItem[]> {
  const res = await fetch(`${EXPLORER_URL}/api/v2/addresses/${me}/transactions`, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`Explorer responded ${res.status}`)
  const body = (await res.json()) as { items?: ExplorerTx[] }
  const items: HistoryItem[] = []
  for (const tx of body.items ?? []) {
    // Native value is 18-decimal USDC; convert to the 6-decimal view used everywhere else.
    const amount = gasTokenToUsdc(ARC_CHAIN_ID, Amount.fromRaw(BigInt(tx.value), gasTokenDecimalsFor(ARC_CHAIN_ID))).raw
    if (amount === 0n || !tx.to) continue // skip zero-value contract calls
    const sent = lower(tx.from.hash) === lower(me)
    items.push({
      hash: tx.hash,
      type: sent ? 'sent' : 'received',
      amount,
      counterparty: sent ? tx.to.hash : tx.from.hash,
      timestamp: tx.timestamp ? Date.parse(tx.timestamp) : 0,
      status: tx.status === 'ok' ? 'success' : tx.status === 'error' ? 'failed' : 'pending',
    })
  }
  return items
}

// ---------- source 2: SyncFlow Transfer events ----------

interface RawLog {
  topics: readonly (Hex | null)[]
  data: Hex
  transactionHash: Hex
}

function logsToItems(logs: RawLog[], me: Address): HistoryItem[] {
  const items: HistoryItem[] = []
  for (const log of logs) {
    try {
      const { args } = decodeEventLog({
        abi: SYNCFLOW_ABI,
        eventName: 'Transfer',
        data: log.data,
        topics: log.topics.filter((t): t is Hex => t !== null) as [Hex, ...Hex[]],
      })
      const sent = lower(args.from) === lower(me)
      items.push({
        hash: log.transactionHash,
        type: sent ? 'sent' : 'received',
        amount: gasTokenToUsdc(ARC_CHAIN_ID, Amount.fromRaw(args.amount, gasTokenDecimalsFor(ARC_CHAIN_ID))).raw,
        counterparty: sent ? args.to : args.from,
        timestamp: Number(args.timestamp) * 1000,
        status: 'success', // a log only exists if the tx succeeded
        memo: args.memo || undefined,
      })
    } catch {
      // not a SyncFlow Transfer log; ignore
    }
  }
  return items
}

/** Explorer's Etherscan-style logs endpoint: indexed server-side, so it can search from block 0. */
async function fetchEventsFromExplorer(me: Address): Promise<HistoryItem[]> {
  // Indexed args here are plain addresses, so each topic is a single hex value (or null).
  const topicsFor = (args: { from: Address } | { to: Address }) =>
    encodeEventTopics({ abi: SYNCFLOW_ABI, eventName: 'Transfer', args }) as (Hex | null)[]
  const [fromTopics, toTopics] = [topicsFor({ from: me }), topicsFor({ to: me })]
  const query = (topics: readonly (Hex | null)[], slot: 1 | 2) =>
    `${EXPLORER_API_URL}?module=logs&action=getLogs&fromBlock=0&toBlock=latest&address=${SYNCFLOW_CONTRACT_ADDRESS}` +
    `&topic0=${topics[0]}&topic0_${slot}_opr=and&topic${slot}=${topics[slot] ?? pad('0x0')}`
  const results = await Promise.all(
    [query(fromTopics, 1), query(toTopics, 2)].map(async (url) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
      if (!res.ok) throw new Error(`Explorer responded ${res.status}`)
      const body = (await res.json()) as { status: string; message: string; result: RawLog[] | string }
      if (!Array.isArray(body.result)) {
        if (/no logs found/i.test(body.message)) return []
        throw new Error(body.message)
      }
      return body.result
    }),
  )
  return logsToItems(results.flat(), me)
}

// The RPC rejects wide eth_getLogs ranges, so scan recent history in small windows.
const RPC_WINDOW = 5_000n
const RPC_WINDOWS = 6n

async function fetchEventsFromRpc(client: PublicClient, me: Address): Promise<HistoryItem[]> {
  const head = await client.getBlockNumber()
  const windows = Array.from({ length: Number(RPC_WINDOWS) }, (_, i) => {
    const toBlock = head - BigInt(i) * RPC_WINDOW
    return { fromBlock: toBlock - RPC_WINDOW + 1n > 0n ? toBlock - RPC_WINDOW + 1n : 0n, toBlock }
  })
  const event = SYNCFLOW_ABI.find((a) => a.type === 'event' && a.name === 'Transfer')!
  const address = SYNCFLOW_CONTRACT_ADDRESS as Address
  const logs = (
    await Promise.all(
      windows.flatMap((w) => [
        client.getLogs({ address, event, args: { from: me }, ...w }),
        client.getLogs({ address, event, args: { to: me }, ...w }),
      ]),
    )
  ).flat()
  return logsToItems(
    logs.map((l) => ({ topics: l.topics, data: l.data, transactionHash: l.transactionHash })),
    me,
  )
}

async function fetchEvents(client: PublicClient, me: Address): Promise<HistoryItem[]> {
  if (!isContractConfigured) return []
  try {
    return await fetchEventsFromExplorer(me)
  } catch {
    return fetchEventsFromRpc(client, me)
  }
}

// ---------- merge ----------

function merge(me: Address, explorer: HistoryItem[], events: HistoryItem[]): HistoryItem[] {
  const byHash = new Map<Hex, { explorer?: HistoryItem; event?: HistoryItem; cache?: HistoryItem }>()
  const put = (list: HistoryItem[], key: 'explorer' | 'event' | 'cache') =>
    list.forEach((i) => byHash.set(i.hash, { ...byHash.get(i.hash), [key]: i }))
  put(explorer, 'explorer')
  put(events, 'event')
  put(loadCache(me), 'cache')

  const merged: HistoryItem[] = []
  for (const { explorer: x, event: e, cache: c } of byHash.values()) {
    // Event data has the real recipient (the explorer only sees the contract); the explorer has the real status.
    const base = e ?? c ?? x!
    merged.push({
      ...base,
      status: x?.status ?? e?.status ?? c!.status,
      timestamp: x?.timestamp || e?.timestamp || c?.timestamp || 0,
      memo: e?.memo ?? c?.memo,
    })
  }
  return merged.sort((a, b) => b.timestamp - a.timestamp)
}

export async function fetchHistory(client: PublicClient, me: Address): Promise<HistoryItem[]> {
  const [explorer, events] = await Promise.allSettled([fetchExplorerTxs(me), fetchEvents(client, me)])
  if (explorer.status === 'rejected' && events.status === 'rejected') {
    // Still show the local cache if we have one; otherwise surface the failure.
    const cached = loadCache(me)
    if (cached.length) return cached
    throw new Error('Could not load history from the explorer or the RPC.')
  }
  return merge(
    me,
    explorer.status === 'fulfilled' ? explorer.value : [],
    events.status === 'fulfilled' ? events.value : [],
  )
}
