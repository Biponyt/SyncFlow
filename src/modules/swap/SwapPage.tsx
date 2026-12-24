import { useAccount } from 'wagmi'
import { SWAP_CHAIN_NAME, SWAP_TOKENS } from './config'
import { useSwapRecords } from './store'
import { SwapForm } from './SwapForm'
import { SwapHistory } from './SwapHistory'
import { fmtAmount, useSwapBalances } from './useSwap'

/** Circle Swap page: its own dashboard, swap form, balances and on-chain history. Arc Testnet only. */
export default function SwapPage() {
  const { address } = useAccount()
  const balances = useSwapBalances(address)
  const records = useSwapRecords(address)
  const count = (s: string) => records.filter((r) => r.status === s).length

  return (
    <div className="space-y-5">
      <p className="max-w-[62ch] text-pretty text-sm text-[var(--muted)]">
        Swap USDC, EURC and cirBTC on {SWAP_CHAIN_NAME} with Circle's swap service. Whether a pair can be swapped is checked live, because testnet routes and liquidity change.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Circle Swap dashboard">
        <Stat label="Pending" value={count('pending')} />
        <Stat label="Completed" value={count('completed')} />
        <Stat label="Failed" value={count('failed')} />
        <Stat label="Tokens" value={SWAP_TOKENS.length} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
        <section className="card min-w-0 p-5 sm:p-6" aria-label="Swap tokens">
          <h2 className="display mb-4 text-xl font-semibold">Swap</h2>
          <SwapForm balances={balances.data} />
        </section>

        <div className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6" aria-label="Wallet balances">
            <h2 className="display text-xl font-semibold">Your balances</h2>
            <p className="mb-3 text-sm text-[var(--muted)]">Read from {SWAP_CHAIN_NAME} for your connected wallet.</p>
            <ul className="divide-y divide-[var(--border)]">
              {SWAP_TOKENS.map((t) => (
                <li key={t.symbol} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold">{t.symbol}</p>
                    <p className="text-xs text-[var(--subtle)]">{t.name}</p>
                  </div>
                  <span className="display text-lg font-semibold tabular-nums">
                    {!address ? '-' : balances.isLoading ? <span className="skeleton inline-block h-5 w-16 align-middle" /> : balances.data ? fmtAmount(balances.data[t.symbol], t.decimals) : '-'}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-[var(--subtle)]">Need test tokens? The Circle faucet at faucet.circle.com gives USDC and EURC on Arc Testnet. cirBTC is only available through swaps.</p>
          </section>
          <SwapHistory />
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
