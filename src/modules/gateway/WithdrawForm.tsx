import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { formatUsdcDisplay } from '@/lib/format'
import { formatUsdc } from '@/onchain-money'
import { GATEWAY_CHAINS, GATEWAY_DEFAULT_CHAIN, gatewayChainName } from './config'
import { AmountInput, NetworkSelect } from './fields'
import type { GatewayBalances, PendingWithdrawal } from './useBalances'
import type { useGatewayActions } from './useGateway'
import { parseUsdc } from '@/onchain-money'

type Actions = ReturnType<typeof useGatewayActions>

export function WithdrawForm({
  actions,
  balances,
  pending,
}: {
  actions: Actions
  balances: GatewayBalances | undefined
  pending: Record<string, PendingWithdrawal> | undefined
}) {
  const { isConnected } = useAccount()
  const wallet = useWalletModal()
  const funded = GATEWAY_CHAINS.filter((c) => (balances?.perChain[c.key] ?? 0n) > 0n).map((c) => c.key)
  const [chain, setChain] = useState(GATEWAY_DEFAULT_CHAIN)
  const [amount, setAmount] = useState('')
  const [touched, setTouched] = useState(false)

  const from = funded.includes(chain) ? chain : (funded[0] ?? chain)
  const available = balances?.perChain[from]
  let raw: bigint | undefined
  try {
    raw = amount ? parseUsdc(amount) : undefined
  } catch {
    raw = undefined
  }
  const error =
    funded.length === 0
      ? 'You have no confirmed Gateway balance to withdraw.'
      : !amount
        ? 'Enter an amount.'
        : raw === undefined || raw <= 0n
          ? 'Enter a valid USDC amount.'
          : available !== undefined && raw > available
            ? `Amount is more than your confirmed Gateway balance on ${gatewayChainName(from)}.`
            : null

  const submit = () => {
    setTouched(true)
    if (error || actions.busy || raw === undefined) return
    void actions.startWithdrawal({ chain: from, amount: formatUsdc(raw) })
    setAmount('')
  }

  const pendingEntries = Object.entries(pending ?? {})

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[rgba(255,196,77,0.14)] p-3 text-xs text-[var(--ink-2)]">
        A Gateway withdrawal is Circle's trustless exit. It starts a delay (about 7 days), and USDC in withdrawal can no longer be spent. For everyday moves, use Spend.
      </div>

      <NetworkSelect id="gw-withdraw-chain" label="Withdraw from" value={from} onChange={setChain} options={funded.length ? funded : [from]} />
      <AmountInput id="gw-withdraw-amount" value={amount} onChange={setAmount} scope={`Gateway on ${gatewayChainName(from)}`} available={available} connected={isConnected} error={error} showError={touched} />
      {!isConnected ? (
        <button type="button" className="btn btn-primary w-full" onClick={wallet.open}>
          Connect wallet
        </button>
      ) : (
        <button type="button" className="btn btn-primary w-full" disabled={actions.busy !== null} onClick={submit}>
          {actions.busy !== null ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Confirm in your wallet…
            </>
          ) : (
            'Start withdrawal'
          )}
        </button>
      )}

      <div>
        <p className="label mb-2">Withdrawals in progress</p>
        {pendingEntries.length === 0 ? (
          <p className="rounded-2xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)]">None. Started withdrawals appear here with their unlock block.</p>
        ) : (
          <ul className="space-y-2">
            {pendingEntries.map(([key, w]) => (
              <li key={key} className="inner flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="text-sm">
                  <p className="font-semibold tabular-nums">
                    {formatUsdcDisplay(w.amount)} USDC · {gatewayChainName(key)}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {w.ready ? 'Ready to complete.' : `Unlocks at block ${w.unlockBlock.toString()} (current ${w.currentBlock.toString()}).`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary !min-h-[40px]"
                  disabled={!w.ready || actions.busy !== null}
                  onClick={() => void actions.completeWithdrawal({ chain: key, amount: formatUsdc(w.amount) })}
                >
                  Complete withdrawal
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
