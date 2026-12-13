import { ArrowDownLeft, ArrowUpRight, RefreshCw } from 'lucide-react'
import { useAccount } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config/chain'
import { formatBalance } from '@/hooks/useBalance'
import { useHistory } from '@/hooks/useHistory'
import { formatTime, shortAddress, shortHash } from '@/lib/format'
import type { HistoryItem } from '@/lib/history'
import { buildTxExplorerUrl } from '@/onchain-facts'

const STATUS_LABEL = { success: 'Confirmed', failed: 'Failed', pending: 'Pending' } as const

function Row({ item }: { item: HistoryItem }) {
  const sent = item.type === 'sent'
  return (
    <li>
      <a
        className="sf-row"
        href={buildTxExplorerUrl(ARC_CHAIN_ID, item.hash)}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className={`sf-row-icon ${item.type}`}>{sent ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}</span>
        <span className="sf-row-main">
          <strong>{sent ? 'Sent' : 'Received'}</strong>
          <span className="sf-hint">
            {sent ? 'To' : 'From'} {shortAddress(item.counterparty)}
          </span>
          {item.memo && <span className="sf-memo">“{item.memo}”</span>}
          <span className="sf-hint sf-mono">{shortHash(item.hash)}</span>
        </span>
        <span className="sf-row-side">
          <strong className={sent ? 'out' : 'in'}>
            {sent ? '−' : '+'}
            {formatBalance(item.amount, 2)} USDC
          </strong>
          <span className="sf-hint">{formatTime(item.timestamp)}</span>
          <span className={`sf-pill ${item.status}`}>{STATUS_LABEL[item.status]}</span>
        </span>
      </a>
    </li>
  )
}

export function HistoryTab() {
  const { address, isConnected } = useAccount()
  const { data, isLoading, isFetching, isError, refetch } = useHistory(address)

  if (!isConnected || !address) {
    return (
      <div className="sf-empty">
        <h2 className="sf-h2">Connect your wallet</h2>
        <p>Connect to see your recent USDC transactions on Arc Testnet.</p>
      </div>
    )
  }

  return (
    <section className="sf-section">
      <div className="sf-row-head">
        <h2 className="sf-h2">Recent activity</h2>
        <button className="sf-btn ghost" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw size={16} className={isFetching ? 'sf-spin' : ''} /> Refresh
        </button>
      </div>

      {isLoading && <p className="sf-empty-inline">Loading transactions…</p>}
      {isError && !data && (
        <p className="sf-banner error">Could not load history. Check your connection and press Refresh.</p>
      )}
      {data && data.length === 0 && (
        <div className="sf-empty-inline">
          <strong>No transactions yet</strong>
          <p>Payments you send or receive will show up here.</p>
        </div>
      )}
      {data && data.length > 0 && (
        <ul className="sf-list">
          {data.map((item) => (
            <Row key={item.hash} item={item} />
          ))}
        </ul>
      )}
    </section>
  )
}
