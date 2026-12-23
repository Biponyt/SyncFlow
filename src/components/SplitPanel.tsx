import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { erc20Abi, getAddress, zeroHash } from 'viem'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { useTxFlow } from '@/hooks/useTxFlow'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { ARC_CHAIN, ARC_CHAIN_ID, SPLIT_ADDRESS, USDC_ADDRESS } from '@/lib/chain'
import { formatUsdcDisplay, isValidAddress, sanitizeAmountInput, shortAddress } from '@/lib/format'
import { syncFlowSplitAbi } from '@/lib/syncflowAbi'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { GateButton } from './GateButton'
import { TxSheet } from './TxSheet'

interface Row {
  id: number
  address: string
  amount: string
}

const MAX_ROWS = 20
let nextId = 3
const blank = (id: number): Row => ({ id, address: '', amount: '' })

function parseRaw(amount: string): bigint | undefined {
  if (!amount) return undefined
  try {
    return parseUsdc(amount)
  } catch {
    return undefined
  }
}

export interface SplitInitial {
  address: string
  amount: string
}

export function SplitPanel({ initial }: { initial?: SplitInitial[] }) {
  const net = useArcNetwork()
  const balance = useUsdcBalance()
  const flow = useTxFlow()
  const [rows, setRows] = useState<Row[]>(() => {
    if (!initial || initial.length < 2) return [blank(1), blank(2)]
    nextId = Math.max(nextId, initial.length + 1)
    return initial.slice(0, MAX_ROWS).map((r, i) => ({ id: i + 1, address: r.address, amount: r.amount }))
  })
  const [touched, setTouched] = useState(false)
  const [review, setReview] = useState(false)

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const analysis = useMemo(() => {
    const items = rows.map((r) => {
      const raw = parseRaw(r.amount)
      const addrOk = isValidAddress(r.address)
      const addressError = !r.address.trim() ? 'Enter an address.' : !addrOk ? 'Invalid address.' : null
      const amountError = !r.amount ? 'Enter an amount.' : raw === undefined ? 'Invalid amount.' : raw <= 0n ? 'Must be above zero.' : null
      return { raw, addressError, amountError }
    })
    const total = items.reduce((sum, i) => sum + (i.raw !== undefined && i.raw > 0n ? i.raw : 0n), 0n)
    const valid = items.every((i) => !i.addressError && !i.amountError)
    return { items, total, valid }
  }, [rows])

  const overBalance = balance.raw !== undefined && analysis.total > balance.raw
  const canSubmit = analysis.valid && !overBalance && rows.length >= 2 && Boolean(SPLIT_ADDRESS)

  const openReview = () => {
    setTouched(true)
    if (!canSubmit) return
    flow.reset()
    setReview(true)
  }

  const confirm = () => {
    if (!canSubmit || !SPLIT_ADDRESS || !net.address) return
    const owner = net.address
    const split = SPLIT_ADDRESS
    const recipients = rows.map((r) => getAddress(r.address.trim()))
    const amounts = analysis.items.map((i) => i.raw as bigint)
    const total = analysis.total

    void flow.run(
      { kind: 'split', to: `${recipients.length} recipients`, recipients: recipients.length, amountRaw: total.toString() },
      async ({ write, client, setPhase }) => {
        const allowance = await client.readContract({
          address: USDC_ADDRESS,
          abi: erc20Abi,
          functionName: 'allowance',
          args: [owner, split],
        })
        if (allowance < total) {
          setPhase('approving')
          const approveHash = await write({
            address: USDC_ADDRESS,
            abi: erc20Abi,
            functionName: 'approve',
            args: [split, total],
            chainId: ARC_CHAIN_ID,
          })
          const approval = await client.waitForTransactionReceipt({ hash: approveHash, timeout: 120_000 })
          if (approval.status !== 'success') throw new Error('Approval reverted')
          setPhase('wallet')
        }
        return write({
          address: split,
          abi: syncFlowSplitAbi,
          functionName: 'splitPay',
          args: [recipients, amounts, zeroHash],
          chainId: ARC_CHAIN_ID,
        })
      },
    )
  }

  const closeSheet = () => {
    setReview(false)
    flow.reset()
  }

  const done = () => {
    setReview(false)
    flow.reset()
    setRows([blank(nextId++), blank(nextId++)])
    setTouched(false)
  }

  return (
    <div className="space-y-4">
      {!SPLIT_ADDRESS && (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
          The split contract address is not configured. Set VITE_SYNCFLOW_SPLIT_ADDRESS in .env and restart the dev server.
        </p>
      )}

      <ul className="space-y-3">
        {rows.map((row, idx) => {
          const item = analysis.items[idx]
          return (
            <li key={row.id} className="inner space-y-2 p-3">
              <div className="flex items-center justify-between">
                <span className="label">Recipient {idx + 1}</span>
                {rows.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove recipient ${idx + 1}`}
                    onClick={() => setRows((rs) => rs.filter((r) => r.id !== row.id))}
                    className="flex size-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--hover)]"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
              <input
                value={row.address}
                onChange={(e) => update(row.id, { address: e.target.value })}
                placeholder="0x… wallet address"
                aria-label={`Recipient ${idx + 1} address`}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                className="mono min-h-[44px] w-full rounded-xl bg-[var(--surface-muted)] px-3 text-sm outline-none placeholder:text-[var(--subtle)]"
              />
              {touched && item.addressError && <p className="text-xs text-[var(--danger)]">{item.addressError}</p>}
              <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-muted)] px-3">
                <input
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) => update(row.id, { amount: sanitizeAmountInput(e.target.value) })}
                  placeholder="0.00"
                  aria-label={`Recipient ${idx + 1} amount`}
                  autoComplete="off"
                  className="display min-h-[44px] w-full bg-transparent text-lg font-semibold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
                />
                <span className="text-xs font-semibold text-[var(--subtle)]">USDC</span>
              </div>
              {touched && item.amountError && <p className="text-xs text-[var(--danger)]">{item.amountError}</p>}
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        className="btn btn-ghost w-full"
        disabled={rows.length >= MAX_ROWS}
        onClick={() => setRows((rs) => [...rs, blank(nextId++)])}
      >
        <Plus className="size-4" /> Add recipient
      </button>

      <div className="inner space-y-1.5 p-4" aria-live="polite">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Total</span>
          <span className="display text-2xl font-bold tabular-nums">{formatUsdc(analysis.total)} USDC</span>
        </div>
        <div className="flex items-center justify-between text-xs text-[var(--muted)]">
          <span>{rows.length} recipients</span>
          <span>
            {balance.raw !== undefined ? (overBalance ? 'Exceeds your balance' : `Balance after: ${formatUsdcDisplay(balance.raw - analysis.total)} USDC`) : ''}
          </span>
        </div>
      </div>
      {touched && overBalance && <p className="text-xs text-[var(--danger)]">The total is more than your USDC balance.</p>}

      <GateButton onClick={openReview} disabled={touched && !canSubmit}>
        Review split
      </GateButton>

      <TxSheet
        open={review}
        title="Review split payment"
        rows={rows.map((r, i) => ({
          label: `${i + 1}. ${shortAddress(r.address.trim() || '0x0000000000')}`,
          value: `${analysis.items[i]?.raw !== undefined ? formatUsdc(analysis.items[i].raw) : ''} USDC`,
          mono: false,
        }))}
        totalLabel="Total to send"
        totalValue={`${formatUsdc(analysis.total)} USDC`}
        note={`Paid in one transaction through the SyncFlow contract on ${ARC_CHAIN.name}. If your wallet has not approved this amount yet, it will first ask for a one-time approval of exactly this total.`}
        confirmLabel="Confirm and split"
        flow={flow.state}
        onConfirm={confirm}
        onClose={closeSheet}
        onDone={done}
      />
    </div>
  )
}
