import { useMemo } from 'react'
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { formatDate, shortAddress } from '@/lib/format'
import { dexTxUrl, dexToken } from './config'
import { useTradeRecords } from './store'
import { fmtAmount } from './useTrade'
import { useDexHistory } from './useDexHistory'

type Status = 'completed' | 'pending' | 'failed'

interface Row {
  key: string
  hash?: string
  tokenIn: string
  tokenOut: string
  amountIn: string
  amountOut?: string
  date: string | number
  status: Status
  error?: string
}

const CHIP: Record<Status, { text: string; cls: string }> = {
  completed: { text: 'Confirmed', cls: 'chip-success' },
  pending: { text: 'Pending', cls: 'chip-warn' },
  failed: { text: 'Failed', cls: 'chip-danger' },
}

/** Swaps found on-chain for this wallet, plus swaps started here that are pending or failed. */
export function DexHistory() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const chain = useDexHistory(address)
  const local = useTradeRecords(address)

  const rows = useMemo<Row[]>(() => {
    const onchain: Row[] = (chain.data ?? []).map((s) => ({
      key: s.hash,
      hash: s.hash,
      tokenIn: s.tokenIn,
      tokenOut: s.tokenOut,
      amountIn: fmtAmount(s.amountIn, dexToken(s.tokenIn).decimals),
      amountOut: fmtAmount(s.amountOut, dexToken(s.tokenOut).decimals),
      date: s.timestamp,
      status: 'completed',
    }))
    const seen = new Set(onchain.map((r) => r.hash?.toLowerCase()))
    // Local entries fill the gap before the explorer indexes a swap and keep failed attempts visible.
    const extra: Row[] = local
      .filter((r) => !(r.txHash && seen.has(r.txHash.toLowerCase())))
      .map((r) => ({ key: r.id, hash: r.txHash, tokenIn: r.tokenIn, tokenOut: r.tokenOut, amountIn: r.amountIn, amountOut: r.amountOut, date: r.createdAt, status: r.status, error: r.error }))
    return [...extra, ...onchain].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [chain.data, local])

  return (
    <section className="card p-5 sm:p-6" aria-label="Trade history">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="display text-xl font-semibold">Trade history</h2>
          <p className="text-sm text-[var(--muted)]">Trades read from Arc Testnet for your wallet (testnet tokens only).</p>
        </div>
        {isConnected && (
          <button type="button" onClick={() => void chain.refetch()} disabled={chain.isFetching} aria-label="Refresh trade history" className="flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--field)] hover:bg-[var(--hover)] disabled:opacity-50">
            <RefreshCw className={`size-4 ${chain.isFetching ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {!isConnected ? (
        <Empty title="Connect to see your trades" body="Trades you make on Arc Testnet will appear here with their transaction hashes.">
          <button type="button" className="btn btn-primary" onClick={wallet.open}>
            Connect wallet
          </button>
        </Empty>
      ) : chain.isLoading ? (
        <ul className="space-y-3" aria-label="Loading trade history">
          {[0, 1].map((i) => (
            <li key={i} className="flex items-center gap-3">
              <div className="skeleton size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 w-1/3" />
                <div className="skeleton h-3 w-1/2" />
              </div>
            </li>
          ))}
        </ul>
      ) : chain.isError && rows.length === 0 ? (
        <Empty title="Could not load trade history" body="The Arc Testnet explorer did not respond. Try again in a moment.">
          <button type="button" className="btn btn-ghost" onClick={() => void chain.refetch()}>
            Try again
          </button>
        </Empty>
      ) : rows.length === 0 ? (
        <Empty title="No trades yet" body="Once you trade USDC, EURC or cirBTC, the confirmed transaction shows up here." />
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {rows.map((r) => (
            <li key={r.key} className="flex items-start gap-3 py-3.5">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-xs font-bold">{r.status === 'pending' ? <Loader2 className="size-4 animate-spin" /> : '⇄'}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold">
                    {r.tokenIn} to {r.tokenOut}
                  </span>
                  <span className={`chip ${CHIP[r.status].cls} !px-2 !py-0.5 !text-[10px]`}>{CHIP[r.status].text}</span>
                </div>
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  {r.amountIn} {r.tokenIn}
                  {r.amountOut ? ` → ${r.amountOut} ${r.tokenOut}` : ''}
                </p>
                <p className="text-xs text-[var(--subtle)]">{formatDate(r.date)}</p>
                {r.error && <p className="mt-1 text-xs text-[var(--danger)]">{r.error}</p>}
              </div>
              {r.hash && (
                <a href={dexTxUrl(r.hash)} target="_blank" rel="noopener noreferrer" aria-label={`View trade ${shortAddress(r.hash)} on the explorer`} className="mono inline-flex min-h-[28px] items-center gap-1 text-xs font-medium text-[var(--accent-hover)]">
                  {shortAddress(r.hash)} <ExternalLink className="size-3" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Empty({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-[var(--surface-muted)] px-4 py-8 text-center">
      <p className="display text-lg font-semibold">{title}</p>
      <p className="max-w-[34ch] text-pretty text-sm text-[var(--muted)]">{body}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  )
}
