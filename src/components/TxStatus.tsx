import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { ARC_CHAIN_ID } from '@/config/chain'
import type { SendPhase } from '@/hooks/useSend'
import { shortHash } from '@/lib/format'
import { buildTxExplorerUrl } from '@/onchain-facts'

interface Props {
  phase: SendPhase
  hash?: string
  error?: string
}

/** Honest status only: every state here comes from the wallet or the receipt. */
export function TxStatus({ phase, hash, error }: Props) {
  if (phase === 'idle') return null

  const link = hash && (
    <a className="sf-link" href={buildTxExplorerUrl(ARC_CHAIN_ID, hash)} target="_blank" rel="noopener noreferrer">
      {shortHash(hash)} <ExternalLink size={13} />
    </a>
  )

  return (
    <div className={`sf-status ${phase}`} role="status" aria-live="polite">
      {phase === 'confirm' && (
        <>
          <Loader2 size={18} className="sf-spin" />
          <div>
            <strong>Confirm in wallet</strong>
            <span>Approve the transaction in your wallet to continue.</span>
          </div>
        </>
      )}
      {phase === 'pending' && (
        <>
          <Loader2 size={18} className="sf-spin" />
          <div>
            <strong>Pending</strong>
            <span>Waiting for confirmation. {link}</span>
          </div>
        </>
      )}
      {phase === 'confirmed' && (
        <>
          <CheckCircle2 size={18} />
          <div>
            <strong>Confirmed</strong>
            <span>Your payment was sent. {link}</span>
          </div>
        </>
      )}
      {phase === 'failed' && (
        <>
          <XCircle size={18} />
          <div>
            <strong>Failed</strong>
            <span>
              {error ?? 'The transaction did not complete.'} {link}
            </span>
          </div>
        </>
      )}
    </div>
  )
}
