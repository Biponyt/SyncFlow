import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi'
import { ARC_CHAIN_ID, CHAIN_NAME } from '@/config/chain'
import { shortAddress } from '@/lib/format'

/** Switches the wallet to Arc Testnet (wagmi falls back to wallet_addEthereumChain if the wallet doesn't know it). */
export function useEnsureArc() {
  const { switchChain, isPending } = useSwitchChain()
  const switchToArc = () =>
    switchChain(
      { chainId: ARC_CHAIN_ID },
      { onError: () => toast.error(`Could not switch to ${CHAIN_NAME}. Add it manually in your wallet.`) },
    )
  return { switchToArc, isSwitching: isPending }
}

export function Header() {
  const { address, isConnected, chainId } = useAccount()
  const { connectors, connect, isPending } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchToArc } = useEnsureArc()
  const prompted = useRef<string | null>(null)

  const wrongNetwork = isConnected && chainId !== ARC_CHAIN_ID

  // Auto-prompt once per connected account to add/switch to Arc Testnet.
  useEffect(() => {
    if (wrongNetwork && address && prompted.current !== address) {
      prompted.current = address
      switchToArc()
    }
  }, [wrongNetwork, address, switchToArc])

  const onConnect = () => {
    if (typeof window !== 'undefined' && !(window as { ethereum?: unknown }).ethereum) {
      toast.error('No browser wallet found. Install MetaMask and reload.')
      return
    }
    connect({ connector: connectors[0] })
  }

  return (
    <header className="sf-header">
      <h1 className="sf-logo">SyncFlow</h1>
      <div className="sf-header-right">
        <span className={`sf-badge ${wrongNetwork ? 'warn' : isConnected ? 'ok' : ''}`}>
          <span className="sf-dot" />
          {wrongNetwork ? 'Wrong network' : CHAIN_NAME}
        </span>
        {isConnected && address ? (
          <button className="sf-btn ghost" onClick={() => disconnect()} title="Disconnect">
            {shortAddress(address)}
          </button>
        ) : (
          <button className="sf-btn primary" onClick={onConnect} disabled={isPending}>
            {isPending ? 'Connecting…' : 'Connect Wallet'}
          </button>
        )}
      </div>
    </header>
  )
}
