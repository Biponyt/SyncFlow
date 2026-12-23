import { useMemo, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { erc20Abi, getAddress } from 'viem'
import { useTxFlow } from '@/hooks/useTxFlow'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { ARC_CHAIN, ARC_CHAIN_ID, FEE_RESERVE_RAW, USDC_ADDRESS } from '@/lib/chain'
import { formatUsdcDisplay, isValidAddress, sanitizeAmountInput, shortAddress } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { GateButton } from './GateButton'
import { TxSheet } from './TxSheet'

export interface Prefill {
  to?: string
  amount?: string
  nonce: number
}

interface SendPanelProps {
  prefill: Prefill | null
  onScan: () => void
}

export function SendPanel({ prefill, onScan }: SendPanelProps) {
  const net = useArcNetwork()
  const balance = useUsdcBalance()
  const flow = useTxFlow()
  // A scanned QR code remounts this panel (see App), so the prefill only seeds the initial state.
  const [to, setTo] = useState(prefill?.to ?? '')
  const [amount, setAmount] = useState(prefill?.amount ?? '')
  const [review, setReview] = useState(false)
  const [touched, setTouched] = useState(false)

  const raw = useMemo(() => {
    if (!amount) return undefined
    try {
      return parseUsdc(amount)
    } catch {
      return undefined
    }
  }, [amount])

  const toValid = isValidAddress(to)
  const isSelf = toValid && net.address?.toLowerCase() === to.trim().toLowerCase()

  const toError = !to.trim() ? 'Enter a recipient address.' : !toValid ? 'That is not a valid wallet address.' : isSelf ? 'You cannot send to your own address.' : null
  const amountError =
    !amount
      ? 'Enter an amount.'
      : raw === undefined
        ? 'Enter a valid USDC amount.'
        : raw <= 0n
          ? 'Amount must be greater than zero.'
          : balance.raw !== undefined && raw > balance.raw
            ? 'Amount is more than your balance.'
            : null

  const canSubmit = !toError && !amountError

  const max = balance.raw !== undefined ? (balance.raw > FEE_RESERVE_RAW ? balance.raw - FEE_RESERVE_RAW : 0n) : undefined

  const openReview = () => {
    setTouched(true)
    if (!canSubmit) return
    flow.reset()
    setReview(true)
  }

  const confirm = () => {
    if (!canSubmit || raw === undefined) return
    const recipient = getAddress(to.trim())
    void flow.run({ kind: 'send', to: recipient, recipients: 1, amountRaw: raw.toString() }, ({ write }) =>
      write({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [recipient, raw],
        chainId: ARC_CHAIN_ID,
      }),
    )
  }

  const closeSheet = () => {
    setReview(false)
    flow.reset()
  }

  const done = () => {
    setReview(false)
    flow.reset()
    setTo('')
    setAmount('')
    setTouched(false)
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="send-to" className="label">
          Recipient
        </label>
        <div className={`inner mt-1.5 flex items-center gap-2 pr-2 ${touched && toError ? 'invalid' : ''}`}>
          <input
            id="send-to"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="0x… wallet address"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-invalid={touched && Boolean(toError)}
            className="mono min-h-[48px] w-full bg-transparent px-4 text-sm outline-none placeholder:text-[var(--subtle)]"
          />
          <button type="button" onClick={onScan} aria-label="Scan a QR code" className="flex size-10 shrink-0 items-center justify-center rounded-xl hover:bg-black/5">
            <ScanLine className="size-5" />
          </button>
        </div>
        {touched && toError && <p className="mt-1.5 text-xs text-[var(--danger)]">{toError}</p>}
      </div>

      <div>
        <label htmlFor="send-amount" className="label">
          Amount
        </label>
        <div className={`inner mt-1.5 p-4 ${touched && amountError ? 'invalid' : ''}`}>
          <div className="flex items-baseline gap-2">
            <input
              id="send-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
              placeholder="0.00"
              autoComplete="off"
              aria-invalid={touched && Boolean(amountError)}
              className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-slate-300"
            />
            <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[var(--subtle)]">Network fee is paid in USDC</span>
            <button
              type="button"
              disabled={max === undefined || max === 0n}
              onClick={() => max !== undefined && setAmount(formatUsdc(max))}
              className="font-semibold text-[var(--accent-hover)] disabled:opacity-40"
            >
              {balance.raw !== undefined ? `Balance ${formatUsdcDisplay(balance.raw)} · Max` : 'Balance unavailable'}
            </button>
          </div>
        </div>
        {touched && amountError && <p className="mt-1.5 text-xs text-[var(--danger)]">{amountError}</p>}
      </div>

      <GateButton onClick={openReview} disabled={touched && !canSubmit}>
        Review payment
      </GateButton>

      <TxSheet
        open={review}
        title="Review payment"
        rows={[
          { label: 'To', value: to ? shortAddress(to.trim()) : '', mono: true },
          { label: 'Network', value: ARC_CHAIN.name },
          { label: 'Token', value: 'USDC' },
        ]}
        totalLabel="You send"
        totalValue={raw !== undefined ? `${formatUsdc(raw)} USDC` : ''}
        confirmLabel="Confirm and send"
        flow={flow.state}
        onConfirm={confirm}
        onClose={closeSheet}
        onDone={done}
      />
    </div>
  )
}
