import { ExternalLink } from 'lucide-react'
import { addressUrl, SPLIT_ADDRESS } from '@/lib/chain'
import { shortAddress } from '@/lib/format'
import { History } from '../History'
import { SplitPanel, type SplitInitial } from '../SplitPanel'

interface SplitPageProps {
  init: { rows: SplitInitial[]; nonce: number } | null
  onViewAll: () => void
}

/** Smart split payments through the SyncFlow split contract. */
export function SplitPage({ init, onViewAll }: SplitPageProps) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] xl:items-start">
      <section className="card p-5 sm:p-6" aria-label="Split payment">
        <h2 className="display text-lg font-semibold">Split payment</h2>
        <p className="mb-4 text-sm text-[var(--muted)]">Pay several wallets in one transaction</p>
        <SplitPanel key={init?.nonce ?? 0} initial={init?.rows} />
        {SPLIT_ADDRESS && (
          <a
            href={addressUrl(SPLIT_ADDRESS)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-hover)]"
          >
            Split contract {shortAddress(SPLIT_ADDRESS)} <ExternalLink className="size-3" />
          </a>
        )}
      </section>
      <History variant="compact" limit={6} onViewAll={onViewAll} />
    </div>
  )
}
