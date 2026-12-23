import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Loader2, ScanLine, Split, Wallet } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { ARC_CHAIN } from '@/lib/chain'
import { formatUsdcDisplay } from '@/lib/format'
import { useWalletModal } from './WalletModal'

export type Tab = 'send' | 'receive' | 'split'

interface BalanceCardProps {
  tab: Tab
  onTab: (tab: Tab) => void
  onScan: () => void
}

const ACTIONS: { id: Tab; label: string; icon: typeof ArrowUpRight }[] = [
  { id: 'send', label: 'Send', icon: ArrowUpRight },
  { id: 'receive', label: 'Receive', icon: ArrowDownLeft },
  { id: 'split', label: 'Split', icon: Split },
]

export function BalanceCard({ tab, onTab, onScan }: BalanceCardProps) {
  const net = useArcNetwork()
  const wallet = useWalletModal()
  const balance = useUsdcBalance()
  const connecting = net.status === 'connecting' || net.status === 'reconnecting'

  return (
    <section className="card p-5 sm:p-6" aria-label="USDC balance">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TokenUSDC variant="branded" size={20} />
          <span className="label">USDC balance</span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            net.onArc
              ? 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]'
              : net.wrongChain
                ? 'bg-[rgba(255,196,77,0.2)] text-[var(--warn)]'
                : 'bg-[var(--surface-muted)] text-[var(--muted)]'
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${net.onArc ? 'bg-[var(--success)]' : net.wrongChain ? 'bg-[var(--warn)]' : 'bg-[var(--subtle)]'}`}
          />
          {connecting ? 'Connecting' : net.onArc ? 'Connected' : net.wrongChain ? 'Wrong network' : 'Not connected'}
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-2">
        {!net.isConnected ? (
          <span className="display text-5xl font-bold tabular-nums text-[var(--subtle)]">--</span>
        ) : balance.isLoading ? (
          <div className="skeleton h-12 w-40" aria-label="Loading balance" />
        ) : balance.isError || balance.raw === undefined ? (
          <span className="display text-5xl font-bold tabular-nums text-[var(--subtle)]">--</span>
        ) : (
          <span className="display text-5xl font-bold tabular-nums">{formatUsdcDisplay(balance.raw)}</span>
        )}
        <span className="text-lg font-medium text-[var(--subtle)]">USDC</span>
      </div>

      <p className="mt-1.5 text-xs text-[var(--muted)]">
        {!net.isConnected
          ? `Connect a wallet to see your ${ARC_CHAIN.name} balance.`
          : balance.isError
            ? 'Could not load your balance. It will retry shortly.'
            : balance.raw === 0n
              ? 'No test USDC yet. Get some from the Circle faucet.'
              : `Live on ${ARC_CHAIN.name}. USDC also pays network fees.`}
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
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[rgba(154,98,0,0.3)] bg-[rgba(255,196,77,0.15)] p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-start gap-2 text-xs text-[var(--warn)]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Your wallet is on another network. SyncFlow works on {ARC_CHAIN.name} only.</span>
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

      <div className="mt-5 grid grid-cols-4 gap-2" role="tablist" aria-label="Payment actions">
        {ACTIONS.map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTab(id)}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border text-xs font-semibold transition ${
                active ? 'border-transparent bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-white/70 hover:bg-white'
              }`}
            >
              <Icon className="size-[18px]" />
              {label}
            </button>
          )
        })}
        <button
          type="button"
          onClick={onScan}
          className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-white/70 text-xs font-semibold transition hover:bg-white"
        >
          <ScanLine className="size-[18px]" />
          Scan
        </button>
      </div>
    </section>
  )
}
