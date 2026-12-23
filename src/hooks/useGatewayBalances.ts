import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { getKit } from '@/lib/circle'
import { XCHAINS } from '@/lib/crosschain'
import { parseUsdc } from '@/onchain-money'

export interface GatewayBalances {
  /** Total confirmed unified USDC balance, raw 6-decimal units. */
  total: bigint
  /** Confirmed balance per supported chain key, raw 6-decimal units. */
  perChain: Record<string, bigint>
}

/** Confirmed unified USDC balance for a wallet, read from Circle Gateway through App Kit. */
export function useGatewayBalances(address: Address | undefined) {
  return useQuery({
    queryKey: ['gateway-balances', address],
    enabled: Boolean(address),
    refetchInterval: 20_000,
    retry: 1,
    queryFn: async (): Promise<GatewayBalances> => {
      const kit = await getKit()
      const res = await kit.unifiedBalance.getBalances({
        sources: { address: address as string },
        networkType: 'testnet',
      })
      const perChain: Record<string, bigint> = {}
      for (const account of res.breakdown) {
        for (const row of account.breakdown) {
          const key = String(row.chain)
          if (!XCHAINS.some((c) => c.key === key)) continue
          perChain[key] = (perChain[key] ?? 0n) + parseUsdc(row.confirmedBalance)
        }
      }
      return { total: Object.values(perChain).reduce((a, b) => a + b, 0n), perChain }
    },
  })
}
