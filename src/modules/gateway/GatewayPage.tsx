import { useState } from 'react'
import { useAccount } from 'wagmi'
import { GasStatus } from '@/components/GasStatus'
import { DepositForm, SpendForm } from './ActionForms'
import { BalanceDashboard, NetworkInfoCard } from './BalanceDashboard'
import { GatewayHistory } from './GatewayHistory'
import { GATEWAY_CHAINS } from './config'
import { useGatewayTransfers } from './store'
import { useGatewayBalances, useGatewayNetworks, usePendingWithdrawals } from './useBalances'
import { useGatewayActions } from './useGateway'
import { WithdrawForm } from './WithdrawForm'

type Mode = 'deposit' | 'spend' | 'withdraw'

const MODES: { id: Mode; label: string }[] = [
  { id: 'deposit', label: 'Deposit' },
  { id: 'spend', label: 'Spend' },
  { id: 'withdraw', label: 'Withdraw' },
]

/** Circle Gateway page: its own dashboard, action forms, transaction list, and network list. */
export default function GatewayPage() {
  const { address } = useAccount()
  const actions = useGatewayActions()
  const balances = useGatewayBalances(address)
  const networks = useGatewayNetworks()
  const pending = usePendingWithdrawals(address, networks.data)
  const items = useGatewayTransfers(address)
  const [mode, setMode] = useState<Mode>('deposit')
  const count = (s: string) => items.filter((t) => t.status === s).length

  return (
    <div className="space-y-5">
      <header>
        <p className="mt-1 max-w-[62ch] text-pretty text-sm text-[var(--muted)]">
          Hold one USDC balance across networks. Deposit once, then spend it on any supported testnet or withdraw it back to your wallet.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Circle Gateway dashboard">
        <Stat label="Pending" value={count('pending')} />
        <Stat label="Completed" value={count('completed')} />
        <Stat label="Failed" value={count('failed')} />
        <Stat label="Networks" value={GATEWAY_CHAINS.length} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
        {/* On phones the two columns flatten and `order` puts the balance first, then the actions. */}
        <div className="contents lg:block lg:space-y-5">
          <section className="card order-2 p-5 sm:p-6 lg:order-none" aria-label="Gateway actions">
            <div className="seg mb-4 grid w-full grid-cols-3" role="tablist" aria-label="Gateway action">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className="seg-btn !min-h-[40px]"
                >
                  {m.label}
                </button>
              ))}
            </div>
            {mode === 'deposit' && <DepositForm actions={actions} />}
            {mode === 'spend' && <SpendForm actions={actions} balances={balances.data} />}
            {mode === 'withdraw' && <WithdrawForm actions={actions} balances={balances.data} pending={pending.data} />}
          </section>
          <div className="order-4 lg:order-none">
            <NetworkInfoCard networks={networks.data} loading={networks.isLoading} failed={networks.isError} />
          </div>
        </div>

        <div className="contents lg:block lg:space-y-5">
          <div className="order-1 lg:order-none">
            <BalanceDashboard balances={balances} />
          </div>
          <div className="order-3 lg:order-none">
            <GatewayHistory />
          </div>
          <div className="order-5 lg:order-none">
            <GasStatus />
          </div>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className="display mt-1 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  )
}
