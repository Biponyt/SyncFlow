import { useQuery } from '@tanstack/react-query'
import { useAccount } from 'wagmi'
import { fetchPage, type HistoryItem } from './useHistory'

/** The explorer returns 50 transfers per page; this caps how far back analytics reads. */
const MAX_PAGES = 6

export interface AnalyticsData {
  items: HistoryItem[]
  /** True when older transfers exist beyond what was loaded. */
  truncated: boolean
}

/** The connected wallet's USDC transfers on Arc Testnet, read from the explorer index, newest first. */
export function useAnalyticsData() {
  const { address } = useAccount()
  return useQuery({
    queryKey: ['analytics', address],
    enabled: Boolean(address),
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<AnalyticsData> => {
      const items: HistoryItem[] = []
      let cursor: Record<string, string> | null = null
      let truncated = false
      for (let i = 0; i < MAX_PAGES; i++) {
        const page = await fetchPage(address as string, cursor)
        items.push(...page.items)
        cursor = page.next
        if (!cursor) break
        if (i === MAX_PAGES - 1) truncated = true
      }
      return { items, truncated }
    },
  })
}
