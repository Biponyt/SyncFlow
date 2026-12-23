import { Loader2, LogOut, Wallet } from 'lucide-react'
import { useDisconnect } from 'wagmi'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { ARC_CHAIN } from '@/lib/chain'
import { shortAddress } from '@/lib/format'
import { useWalletModal } from '../WalletModal'
import { NAV_ITEMS, type View } from './nav'

/** The logo mark and name. Used by the sidebar and by the mobile top bar. */
export function Brand({ compact = false, hideSub = false }: { compact?: boolean; hideSub?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/logo.svg" alt="" width={40} height={40} className="size-10 shrink-0" />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="display text-lg font-bold">SyncFlow</p>
          {!hideSub && <p className="text-[11px] text-[var(--subtle)]">{ARC_CHAIN.name}</p>}
        </div>
      )}
    </div>
  )
}

/**
 * Fixed left navigation. Full width from 1024px, an icon rail from 640px, hidden on phones
 * (the bottom bar takes over there).
 */
export function Sidebar({ view, onView }: { view: View; onView: (v: View) => void }) {
  const net = useArcNetwork()
  const wallet = useWalletModal()
  const { disconnect } = useDisconnect()
  const connecting = net.status === 'connecting' || net.status === 'reconnecting'

  const state = connecting
    ? { text: 'Connecting…', dot: 'bg-[var(--warn)]' }
    : !net.isConnected
      ? { text: 'Not connected', dot: 'bg-[var(--subtle)]' }
      : net.wrongChain
        ? { text: 'Wrong network', dot: 'bg-[var(--warn)]' }
        : { text: `Connected to ${ARC_CHAIN.name}`, dot: 'bg-[var(--success)]' }

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col border-r border-[var(--border)] bg-[var(--sidebar)] sm:flex lg:w-[264px]"
      aria-label="Main navigation"
    >
      <div className="flex h-[76px] items-center justify-center px-3 lg:justify-start lg:px-5">
        <div className="lg:hidden">
          <Brand compact />
        </div>
        <div className="hidden lg:block">
          <Brand />
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2 lg:px-3">
        {NAV_ITEMS.map(({ id, label, sub, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className="nav-item justify-center lg:justify-start"
            aria-current={view === id ? 'page' : undefined}
            title={label}
            onClick={() => onView(id)}
          >
            <Icon className="nav-icon size-5 shrink-0" />
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate text-sm font-semibold leading-tight">{label}</span>
              <span className="block truncate text-[11px] font-normal leading-tight text-[var(--subtle)]">{sub}</span>
            </span>
            <span className="sr-only lg:hidden">{label}</span>
          </button>
        ))}
      </nav>

      <div className="space-y-3 border-t border-[var(--border)] p-3 lg:p-4">
        <p className="flex items-center justify-center gap-2 text-xs text-[var(--muted)] lg:justify-start" title={state.text}>
          <span className={`size-2 shrink-0 rounded-full ${state.dot}`} />
          <span className="hidden truncate lg:inline">{state.text}</span>
        </p>

        {net.isConnected ? (
          <>
            <div className="flex items-center justify-center gap-2.5 lg:justify-start">
              {net.connectorIcon ? (
                <img src={net.connectorIcon} alt="" className="size-8 shrink-0 rounded-lg" />
              ) : (
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)]">
                  <Wallet className="size-4" />
                </span>
              )}
              <div className="hidden min-w-0 lg:block">
                <p className="mono truncate text-xs font-semibold">{shortAddress(net.address ?? '')}</p>
                <p className="truncate text-[11px] text-[var(--subtle)]">{net.connectorName}</p>
              </div>
            </div>
            <button type="button" className="btn btn-ghost w-full !min-h-[40px]" onClick={() => disconnect()} aria-label="Disconnect wallet">
              <LogOut className="size-4" />
              <span className="hidden lg:inline">Disconnect</span>
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary w-full !min-h-[40px]" onClick={wallet.open} disabled={connecting} aria-label="Connect wallet">
            {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
            <span className="hidden lg:inline">{connecting ? 'Connecting…' : 'Connect wallet'}</span>
          </button>
        )}
      </div>
    </aside>
  )
}
