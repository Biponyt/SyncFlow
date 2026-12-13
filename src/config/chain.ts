/**
 * Network config for SyncFlow. Everything chain-specific lives here, so it is easy to edit.
 * Verify these values at docs.arc.network if anything fails.
 */
import { defineChain } from 'viem'
import { arcTestnet } from 'viem/chains'
import { requireChain } from '@/onchain-facts'

export const ARC_CHAIN_ID = 5042002 as const
export const CHAIN_NAME = 'Arc Testnet'
export const VERIFY_NOTE = 'Verify these values at docs.arc.network if anything fails.'

// Values come from Arc Studio's onchain facts registry (the endpoints it verified live).
// `https://rpc.testnet.arc.network` did not answer when this project was built, so the
// registry's RPC and explorer are used instead. Change them here if you need to.
const facts = requireChain(ARC_CHAIN_ID)

/** Add a second RPC URL here (or set VITE_ARC_RPC_URL_2). Order = priority; failures fall through. */
const EXTRA_RPC_URLS: string[] = []

export const RPC_URLS: string[] = Array.from(
  new Set(
    [import.meta.env.VITE_ARC_RPC_URL || facts.rpcUrls[0], import.meta.env.VITE_ARC_RPC_URL_2, ...EXTRA_RPC_URLS].filter(
      (url): url is string => Boolean(url),
    ),
  ),
)

export const EXPLORER_URL = facts.explorerBase
/** Blockscout-style explorer API, used first by the History page. */
export const EXPLORER_API_URL = `${EXPLORER_URL}/api`

/** Native currency is USDC with 18 decimals (the ERC-20 view of the same funds has 6). */
export const arcChain = defineChain({
  id: ARC_CHAIN_ID,
  name: CHAIN_NAME,
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: { default: { http: RPC_URLS } },
  blockExplorers: { default: { name: 'Arc Explorer', url: EXPLORER_URL, apiUrl: EXPLORER_API_URL } },
  contracts: arcTestnet.contracts, // multicall3, enables batched reads
  testnet: true,
})
