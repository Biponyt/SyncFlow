import { useQuery } from '@tanstack/react-query'
import { DEX_EXPLORER_BASE, DEX_TOKENS, type DexSymbol } from './config'

export interface OnchainTrade {
  hash: string
  tokenIn: DexSymbol
  amountIn: bigint
  tokenOut: DexSymbol
  amountOut: bigint
  timestamp: string
}

interface ExplorerTransfer {
  transaction_hash: string
  timestamp: string
  from: { hash: string }
  to: { hash: string }
  token: { address_hash: string }
  total: { value: string | null }
}

interface ExplorerPage {
  items: ExplorerTransfer[]
  next_page_params: Record<string, string | number | null> | null
}

const MAX_PAGES = 4

/**
 * Trades found on-chain: a transaction in which the wallet's balance of exactly one swap token went
 * down and exactly one other swap token went up. Read from the Arc Testnet explorer's token transfers,
 * so swaps made on any device with this wallet appear, and nothing is invented.
 */
export function useDexHistory(address: string | undefined) {
  return useQuery({
    queryKey: ['dex-history', address],
    enabled: Boolean(address),
    refetchInterval: 30_000,
    queryFn: async (): Promise<OnchainTrade[]> => {
      const me = (address as string).toLowerCase()
      const bySymbol = new Map(DEX_TOKENS.map((t) => [t.address.toLowerCase(), t.symbol]))
      const txs = new Map<string, { timestamp: string; net: Map<DexSymbol, bigint> }>()
      let cursor: Record<string, string> | null = null
      for (let i = 0; i < MAX_PAGES; i++) {
        const params = new URLSearchParams({ type: 'ERC-20', ...(cursor ?? {}) })
        const res = await fetch(`${DEX_EXPLORER_BASE}/api/v2/addresses/${address}/token-transfers?${params.toString()}`)
        if (!res.ok) throw new Error(`Explorer responded with ${res.status}`)
        const json = (await res.json()) as ExplorerPage
        for (const t of json.items) {
          const symbol = bySymbol.get(t.token.address_hash.toLowerCase())
          if (!symbol) continue
          const value = BigInt(t.total.value ?? '0')
          const delta = (t.to.hash.toLowerCase() === me ? value : 0n) - (t.from.hash.toLowerCase() === me ? value : 0n)
          if (delta === 0n) continue
          const tx = txs.get(t.transaction_hash) ?? { timestamp: t.timestamp, net: new Map<DexSymbol, bigint>() }
          tx.net.set(symbol, (tx.net.get(symbol) ?? 0n) + delta)
          txs.set(t.transaction_hash, tx)
        }
        cursor = json.next_page_params
          ? Object.fromEntries(Object.entries(json.next_page_params).filter(([, v]) => v !== null).map(([k, v]) => [k, String(v)]))
          : null
        if (!cursor) break
      }
      const swaps: OnchainTrade[] = []
      for (const [hash, tx] of txs) {
        const down = [...tx.net].filter(([, v]) => v < 0n)
        const up = [...tx.net].filter(([, v]) => v > 0n)
        if (down.length === 1 && up.length === 1) {
          swaps.push({ hash, tokenIn: down[0][0], amountIn: -down[0][1], tokenOut: up[0][0], amountOut: up[0][1], timestamp: tx.timestamp })
        }
      }
      return swaps.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    },
  })
}
