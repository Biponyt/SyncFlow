import { ExternalLink } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useAccount } from 'wagmi'
import { formatUsdcDisplay, shortAddress } from '@/lib/format'
import { GATEWAY_CHAINS, gatewayAddressUrl } from './config'
import type { GatewayBalances, GatewayNetworkInfo } from './useBalances'
import type { UseQueryResult } from '@tanstack/react-query'

export function BalanceDashboard({ balances }: { balances: UseQueryResult<GatewayBalances> }) {
  const { isConnected } = useAccount()
  return (
    <section className="card p-5 sm:p-6" aria-label="Unified USDC balance">
      <div className="flex items-center gap-2">
        <TokenUSDC variant="branded" size={20} />
        <h2 className="display text-xl font-semibold">Unified USDC balance</h2>
      </div>

      {!isConnected ? (
        <p className="mt-3 text-sm text-[var(--muted)]">Connect a wallet to see your confirmed Gateway balance across networks.</p>
      ) : balances.isLoading ? (
        <div className="skeleton mt-4 h-10 w-40" aria-label="Loading Gateway balance" />
      ) : balances.isError ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-sm text-[var(--danger)]">
          <span>Could not load your Gateway balance.</span>
          <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => void balances.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <p className="display mt-3 text-4xl font-bold tabular-nums">
            {formatUsdcDisplay(balances.data?.total ?? 0n)} <span className="text-base font-medium text-[var(--subtle)]">USDC</span>
          </p>
          <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {GATEWAY_CHAINS.map((c) => (
              <li key={c.key} className="flex justify-between gap-2">
                <span className="text-[var(--muted)]">{c.name}</span>
                <span className="tabular-nums">{formatUsdcDisplay(balances.data?.perChain[c.key] ?? 0n)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[var(--subtle)]">Only confirmed deposits count. A new deposit appears after its network finalizes it.</p>
        </>
      )}
    </section>
  )
}

export function NetworkInfoCard({ networks, loading, failed }: { networks: Record<string, GatewayNetworkInfo> | undefined; loading: boolean; failed: boolean }) {
  return (
    <section className="card p-5 sm:p-6" aria-label="Supported Gateway networks">
      <h2 className="display text-xl font-semibold">Supported networks</h2>
      <p className="mb-3 text-sm text-[var(--muted)]">Gateway domains and Gateway Wallet contracts, read from Circle's App Kit.</p>
      {loading ? (
        <div className="space-y-2" aria-label="Loading networks">
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-5/6" />
        </div>
      ) : failed ? (
        <p className="text-sm text-[var(--danger)]">Could not load network details.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {GATEWAY_CHAINS.map((c) => {
            const info = networks?.[c.key]
            return (
              <li key={c.key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span>{c.name}</span>
                <span className="flex items-center gap-2 text-xs text-[var(--subtle)]">
                  <span className="tabular-nums">domain {info?.domain ?? '–'}</span>
                  {info?.wallet && (
                    <a
                      href={gatewayAddressUrl(c.key, info.wallet)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mono inline-flex items-center gap-1 text-[var(--accent-hover)]"
                      aria-label={`Gateway Wallet on ${c.name}`}
                    >
                      {shortAddress(info.wallet)} <ExternalLink className="size-3" />
                    </a>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
