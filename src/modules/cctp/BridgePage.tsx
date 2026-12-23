import { useAccount } from 'wagmi'
import { GasStatus } from '@/components/GasStatus'
import { BridgeForm, type BridgeInitial } from './BridgeForm'
import { BridgeHistory } from './BridgeHistory'
import { CCTP_CHAINS } from './config'
import { useCctpTransfers } from './store'
import { useCctpBridge } from './useBridge'

/** CCTP V2 Bridge page: its own dashboard, form, status list, and network list. */
export default function BridgePage({ initial }: { initial?: BridgeInitial | null }) {
  const { address } = useAccount()
  const bridge = useCctpBridge()
  const transfers = useCctpTransfers(address)
  const count = (s: string) => transfers.filter((t) => t.status === s).length

  return (
    <div className="space-y-5">
      <header>
        <p className="mt-1 max-w-[62ch] text-pretty text-sm text-[var(--muted)]">
          Move USDC between testnets with Circle's Cross-Chain Transfer Protocol: burn on the source network, Circle attests, and USDC is minted on the destination.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="CCTP V2 dashboard">
        <Stat label="Pending" value={count('pending')} />
        <Stat label="Completed" value={count('completed')} />
        <Stat label="Failed" value={count('failed')} />
        <Stat label="Networks" value={CCTP_CHAINS.length} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
        {/* On phones the two columns flatten and `order` keeps the form and its transfers together. */}
        <div className="contents lg:block lg:space-y-5">
          <section className="card order-1 p-5 sm:p-6 lg:order-none" aria-label="Bridge USDC">
            <h2 className="display mb-4 text-xl font-semibold">Bridge USDC</h2>
            <BridgeForm key={initial?.nonce ?? 0} bridge={bridge} initial={initial ?? undefined} />
          </section>
          <section className="card order-3 p-5 sm:p-6 lg:order-none" aria-label="Supported CCTP networks">
            <h2 className="display text-xl font-semibold">Supported networks</h2>
            <p className="mb-3 text-sm text-[var(--muted)]">Testnets with verified CCTP V2 domains and USDC.</p>
            <ul className="space-y-1.5 text-sm">
              {CCTP_CHAINS.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-3">
                  <span>{c.name}</span>
                  <span className="text-xs tabular-nums text-[var(--subtle)]">
                    domain {c.domain} · chain {c.chainId}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="contents lg:block lg:space-y-5">
          <div className="order-2 lg:order-none">
            <BridgeHistory bridge={bridge} />
          </div>
          <div className="order-4 lg:order-none">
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
