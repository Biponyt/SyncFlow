import { useMemo, useState } from 'react'
import { ArrowDownUp, Loader2 } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useBridgeEstimate, useCrossChain } from '@/hooks/useCrossChain'
import { useChainUsdcBalance } from '@/hooks/useChainUsdcBalance'
import { ARC_KEY, xchainName } from '@/lib/crosschain'
import { formatUsdcDisplay, isValidAddress, sanitizeAmountInput } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { ChainSelect } from './ChainSelect'
import { useWalletModal } from './WalletModal'

export function BridgePanel() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const cross = useCrossChain()
  const [from, setFrom] = useState(ARC_KEY)
  const [to, setTo] = useState('Base_Sepolia')
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')
  const [touched, setTouched] = useState(false)

  const balance = useChainUsdcBalance(from, address)
  const effectiveRecipient = recipient.trim() || address || ''

  const raw = useMemo(() => {
    try {
      return amount ? parseUsdc(amount) : undefined
    } catch {
      return undefined
    }
  }, [amount])

  const sameChain = from === to
  const recipientOk = isValidAddress(effectiveRecipient)
  const amountError = !amount
    ? 'Enter an amount.'
    : raw === undefined || raw <= 0n
      ? 'Enter a valid USDC amount.'
      : balance.data !== undefined && raw > balance.data
        ? `Amount is more than your ${xchainName(from)} USDC balance.`
        : null
  const formError = sameChain ? 'Choose two different networks.' : !recipientOk ? 'Enter a valid recipient address.' : amountError

  const estimate = useBridgeEstimate({
    from,
    to,
    amount: raw !== undefined && raw > 0n ? formatUsdc(raw) : '',
    recipient: effectiveRecipient,
    enabled: isConnected && !sameChain && recipientOk && raw !== undefined && raw > 0n,
  })

  const bridging = cross.busy !== null
  const canSubmit = !formError && estimate.isSuccess && !bridging

  const submit = () => {
    setTouched(true)
    if (!canSubmit) return
    void cross.startBridge({ from, to, amount: formatUsdc(raw as bigint), recipient: effectiveRecipient })
    setAmount('')
  }

  const flip = () => {
    setFrom(to)
    setTo(from)
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <ChainSelect id="bridge-from" label="From" value={from} onChange={setFrom} />
        <button
          type="button"
          onClick={flip}
          aria-label="Swap source and destination"
          className="mb-1 flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-white/80 hover:bg-white"
        >
          <ArrowDownUp className="size-4 rotate-90" />
        </button>
        <ChainSelect id="bridge-to" label="To" value={to} onChange={setTo} />
      </div>

      <div>
        <label htmlFor="bridge-amount" className="label">
          Amount
        </label>
        <div className={`inner mt-1.5 p-4 ${touched && amountError ? 'invalid' : ''}`}>
          <div className="flex items-baseline gap-2">
            <input
              id="bridge-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
              placeholder="0.00"
              autoComplete="off"
              className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-slate-300"
            />
            <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[var(--subtle)]">on {xchainName(from)}</span>
            <button
              type="button"
              disabled={balance.data === undefined || balance.data === 0n}
              onClick={() => balance.data !== undefined && setAmount(formatUsdc(balance.data))}
              className="font-semibold text-[var(--accent-hover)] disabled:opacity-40"
            >
              {!isConnected ? 'Connect to see balance' : balance.data !== undefined ? `Balance ${formatUsdcDisplay(balance.data)} · Max` : 'Loading balance…'}
            </button>
          </div>
        </div>
        {touched && amountError && <p className="mt-1.5 text-xs text-[var(--danger)]">{amountError}</p>}
      </div>

      <div>
        <label htmlFor="bridge-recipient" className="label">
          Recipient on {xchainName(to)}
        </label>
        <div className={`inner mt-1.5 ${recipient && !recipientOk ? 'invalid' : ''}`}>
          <input
            id="bridge-recipient"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder={address ?? 'Your connected wallet'}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            className="mono min-h-[48px] w-full bg-transparent px-4 text-sm outline-none placeholder:text-[var(--subtle)]"
          />
        </div>
        <p className="mt-1.5 text-xs text-[var(--subtle)]">Leave empty to receive on your own wallet.</p>
      </div>

      <Quote estimate={estimate} enabled={!sameChain && recipientOk && raw !== undefined && raw > 0n} connected={isConnected} />

      {!isConnected ? (
        <button type="button" className="btn btn-primary w-full" onClick={wallet.open}>
          Connect wallet
        </button>
      ) : (
        <button type="button" className="btn btn-primary w-full" disabled={bridging || (touched && !canSubmit)} onClick={submit}>
          {bridging ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Confirm in your wallet…
            </>
          ) : (
            `Bridge ${amount || ''} USDC`.replace('  ', ' ')
          )}
        </button>
      )}
      {touched && formError && !amountError && <p className="text-xs text-[var(--danger)]">{formError}</p>}
      <p className="text-xs text-[var(--muted)]">
        CCTP V2 burns your USDC on {xchainName(from)} and mints it on {xchainName(to)}. Your wallet confirms the approval and the burn;
        Circle's forwarding service submits the mint, so you need no gas on the destination.
      </p>
    </div>
  )
}

function Quote({
  estimate,
  enabled,
  connected,
}: {
  estimate: ReturnType<typeof useBridgeEstimate>
  enabled: boolean
  connected: boolean
}) {
  if (!connected || !enabled) return null
  if (estimate.isLoading) {
    return (
      <div className="inner space-y-2 p-4" aria-label="Loading fee quote">
        <div className="skeleton h-3.5 w-1/2" />
        <div className="skeleton h-3.5 w-2/3" />
      </div>
    )
  }
  if (estimate.isError) {
    return (
      <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
        Circle could not quote this transfer: {(estimate.error).message.slice(0, 180)}
      </p>
    )
  }
  const data = estimate.data
  if (!data) return null
  const fees = (data.fees ?? []).filter((f) => f.amount !== null)
  const gas = (data.gasFees ?? []).filter((g) => g.fees !== null)
  return (
    <div className="inner space-y-1.5 p-4 text-sm" aria-label="Fee quote">
      <p className="label">Circle fee quote</p>
      {fees.map((f) => (
        <Row key={f.type} label={f.type === 'forwarder' ? 'Forwarding fee (destination mint)' : `${f.type} fee`} value={`${f.amount} ${f.token}`} />
      ))}
      {gas.map((g) => (
        <Row key={g.name} label={`Network fee: ${g.name.toLowerCase()}`} value={`${g.fees?.fee} ${g.token}`} />
      ))}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </div>
  )
}
