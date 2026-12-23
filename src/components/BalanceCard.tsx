import { AlertTriangle, ArrowDownLeft, ArrowUpRight, History, Loader2, ScanLine, Split, Wallet, type LucideIcon } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useAnalyticsData } from '@/hooks/useAnalyticsData'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { ARC_CHAIN } from '@/lib/chain'
import { change24h } from '@/lib/chartData'
import { formatUsdcDisplay } from '@/lib/format'
import { useWalletModal } from './WalletModal'

export type QuickAction = 'send' | 'receive' | 'split' | 'scan' | 'history'

interface BalanceCardProps {
  /** Highlights one tile (the reference shows Send selected on the dashboard). */
  active?: QuickAction
  onAction: (action: QuickAction) => void
}

const ACTIONS: { id: QuickAction; label: string; icon: LucideIcon }[] = [
  { id: 'send', label: 'Send', icon: ArrowUpRight },
  { id: 'receive', label: 'Receive', icon: ArrowDownLeft },
  { id: 'split', label: 'Split', icon: Split },
  { id: 'scan', label: 'Scan', icon: ScanLine },
  { id: 'history', label: 'History', icon: History },
]

export function BalanceCard({ active, onAction }: BalanceCardProps) {
  const net = useArcNetwork()
  const wallet = useWalletModal()
  const balance = useUsdcBalance()
  const analytics = useAnalyticsData()
  const connecting = net.status === 'connecting' || net.status === 'reconnecting'
  const delta = balance.raw !== undefined && analytics.data ? change24h(analytics.data.items, balance.raw) : null

  return (
    <section className="card card-hero p-5 sm:p-6" aria-label="USDC balance">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TokenUSDC variant="branded" size={22} />
          <span className="label">USDC balance</span>
        </div>
        <span className={`chip ${net.onArc ? 'chip-success' : net.wrongChain ? 'chip-warn' : ''}`}>
          <span className={`size-1.5 rounded-full ${net.onArc ? 'bg-[var(--success)]' : net.wrongChain ? 'bg-[var(--warn)]' : 'bg-[var(--subtle)]'}`} />
          {connecting ? 'Connecting' : net.onArc ? `Connected · ${ARC_CHAIN.name}` : net.wrongChain ? 'Wrong network' : 'Not connected'}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {!net.isConnected ? (
          <span className="display text-[2.5rem] font-bold leading-none tabular-nums text-[var(--subtle)] sm:text-5xl">--</span>
        ) : balance.isLoading ? (
          <div className="skeleton h-11 w-44" aria-label="Loading balance" />
        ) : balance.isError || balance.raw === undefined ? (
          <span className="display text-[2.5rem] font-bold leading-none tabular-nums text-[var(--subtle)] sm:text-5xl">--</span>
        ) : (
          <span className="display text-[2.5rem] font-bold leading-none tabular-nums sm:text-5xl">{formatUsdcDisplay(balance.raw)}</span>
        )}
        <span className="text-lg font-semibold text-[var(--muted)]">USDC</span>
        {net.isConnected && delta !== null && (
          <span className={`chip ${delta >= 0 ? 'chip-success' : 'chip-danger'} ml-1`}>
            {delta >= 0 ? '+' : ''}
            {delta.toFixed(1)}% past 24h
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-[var(--muted)]">
        {!net.isConnected
          ? `Connect a wallet to see your ${ARC_CHAIN.name} balance.`
          : balance.isError
            ? 'Could not load your balance. It will retry shortly.'
            : balance.raw === 0n
              ? 'No test USDC yet. Get some from the Circle faucet.'
              : `Live on ${ARC_CHAIN.name} · Test USDC, no real value · Gas paid in USDC`}
        {net.isConnected && balance.raw === 0n && (
          <>
            {' '}
            <a href="https://faucet.circle.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--accent-hover)] underline">
              faucet.circle.com
            </a>
          </>
        )}
      </p>

      {net.wrongChain && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-start gap-2 text-xs text-[var(--warn)]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Your wallet is on another network. Payments work on {ARC_CHAIN.name} only.</span>
          </div>
          <button type="button" className="btn btn-primary" onClick={net.switchToArc} disabled={net.switching}>
            {net.switching ? <Loader2 className="size-4 animate-spin" /> : null}
            Switch to {ARC_CHAIN.name}
          </button>
        </div>
      )}

      {!net.isConnected && (
        <button type="button" className="btn btn-primary mt-5 w-full" onClick={wallet.open} disabled={connecting}>
          {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
          {connecting ? 'Connecting…' : 'Connect wallet'}
        </button>
      )}

      <div className="mt-5 grid grid-cols-5 gap-2" role="group" aria-label="Quick actions">
        {ACTIONS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={active === id} onClick={() => onAction(id)} className={`tile ${active === id ? 'tile-active' : ''}`}>
            <Icon className="size-5" />
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}
