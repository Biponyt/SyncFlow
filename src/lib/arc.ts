import type { Address } from 'viem'
import { getUsdc, requireChain } from '@/onchain-facts'
import { formatUsdc } from '@/onchain-money'

export const ARC_CHAIN_ID = 5042 as const
export const arcChain = requireChain(ARC_CHAIN_ID)

const usdc = getUsdc(ARC_CHAIN_ID)
if (!usdc) throw new Error('USDC is not registered for Arc')
export const USDC_ADDRESS = usdc.address as Address

/**
 * Arc's native system emitter logs every explicit USDC transfer (native sends,
 * ERC-20 transfers, mints, burns) at 18 decimals. Source:
 * https://docs.arc.io/arc/references/usdc-system-events.md
 */
export const SYSTEM_EMITTER = '0xffffFFFfFFffffffffffffffFfFFFfffFFFfFFfE' as const

export const shortAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

/** 6-decimal USDC raw amount to a display string: grouped, at least 2 decimals. */
export function displayUsdc(raw: bigint): string {
  const [whole, frac = ''] = formatUsdc(raw).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${frac.padEnd(2, '0')}`
}
