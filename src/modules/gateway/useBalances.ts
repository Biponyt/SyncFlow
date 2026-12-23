import { erc20Abi, type Address } from 'viem'
import { useQuery } from '@tanstack/react-query'
import { parseUsdc } from '@/onchain-money'
import { getGatewayKit } from './circle'
import { GATEWAY_CHAINS, gatewayChain, gatewayClient, gatewayWalletAbi } from './config'

export interface GatewayBalances {
  /** Total confirmed unified USDC balance, raw 6-decimal units. */
  total: bigint
  /** Confirmed balance per supported chain key, raw 6-decimal units. */
  perChain: Record<string, bigint>
}

/** Confirmed unified USDC balance for a wallet, read from Circle Gateway through App Kit. */
export function useGatewayBalances(address: Address | undefined) {
  return useQuery({
    queryKey: ['gateway-balances', address],
    enabled: Boolean(address),
    refetchInterval: 20_000,
    retry: 1,
    queryFn: async (): Promise<GatewayBalances> => {
      const kit = await getGatewayKit()
      const res = await kit.unifiedBalance.getBalances({
        sources: { address: address as string },
        networkType: 'testnet',
      })
      const perChain: Record<string, bigint> = {}
      for (const account of res.breakdown) {
        for (const row of account.breakdown) {
          const key = String(row.chain)
          if (!GATEWAY_CHAINS.some((c) => c.key === key)) continue
          perChain[key] = (perChain[key] ?? 0n) + parseUsdc(row.confirmedBalance)
        }
      }
      return { total: Object.values(perChain).reduce((a, b) => a + b, 0n), perChain }
    },
  })
}

/** The wallet's ERC-20 USDC balance on a Gateway network, read straight from that chain. */
export function useGatewayWalletUsdc(chainKey: string, address: Address | undefined) {
  return useQuery({
    queryKey: ['gateway-wallet-usdc', chainKey, address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: () =>
      gatewayClient(chainKey).readContract({
        address: gatewayChain(chainKey).usdc,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [address as Address],
      }),
  })
}

export interface GatewayNetworkInfo {
  /** Gateway domain ID from Circle's App Kit chain definition. */
  domain?: number
  /** Gateway Wallet contract (holds deposits). */
  wallet?: Address
  /** Gateway Minter contract (mints on spend). */
  minter?: Address
}

interface GatewayDef {
  chain: string
  gateway?: { domain?: number; contracts?: { v1?: { wallet?: string; minter?: string } } }
}

/** Gateway domains and verified contract addresses straight from Circle's App Kit. */
export function useGatewayNetworks() {
  return useQuery({
    queryKey: ['gateway-networks'],
    staleTime: Infinity,
    retry: 1,
    queryFn: async (): Promise<Record<string, GatewayNetworkInfo>> => {
      const kit = await getGatewayKit()
      const defs = kit.getSupportedChains() as unknown as GatewayDef[]
      const out: Record<string, GatewayNetworkInfo> = {}
      for (const c of GATEWAY_CHAINS) {
        const gw = defs.find((d) => d.chain === c.key)?.gateway
        out[c.key] = { domain: gw?.domain, wallet: gw?.contracts?.v1?.wallet as Address | undefined, minter: gw?.contracts?.v1?.minter as Address | undefined }
      }
      return out
    },
  })
}

export interface PendingWithdrawal {
  amount: bigint
  unlockBlock: bigint
  currentBlock: bigint
  ready: boolean
}

/** Withdrawals the wallet has started, read from each Gateway Wallet contract. */
export function usePendingWithdrawals(address: Address | undefined, networks: Record<string, GatewayNetworkInfo> | undefined) {
  return useQuery({
    queryKey: ['gateway-pending-withdrawals', address, Boolean(networks)],
    enabled: Boolean(address && networks),
    refetchInterval: 30_000,
    retry: 1,
    queryFn: async (): Promise<Record<string, PendingWithdrawal>> => {
      const entries = await Promise.all(
        GATEWAY_CHAINS.map(async (c) => {
          const wallet = networks?.[c.key]?.wallet
          if (!wallet) return null
          const client = gatewayClient(c.key)
          const args = [c.usdc, address as Address] as const
          const [amount, unlockBlock, currentBlock] = await Promise.all([
            client.readContract({ address: wallet, abi: gatewayWalletAbi, functionName: 'withdrawingBalance', args }),
            client.readContract({ address: wallet, abi: gatewayWalletAbi, functionName: 'withdrawalBlock', args }),
            client.getBlockNumber(),
          ])
          if (amount === 0n) return null
          return [c.key, { amount, unlockBlock, currentBlock, ready: currentBlock >= unlockBlock }] as const
        }),
      )
      return Object.fromEntries(entries.filter((e): e is NonNullable<typeof e> => e !== null))
    },
  })
}
