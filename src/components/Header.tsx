import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, Loader2, LogOut, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useDisconnect } from 'wagmi'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { addressUrl, ARC_CHAIN } from '@/lib/chain'
import { shortAddress } from '@/lib/format'
import { useWalletModal } from './WalletModal'

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#122d45" />
        <path d="M8 12.5h11.5a3.5 3.5 0 0 1 0 7H12.5a3.5 3.5 0 0 0 0 7" stroke="#acc6e9" strokeWidth="2.4" strokeLinecap="round" transform="translate(0 -3.5)" />
        <circle cx="23.5" cy="9" r="2" fill="#fffcf7" />
      </svg>
      <span className="display text-xl font-bold">SyncFlow</span>
    </div>
  )
}

export function Header() {
  const net = useArcNetwork()
  const wallet = useWalletModal()
  const { disconnect } = useDisconnect()
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menu])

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
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pb-2 pt-5 sm:px-6">
      <Logo />

      <div className="flex items-center gap-2">
        {net.isConnected && (
          <button
            type="button"
            onClick={net.wrongChain ? net.switchToArc : undefined}
            disabled={!net.wrongChain || net.switching}
            className={`hidden min-h-[40px] items-center gap-2 rounded-full border px-3 text-xs font-semibold sm:inline-flex ${
              net.wrongChain ? 'border-[rgba(154,98,0,0.4)] bg-[rgba(255,196,77,0.18)] text-[var(--warn)]' : 'border-[var(--border)] bg-white/70'
            }`}
            title={net.wrongChain ? 'Switch to Arc Testnet' : 'Connected to Arc Testnet'}
          >
            {net.wrongChain ? <AlertTriangle className="size-3.5" /> : <span className="size-2 rounded-full bg-[var(--success)]" />}
            {net.wrongChain ? (net.switching ? 'Switching…' : 'Wrong network: switch') : ARC_CHAIN.name}
          </button>
        )}

        {!net.isConnected ? (
          <button type="button" className="btn btn-primary" onClick={wallet.open} disabled={connecting}>
            {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
            {connecting ? 'Connecting…' : 'Connect wallet'}
          </button>
        ) : (
          <div className="relative" ref={ref}>
            <button
              type="button"
              className="btn btn-ghost gap-2"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              {net.connectorIcon ? (
                <img src={net.connectorIcon} alt="" className="size-5 rounded-md" />
              ) : (
                <span className="size-2 rounded-full bg-[var(--success)]" aria-hidden="true" />
              )}
              <span className="mono text-xs">{shortAddress(net.address ?? '')}</span>
              <ChevronDown className="size-3.5" />
            </button>
            {menu && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-[var(--border)] bg-white p-1.5 shadow-xl"
              >
                <div className="px-3 pb-2 pt-2">
                  <p className="label">Connected with {net.connectorName}</p>
                  <p className="mono mt-1 break-all text-[11px] text-[var(--ink-2)]">{net.address}</p>
                </div>
                <MenuItem onClick={() => void copy()} icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}>
                  {copied ? 'Copied' : 'Copy address'}
                </MenuItem>
                <a
                  role="menuitem"
                  href={addressUrl(net.address ?? '')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm hover:bg-black/5"
                >
                  <ExternalLink className="size-4" /> View on explorer
                </a>
                <MenuItem
                  onClick={() => {
                    disconnect()
                    setMenu(false)
                  }}
                  icon={<LogOut className="size-4" />}
                >
                  Disconnect
                </MenuItem>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  )
}

function MenuItem({ children, icon, onClick }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm hover:bg-black/5"
    >
      {icon}
      {children}
    </button>
  )
}
