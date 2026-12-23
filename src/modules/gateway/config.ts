/**
 * Circle Gateway module configuration. Nothing here is shared with the CCTP V2 Bridge module.
 *
 * Every network is checked against the onchain facts registry (testnet flag, USDC address)
 * when this file loads. Gateway domains and contract addresses come from Circle's App Kit
 * chain definitions at runtime (see useNetworkInfo), never from values typed here.
 */
import { createPublicClient, http, parseAbi, type Address, type Chain, type PublicClient } from 'viem'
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
import { buildAddressExplorerUrl, buildTxExplorerUrl, getChain, getUsdc } from '@/onchain-facts'

// The Ethereum Sepolia public RPC in the facts list rate-limits browsers (HTTP 429 without CORS headers), so reads use PublicNode.
const ETH_SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com'

export interface GatewayChain {
  key: string
  chainId: number
  name: string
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

export const GATEWAY_CHAINS: readonly GatewayChain[] = DEFS.map(([key, viem]) => {
  const fact = getChain(viem.id)
  const usdc = getUsdc(viem.id)
  if (!fact || !fact.isTestnet || usdc === undefined) {
    throw new Error(`Gateway: chain ${key} (${viem.id}) is missing testnet or USDC facts`)
  }
  return { key, chainId: viem.id, name: fact.name, usdc: usdc.address as Address, rpcUrl: viem.id === 11155111 ? ETH_SEPOLIA_RPC : fact.rpcUrls[0], viem }
})

export const GATEWAY_DEFAULT_CHAIN = 'Arc_Testnet'
export const GATEWAY_DEFAULT_DEST = 'Base_Sepolia'

/** Circle's public Gateway API (testnet). Allows browser requests. */
export const GATEWAY_API = 'https://gateway-api-testnet.circle.com'

/** Read functions on the Gateway Wallet contract, used to show pending withdrawals. */
export const gatewayWalletAbi = parseAbi([
  'function withdrawingBalance(address token, address depositor) view returns (uint256)',
  'function withdrawalBlock(address token, address depositor) view returns (uint256)',
])

export function gatewayChain(key: string): GatewayChain {
  const found = GATEWAY_CHAINS.find((c) => c.key === key)
  if (!found) throw new Error(`Gateway: unsupported chain ${key}`)
  return found
}

export const gatewayChainName = (key: string) => GATEWAY_CHAINS.find((c) => c.key === key)?.name ?? key

export const gatewayTxUrl = (key: string, hash: string) => buildTxExplorerUrl(gatewayChain(key).chainId, hash)
export const gatewayAddressUrl = (key: string, address: string) => buildAddressExplorerUrl(gatewayChain(key).chainId, address)

const clients = new Map<string, PublicClient>()

/** Read-only client for onchain status checks, independent of the connected wallet's network. */
export function gatewayClient(key: string): PublicClient {
  const existing = clients.get(key)
  if (existing) return existing
  const c = gatewayChain(key)
  const client = createPublicClient({ chain: c.viem, transport: http(c.rpcUrl) }) as PublicClient
  clients.set(key, client)
  return client
}
