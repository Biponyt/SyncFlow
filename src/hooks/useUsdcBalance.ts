import { erc20Abi } from 'viem'
import { useAccount, useReadContract } from 'wagmi'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/chain'

/** USDC balance in the 6-decimal ERC-20 view (the same pool that pays gas on Arc). */
export function useUsdcBalance() {
  const { address } = useAccount()
  const query = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  })

  return {
    raw: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
