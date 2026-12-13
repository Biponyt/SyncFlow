import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { usePublicClient } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config/chain'
import { fetchHistory } from '@/lib/history'

export const HISTORY_QUERY_KEY = 'syncflow-history'

/** Only the History page uses this hook, so the 15s refetch runs only while that page is open. */
export function useHistory(address?: Address) {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  return useQuery({
    queryKey: [HISTORY_QUERY_KEY, address],
    queryFn: () => fetchHistory(client!, address!),
    enabled: Boolean(address && client),
    staleTime: 10_000,
    refetchInterval: 15_000,
    retry: 1,
  })
}
