import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, Loader2, LogOut, Sparkles, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useDisconnect } from 'wagmi'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { addressUrl, ARC_CHAIN } from '@/lib/chain'
import { shortAddress } from '@/lib/format'
import { Brand } from './shell/Sidebar'
import { ThemeToggle } from './shell/ThemeToggle'
import { useWalletModal } from './WalletModal'

interface HeaderProps {
  title: string
  subtitle: string
  onAssistant: () => void
}

/** Top bar: logo on phones, page title on larger screens, network, assistant, theme and wallet. */
export function Header({ title, subtitle, onAssistant }: HeaderProps) {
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
    <header className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
      <div className="sm:hidden">
        <span className="min-[390px]:hidden">
          <Brand compact />
        </span>
        <span className="hidden min-[390px]:block">
          <Brand hideSub />
        </span>
      </div>
      <div className="hidden min-w-0 sm:block">
        <h1 className="display truncate text-2xl font-bold leading-tight">{title}</h1>
        <p className="truncate text-sm text-[var(--muted)]">{subtitle}</p>
      </div>

      <div className="flex items-center gap-2">
        {net.isConnected && (
          <button
            type="button"
            onClick={net.wrongChain ? net.switchToArc : undefined}
            disabled={!net.wrongChain || net.switching}
            className={`hidden min-h-[40px] items-center gap-2 rounded-full border px-3 text-xs font-semibold md:inline-flex ${
              net.wrongChain ? 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)]' : 'border-[var(--border)] bg-[var(--success-bg)] text-[var(--success)]'
            }`}
            title={net.wrongChain ? 'Switch to Arc Testnet' : 'Connected to Arc Testnet'}
          >
            {net.wrongChain ? <AlertTriangle className="size-3.5" /> : <span className="size-2 rounded-full bg-[var(--success)]" />}
            {net.wrongChain ? (net.switching ? 'Switching…' : 'Wrong network: switch') : ARC_CHAIN.name}
          </button>
        )}

        <button
          type="button"
          onClick={onAssistant}
          aria-label="Open the Payment Assistant"
          className="hidden min-h-[40px] items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--field)] px-3.5 text-sm font-semibold text-[var(--ink-2)] transition hover:bg-[var(--hover)] sm:inline-flex"
        >
          <Sparkles className="size-4 text-[var(--accent-hover)]" />
          <span className="hidden xl:inline">Assistant</span>
        </button>
        <ThemeToggle />

        {!net.isConnected ? (
          <button type="button" className="btn btn-primary !min-h-[40px]" onClick={wallet.open} disabled={connecting}>
            {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
            {connecting ? 'Connecting…' : 'Connect wallet'}
          </button>
        ) : (
          <div className="relative" ref={ref}>
            <button
              type="button"
              className="btn btn-ghost !min-h-[40px] gap-2 !px-3"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            >
              {net.connectorIcon ? (
                <img src={net.connectorIcon} alt="" className="size-5 rounded-md" />
              ) : (
                <span className="size-2 rounded-full bg-[var(--success)]" aria-hidden="true" />
              )}
              <span className="mono whitespace-nowrap text-xs">{shortAddress(net.address ?? '')}</span>
              <ChevronDown className="size-3.5" />
            </button>
            {menu && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-[var(--shadow-pop)]"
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
                  className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm hover:bg-[var(--hover)]"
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
      className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm hover:bg-[var(--hover)]"
    >
      {icon}
      {children}
    </button>
  )
}
