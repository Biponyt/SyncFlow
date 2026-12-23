import { History } from '../History'
import { ReceivePanel } from '../ReceivePanel'
import { SendPanel, type Prefill } from '../SendPanel'

export type TransferTab = 'send' | 'receive'

interface TransferPageProps {
  tab: TransferTab
  onTab: (tab: TransferTab) => void
  prefill: Prefill | null
  onScan: () => void
  onViewAll: () => void
}

/** Send, receive and scan USDC payments. */
export function TransferPage({ tab, onTab, prefill, onScan, onViewAll }: TransferPageProps) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] xl:items-start">
      <section className="card p-5 sm:p-6" aria-label={tab === 'send' ? 'Send USDC' : 'Receive USDC'}>
        <div className="seg mb-5 flex w-full" role="group" aria-label="Transfer type">
          {(['send', 'receive'] as const).map((t) => (
            <button key={t} type="button" className="seg-btn flex-1 capitalize" aria-pressed={tab === t} onClick={() => onTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <h2 className="display text-lg font-semibold">{tab === 'send' ? 'Send USDC' : 'Receive USDC'}</h2>
        <p className="mb-4 text-sm text-[var(--muted)]">{tab === 'send' ? 'Pay any wallet on Arc Testnet' : 'Share your address or a QR code'}</p>
        {tab === 'send' ? <SendPanel key={prefill?.nonce ?? 0} prefill={prefill} onScan={onScan} /> : <ReceivePanel />}
      </section>
      <History variant="compact" limit={6} onViewAll={onViewAll} />
    </div>
  )
}
