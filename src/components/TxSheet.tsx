import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import type { FlowState } from '@/hooks/useTxFlow'
import { ARC_CHAIN, txUrl } from '@/lib/chain'
import { formatUnitsFixed } from '@/onchain-money'
import { shortAddress } from '@/lib/format'
import { Sheet } from './Sheet'

export interface ReviewRow {
  label: string
  value: string
  mono?: boolean
}

interface TxSheetProps {
  open: boolean
  title: string
  rows: ReviewRow[]
  totalLabel: string
  totalValue: string
  note?: string
  confirmLabel: string
  flow: FlowState
  onConfirm: () => void
  onClose: () => void
  /** Called when the user finishes a successful payment. */
  onDone: () => void
}

export function TxSheet({
  open,
  title,
  rows,
  totalLabel,
  totalValue,
  note,
  confirmLabel,
  flow,
  onConfirm,
  onClose,
  onDone,
}: TxSheetProps) {
  const inFlight = flow.phase === 'approving' || flow.phase === 'wallet' || flow.phase === 'confirming'

  return (
    <Sheet open={open} onClose={onClose} title={title} locked={inFlight}>
      {flow.phase === 'idle' && (
        <div className="space-y-4">
          <ul className="max-h-56 space-y-2 overflow-y-auto" aria-label="Payment details">
            {rows.map((row, i) => (
              <li key={`${row.label}-${i}`} className="flex items-start justify-between gap-3 text-sm">
                <span className="text-[var(--muted)]">{row.label}</span>
                <span className={`text-right font-medium tabular-nums ${row.mono ? 'mono text-xs' : ''}`}>{row.value}</span>
              </li>
            ))}
          </ul>
          <div className="inner flex items-center justify-between p-4">
            <span className="text-sm font-semibold">{totalLabel}</span>
            <span className="display text-2xl font-bold tabular-nums">{totalValue}</span>
          </div>
          {note && <p className="text-xs text-[var(--muted)]">{note}</p>}
          <p className="text-xs text-[var(--subtle)]">Your wallet will ask you to confirm. Nothing is sent until you approve it there.</p>
          <button type="button" className="btn btn-primary w-full" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      )}

      {(flow.phase === 'approving' || flow.phase === 'wallet') && (
        <Status
          icon={<Loader2 className="size-8 animate-spin text-[var(--accent-hover)]" />}
          title={flow.phase === 'approving' ? 'Step 1 of 2: approve USDC' : 'Confirm in your wallet'}
          body={
            flow.phase === 'approving'
              ? 'Approve the exact total for this split in your wallet. The payment comes next.'
              : 'Review the request in your wallet and approve it to continue.'
          }
        />
      )}

      {flow.phase === 'confirming' && (
        <Status
          icon={<Loader2 className="size-8 animate-spin text-[var(--accent-hover)]" />}
          title="Waiting for confirmation"
          body="Your transaction was submitted. Waiting for Arc Testnet to confirm it."
          hash={flow.hash}
        />
      )}

      {flow.phase === 'success' && (
        <div className="space-y-4">
          <Status
            icon={<CheckCircle2 className="size-8 text-[var(--success)]" />}
            title="Payment confirmed"
            body={`${totalValue} moved onchain.`}
            hash={flow.hash}
          />
          <p className="text-center text-xs text-[var(--muted)]">
            {flow.gasFee !== undefined
              ? `Network fee: ${formatUnitsFixed(flow.gasFee, ARC_CHAIN.nativeCurrency.decimals, 6)} ${ARC_CHAIN.nativeCurrency.symbol}, paid by your wallet (not sponsored).`
              : 'Network fee paid by your wallet (not sponsored).'}
          </p>
          <button type="button" className="btn btn-primary w-full" onClick={onDone}>
            Done
          </button>
        </div>
      )}

      {flow.phase === 'failed' && (
        <div className="space-y-4">
          <Status
            icon={<XCircle className="size-8 text-[var(--danger)]" />}
            title="Payment not completed"
            body={flow.error ?? 'Something went wrong.'}
            hash={flow.hash}
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>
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

function Status({ icon, title, body, hash }: { icon: React.ReactNode; title: string; body: string; hash?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center" role="status" aria-live="polite">
      {icon}
      <p className="display text-lg font-semibold">{title}</p>
      <p className="max-w-[28ch] text-pretty text-sm text-[var(--muted)]">{body}</p>
      {hash && (
        <a
          href={txUrl(hash)}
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
