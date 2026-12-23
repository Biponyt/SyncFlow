import { BalanceCard, type QuickAction } from '../BalanceCard'
import { History } from '../History'
import { NetworkStatusCard } from '../NetworkStatusCard'
import { SendPanel, type Prefill } from '../SendPanel'
import { SparkCard, VolumeCard } from '../VolumeCard'

interface HomePageProps {
  prefill: Prefill | null
  onScan: () => void
  onAction: (action: QuickAction) => void
  onViewAll: () => void
}

/** Dashboard: balance and quick actions, Send form, volume chart, recent activity, network status. */
export function HomePage({ prefill, onScan, onAction, onViewAll }: HomePageProps) {
  const focusSend = (action: QuickAction) => {
    if (action === 'send') document.getElementById('send-to')?.focus()
    else onAction(action)
  }

  return (
    <div className="grid gap-4 xl:grid-cols-12 xl:items-start">
      <div className="space-y-4 xl:col-span-5">
        <BalanceCard active="send" onAction={focusSend} />
        <section className="card p-5 sm:p-6" aria-label="Send USDC">
          <h2 className="display text-lg font-semibold">Send USDC</h2>
          <p className="mb-4 text-sm text-[var(--muted)]">Pay any wallet on Arc Testnet</p>
          <SendPanel key={prefill?.nonce ?? 0} prefill={prefill} onScan={onScan} />
        </section>
      </div>

      <div className="space-y-4 xl:col-span-7">
        <VolumeCard className="hidden md:block" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-[minmax(0,1fr)_15rem]">
          <SparkCard className="md:hidden" />
          <div className="min-w-0">
            <History variant="compact" onViewAll={onViewAll} />
          </div>
          <NetworkStatusCard className="col-span-2 md:col-span-1" />
        </div>
      </div>
    </div>
  )
}
