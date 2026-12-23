import { toast } from 'sonner'
import { useAccount, useSwitchChain } from 'wagmi'
import { ARC_CHAIN_ID } from '@/lib/chain'

/** Connection and network state for Arc Testnet, plus a one-tap switch. */
export function useArcNetwork() {
  const { address, isConnected, status, chainId, connector } = useAccount()
  const { switchChain, isPending } = useSwitchChain()

  const wrongChain = isConnected && chainId !== ARC_CHAIN_ID

  const switchToArc = () =>
    switchChain(
      { chainId: ARC_CHAIN_ID },
      {
        onError: () =>
          toast.error('Could not switch networks. Add Arc Testnet in your wallet and try again.'),
      },
    )

  return {
    address,
    isConnected,
    status,
    chainId,
    connectorName: connector?.name,
    connectorIcon: connector?.icon,
    wrongChain,
    onArc: isConnected && !wrongChain,
    switching: isPending,
    switchToArc,
  }
}
