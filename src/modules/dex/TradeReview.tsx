import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { shortAddress } from '@/lib/format'
import { DEX_CHAIN_NAME, dexTxUrl } from './config'
import type { TradeQuote } from './useTrade'
import type { TradeRecord } from './store'

export interface ReviewDetails {
  sideLabel: string
  pairLabel: string
  tokenIn: string
  tokenOut: string
  amountIn: string
  quote: TradeQuote
  rateText: string
  referenceText: string
  slippagePct: string
  networkFee: string
  circleFee: string
}

interface TradeReviewProps {
  open: boolean
  details: ReviewDetails | null
  record: TradeRecord | undefined
  onConfirm: () => void
  onClose: () => void
  onDone: () => void
}

/** Review, wallet confirmation and on-chain status for one swap. The wallet is only asked after the Confirm click. */
export function TradeReview({ open, details, record, onConfirm, onClose, onDone }: TradeReviewProps) {
  const inFlight = record?.status === 'pending'

  return (
    <Sheet open={open && details !== null} onClose={onClose} title="Review trade" locked={inFlight}>
      {details && !record && (
        <div className="space-y-4">
          <p className="rounded-xl bg-[var(--warn-bg)] p-3 text-xs text-[var(--warn)]">
            Testnet trade. You are trading Arc Testnet test tokens on {DEX_CHAIN_NAME}. They are not real {details.tokenOut === 'cirBTC' || details.tokenIn === 'cirBTC' ? 'Bitcoin' : 'money'} and have no market value.
          </p>
          <div className="inner space-y-1 p-4">
            <p className="label">{details.sideLabel} {details.pairLabel}: you pay</p>
            <p className="display text-2xl font-bold tabular-nums">
              {details.amountIn} {details.tokenIn}
            </p>
            <p className="label pt-2">You receive (estimated)</p>
            <p className="display text-2xl font-bold tabular-nums">
              {details.quote.amountOut} {details.tokenOut}
            </p>
          </div>
          <ul className="space-y-2 text-sm" aria-label="Trade details">
            <Row label="Arc Testnet price" value={details.rateText} />
            <Row label={`Minimum received (${details.slippagePct} slippage)`} value={details.quote.minOut ? `${details.quote.minOut} ${details.tokenOut}` : 'Not provided'} />
            <Row label="Global reference (not executable)" value={details.referenceText} />
            <Row label="Network fee (estimate)" value={details.networkFee} />
            <Row label="Circle fee" value={details.circleFee} />
            <Row label="Network" value={DEX_CHAIN_NAME} />
          </ul>
          <p className="text-xs text-[var(--muted)]">
            This trade is routed through {details.quote.provider === 'lifi' ? 'LI.FI, a third-party aggregator' : details.quote.provider}
            {details.quote.steps.length ? ` (${details.quote.steps.join(', ')})` : ''}. It may change by route, and the provider's terms apply. Quotes are estimates and can move before execution.
          </p>
          <p className="text-xs text-[var(--subtle)]">Your wallet will ask you to approve this. Nothing happens until you confirm there.</p>
          <button type="button" className="btn btn-primary w-full" onClick={onConfirm}>
            Confirm trade
          </button>
        </div>
      )}

      {record?.status === 'pending' && !record.txHash && (
        <Status icon={<Loader2 className="size-8 animate-spin text-[var(--accent-hover)]" />} title="Confirm in your wallet" body="Approve the trade in your wallet. It may ask for a token approval first." />
      )}

      {record?.status === 'pending' && record.txHash && (
        <Status icon={<Loader2 className="size-8 animate-spin text-[var(--accent-hover)]" />} title="Waiting for confirmation" body="Your trade was submitted. Waiting for Arc Testnet to confirm it." hash={record.txHash} />
      )}

      {record?.status === 'completed' && (
        <div className="space-y-4">
          <Status
            icon={<CheckCircle2 className="size-8 text-[var(--success)]" />}
            title="Trade confirmed"
            body={`${record.amountIn} ${record.tokenIn} traded${record.amountOut ? ` for ${record.amountOut} ${record.tokenOut}` : ''}.`}
            hash={record.txHash}
          />
          <p className="text-center text-xs text-[var(--muted)]">Network fee paid by your wallet in USDC (not sponsored).</p>
          <button type="button" className="btn btn-primary w-full" onClick={onDone}>
            Done
          </button>
        </div>
      )}

      {record?.status === 'failed' && (
        <div className="space-y-4">
          <Status icon={<XCircle className="size-8 text-[var(--danger)]" />} title="Trade not completed" body={record.error ?? 'Something went wrong.'} hash={record.txHash} />
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={onDone}>
              Close
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={onConfirm}>
              Try again
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-start justify-between gap-3">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </li>
  )
}

function Status({ icon, title, body, hash }: { icon: React.ReactNode; title: string; body: string; hash?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center" role="status" aria-live="polite">
      {icon}
      <p className="display text-lg font-semibold">{title}</p>
      <p className="max-w-[30ch] text-pretty text-sm text-[var(--muted)]">{body}</p>
      {hash && (
        <a
          href={dexTxUrl(hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mono mt-1 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--field)] px-3 py-1.5 text-xs text-[var(--accent-hover)]"
        >
          {shortAddress(hash)}
          <ExternalLink className="size-3" />
        </a>
      )}
    </div>
  )
}
