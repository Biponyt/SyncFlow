import { useState } from 'react'
import { BridgePanel } from './BridgePanel'
import { GasStatus } from './GasStatus'
import { GatewayPanel } from './GatewayPanel'
import { TransferTracker } from './TransferTracker'

type Mode = 'cctp' | 'gateway'

const TABS: { id: Mode; label: string; title: string; hint: string }[] = [
  { id: 'cctp', label: 'CCTP V2 bridge', title: 'Bridge USDC', hint: 'Burn on one network, mint on another with Circle CCTP V2.' },
  { id: 'gateway', label: 'Gateway', title: 'Unified balance', hint: 'Hold one USDC balance and spend it on any supported network.' },
]

export default function CrossChainView() {
  const [mode, setMode] = useState<Mode>('cctp')
  const tab = TABS.find((t) => t.id === mode) ?? TABS[0]

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
      <section className="card p-5 sm:p-6" aria-label={tab.title}>
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-muted)] p-1" role="tablist" aria-label="Cross-chain method">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mode === t.id}
              onClick={() => setMode(t.id)}
              className={`min-h-[44px] rounded-xl text-sm font-semibold transition ${mode === t.id ? 'bg-white shadow-sm' : 'text-[var(--muted)]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="mb-4">
          <h2 className="display text-xl font-semibold">{tab.title}</h2>
          <p className="text-sm text-[var(--muted)]">{tab.hint}</p>
        </div>
        {mode === 'cctp' ? <BridgePanel /> : <GatewayPanel />}
      </section>

      <div className="space-y-5">
        <TransferTracker />
        <GasStatus />
      </div>
    </div>
  )
}
