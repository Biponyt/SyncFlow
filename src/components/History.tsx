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
  success: { text: 'Confirmed', cls: 'chip-success' },
  pending: { text: 'Pending', cls: 'chip-warn' },
  failed: { text: 'Failed', cls: 'chip-danger' },
}

/** "12 mins ago" for recent items, a date for older ones. */
function timeAgo(date: string | number): string {
  const diff = Date.now() - new Date(date).getTime()
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min} min${min === 1 ? '' : 's'} ago`
  const hr = Math.round(min / 60)
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`
  return formatDate(date)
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

interface HistoryProps {
  /** Full page list, or the compact Recent Activity card. */
  variant?: 'full' | 'compact'
  limit?: number
  onViewAll?: () => void
}

export function History({ variant = 'full', limit = 4, onViewAll }: HistoryProps) {
  const compact = variant === 'compact'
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
    <section className={`card ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`} aria-label={compact ? 'Recent activity' : 'Transaction history'}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className={`display min-w-0 truncate font-semibold ${compact ? 'text-sm sm:text-base' : 'text-xl'}`}>{compact ? 'Recent Activity' : 'Transaction history'}</h2>
        {compact && onViewAll && (
          <button type="button" onClick={onViewAll} className="hidden shrink-0 text-xs font-semibold text-[var(--accent-hover)] hover:underline sm:inline">
            View All
          </button>
        )}
        {!compact && isConnected && (
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh history"
            className="flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--field)] hover:bg-[var(--hover)] disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {!isConnected ? (
        <Empty
          compact={compact}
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
          compact={compact}
          title="Could not load history"
          body="The Arc Testnet explorer did not respond. Check your connection and try again."
          action={
            <button type="button" className="btn btn-ghost" onClick={() => void query.refetch()}>
              Try again
            </button>
          }
        />
      ) : rows.length === 0 ? (
        <Empty compact={compact} title="No USDC activity yet" body="Payments you send or receive on Arc Testnet will appear here." />
      ) : (
        <>
          <ul className="divide-y divide-[var(--border)]">
            {(compact ? rows.slice(0, limit) : rows).map((row) => (compact ? <CompactRow key={row.key} row={row} /> : <HistoryRow key={row.key} row={row} />))}
          </ul>
          {!compact && query.hasNextPage && (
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
          incoming ? 'bg-[var(--success-bg)] text-[var(--success)]' : 'bg-[var(--surface-muted)] text-[var(--ink)]'
        }`}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold">{row.label}</span>
          <span className={`chip ${status.cls} !px-2 !py-0.5 !text-[10px]`}>{status.text}</span>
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

function CompactRow({ row }: { row: Row }) {
  const incoming = row.direction === 'in'
  const Icon = row.label === 'Split payment' ? Split : incoming ? ArrowDownLeft : ArrowUpRight
  const status = STATUS_STYLE[row.status]
  const verb = row.label === 'Split payment' ? 'Split' : incoming ? 'Received' : 'Sent'

  return (
    <li className="flex items-center gap-2.5 py-2.5">
      <Icon className={`size-4 shrink-0 ${incoming ? 'text-[var(--success)]' : 'text-[var(--accent-hover)]'}`} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold">
          {verb} {formatUsdc(row.amountRaw)} USDC
        </p>
        <p className="truncate text-[11px] text-[var(--subtle)]">
          {incoming ? 'from' : 'to'} {row.counterparty.startsWith('0x') ? shortAddress(row.counterparty) : row.counterparty}
          <span className="sm:hidden"> · {timeAgo(row.date)}</span>
        </p>
      </div>
      <span className="hidden shrink-0 text-xs text-[var(--subtle)] sm:inline">{timeAgo(row.date)}</span>
      <a
        href={txUrl(row.hash)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View transaction ${shortAddress(row.hash)} on the explorer`}
        className={`chip ${status.cls} hidden shrink-0 sm:inline-flex`}
      >
        {status.text}
      </a>
    </li>
  )
}

function Empty({ title, body, action, compact }: { title: string; body: string; action?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-2 rounded-2xl bg-[var(--surface-muted)] px-4 text-center ${compact ? 'py-6' : 'py-10'}`}>
      <p className="display text-lg font-semibold">{title}</p>
      <p className="max-w-[34ch] text-pretty text-sm text-[var(--muted)]">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
