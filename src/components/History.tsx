import { useMemo } from 'react'
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Loader2, RefreshCw, Split } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useHistory, type HistoryItem } from '@/hooks/useHistory'
import { txUrl } from '@/lib/chain'
import { formatDate, shortAddress } from '@/lib/format'
import { useLocalTxs, type LocalTx } from '@/lib/txLog'
import { formatUsdc } from '@/onchain-money'
import { useWalletModal } from './WalletModal'

type Status = 'success' | 'pending' | 'failed'

interface Row {
  key: string
  hash: string
  direction: 'in' | 'out'
  counterparty: string
  label: string
  amountRaw: bigint
  date: string | number
  status: Status
}

const STATUS_STYLE: Record<Status, { text: string; cls: string }> = {
  success: { text: 'Confirmed', cls: 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]' },
  pending: { text: 'Pending', cls: 'bg-[rgba(255,196,77,0.22)] text-[var(--warn)]' },
  failed: { text: 'Failed', cls: 'bg-[rgba(186,43,76,0.1)] text-[var(--danger)]' },
}

function fromRemote(item: HistoryItem): Row {
  return {
    key: item.id,
    hash: item.hash,
    direction: item.direction,
    counterparty: item.direction === 'out' ? item.to : item.from,
    label: item.method === 'splitPay' ? 'Split payment' : item.direction === 'out' ? 'Sent' : 'Received',
    amountRaw: item.amountRaw,
    date: item.timestamp,
    status: 'success',
  }
}

function fromLocal(tx: LocalTx): Row {
  return {
    key: `local-${tx.hash}`,
    hash: tx.hash,
    direction: 'out',
    counterparty: tx.to,
    label: tx.kind === 'split' ? 'Split payment' : 'Sent',
    amountRaw: BigInt(tx.amountRaw),
    date: tx.timestamp,
    status: tx.status,
  }
}

export function History() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const query = useHistory()
  const local = useLocalTxs(address)

  const rows = useMemo(() => {
    const remote = (query.data?.pages ?? []).flatMap((p) => p.items).map(fromRemote)
    const indexed = new Set(remote.map((r) => r.hash.toLowerCase()))
    // Local entries fill the gap before the explorer indexes a payment, and keep failed ones visible.
    const extra = local.filter((t) => !indexed.has(t.hash.toLowerCase())).map(fromLocal)
    return [...extra, ...remote].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [query.data, local])

  return (
    <section className="card p-5 sm:p-6" aria-label="Transaction history">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="display text-xl font-semibold">Transaction history</h2>
        {isConnected && (
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh history"
            className="flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-white/70 hover:bg-white disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {!isConnected ? (
        <Empty
          title="Connect to see your payments"
          body="Your USDC sends, receipts, and splits on Arc Testnet will show up here."
          action={
            <button type="button" className="btn btn-primary" onClick={wallet.open}>
              Connect wallet
            </button>
          }
        />
      ) : query.isLoading ? (
        <ul className="space-y-3" aria-label="Loading history">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-3">
              <div className="skeleton size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 w-1/3" />
                <div className="skeleton h-3 w-1/2" />
              </div>
              <div className="skeleton h-4 w-16" />
            </li>
          ))}
        </ul>
      ) : query.isError && rows.length === 0 ? (
        <Empty
          title="Could not load history"
          body="The Arc Testnet explorer did not respond. Check your connection and try again."
          action={
            <button type="button" className="btn btn-ghost" onClick={() => void query.refetch()}>
              Try again
            </button>
          }
        />
      ) : rows.length === 0 ? (
        <Empty title="No USDC activity yet" body="Payments you send or receive on Arc Testnet will appear here." />
      ) : (
        <>
          <ul className="divide-y divide-[var(--border)]">
            {rows.map((row) => (
              <HistoryRow key={row.key} row={row} />
            ))}
          </ul>
          {query.hasNextPage && (
            <button type="button" className="btn btn-ghost mt-4 w-full" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              {query.isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : null}
              Load more
            </button>
          )}
        </>
      )}
    </section>
  )
}

function HistoryRow({ row }: { row: Row }) {
  const incoming = row.direction === 'in'
  const Icon = row.label === 'Split payment' ? Split : incoming ? ArrowDownLeft : ArrowUpRight
  const status = STATUS_STYLE[row.status]

  return (
    <li className="flex items-center gap-3 py-3.5">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
          incoming ? 'bg-[rgba(26,128,71,0.1)] text-[var(--success)]' : 'bg-[var(--surface-muted)] text-[var(--ink)]'
        }`}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold">{row.label}</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${status.cls}`}>{status.text}</span>
        </div>
        <p className="mono truncate text-xs text-[var(--muted)]" title={row.counterparty}>
          {incoming ? 'From' : 'To'} {row.counterparty.startsWith('0x') ? shortAddress(row.counterparty) : row.counterparty}
        </p>
        <p className="text-xs text-[var(--subtle)]">{formatDate(row.date)}</p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className={`display text-base font-semibold tabular-nums ${incoming ? 'text-[var(--success)]' : ''} ${row.status === 'failed' ? 'line-through opacity-50' : ''}`}>
          {incoming ? '+' : '-'}
          {formatUsdc(row.amountRaw)}
        </span>
        <a
          href={txUrl(row.hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[28px] items-center gap-1 text-xs font-medium text-[var(--accent-hover)]"
          aria-label={`View transaction ${shortAddress(row.hash)} on the explorer`}
        >
          Explorer <ExternalLink className="size-3" />
        </a>
      </div>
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
