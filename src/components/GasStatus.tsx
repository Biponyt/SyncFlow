import { useQuery } from '@tanstack/react-query'
import { Fuel } from 'lucide-react'
import { createPublicClient, http, type Address } from 'viem'
import { getChain } from '@/onchain-facts'

/**
 * Circle contract addresses from developers.circle.com (Paymaster addresses and Gas Station
 * contract addresses pages). Their presence is verified onchain below, never assumed.
 */
const CIRCLE_GAS_CONTRACTS: { name: string; address: Address }[] = [
  { name: 'Circle Paymaster v0.7', address: '0x31BE08D380A21fc740883c0BC434FcFc88740b58' },
  { name: 'Circle Paymaster v0.8', address: '0x3BA9A96eE3eFf3A69E2B18886AcF52027EFF8966' },
  { name: 'Circle Gas Station', address: '0x7ceA357B5AC0639F89F9e378a1f03Aa5005C0a25' },
]

/** Read-only checks on Arc Testnet and Base Sepolia (where Circle's Paymaster is deployed). */
const CHECK_CHAINS = { Arc_Testnet: 5042002, Base_Sepolia: 84532 } as const
type CheckChain = keyof typeof CHECK_CHAINS

function clientFor(chain: CheckChain) {
  const rpc = getChain(CHECK_CHAINS[chain])?.rpcUrls[0]
  if (!rpc) throw new Error(`No RPC configured for ${chain}`)
  return createPublicClient({ transport: http(rpc) })
}

function useDeployed(chain: CheckChain, address: Address) {
  return useQuery({
    queryKey: ['code', chain, address],
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async () => {
      const code = await clientFor(chain).getCode({ address })
      return code !== undefined && code !== '0x'
    },
  })
}

function Cell({ chain, address }: { chain: CheckChain; address: Address }) {
  const q = useDeployed(chain, address)
  if (q.isLoading) return <span className="skeleton inline-block h-4 w-16 align-middle" />
  if (q.isError) return <span className="text-[var(--subtle)]">Unavailable</span>
  return q.data ? <span className="font-semibold text-[var(--success)]">Deployed</span> : <span className="text-[var(--muted)]">Not deployed</span>
}

export function GasStatus() {
  return (
    <section className="card p-5 sm:p-6" aria-label="Gas and sponsorship status">
      <div className="flex items-center gap-2">
        <Fuel className="size-5" />
        <h2 className="display text-xl font-semibold">Gas and sponsorship</h2>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-muted)] p-3">
        <span className="text-sm font-medium">Gas on your transactions</span>
        <span className="rounded-full bg-[var(--surface-strong)] px-2.5 py-1 text-xs font-semibold">Paid by you</span>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">
        No transaction in SyncFlow is sponsored. After each payment or transfer, the network fee your wallet actually paid is shown from its receipt.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="label pb-2 text-left">Circle gas contracts, checked onchain</caption>
          <thead>
            <tr className="text-[var(--subtle)]">
              <th className="pb-1.5 pr-2 font-semibold">Contract</th>
              <th className="pb-1.5 pr-2 font-semibold">Arc Testnet</th>
              <th className="pb-1.5 font-semibold">Base Sepolia</th>
            </tr>
          </thead>
          <tbody>
            {CIRCLE_GAS_CONTRACTS.map((c) => (
              <tr key={c.name} className="border-t border-[var(--border)]">
                <td className="py-2 pr-2">{c.name}</td>
                {(Object.keys(CHECK_CHAINS) as CheckChain[]).map((chain) => (
                  <td key={chain} className="py-2 pr-2">
                    <Cell chain={chain} address={c.address} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 space-y-2 text-xs text-[var(--muted)]">
        <li>
          <span className="font-semibold text-[var(--ink)]">Paymaster (pay gas in USDC):</span> Circle has not deployed it on Arc Testnet. Arc already uses USDC as its
          gas token, so your wallet pays fees in USDC directly.
        </li>
        <li>
          <span className="font-semibold text-[var(--ink)]">Gas sponsorship:</span> Circle Gas Station is live on Arc Testnet, but it only sponsors Circle smart-account
          wallets under a policy you configure in the Circle Console. SyncFlow uses your own wallet (MetaMask, Rabby, OKX and others), which is not eligible, so
          sponsorship is not active.
        </li>
      </ul>
    </section>
  )
}
