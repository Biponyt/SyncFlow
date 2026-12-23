import { useInfiniteQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import { EXPLORER_BASE, USDC_ADDRESS } from '@/lib/chain'

export interface HistoryItem {
  id: string
  hash: string
  from: string
  to: string
  amountRaw: bigint
  timestamp: string
  method: string | null
  direction: 'in' | 'out'
}

interface ExplorerTransfer {
  transaction_hash: string
  log_index: number
  from: { hash: string }
  to: { hash: string }
  total: { value: string | null }
  timestamp: string
  method: string | null
}

interface ExplorerPage {
  items: ExplorerTransfer[]
  next_page_params: Record<string, string | number | null> | null
}

export interface Page {
  items: HistoryItem[]
  next: Record<string, string> | null
}

export async function fetchPage(address: string, cursor: Record<string, string> | null): Promise<Page> {
  const params = new URLSearchParams({ type: 'ERC-20', token: USDC_ADDRESS, ...(cursor ?? {}) })
  const res = await fetch(`${EXPLORER_BASE}/api/v2/addresses/${address}/token-transfers?${params.toString()}`)
  if (!res.ok) throw new Error(`Explorer responded with ${res.status}`)
  const json = (await res.json()) as ExplorerPage
  const me = address.toLowerCase()

  const items: HistoryItem[] = json.items.map((t) => ({
    id: `${t.transaction_hash}-${t.log_index}`,
    hash: t.transaction_hash,
    from: t.from.hash,
    to: t.to.hash,
    amountRaw: BigInt(t.total.value ?? '0'),
    timestamp: t.timestamp,
    method: t.method,
    direction: t.from.hash.toLowerCase() === me ? 'out' : 'in',
  }))

  const next = json.next_page_params
    ? Object.fromEntries(
        Object.entries(json.next_page_params)
          .filter(([, v]) => v !== null)
          .map(([k, v]) => [k, String(v)]),
      )
    : null

  return { items, next }
}

/** USDC transfers to and from the connected wallet, read from the Arc Testnet explorer index. */
export function useHistory() {
  const { address } = useAccount()
  return useInfiniteQuery({
    queryKey: ['history', address],
    enabled: Boolean(address),
    initialPageParam: null as Record<string, string> | null,
    queryFn: ({ pageParam }) => fetchPage(address as string, pageParam),
    getNextPageParam: (last) => last.next,
    refetchInterval: 20_000,
  })
}
