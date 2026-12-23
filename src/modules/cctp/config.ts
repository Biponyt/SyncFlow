/**
 * CCTP V2 Bridge module configuration. Nothing here is shared with the Circle Gateway module.
 *
 * Every network is checked against the onchain facts registry (chain ID, CCTP domain, USDC
 * address) when this file loads, so a chain with missing facts fails loudly instead of
 * routing funds blindly. `key` is the chain identifier Circle's App Kit uses.
 */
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

// The Ethereum Sepolia public RPC in the facts list rate-limits browsers (HTTP 429 without CORS headers), so reads use PublicNode.
const ETH_SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com'

export interface CctpChain {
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

export const CCTP_CHAINS: readonly CctpChain[] = DEFS.map(([key, viem]) => {
  const fact = getChain(viem.id)
  const usdc = getUsdc(viem.id)
  if (!fact || !fact.isTestnet || usdc === undefined || fact.cctpDomain === undefined) {
    throw new Error(`CCTP: chain ${key} (${viem.id}) is missing testnet, USDC, or CCTP domain facts`)
  }
  return { key, chainId: viem.id, name: fact.name, domain: fact.cctpDomain, usdc: usdc.address as Address, rpcUrl: viem.id === 11155111 ? ETH_SEPOLIA_RPC : fact.rpcUrls[0], viem }
})

export const CCTP_DEFAULT_FROM = 'Arc_Testnet'
export const CCTP_DEFAULT_TO = 'Base_Sepolia'

/** Circle's public CCTP attestation API (testnet sandbox). Allows browser requests. */
export const IRIS_API = 'https://iris-api-sandbox.circle.com'

export function cctpChain(key: string): CctpChain {
  const found = CCTP_CHAINS.find((c) => c.key === key)
  if (!found) throw new Error(`CCTP: unsupported chain ${key}`)
  return found
}

export const cctpChainName = (key: string) => CCTP_CHAINS.find((c) => c.key === key)?.name ?? key

export const cctpTxUrl = (key: string, hash: string) => buildTxExplorerUrl(cctpChain(key).chainId, hash)

const clients = new Map<string, PublicClient>()

/** Read-only client for onchain status checks, independent of the connected wallet's network. */
export function cctpClient(key: string): PublicClient {
  const existing = clients.get(key)
  if (existing) return existing
  const c = cctpChain(key)
  const client = createPublicClient({ chain: c.viem, transport: http(c.rpcUrl) }) as PublicClient
  clients.set(key, client)
  return client
}
