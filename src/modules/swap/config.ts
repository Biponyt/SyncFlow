import { createPublicClient, http, type Address, type PublicClient } from 'viem'
import { arcTestnet } from 'viem/chains'
import { buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'

/** Circle Swap runs on Arc Testnet only. */
export const SWAP_CHAIN = 'Arc_Testnet'
export const SWAP_CHAIN_ID = arcTestnet.id
export const SWAP_CHAIN_NAME = requireChain(SWAP_CHAIN_ID).name

export type SwapSymbol = 'USDC' | 'EURC' | 'cirBTC'

export interface SwapToken {
  symbol: SwapSymbol
  /** The alias the Circle App Kit expects for this token. */
  kitSymbol: 'USDC' | 'EURC' | 'CIRBTC'
  name: string
  address: Address
  decimals: number
}

const usdc = getUsdc(SWAP_CHAIN_ID)
if (!usdc) throw new Error('USDC is not configured for Arc Testnet')

/**
 * Arc Testnet tokens that Circle Swap accepts.
 * - USDC: the Arc USDC contract from the verified chain facts.
 * - EURC: Circle's Arc Testnet EURC (matches docs.arc.io contract addresses and the App Kit chain definition).
 * - cirBTC: the token address returned by Circle's own swap route for Arc Testnet; its on-chain symbol() is "cirBTC" and decimals() is 8.
 * Whether a pair can actually be swapped is decided by a live quote, never assumed from this list.
 */
export const SWAP_TOKENS: readonly SwapToken[] = [
  { symbol: 'USDC', kitSymbol: 'USDC', name: 'USD Coin', address: usdc.address as Address, decimals: usdc.decimals },
  { symbol: 'EURC', kitSymbol: 'EURC', name: 'Euro Coin', address: '0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a', decimals: 6 },
  { symbol: 'cirBTC', kitSymbol: 'CIRBTC', name: 'Circle Bitcoin', address: '0xf0C4a4CE82A5746AbAAd9425360Ab04fbBA432BF', decimals: 8 },
]

export const swapToken = (symbol: string): SwapToken => {
  const t = SWAP_TOKENS.find((x) => x.symbol === symbol)
  if (!t) throw new Error(`Unsupported swap token: ${symbol}`)
  return t
}

export const SLIPPAGE_PRESETS_BPS = [50, 100, 300] as const
export const SWAP_DEFAULT_SLIPPAGE_BPS = 100
/** Held back from a "Max" USDC swap, because Arc network fees are also paid in USDC. */
export const SWAP_FEE_RESERVE_USDC = 250_000n

export const swapTxUrl = (hash: string) => buildTxExplorerUrl(SWAP_CHAIN_ID, hash)
export const SWAP_EXPLORER_BASE = requireChain(SWAP_CHAIN_ID).explorerBase

let client: PublicClient | undefined
/** Read-only Arc Testnet client for balances and receipts. */
export function swapClient(): PublicClient {
  client ??= createPublicClient({ chain: arcTestnet, transport: http(requireChain(SWAP_CHAIN_ID).rpcUrls[0]) }) as PublicClient
  return client
}

/** Keeps digits and one decimal point, limited to the token's decimals. */
export function cleanAmount(value: string, decimals: number): string {
  const cleaned = value.replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  if (rest.length === 0) return whole
  return `${whole}.${rest.join('').slice(0, decimals)}`
}
