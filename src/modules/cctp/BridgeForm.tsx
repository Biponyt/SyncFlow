import { useMemo, useState } from 'react'
import { ArrowDownUp, Loader2 } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { formatUsdcDisplay, isValidAddress, sanitizeAmountInput } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { CCTP_CHAINS, CCTP_DEFAULT_FROM, CCTP_DEFAULT_TO, cctpChainName } from './config'
import { NetworkSelect } from './NetworkSelect'
import { useCctpBalance, useCctpBridge, useCctpQuote } from './useBridge'

/** Optional starting values, for example from the Payment Assistant. Unknown networks are ignored. */
export interface BridgeInitial {
  from?: string
  to?: string
  amount?: string
  nonce?: number
}

const knownChain = (key: string | undefined, fallback: string) => (key && CCTP_CHAINS.some((c) => c.key === key) ? key : fallback)

export function BridgeForm({ bridge, initial }: { bridge: ReturnType<typeof useCctpBridge>; initial?: BridgeInitial }) {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const [from, setFrom] = useState(() => knownChain(initial?.from, CCTP_DEFAULT_FROM))
  const [to, setTo] = useState(() => knownChain(initial?.to, CCTP_DEFAULT_TO))
  const [amount, setAmount] = useState(() => sanitizeAmountInput(initial?.amount ?? ''))
  const [recipient, setRecipient] = useState('')
  const [touched, setTouched] = useState(false)

  const balance = useCctpBalance(from, address)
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
        ? `Amount is more than your ${cctpChainName(from)} USDC balance.`
        : null
  const formError = sameChain ? 'Choose two different networks.' : !recipientOk ? 'Enter a valid recipient address.' : amountError

  const quoteEnabled = !sameChain && recipientOk && raw !== undefined && raw > 0n
  const quote = useCctpQuote({
    from,
    to,
    amount: raw !== undefined && raw > 0n ? formatUsdc(raw) : '',
    recipient: effectiveRecipient,
    enabled: isConnected && quoteEnabled,
  })

  const bridging = bridge.busy !== null
  const canSubmit = !formError && quote.isSuccess && !bridging

  const submit = () => {
    setTouched(true)
    if (!canSubmit) return
    void bridge.startBridge({ from, to, amount: formatUsdc(raw as bigint), recipient: effectiveRecipient })
    setAmount('')
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <NetworkSelect id="cctp-from" label="From" value={from} onChange={setFrom} />
        <button
          type="button"
          onClick={() => {
            setFrom(to)
            setTo(from)
          }}
          aria-label="Swap source and destination"
          className="mb-1 flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--field)] hover:bg-[var(--hover)]"
        >
          <ArrowDownUp className="size-4 rotate-90" />
        </button>
        <NetworkSelect id="cctp-to" label="To" value={to} onChange={setTo} />
      </div>

      <div>
        <label htmlFor="cctp-amount" className="label">
          Amount
        </label>
        <div className={`inner mt-1.5 p-4 ${touched && amountError ? 'invalid' : ''}`}>
          <div className="flex items-baseline gap-2">
            <input
              id="cctp-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
              placeholder="0.00"
              autoComplete="off"
              className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
            />
            <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[var(--subtle)]">on {cctpChainName(from)}</span>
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
        <label htmlFor="cctp-recipient" className="label">
          Recipient on {cctpChainName(to)}
        </label>
        <div className={`inner mt-1.5 ${recipient && !recipientOk ? 'invalid' : ''}`}>
          <input
            id="cctp-recipient"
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

      <Quote quote={quote} show={isConnected && quoteEnabled} />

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
        CCTP V2 burns your USDC on {cctpChainName(from)} and mints it on {cctpChainName(to)}. Your wallet confirms the approval and the burn;
        Circle's forwarding service submits the mint, so you need no gas on the destination.
      </p>
    </div>
  )
}

function Quote({ quote, show }: { quote: ReturnType<typeof useCctpQuote>; show: boolean }) {
  if (!show) return null
  if (quote.isLoading) {
    return (
      <div className="inner space-y-2 p-4" aria-label="Loading fee quote">
        <div className="skeleton h-3.5 w-1/2" />
        <div className="skeleton h-3.5 w-2/3" />
      </div>
    )
  }
  if (quote.isError) {
    return (
      <p role="alert" className="rounded-xl bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
        Circle could not quote this transfer: {quote.error.message.slice(0, 180)}
      </p>
    )
  }
  const data = quote.data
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
