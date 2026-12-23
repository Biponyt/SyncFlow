import { useMemo, useState } from 'react'
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useAnalyticsData } from '@/hooks/useAnalyticsData'
import { addressUrl, txUrl } from '@/lib/chain'
import { dailySeries, inRange, RANGE_LABEL, summarize, topCounterparties, type Counterparty, type Range } from '@/lib/analytics'
import { formatDate, formatUsdcDisplay, shortAddress } from '@/lib/format'
import { useWalletModal } from './WalletModal'

const RANGES: { id: Range; label: string }[] = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'all', label: 'All loaded' },
]

/** Analytics: totals, daily volume and top counterparties from your real USDC transfers on Arc Testnet. */
export default function AnalyticsPage() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const data = useAnalyticsData()
  const [range, setRange] = useState<Range>('30d')

  const view = useMemo(() => {
    if (!data.data || !address) return null
    const items = inRange(data.data.items, range)
    const days = range === '7d' ? 7 : 30
    return {
      items,
      summary: summarize(items, address),
      series: dailySeries(items, address, days),
      recipients: topCounterparties(items, 'out'),
      senders: topCounterparties(items, 'in'),
    }
  }, [data.data, address, range])

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-2xl font-bold sm:text-3xl">Analytics</h1>
          <p className="mt-1 max-w-[62ch] text-pretty text-sm text-[var(--muted)]">
            Your USDC payment activity on Arc Testnet, calculated from your real transfers.
          </p>
        </div>
        <div className="inline-flex gap-1 rounded-2xl border border-[var(--border)] bg-white/60 p-1" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
              className={`min-h-[36px] rounded-xl px-3.5 text-sm font-semibold transition ${range === r.id ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:bg-white'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {!isConnected ? (
        <section className="card flex flex-col items-center gap-3 p-8 text-center">
          <h2 className="display text-xl font-semibold">Connect a wallet to see your analytics</h2>
          <p className="max-w-[44ch] text-sm text-[var(--muted)]">Analytics are built from the USDC transfers of your connected address.</p>
          <button type="button" className="btn btn-primary" onClick={wallet.open}>
            Connect wallet
          </button>
        </section>
      ) : data.isLoading ? (
        <section className="card flex min-h-[240px] items-center justify-center gap-3 p-8 text-sm text-[var(--muted)]" role="status">
          <Loader2 className="size-5 animate-spin" /> Loading your transfers…
        </section>
      ) : data.isError || !view ? (
        <section className="card flex flex-col items-center gap-3 p-8 text-center" role="alert">
          <p className="text-sm text-[var(--danger)]">Could not load your transfers from the explorer.</p>
          <button type="button" className="btn btn-ghost" onClick={() => void data.refetch()}>
            <RefreshCw className="size-4" /> Try again
          </button>
        </section>
      ) : view.summary.count === 0 ? (
        <section className="card p-8 text-center">
          <h2 className="display text-xl font-semibold">No transfers {range === 'all' ? 'yet' : `in ${RANGE_LABEL[range]}`}</h2>
          <p className="mx-auto mt-1 max-w-[44ch] text-sm text-[var(--muted)]">Send or receive some test USDC and your numbers will appear here.</p>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key figures">
            <Tile label="Sent" value={`${formatUsdcDisplay(view.summary.sentRaw)} USDC`} sub={`${view.summary.sentCount} payments`} />
            <Tile label="Received" value={`${formatUsdcDisplay(view.summary.receivedRaw)} USDC`} sub={`${view.summary.receivedCount} payments`} tone="success" />
            <Tile
              label="Net flow"
              value={`${view.summary.netRaw < 0n ? '-' : '+'}${formatUsdcDisplay(view.summary.netRaw < 0n ? -view.summary.netRaw : view.summary.netRaw)} USDC`}
              sub="received minus sent"
              tone={view.summary.netRaw < 0n ? 'danger' : 'success'}
            />
            <Tile label="Transfers" value={String(view.summary.count)} sub={`${view.summary.counterparties} wallets`} />
            <Tile label="Average transfer" value={`${formatUsdcDisplay(view.summary.averageRaw)} USDC`} />
            <Tile label="Largest sent" value={view.summary.largestSent ? `${formatUsdcDisplay(view.summary.largestSent.amountRaw)} USDC` : 'None'} />
            <Tile label="Largest received" value={view.summary.largestReceived ? `${formatUsdcDisplay(view.summary.largestReceived.amountRaw)} USDC` : 'None'} />
            <Tile label="Split payments" value={String(view.summary.splitPayments)} sub="through the split contract" />
          </div>

          <section className="card p-5 sm:p-6" aria-label="Daily volume">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="display text-xl font-semibold">Daily volume</h2>
              <div className="flex items-center gap-4 text-xs text-[var(--muted)]">
                <Legend color="var(--accent)" label="Sent" />
                <Legend color="var(--success)" label="Received" />
              </div>
            </div>
            <VolumeChart series={view.series} />
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <Counterparties title="Top recipients" empty="You have not sent any payments in this range." rows={view.recipients} />
            <Counterparties title="Top senders" empty="You have not received any payments in this range." rows={view.senders} />
          </div>

          <p className="px-1 text-xs text-[var(--subtle)]">
            Based on {data.data?.items.length ?? 0} USDC transfers loaded from the Arc Testnet explorer
            {data.data?.truncated ? ' (your most recent ones; older transfers are not included)' : ''}. Transfers to your own address are not counted.
            {view.summary.last && (
              <>
                {' '}Latest: {formatDate(view.summary.last.timestamp)},{' '}
                <a href={txUrl(view.summary.last.hash)} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--accent-hover)]">
                  view transaction
                </a>
                .
              </>
            )}
          </p>
        </>
      )}
    </div>
  )
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'success' | 'danger' }) {
  const color = tone === 'success' ? 'text-[var(--success)]' : tone === 'danger' ? 'text-[var(--danger)]' : ''
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className={`display mt-1 break-words text-lg font-bold tabular-nums sm:text-xl ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--subtle)]">{sub}</p>}
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ background: color }} /> {label}
    </span>
  )
}

function VolumeChart({ series }: { series: ReturnType<typeof dailySeries> }) {
  const toNumber = (raw: bigint) => Number(raw) / 1e6
  const max = Math.max(...series.map((p) => Math.max(toNumber(p.sentRaw), toNumber(p.receivedRaw))), 0.000001)
  const pct = (raw: bigint) => (raw === 0n ? 0 : Math.max((toNumber(raw) / max) * 100, 2))
  const short = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <div>
      <div className="flex h-44 items-end gap-[3px] sm:gap-1" role="img" aria-label={`Daily sent and received USDC volume, ${short(series[0].day)} to ${short(series[series.length - 1].day)}`}>
        {series.map((p) => (
          <div
            key={p.day}
            className="flex h-full min-w-0 flex-1 items-end justify-center gap-px"
            title={`${short(p.day)}: sent ${formatUsdcDisplay(p.sentRaw)} USDC, received ${formatUsdcDisplay(p.receivedRaw)} USDC`}
          >
            <div className="w-1/2 max-w-3 rounded-t-sm" style={{ height: `${pct(p.sentRaw)}%`, background: 'var(--accent)' }} />
            <div className="w-1/2 max-w-3 rounded-t-sm" style={{ height: `${pct(p.receivedRaw)}%`, background: 'var(--success)' }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-[var(--subtle)]">
        <span>{short(series[0].day)}</span>
        <span>Peak day {max.toLocaleString(undefined, { maximumFractionDigits: 2 })} USDC</span>
        <span>{short(series[series.length - 1].day)}</span>
      </div>
    </div>
  )
}

function Counterparties({ title, rows, empty }: { title: string; rows: Counterparty[]; empty: string }) {
  return (
    <section className="card p-5 sm:p-6" aria-label={title}>
      <h2 className="display mb-3 text-xl font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">{empty}</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {rows.map((r) => (
            <li key={r.address} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <a href={addressUrl(r.address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[13px] text-[var(--accent-hover)]">
                {shortAddress(r.address)} <ExternalLink className="size-3" />
              </a>
              <span className="text-right tabular-nums">
                {formatUsdcDisplay(r.totalRaw)} USDC <span className="text-xs text-[var(--subtle)]">· {r.count}x</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
