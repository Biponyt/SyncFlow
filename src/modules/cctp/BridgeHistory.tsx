import { ArrowRight, CheckCircle2, Circle, ExternalLink, Loader2, RotateCw, XCircle } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { formatDate, shortAddress } from '@/lib/format'
import { cctpChainName, cctpTxUrl } from './config'
import type { Stage } from './progress'
import { useCctpTransfers, type CctpTransfer } from './store'
import type { useCctpBridge } from './useBridge'
import { useCctpProgress } from './useProgress'

const STATUS_STYLE = {
  pending: { text: 'Pending', cls: 'bg-[rgba(255,196,77,0.22)] text-[var(--warn)]' },
  completed: { text: 'Completed', cls: 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]' },
  failed: { text: 'Failed', cls: 'bg-[rgba(186,43,76,0.1)] text-[var(--danger)]' },
} as const

export function BridgeHistory({ bridge }: { bridge: ReturnType<typeof useCctpBridge> }) {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const transfers = useCctpTransfers(address)

  return (
    <section className="card p-5 sm:p-6" aria-label="CCTP V2 transfers">
      <h2 className="display text-xl font-semibold">Bridge transfers</h2>
      <p className="mb-4 text-sm text-[var(--muted)]">Burn, attestation and mint status read from the chains and Circle's attestation service.</p>

      {!isConnected ? (
        <Empty
          title="Connect to track transfers"
          body="CCTP V2 transfers you start from this wallet appear here."
          action={
            <button type="button" className="btn btn-primary" onClick={wallet.open}>
              Connect wallet
            </button>
          }
        />
      ) : transfers.length === 0 ? (
        <Empty title="No bridge transfers yet" body="Bridge USDC between two networks and follow every step here." />
      ) : (
        <ul className="space-y-3">
          {transfers.map((t) => (
            <TransferCard key={t.id} transfer={t} bridge={bridge} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TransferCard({ transfer: t, bridge }: { transfer: CctpTransfer; bridge: ReturnType<typeof useCctpBridge> }) {
  const progress = useCctpProgress(t)
  const data = progress.data
  const statusKey = data?.status ?? t.status
  const status = STATUS_STYLE[statusKey]
  const error = data?.status === 'failed' ? (data.error ?? t.error) : statusKey === 'failed' ? t.error : undefined
  const burnTx = data?.burnTx ?? t.burnTx
  const mintTx = data?.mintTx ?? t.mintTx

  return (
    <li className="inner space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">CCTP V2 transfer</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[var(--muted)]">
            {cctpChainName(t.from)} <ArrowRight className="size-3" /> {cctpChainName(t.to)}
          </p>
        </div>
        <div className="text-right">
          <p className="display text-lg font-semibold tabular-nums">{t.amount} USDC</p>
          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${status.cls}`}>{status.text}</span>
        </div>
      </div>

      {data ? (
        <ol className="space-y-2">
          {data.stages.map((s) => (
            <StageRow key={s.label} stage={s} />
          ))}
        </ol>
      ) : progress.isError ? (
        <p className="text-xs text-[var(--danger)]">Could not read the latest status. Retrying shortly.</p>
      ) : (
        <div className="space-y-2" aria-label="Loading status">
          <div className="skeleton h-3.5 w-2/3" />
          <div className="skeleton h-3.5 w-1/2" />
        </div>
      )}

      <dl className="grid grid-cols-1 gap-1.5 rounded-xl bg-white/60 p-3 text-xs sm:grid-cols-2">
        <HashRow label={`Source tx (${cctpChainName(t.from)})`} chain={t.from} hash={burnTx} />
        <HashRow label={`Destination tx (${cctpChainName(t.to)})`} chain={t.to} hash={mintTx} />
      </dl>

      {error && (
        <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span>
          {formatDate(t.createdAt)} · to {shortAddress(t.recipient)}
        </span>
        {data?.gasPaid ? <span>Network fee paid by your wallet: {data.gasPaid}</span> : null}
      </div>

      {statusKey === 'failed' && bridge.canRetry(t.id) && (
        <button type="button" className="btn btn-ghost w-full" disabled={bridge.busy !== null} onClick={() => void bridge.retryBridge(t.id)}>
          <RotateCw className="size-4" /> Resume from the failed step
        </button>
      )}
    </li>
  )
}

function HashRow({ label, chain, hash }: { label: string; chain: string; hash?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[var(--subtle)]">{label}</dt>
      <dd className="mono truncate">
        {hash ? (
          <a href={cctpTxUrl(chain, hash)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--accent-hover)]">
            {shortAddress(hash)} <ExternalLink className="size-3" />
          </a>
        ) : (
          <span className="text-[var(--subtle)]">Not available yet</span>
        )}
      </dd>
    </div>
  )
}

function StageRow({ stage }: { stage: Stage }) {
  const icon =
    stage.state === 'done' ? (
      <CheckCircle2 className="size-4 text-[var(--success)]" />
    ) : stage.state === 'failed' ? (
      <XCircle className="size-4 text-[var(--danger)]" />
    ) : stage.state === 'active' ? (
      <Loader2 className="size-4 animate-spin text-[var(--accent-hover)]" />
    ) : (
      <Circle className="size-4 text-[var(--subtle)]" />
    )
  return (
    <li className="flex items-start gap-2.5 text-sm">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className={stage.state === 'waiting' ? 'text-[var(--subtle)]' : 'font-medium'}>{stage.label}</p>
        {stage.detail && <p className="text-xs text-[var(--muted)]">{stage.detail}</p>}
      </div>
      {stage.txHash && stage.chain && (
        <a
          href={cctpTxUrl(stage.chain, stage.txHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mono inline-flex shrink-0 items-center gap-1 text-xs text-[var(--accent-hover)]"
          aria-label={`View ${stage.label} transaction on the explorer`}
        >
          {shortAddress(stage.txHash)} <ExternalLink className="size-3" />
        </a>
      )}
    </li>
  )
}

function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-[var(--surface-muted)] px-4 py-10 text-center">
      <p className="display text-lg font-semibold">{title}</p>
      <p className="max-w-[34ch] text-pretty text-sm text-[var(--muted)]">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
