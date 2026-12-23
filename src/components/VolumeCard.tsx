import { useMemo, useState } from 'react'
import { useAccount } from 'wagmi'
import { useAnalyticsData } from '@/hooks/useAnalyticsData'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { buildChart, type ChartRange } from '@/lib/chartData'
import { formatDate } from '@/lib/format'
import { AreaChart } from './charts/AreaChart'
import { Sparkline } from './charts/Sparkline'
import { useWalletModal } from './WalletModal'

const RANGES: { id: ChartRange; label: string }[] = [
  { id: '1D', label: '1D' },
  { id: '1W', label: '1W' },
  { id: '1M', label: '1M' },
  { id: 'ALL', label: 'All' },
]

const fmt = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function useChart(range: ChartRange) {
  const analytics = useAnalyticsData()
  const balance = useUsdcBalance()
  const data = useMemo(() => {
    if (!analytics.data || balance.raw === undefined) return null
    return buildChart(analytics.data.items, balance.raw, range, analytics.data.truncated)
  }, [analytics.data, balance.raw, range])
  return { analytics, balance, data }
}

/** Balance and volume history, rebuilt from the wallet's real USDC transfers. */
export function VolumeCard({ className = '' }: { className?: string }) {
  const { isConnected } = useAccount()
  const wallet = useWalletModal()
  const [range, setRange] = useState<ChartRange>('1W')
  const { analytics, data } = useChart(range)

  return (
    <section className={`card p-5 sm:p-6 ${className}`} aria-label="Balance and volume history">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-lg font-semibold">Balance &amp; Volume History</h2>
        <div className="seg" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button key={r.id} type="button" className="seg-btn" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!isConnected ? (
        <div className="mt-4 flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl bg-[var(--surface-muted)] p-6 text-center">
          <p className="text-sm text-[var(--muted)]">Connect a wallet to chart your real USDC activity.</p>
          <button type="button" className="btn btn-primary" onClick={wallet.open}>
            Connect wallet
          </button>
        </div>
      ) : analytics.isError ? (
        <div className="mt-4 flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl bg-[var(--surface-muted)] p-6 text-center" role="alert">
          <p className="text-sm text-[var(--muted)]">Could not load your transfers from the explorer.</p>
          <button type="button" className="btn btn-ghost" onClick={() => void analytics.refetch()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="skeleton mt-4 h-[240px] w-full" aria-label="Loading chart" />
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_11rem]">
          <div className="min-w-0">
            <AreaChart points={data.points} bars={data.bars} ariaLabel={`USDC balance over time, ${data.txCount} transfers`} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:content-start">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--field)] p-3.5">
              <p className="text-xs text-[var(--muted)]">Total Volume</p>
              <p className="display mt-1 text-lg font-bold tabular-nums">{fmt(data.totalVolume)} USDC</p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--field)] p-3.5">
              <p className="text-xs text-[var(--muted)]">Transactions</p>
              <p className="display mt-1 text-lg font-bold tabular-nums">{data.txCount}</p>
            </div>
          </div>
          <p className="text-[11px] text-[var(--subtle)] lg:col-span-2">
            Built from your latest USDC transfers on Arc Testnet; network fees are not included.
            {data.partial && ` Older transfers are not loaded, so this starts ${formatDate(data.start)}.`}
          </p>
        </div>
      )}
    </section>
  )
}

/** Compact card for phones: a 1-week trend line and the transfer count. */
export function SparkCard({ className = '' }: { className?: string }) {
  const { isConnected } = useAccount()
  const { analytics, data } = useChart('1W')

  return (
    <section className={`card p-4 ${className}`} aria-label="Activity and history">
      <h2 className="display text-base font-semibold">Activity &amp; History</h2>
      <div className="mt-2">
        {!isConnected ? (
          <p className="py-6 text-xs text-[var(--muted)]">Connect a wallet to see your trend.</p>
        ) : analytics.isError ? (
          <p className="py-6 text-xs text-[var(--danger)]">Could not load transfers.</p>
        ) : !data ? (
          <div className="skeleton h-16 w-full" />
        ) : (
          <>
            <Sparkline points={data.points} ariaLabel="USDC balance over the last week" />
            <p className="mt-1 text-[11px] text-[var(--subtle)]">
              {data.txCount} transfer{data.txCount === 1 ? '' : 's'} this week
            </p>
          </>
        )}
      </div>
    </section>
  )
}
