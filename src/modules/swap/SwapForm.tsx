import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownUp, Info, Loader2 } from 'lucide-react'
import { formatUnits, parseUnits } from 'viem'
import { useAccount } from 'wagmi'
import { GateButton } from '@/components/GateButton'
import { cleanAmount, SLIPPAGE_PRESETS_BPS, SWAP_DEFAULT_SLIPPAGE_BPS, SWAP_FEE_RESERVE_USDC, swapToken, type SwapSymbol } from './config'
import { useSwapRecords } from './store'
import { SwapReview, type ReviewDetails } from './SwapReview'
import { TokenSelect } from './TokenSelect'
import { fmtAmount, NO_ROUTE, priceImpactPct, useDebounced, useRouteHelp, useSwapExecute, useSwapQuote, useSwapRates } from './useSwap'

function parseAmount(value: string, decimals: number): bigint | undefined {
  if (!value || value === '.') return undefined
  try {
    return parseUnits(value, decimals)
  } catch {
    return undefined
  }
}

const sig = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 8 }) : '-')

export function SwapForm({ balances }: { balances: Record<SwapSymbol, bigint> | undefined }) {
  const { address, isConnected } = useAccount()
  const [tokenIn, setTokenIn] = useState<SwapSymbol>('USDC')
  const [tokenOut, setTokenOut] = useState<SwapSymbol>('EURC')
  const [amount, setAmount] = useState('')
  const [slippageBps, setSlippageBps] = useState<number>(SWAP_DEFAULT_SLIPPAGE_BPS)
  const [custom, setCustom] = useState('')
  const [review, setReview] = useState(false)
  const exec = useSwapExecute()
  const records = useSwapRecords(address)
  const rates = useSwapRates()

  const tIn = swapToken(tokenIn)
  const tOut = swapToken(tokenOut)
  const raw = useMemo(() => parseAmount(amount, tIn.decimals), [amount, tIn.decimals])
  const balIn = balances?.[tokenIn]
  const balOut = balances?.[tokenOut]

  const debounced = useDebounced(amount)
  const quoteReady = raw !== undefined && raw > 0n && debounced === amount
  const quote = useSwapQuote({ tokenIn, tokenOut, amountIn: quoteReady ? formatUnits(raw, tIn.decimals) : '0', slippageBps, enabled: quoteReady })
  const noRoute = quote.isError && quote.error.message === NO_ROUTE

  const amountError =
    amount && raw === undefined ? 'Enter a valid amount.' : raw !== undefined && raw <= 0n ? 'Amount must be greater than zero.' : isConnected && raw !== undefined && balIn !== undefined && raw > balIn ? `Not enough ${tokenIn} in your wallet.` : null

  const inNum = raw !== undefined ? Number(formatUnits(raw, tIn.decimals)) : 0
  const outNum = quote.data ? Number(quote.data.amountOut) : 0
  const impact = quote.data ? priceImpactPct(rates.data, tokenIn, tokenOut, inNum, outNum) : null
  const gasFee = quote.data?.fees.find((f) => f.type === 'gas')
  const providerFee = quote.data?.fees.find((f) => f.type === 'provider')
  const slipOk = slippageBps >= 1 && slippageBps <= 5000

  const impactText = impact === null ? 'Not available (no reference price)' : impact <= 0 ? '0.00% (above the reference price)' : `${impact.toFixed(2)}%`
  const rateText = quote.data && inNum > 0 ? `1 ${tokenIn} ≈ ${sig(outNum / inNum)} ${tokenOut}` : '-'

  const status: { cta: string; blocked: boolean } = !amount
    ? { cta: 'Enter an amount', blocked: true }
    : amountError
      ? { cta: amountError.startsWith('Not enough') ? `Insufficient ${tokenIn} balance` : 'Invalid amount', blocked: true }
      : !slipOk
        ? { cta: 'Check slippage', blocked: true }
        : !quote.data && quote.isFetching
          ? { cta: 'Getting quote…', blocked: true }
          : noRoute
            ? { cta: 'No route available', blocked: true }
            : !quote.data
              ? { cta: 'Quote unavailable', blocked: true }
              : { cta: 'Review swap', blocked: false }

  const setToken = (side: 'in' | 'out', symbol: SwapSymbol) => {
    if (side === 'in') {
      if (symbol === tokenOut) setTokenOut(tokenIn)
      setTokenIn(symbol)
    } else {
      if (symbol === tokenIn) setTokenIn(tokenOut)
      setTokenOut(symbol)
    }
    setAmount('')
  }

  const maxRaw = balIn === undefined ? undefined : tokenIn === 'USDC' ? (balIn > SWAP_FEE_RESERVE_USDC ? balIn - SWAP_FEE_RESERVE_USDC : 0n) : balIn
  const help = useRouteHelp({ tokenIn, tokenOut, amountIn: quoteReady ? formatUnits(raw, tIn.decimals) : '0', slippageBps, maxRaw: balIn, enabled: noRoute && quoteReady })

  const fill = (pct: number) => {
    if (balIn === undefined || maxRaw === undefined) return
    const part = pct === 100 ? maxRaw : (balIn * BigInt(pct)) / 100n
    setAmount(formatUnits(part > maxRaw ? maxRaw : part, tIn.decimals))
  }

  const details: ReviewDetails | null =
    quote.data && raw !== undefined
      ? {
          tokenIn,
          tokenOut,
          amountIn: formatUnits(raw, tIn.decimals),
          quote: quote.data,
          rateText,
          impactText,
          slippagePct: `${(slippageBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`,
          networkFee: gasFee ? `≈ ${gasFee.amount} ${gasFee.token}` : 'Not provided',
          circleFee: providerFee ? `${providerFee.amount} ${providerFee.token}` : 'Not provided',
        }
      : null

  const record = records.find((r) => r.id === exec.activeId)
  const confirm = () => {
    if (!details) return
    void exec.execute({ tokenIn, tokenOut, amountIn: details.amountIn, slippageBps })
  }
  const done = () => {
    if (record?.status === 'completed') setAmount('')
    setReview(false)
    exec.reset()
  }

  return (
    <div className="space-y-3">
      <div className="inner p-4">
        <div className="flex items-center justify-between">
          <label htmlFor="swap-amount" className="label">
            From
          </label>
          <span className="text-xs text-[var(--subtle)]">{balIn !== undefined ? `Balance ${fmtAmount(balIn, tIn.decimals)} ${tokenIn}` : isConnected ? 'Loading balance…' : 'Connect to see balance'}</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input
            id="swap-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(cleanAmount(e.target.value, tIn.decimals))}
            placeholder="0.00"
            autoComplete="off"
            aria-invalid={Boolean(amountError)}
            className="display min-w-0 flex-1 bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
          />
          <TokenSelect id="swap-from" label="From token" value={tokenIn} onChange={(s) => setToken('in', s)} />
        </div>
        <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="Amount shortcuts">
          {[25, 50].map((p) => (
            <button key={p} type="button" disabled={!balIn} onClick={() => fill(p)} className="chip chip-pill !px-2.5 disabled:opacity-40">
              {p}%
            </button>
          ))}
          <button type="button" disabled={!maxRaw} onClick={() => fill(100)} className="chip chip-pill !px-2.5 disabled:opacity-40">
            Max
          </button>
        </div>
      </div>
      {amountError && amount && <p className="text-xs text-[var(--danger)]">{amountError}</p>}

      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Swap the from and to tokens"
          onClick={() => {
            setTokenIn(tokenOut)
            setTokenOut(tokenIn)
            setAmount('')
          }}
          className="flex size-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--field)] hover:bg-[var(--hover)]"
        >
          <ArrowDownUp className="size-4" />
        </button>
      </div>

      <div className="inner p-4">
        <div className="flex items-center justify-between">
          <span className="label">To (estimated)</span>
          <span className="text-xs text-[var(--subtle)]">{balOut !== undefined ? `Balance ${fmtAmount(balOut, tOut.decimals)} ${tokenOut}` : ''}</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <p className="display min-w-0 flex-1 truncate text-3xl font-bold tabular-nums" aria-live="polite" data-testid="swap-output">
            {quote.data && debounced === amount ? quote.data.amountOut : quote.isFetching && quoteReady ? <Loader2 className="size-6 animate-spin text-[var(--subtle)]" aria-label="Getting quote" /> : <span className="text-[var(--placeholder)]">0.00</span>}
          </p>
          <TokenSelect id="swap-to" label="To token" value={tokenOut} onChange={(s) => setToken('out', s)} />
        </div>
      </div>

      {noRoute && (
        <div role="alert" className="space-y-2 rounded-xl bg-[var(--warn-bg)] p-3 text-xs text-[var(--warn)]">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Circle has no swap route for {amount} {tokenIn} to {tokenOut} with {(slippageBps / 100).toFixed(2).replace(/\.?0+$/, '')}% slippage on Arc Testnet right now. Testnet liquidity is thin, so some amounts cannot be routed.
            </span>
          </p>
          {help.isFetching && (
            <p className="flex items-center gap-2 pl-6">
              <Loader2 className="size-3.5 animate-spin" /> Checking Circle for other options…
            </p>
          )}
          {help.data?.slippage && (
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <span>
                A route exists at {help.data.slippage.bps / 100}% slippage: about {help.data.slippage.quote.amountOut} {tokenOut} (min {help.data.slippage.quote.minOut ?? 'n/a'}).
              </span>
              <button type="button" className="chip chip-pill" onClick={() => { setSlippageBps(help.data.slippage!.bps); setCustom('') }}>
                Use {help.data.slippage.bps / 100}% slippage
              </button>
            </div>
          )}
          {help.data?.amounts.map((a) => (
            <div key={a.amountIn} className="flex flex-wrap items-center gap-2 pl-6">
              <span>
                A route exists for {a.amountIn} {tokenIn}: about {a.quote.amountOut} {tokenOut}.
              </span>
              <button type="button" className="chip chip-pill" onClick={() => setAmount(a.amountIn)}>
                Use {a.amountIn} {tokenIn}
              </button>
            </div>
          ))}
          {help.data && !help.data.slippage && help.data.amounts.length === 0 && !help.isFetching && (
            <p className="pl-6">
              {help.data.incomplete
                ? "Circle's service was busy, so the other options could not be checked. Try again in a moment."
                : 'No alternative route was found up to 10% slippage or at larger amounts. This is an Arc Testnet liquidity limit, not an app error.'}
            </p>
          )}
        </div>
      )}
      {quote.isError && !noRoute && (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
          Could not get a quote from Circle. Check your connection and try again.
        </p>
      )}

      <dl className="inner space-y-2 p-4 text-sm" aria-label="Swap details">
        <Line label="Exchange rate" value={rateText} />
        <Line label="Price impact" value={quote.data ? impactText : '-'} warn={impact !== null && impact > 5} />
        <Line label={`Min. received (${(slippageBps / 100).toFixed(2).replace(/\.?0+$/, '')}% slippage)`} value={quote.data?.minOut ? `${quote.data.minOut} ${tokenOut}` : '-'} />
        <Line label="Network fee (estimate)" value={gasFee ? `≈ ${gasFee.amount} ${gasFee.token}` : '-'} />
        <Line label="Circle fee" value={providerFee ? `${providerFee.amount} ${providerFee.token}` : '-'} />
        <Line label="Route" value={quote.data ? `${quote.data.provider === 'lifi' ? 'LI.FI' : quote.data.provider}${quote.data.steps.length ? ` · ${quote.data.steps.join(', ')}` : ''}` : '-'} />
      </dl>

      <fieldset className="min-w-0 space-y-2">
        <legend className="label">Slippage tolerance</legend>
        <div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="group" aria-label="Slippage presets">
            {SLIPPAGE_PRESETS_BPS.map((bps) => (
              <button
                key={bps}
                type="button"
                className="seg-btn"
                aria-pressed={slippageBps === bps && !custom}
                onClick={() => {
                  setSlippageBps(bps)
                  setCustom('')
                }}
              >
                {bps / 100}%
              </button>
            ))}
          </div>
          <div className="inner flex w-28 items-center pr-3">
            <input
              aria-label="Custom slippage percent"
              inputMode="decimal"
              value={custom}
              placeholder="Custom"
              onChange={(e) => {
                const v = cleanAmount(e.target.value, 2)
                setCustom(v)
                const n = Number(v)
                if (v && Number.isFinite(n)) setSlippageBps(Math.round(n * 100))
              }}
              className="min-h-[40px] w-full bg-transparent px-3 text-sm outline-none placeholder:text-[var(--placeholder)]"
            />
            <span className="text-xs text-[var(--subtle)]">%</span>
          </div>
        </div>
        {!slipOk && <p className="text-xs text-[var(--danger)]">Use a slippage between 0.01% and 50%.</p>}
        {slipOk && slippageBps > 500 && (
          <p className="flex items-center gap-1.5 text-xs text-[var(--warn)]">
            <AlertTriangle className="size-3.5" /> High slippage can give you a much worse price.
          </p>
        )}
      </fieldset>

      <GateButton onClick={() => setReview(true)} disabled={status.blocked}>
        {status.cta}
      </GateButton>
      <p className="flex items-start gap-1.5 text-xs text-[var(--subtle)]">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Test tokens only. Swaps run through a third-party aggregator and testnet prices and liquidity are not real market values.
      </p>

      <SwapReview open={review} details={details} record={record} onConfirm={confirm} onClose={() => !exec.busy && setReview(false)} onDone={done} />
    </div>
  )
}

function Line({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className={`text-right font-medium tabular-nums ${warn ? 'text-[var(--danger)]' : ''}`}>{value}</dd>
    </div>
  )
}
