import { ArrowRight, CheckCircle2, Circle, ExternalLink, Loader2, RotateCw, XCircle } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useCrossChain } from '@/hooks/useCrossChain'
import { useTransferProgress } from '@/hooks/useTransferProgress'
import { txUrlFor, xchainName } from '@/lib/crosschain'
import { formatDate, shortAddress } from '@/lib/format'
import type { Stage } from '@/lib/transferProgress'
import { useTransfers, type Transfer, type TransferKind } from '@/lib/transferStore'
import { useWalletModal } from './WalletModal'

const KIND_LABEL: Record<TransferKind, string> = {
  cctp: 'CCTP V2 transfer',
  'gateway-deposit': 'Gateway deposit',
  'gateway-spend': 'Gateway spend',
}

const STATUS_STYLE = {
  pending: { text: 'Pending', cls: 'bg-[rgba(255,196,77,0.22)] text-[var(--warn)]' },
  completed: { text: 'Completed', cls: 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]' },
  failed: { text: 'Failed', cls: 'bg-[rgba(186,43,76,0.1)] text-[var(--danger)]' },
} as const

export function TransferTracker() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const transfers = useTransfers(address)

  return (
    <section className="card p-5 sm:p-6" aria-label="Transfer tracking">
      <h2 className="display text-xl font-semibold">Transfer tracking</h2>
      <p className="mb-4 text-sm text-[var(--muted)]">Live status from the chains and Circle's attestation and Gateway services.</p>

      {!isConnected ? (
        <Empty title="Connect to track transfers" body="Cross-chain transfers you start from this wallet appear here." action={<button type="button" className="btn btn-primary" onClick={wallet.open}>Connect wallet</button>} />
      ) : transfers.length === 0 ? (
        <Empty title="No cross-chain transfers yet" body="Start a CCTP bridge or a Gateway deposit and follow every step here." />
      ) : (
        <ul className="space-y-3">
          {transfers.map((t) => (
            <TransferCard key={t.id} transfer={t} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TransferCard({ transfer: t }: { transfer: Transfer }) {
  const progress = useTransferProgress(t)
  const cross = useCrossChain()
  const status = STATUS_STYLE[progress.data?.status ?? t.status]
  const stages = progress.data?.stages
  const error = progress.data?.status === 'failed' ? (progress.data.error ?? t.error) : undefined

  return (
    <li className="inner space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{KIND_LABEL[t.kind]}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[var(--muted)]">
            {t.kind === 'gateway-deposit' ? (
              xchainName(t.from)
            ) : (
              <>
                {xchainName(t.from)} <ArrowRight className="size-3" /> {xchainName(t.to)}
              </>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="display text-lg font-semibold tabular-nums">{t.amount} USDC</p>
          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${status.cls}`}>{status.text}</span>
        </div>
      </div>

      {stages ? (
        <ol className="space-y-2">
          {stages.map((s) => (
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

      {error && (
        <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span>
          {formatDate(t.createdAt)}
          {t.kind !== 'gateway-deposit' && t.recipient && <> · to {shortAddress(t.recipient)}</>}
        </span>
        {progress.data?.gasPaid ? <span>Network fee paid by your wallet: {progress.data.gasPaid}</span> : null}
      </div>

      {t.kind === 'cctp' && (progress.data?.status ?? t.status) === 'failed' && cross.canRetry(t.id) && (
        <button type="button" className="btn btn-ghost w-full" disabled={cross.busy !== null} onClick={() => void cross.retryBridge(t.id)}>
          <RotateCw className="size-4" /> Resume from the failed step
        </button>
      )}
    </li>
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
          href={txUrlFor(stage.chain, stage.txHash)}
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
