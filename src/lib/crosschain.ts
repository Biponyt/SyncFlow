import { createPublicClient, http, type Address, type Chain, type PublicClient } from 'viem'
import {
  arbitrumSepolia,
  arcTestnet,
  avalancheFuji,
  baseSepolia,
  optimismSepolia,
  polygonAmoy,
  sepolia,
  unichainSepolia,
} from 'viem/chains'
import { buildTxExplorerUrl, getChain, getUsdc } from '@/onchain-facts'

/**
 * Testnets used for CCTP V2 and Gateway transfers. Each entry is checked against the
 * onchain facts registry (chain ID, CCTP domain, USDC address) when this module loads,
 * so a chain with missing facts fails loudly instead of routing funds blindly.
 * `key` is the identifier Circle's App Kit uses for the chain.
 */
export interface XChain {
  key: string
  chainId: number
  name: string
  /** CCTP domain ID. */
  domain: number
  usdc: Address
  rpcUrl: string
  viem: Chain
}

const DEFS: ReadonlyArray<readonly [string, Chain]> = [
  ['Arc_Testnet', arcTestnet],
  ['Ethereum_Sepolia', sepolia],
  ['Base_Sepolia', baseSepolia],
  ['Arbitrum_Sepolia', arbitrumSepolia],
  ['Avalanche_Fuji', avalancheFuji],
  ['Optimism_Sepolia', optimismSepolia],
  ['Polygon_Amoy_Testnet', polygonAmoy],
  ['Unichain_Sepolia', unichainSepolia],
]

export const XCHAINS: readonly XChain[] = DEFS.map(([key, viem]) => {
  const fact = getChain(viem.id)
  const usdc = getUsdc(viem.id)
  if (!fact || !fact.isTestnet || usdc === undefined || fact.cctpDomain === undefined) {
    throw new Error(`Chain ${key} (${viem.id}) is missing testnet, USDC, or CCTP domain facts`)
  }
  return {
    key,
    chainId: viem.id,
    name: fact.name,
    domain: fact.cctpDomain,
    usdc: usdc.address as Address,
    rpcUrl: fact.rpcUrls[0],
    viem,
  }
})

export const ARC_KEY = 'Arc_Testnet'

export function xchain(key: string): XChain {
  const found = XCHAINS.find((c) => c.key === key)
  if (!found) throw new Error(`Unsupported chain: ${key}`)
  return found
}

export const xchainName = (key: string) => XCHAINS.find((c) => c.key === key)?.name ?? key

export const txUrlFor = (key: string, hash: string) => buildTxExplorerUrl(xchain(key).chainId, hash)

const clients = new Map<string, PublicClient>()

/** Read-only client for onchain status checks, independent of the connected wallet's network. */
export function publicClientFor(key: string): PublicClient {
  const existing = clients.get(key)
  if (existing) return existing
  const c = xchain(key)
  const client = createPublicClient({ chain: c.viem, transport: http(c.rpcUrl) }) as PublicClient
  clients.set(key, client)
  return client
}
