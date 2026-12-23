import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useWalletModal } from './WalletModal'

interface GateButtonProps {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  className?: string
}

/** Primary action that first walks the user through connecting and switching to Arc Testnet. */
export function GateButton({ children, onClick, disabled, className = '' }: GateButtonProps) {
  const { isConnected, status, wrongChain, switching, switchToArc } = useArcNetwork()
  const wallet = useWalletModal()
  const base = `btn btn-primary w-full ${className}`

  if (!isConnected) {
    const connecting = status === 'connecting' || status === 'reconnecting'
    return (
      <button type="button" className={base} onClick={wallet.open} disabled={connecting}>
        {connecting ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Connecting…
          </>
        ) : (
          'Connect wallet'
        )}
      </button>
    )
  }

  if (wrongChain) {
    return (
      <button type="button" className={base} onClick={switchToArc} disabled={switching}>
        {switching ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Switching…
          </>
        ) : (
          'Switch to Arc Testnet'
        )}
      </button>
    )
  }

  return (
    <button type="button" className={base} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}
