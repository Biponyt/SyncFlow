import { useState } from 'react'
import { Check, Copy, ExternalLink, Loader2, LogOut, Moon, Sun, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useDisconnect } from 'wagmi'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useTheme } from '@/hooks/useTheme'
import { addressUrl, ARC_CHAIN } from '@/lib/chain'
import { GasStatus } from '../GasStatus'
import { NetworkStatusCard } from '../NetworkStatusCard'
import { useWalletModal } from '../WalletModal'

function WalletCard() {
  const net = useArcNetwork()
  const wallet = useWalletModal()
  const { disconnect } = useDisconnect()
  const [copied, setCopied] = useState(false)
  const connecting = net.status === 'connecting' || net.status === 'reconnecting'

  const copy = async () => {
    if (!net.address) return
    try {
      await navigator.clipboard.writeText(net.address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Could not copy the address.')
    }
  }

  return (
    <section className="card p-5" aria-label="Wallet">
      <h2 className="display text-base font-semibold">Wallet</h2>
      {net.isConnected ? (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-3">
            {net.connectorIcon ? (
              <img src={net.connectorIcon} alt="" className="size-10 rounded-xl" />
            ) : (
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--surface-muted)]">
                <Wallet className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold">{net.connectorName}</p>
              <p className="text-xs text-[var(--muted)]">{net.wrongChain ? 'On another network' : `Connected to ${ARC_CHAIN.name}`}</p>
            </div>
          </div>
          <p className="mono break-all rounded-xl border border-[var(--border)] bg-[var(--field)] p-3 text-xs">{net.address}</p>
          {net.wrongChain && (
            <button type="button" className="btn btn-primary w-full" onClick={net.switchToArc} disabled={net.switching}>
              {net.switching ? <Loader2 className="size-4 animate-spin" /> : null}
              Switch to {ARC_CHAIN.name}
            </button>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-ghost !px-2 text-xs" onClick={() => void copy()}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy'}
            </button>
            <a className="btn btn-ghost !px-2 text-xs" href={addressUrl(net.address ?? '')} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" /> Explorer
            </a>
            <button type="button" className="btn btn-ghost !px-2 text-xs" onClick={() => disconnect()}>
              <LogOut className="size-4" /> Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-[var(--muted)]">Connect MetaMask, Rabby, OKX, Trust, Coinbase Wallet or any WalletConnect wallet.</p>
          <button type="button" className="btn btn-primary w-full" onClick={wallet.open} disabled={connecting}>
            {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
            {connecting ? 'Connecting…' : 'Connect wallet'}
          </button>
        </div>
      )}
    </section>
  )
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme()
  return (
    <section className="card p-5" aria-label="Appearance">
      <h2 className="display text-base font-semibold">Appearance</h2>
      <p className="mb-3 text-sm text-[var(--muted)]">Your choice is saved on this device.</p>
      <div className="seg flex w-full" role="group" aria-label="Theme">
        <button type="button" className="seg-btn flex flex-1 items-center justify-center gap-2" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
          <Sun className="size-4" /> Light
        </button>
        <button type="button" className="seg-btn flex flex-1 items-center justify-center gap-2" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
          <Moon className="size-4" /> Dark
        </button>
      </div>
    </section>
  )
}

/** Wallet details, Arc Testnet status, gas and sponsorship status, and the theme switch. */
export function NetworkPage() {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="space-y-4">
        <WalletCard />
        <AppearanceCard />
        <NetworkStatusCard />
      </div>
      <GasStatus />
    </div>
  )
}
