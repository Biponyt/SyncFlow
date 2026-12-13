import { erc20Abi, type Address } from 'viem'
import { useReadContract } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config/chain'
import { getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'

/**
 * USDC balance in the ERC-20 view (6 decimals). On Arc this is the same pool of funds as the
 * 18-decimal native gas balance, so it is the only balance we show. Cached for 10s, no polling.
 * Reads from other hooks are batched into one multicall by viem.
 */
export function useUsdcBalance(address?: Address) {
  const usdc = getUsdc(ARC_CHAIN_ID)
  return useReadContract({
    address: usdc?.address as Address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID,
    query: { enabled: Boolean(address && usdc), staleTime: 10_000 },
  })
}

export function formatBalance(raw: bigint | undefined, digits = 2): string {
  if (raw === undefined) return '—'
  return Amount.fromRaw(raw, usdcDecimalsFor(ARC_CHAIN_ID)).toFixed(digits)
}
