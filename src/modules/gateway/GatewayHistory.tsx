import { ArrowRight, CheckCircle2, Circle, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { formatDate, shortAddress } from '@/lib/format'
import { gatewayChainName, gatewayTxUrl } from './config'
import type { Stage } from './progress'
import { useGatewayTransfers, type GatewayKind, type GatewayTransfer } from './store'
import { useGatewayProgress } from './useProgress'

const KIND_LABEL: Record<GatewayKind, string> = {
  deposit: 'Gateway deposit',
  spend: 'Gateway spend',
  'withdraw-start': 'Withdrawal started',
  'withdraw-complete': 'Withdrawal completed',
}

const STATUS_STYLE = {
  pending: { text: 'Pending', cls: 'bg-[rgba(255,196,77,0.22)] text-[var(--warn)]' },
  completed: { text: 'Completed', cls: 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]' },
  failed: { text: 'Failed', cls: 'bg-[rgba(186,43,76,0.1)] text-[var(--danger)]' },
} as const

export function GatewayHistory() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const items = useGatewayTransfers(address)

  return (
    <section className="card p-5 sm:p-6" aria-label="Gateway transactions">
      <h2 className="display text-xl font-semibold">Gateway transactions</h2>
      <p className="mb-4 text-sm text-[var(--muted)]">Status read from the chains and Circle's Gateway service.</p>

      {!isConnected ? (
        <Empty
          title="Connect to see transactions"
          body="Gateway deposits, spends and withdrawals from this wallet appear here."
          action={
            <button type="button" className="btn btn-primary" onClick={wallet.open}>
              Connect wallet
            </button>
          }
        />
      ) : items.length === 0 ? (
        <Empty title="No Gateway transactions yet" body="Deposit USDC to start a unified balance, then follow every step here." />
      ) : (
        <ul className="space-y-3">
          {items.map((t) => (
            <Card key={t.id} item={t} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Card({ item: t }: { item: GatewayTransfer }) {
  const progress = useGatewayProgress(t)
  const data = progress.data
  const statusKey = data?.status ?? t.status
  const status = STATUS_STYLE[statusKey]
  const error = data?.status === 'failed' ? (data.error ?? t.error) : statusKey === 'failed' ? t.error : undefined
  const mintTx = data?.mintTx ?? t.mintTx

  return (
    <li className="inner space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{KIND_LABEL[t.kind]}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[var(--muted)]">
            {t.kind === 'spend' ? (
              <>
                {gatewayChainName(t.from)} <ArrowRight className="size-3" /> {gatewayChainName(t.to)}
              </>
            ) : (
              gatewayChainName(t.from)
            )}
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
        {t.kind === 'spend' ? (
          <>
            <Detail label="Transfer ID" value={t.transferId ? shortAddress(t.transferId) : undefined} />
            <Detail label={`Mint tx (${gatewayChainName(t.to)})`} value={mintTx ? shortAddress(mintTx) : undefined} href={mintTx ? gatewayTxUrl(t.to, mintTx) : undefined} />
          </>
        ) : (
          <>
            <Detail label={`Transaction (${gatewayChainName(t.from)})`} value={t.txHash ? shortAddress(t.txHash) : undefined} href={t.txHash ? gatewayTxUrl(t.from, t.txHash) : undefined} />
            {t.kind === 'withdraw-start' && t.withdrawalBlock !== undefined && <Detail label="Unlocks at block" value={String(t.withdrawalBlock)} />}
          </>
        )}
      </dl>

      {error && (
        <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span>
          {formatDate(t.createdAt)}
          {t.kind === 'spend' && <> · to {shortAddress(t.recipient)}</>}
        </span>
        {data?.gasPaid ? <span>Network fee paid by your wallet: {data.gasPaid}</span> : null}
      </div>
    </li>
  )
}

function Detail({ label, value, href }: { label: string; value?: string; href?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[var(--subtle)]">{label}</dt>
      <dd className="mono truncate">
        {value ? (
          href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--accent-hover)]">
              {value} <ExternalLink className="size-3" />
            </a>
          ) : (
            value
          )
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
          href={gatewayTxUrl(stage.chain, stage.txHash)}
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
