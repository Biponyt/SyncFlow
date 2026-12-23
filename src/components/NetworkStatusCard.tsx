import { Fuel } from 'lucide-react'
import { formatGwei } from 'viem'
import { useNetworkStatus } from '@/hooks/useNetworkStatus'
import { ARC_CHAIN } from '@/lib/chain'
import { formatUnitsFixed } from '@/onchain-money'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="min-w-0 whitespace-nowrap text-right font-semibold tabular-nums">{children}</dd>
    </div>
  )
}

/** Live Arc Testnet status read from the RPC: health, fee, and latest block. */
export function NetworkStatusCard({ className = '' }: { className?: string }) {
  const status = useNetworkStatus()
  const s = status.data
  const decimals = ARC_CHAIN.nativeCurrency.decimals

  const health = status.isError
    ? { text: 'Unreachable', cls: 'text-[var(--danger)]' }
    : !s
      ? { text: 'Checking…', cls: 'text-[var(--muted)]' }
      : s.health === 'healthy'
        ? { text: 'Healthy', cls: 'text-[var(--success)]' }
        : { text: 'Delayed', cls: 'text-[var(--warn)]' }

  return (
    <section className={`card p-5 ${className}`} aria-label="Arc Testnet status">
      <h2 className="display flex items-center gap-2 text-base font-semibold">
        <Fuel className="size-[18px] text-[var(--success)]" /> {ARC_CHAIN.name} Status
      </h2>
      <dl className="mt-3 divide-y divide-[var(--border)]">
        <Row label="Network">
          <span className={health.cls}>{health.text}</span>
        </Row>
        <Row label={s?.transferFee !== undefined ? 'Fee' : 'Gas price'}>
          {!s ? (
            <span className="skeleton inline-block h-4 w-16 align-middle" />
          ) : s.transferFee !== undefined ? (
            `${formatUnitsFixed(s.transferFee, decimals, 4)} USDC`
          ) : (
            `${Number(formatGwei(s.gasPrice)).toLocaleString(undefined, { maximumFractionDigits: 1 })} gwei`
          )}
        </Row>
        <Row label="Block">{s ? `#${s.block.toLocaleString()}` : <span className="skeleton inline-block h-4 w-20 align-middle" />}</Row>
      </dl>
      <p className="mt-2 text-[11px] text-[var(--subtle)]">USDC pays network fees on Arc. Read live from the RPC.</p>
    </section>
  )
}
