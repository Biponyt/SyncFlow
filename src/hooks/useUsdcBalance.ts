import { useReadContract } from 'wagmi'
import { erc20Abi, type Address } from 'viem'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/arc'

/** The wallet's USDC balance through the ERC-20 view (6 decimals). One pool, shown once. */
export function useUsdcBalance(address?: Address) {
  return useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 10_000 },
  })
}
