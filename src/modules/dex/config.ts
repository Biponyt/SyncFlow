import { createPublicClient, http, type Address, type PublicClient } from 'viem'
import { arcTestnet } from 'viem/chains'
import { buildTxExplorerUrl, getUsdc, requireChain } from '@/onchain-facts'

/** Every executable trade in this module runs on Arc Testnet and nowhere else. */
export const DEX_CHAIN = 'Arc_Testnet'
export const DEX_CHAIN_ID = arcTestnet.id
export const DEX_CHAIN_NAME = requireChain(DEX_CHAIN_ID).name

export type DexSymbol = 'USDC' | 'EURC' | 'cirBTC'

export interface DexToken {
  symbol: DexSymbol
  /** The alias Circle's App Kit expects for this token. */
  kitSymbol: 'USDC' | 'EURC' | 'CIRBTC'
  name: string
  address: Address
  decimals: number
}

const usdc = getUsdc(DEX_CHAIN_ID)
if (!usdc) throw new Error('USDC is not configured for Arc Testnet')

/**
 * Arc Testnet tokens that Circle's swap service accepts (verified on-chain by symbol() and decimals()):
 * USDC from the chain facts, EURC from docs.arc.io, cirBTC from the route Circle returns for Arc Testnet.
 * Whether a pair can be traded is decided by a live quote, never assumed from this list.
 */
export const DEX_TOKENS: readonly DexToken[] = [
  { symbol: 'USDC', kitSymbol: 'USDC', name: 'USD Coin (testnet)', address: usdc.address as Address, decimals: usdc.decimals },
  { symbol: 'EURC', kitSymbol: 'EURC', name: 'Euro Coin (testnet)', address: '0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a', decimals: 6 },
  { symbol: 'cirBTC', kitSymbol: 'CIRBTC', name: 'Circle Bitcoin (testnet)', address: '0xf0C4a4CE82A5746AbAAd9425360Ab04fbBA432BF', decimals: 8 },
]

export const dexToken = (symbol: string): DexToken => {
  const t = DEX_TOKENS.find((x) => x.symbol === symbol)
  if (!t) throw new Error(`Unsupported token: ${symbol}`)
  return t
}

/** The global market instrument whose price is shown next to an Arc Testnet pair. Reference only, never executable. */
export interface ReferenceLeg {
  asset: 'BTC' | 'EUR'
  /** Binance symbol of the leg, quoted in USDT. */
  binance: string
}

export interface ArcPair {
  id: string
  base: DexSymbol
  quote: DexSymbol
  /** Reference price = numerator / denominator, each priced in USD. A missing denominator means 1 USD. */
  numerator: ReferenceLeg
  denominator?: ReferenceLeg
  referenceLabel: string
}

const BTC: ReferenceLeg = { asset: 'BTC', binance: 'BTCUSDT' }
const EUR: ReferenceLeg = { asset: 'EUR', binance: 'EURUSDT' }

/** Pairs that can exist on Arc Testnet. Each side is only tradable when Circle returns a live route for it. */
export const ARC_PAIRS: readonly ArcPair[] = [
  { id: 'EURC/USDC', base: 'EURC', quote: 'USDC', numerator: EUR, referenceLabel: 'EUR/USD' },
  { id: 'cirBTC/USDC', base: 'cirBTC', quote: 'USDC', numerator: BTC, referenceLabel: 'BTC/USD' },
  { id: 'cirBTC/EURC', base: 'cirBTC', quote: 'EURC', numerator: BTC, denominator: EUR, referenceLabel: 'BTC/EUR' },
]

export const arcPair = (id: string): ArcPair => ARC_PAIRS.find((p) => p.id === id) ?? ARC_PAIRS[0]

export const SLIPPAGE_PRESETS_BPS = [50, 100, 300] as const
export const DEX_DEFAULT_SLIPPAGE_BPS = 100
/** Held back from a "Max" USDC trade, because Arc network fees are also paid in USDC. */
export const DEX_FEE_RESERVE_USDC = 250_000n

export const dexTxUrl = (hash: string) => buildTxExplorerUrl(DEX_CHAIN_ID, hash)
export const DEX_EXPLORER_BASE = requireChain(DEX_CHAIN_ID).explorerBase

let client: PublicClient | undefined
/** Read-only Arc Testnet client for balances and receipts. */
export function dexClient(): PublicClient {
  client ??= createPublicClient({ chain: arcTestnet, transport: http(requireChain(DEX_CHAIN_ID).rpcUrls[0]) }) as PublicClient
  return client
}

/** Keeps digits and one decimal point, limited to the token's decimals. */
export function cleanAmount(value: string, decimals: number): string {
  const cleaned = value.replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  if (rest.length === 0) return whole
  return `${whole}.${rest.join('').slice(0, decimals)}`
}
