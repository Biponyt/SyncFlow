import { useQuery } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { useAccount, usePublicClient } from 'wagmi'
import { ARC_CHAIN_ID, USDC_ADDRESS } from '@/lib/chain'

export type NetworkHealth = 'healthy' | 'delayed' | 'down'

export interface NetworkStatus {
  health: NetworkHealth
  block: bigint
  /** Seconds since the latest block. */
  ageSec: number
  /** Native (18 decimal) price per gas unit. */
  gasPrice: bigint
  /** Estimated fee for a USDC transfer, in native 18 decimals. Only when a wallet is connected and funded. */
  transferFee?: bigint
}

/** A block older than this means the network is not producing blocks normally. */
const DELAYED_AFTER_SEC = 30

/** Read-only Arc Testnet health: latest block, gas price, and (when possible) a live transfer fee estimate. */
export function useNetworkStatus() {
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { address } = useAccount()

  return useQuery({
    queryKey: ['arc-network-status', address],
    enabled: Boolean(client),
    refetchInterval: 12_000,
    retry: 1,
    queryFn: async (): Promise<NetworkStatus> => {
      if (!client) throw new Error('No Arc Testnet client')
      const [block, gasPrice] = await Promise.all([client.getBlock(), client.getGasPrice()])
      const ageSec = Math.max(0, Math.round(Date.now() / 1000 - Number(block.timestamp)))

      let transferFee: bigint | undefined
      if (address) {
        try {
          // A real estimate from the node: moving 1 base unit of USDC to yourself.
          const gas = await client.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'transfer', args: [address, 1n], account: address })
          transferFee = gas * gasPrice
        } catch {
          // No estimate (for example an empty wallet): the card shows the gas price only.
        }
      }

      return { health: ageSec > DELAYED_AFTER_SEC ? 'delayed' : 'healthy', block: block.number, ageSec, gasPrice, transferFee }
    },
  })
}
