import { erc20Abi, type Address } from 'viem'
import { useQuery } from '@tanstack/react-query'
import { publicClientFor, xchain } from '@/lib/crosschain'

/** The wallet's ERC-20 USDC balance on any supported testnet, read straight from that chain. */
export function useChainUsdcBalance(chainKey: string, address: Address | undefined) {
  return useQuery({
    queryKey: ['chain-usdc', chainKey, address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: () =>
      publicClientFor(chainKey).readContract({
        address: xchain(chainKey).usdc,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [address as Address],
      }),
  })
}
