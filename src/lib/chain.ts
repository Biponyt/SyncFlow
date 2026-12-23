import { arcTestnet } from 'viem/chains'
import type { Address } from 'viem'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'

export const ARC_CHAIN_ID = arcTestnet.id
export const ARC_CHAIN = requireChain(ARC_CHAIN_ID)

const usdcFact = getUsdc(ARC_CHAIN_ID)
if (!usdcFact) throw new Error('USDC is not configured for Arc Testnet')

export const USDC_ADDRESS = usdcFact.address as Address
export const USDC_DECIMALS_ARC = usdcFact.decimals

/** SyncFlowSplit contract address, set in .env after deployment. */
const rawSplit = (import.meta.env.VITE_SYNCFLOW_SPLIT_ADDRESS as string | undefined)?.trim()
export const SPLIT_ADDRESS = (rawSplit && /^0x[0-9a-fA-F]{40}$/.test(rawSplit) ? rawSplit : undefined) as
  | Address
  | undefined

export const txUrl = (hash: string) => buildTxExplorerUrl(ARC_CHAIN_ID, hash)
export const addressUrl = (address: string) => buildAddressExplorerUrl(ARC_CHAIN_ID, address)
export const EXPLORER_BASE = ARC_CHAIN.explorerBase

/** Small amount of the shared USDC pool kept back by "Max" so the network fee can still be paid. */
export const FEE_RESERVE_RAW = 50_000n
