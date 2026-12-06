import { ArrowDownLeft, ArrowUpRight, ExternalLink, Loader2 } from 'lucide-react'
import type { HistoryEntry, TxStatus } from '@/hooks/useHistory'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { ARC_CHAIN_ID, displayUsdc, shortAddress } from '@/lib/arc'

interface Props {
  connected: boolean
  items: HistoryEntry[]
  loading: boolean
  error: string | null
  reachedStart: boolean
  scannedBack: { block: bigint; time: number | null } | null
  onLoadOlder: () => void
}

const STATUS: Record<TxStatus, { label: string; color: string }> = {
  confirmed: { label: 'Confirmed', color: 'var(--success)' },
  pending: { label: 'Pending', color: 'var(--warn)' },
  failed: { label: 'Failed', color: 'var(--danger)' },
}

const fmtDate = (t: number | null) =>
  t === null
    ? 'Just now'
    : new Date(t * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function HistoryList({ connected, items, loading, error, reachedStart, scannedBack, onLoadOlder }: Props) {
  return (
    <section className="card rounded-3xl p-5">
      <h2 className="display text-lg font-semibold">History</h2>

      {!connected ? (
        <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
          Connect your wallet to see sent and received USDC.
        </p>
      ) : (
        <>
          {items.length === 0 && !loading && !error && (
            <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
              No sent or received USDC found in the searched range.
            </p>
          )}

          <ul className="mt-2 divide-y" style={{ borderColor: 'var(--border)' }}>
            {items.map((tx) => {
              const sent = tx.direction === 'sent'
              const s = STATUS[tx.status]
              return (
                <li key={tx.id} className="flex items-center gap-3 py-3.5">
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-full"
                    style={{ background: sent ? 'rgba(18,45,69,0.07)' : 'rgba(26,128,71,0.12)' }}
                  >
                    {sent ? (
                      <ArrowUpRight className="size-5" />
                    ) : (
                      <ArrowDownLeft className="size-5" style={{ color: 'var(--success)' }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold">{sent ? 'Sent' : 'Received'}</span>
                      <span
                        className="display text-base font-semibold tabular-nums"
                        style={{ color: sent ? 'var(--ink)' : 'var(--success)' }}
                      >
                        {sent ? '-' : '+'}
                        {displayUsdc(tx.amount)} <span className="text-xs font-medium">USDC</span>
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--muted)' }}>
                      <span className="mono truncate" title={tx.counterparty}>
                        {sent ? 'To' : 'From'} {shortAddress(tx.counterparty)}
                      </span>
                      <span className="shrink-0 tabular-nums">{fmtDate(tx.timestamp)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs">
                      <span className="font-semibold" style={{ color: s.color }}>
                        {s.label}
                      </span>
                      <a
                        href={buildTxExplorerUrl(ARC_CHAIN_ID, tx.hash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="-my-2 inline-flex min-h-11 items-center gap-1 py-2 font-medium"
                        style={{ color: 'var(--accent-hover)' }}
                      >
                        Explorer <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          {loading && (
            <div className="flex items-center gap-2 py-3 text-sm" style={{ color: 'var(--muted)' }}>
              <Loader2 className="size-4 animate-spin" /> Searching Arc history…
            </div>
          )}
          {error && (
            <p className="py-2 text-sm" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          <div className="mt-2 flex flex-col items-center gap-2">
            {scannedBack && (
              <p className="text-center text-xs" style={{ color: 'var(--subtle)' }}>
                {reachedStart
                  ? 'Searched the full chain history.'
                  : `Searched back to ${scannedBack.time ? fmtDate(scannedBack.time) : `block ${scannedBack.block}`}.`}
              </p>
            )}
            {!reachedStart && (
              <button onClick={onLoadOlder} disabled={loading} className="btn btn-ghost w-full">
                {error ? 'Retry' : 'Search older activity'}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
