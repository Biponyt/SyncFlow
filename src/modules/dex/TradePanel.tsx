import { useState } from 'react'
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react'
import { formatUnits, parseUnits } from 'viem'
import { useAccount } from 'wagmi'
import { GateButton } from '@/components/GateButton'
import { fmtPrice } from './CandleChart'
import { ARC_PAIRS, arcPair, cleanAmount, DEX_CHAIN_ID, DEX_CHAIN_NAME, DEX_DEFAULT_SLIPPAGE_BPS, DEX_FEE_RESERVE_USDC, dexToken, SLIPPAGE_PRESETS_BPS } from './config'
import type { DexSymbol } from './config'
import type { Ticker } from './market/assets'
import { useTradeRecords } from './store'
import { TradeReview, type ReviewDetails } from './TradeReview'
import { fmtAmount, NO_ROUTE, useDebounced, useTradeExecute, useTradeQuote } from './useTrade'

type Side = 'buy' | 'sell'

function parseAmount(value: string, decimals: number): bigint | undefined {
  if (!value || value === '.') return undefined
  try {
    return parseUnits(value, decimals)
  } catch {
    return undefined
  }
}

interface TradePanelProps {
  balances: Record<DexSymbol, bigint> | undefined
  tickers: Record<string, Ticker>
  onReference: (symbol: 'BTC' | 'EUR') => void
}

/** The Arc Testnet order form. Quotes and trades come only from Circle's swap service on Arc Testnet. */
export function TradePanel({ balances, tickers, onReference }: TradePanelProps) {
  const { address, isConnected, chainId } = useAccount()
  const [pairId, setPairId] = useState(ARC_PAIRS[0].id)
  const [side, setSide] = useState<Side>('buy')
  const [amount, setAmount] = useState('')
  const [slippageBps, setSlippageBps] = useState<number>(DEX_DEFAULT_SLIPPAGE_BPS)
  const [custom, setCustom] = useState('')
  const [review, setReview] = useState(false)
  const exec = useTradeExecute()
  const records = useTradeRecords(address)

  const pair = arcPair(pairId)
  const tokenIn = side === 'buy' ? pair.quote : pair.base
  const tokenOut = side === 'buy' ? pair.base : pair.quote
  const tIn = dexToken(tokenIn)
  const tOut = dexToken(tokenOut)
  const raw = parseAmount(amount, tIn.decimals)
  const balIn = balances?.[tokenIn]
  const balOut = balances?.[tokenOut]
  const wrongChain = isConnected && chainId !== undefined && chainId !== DEX_CHAIN_ID

  const debounced = useDebounced(amount)
  const quoteReady = raw !== undefined && raw > 0n && debounced === amount
  const amountIn = quoteReady ? formatUnits(raw, tIn.decimals) : '0'
  const quote = useTradeQuote({ tokenIn, tokenOut, amountIn, slippageBps, enabled: quoteReady })
  const noRoute = quote.isError && quote.error.message === NO_ROUTE

  const amountError =
    amount && raw === undefined ? 'Enter a valid amount.' : raw !== undefined && raw <= 0n ? 'Amount must be greater than zero.' : isConnected && raw !== undefined && balIn !== undefined && raw > balIn ? `Not enough ${tokenIn} in your wallet.` : null

  const inNum = raw !== undefined ? Number(formatUnits(raw, tIn.decimals)) : 0
  const outNum = quote.data ? Number(quote.data.amountOut) : 0
  // Price of one base token in quote tokens, from the real Arc Testnet quote.
  const arcPrice = quote.data && inNum > 0 && outNum > 0 ? (side === 'buy' ? inNum / outNum : outNum / inNum) : null
  const num = tickers[pair.numerator.binance]?.price
  const den = pair.denominator ? tickers[pair.denominator.binance]?.price : 1
  const refPrice = num && den ? num / den : null
  const diffPct = arcPrice && refPrice ? (arcPrice / refPrice - 1) * 100 : null
  const gasFee = quote.data?.fees.find((f) => f.type === 'gas')
  const providerFee = quote.data?.fees.find((f) => f.type === 'provider')
  const slipOk = slippageBps >= 1 && slippageBps <= 5000
  const slipText = `${(slippageBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`

  const status: { cta: string; blocked: boolean } = !amount
    ? { cta: 'Enter an amount', blocked: true }
    : amountError
      ? { cta: amountError.startsWith('Not enough') ? `Insufficient ${tokenIn} balance` : 'Invalid amount', blocked: true }
      : !slipOk
        ? { cta: 'Check slippage', blocked: true }
        : !quote.data && quote.isFetching
          ? { cta: 'Getting quote…', blocked: true }
          : noRoute
            ? { cta: 'No Arc Testnet route', blocked: true }
            : !quote.data
              ? { cta: 'Quote unavailable', blocked: true }
              : { cta: `${side === 'buy' ? 'Buy' : 'Sell'} ${pair.base} (testnet)`, blocked: false }

  const maxRaw = balIn === undefined ? undefined : tokenIn === 'USDC' ? (balIn > DEX_FEE_RESERVE_USDC ? balIn - DEX_FEE_RESERVE_USDC : 0n) : balIn
  const fill = (pct: number) => {
    if (balIn === undefined || maxRaw === undefined) return
    const part = pct === 100 ? maxRaw : (balIn * BigInt(pct)) / 100n
    setAmount(formatUnits(part > maxRaw ? maxRaw : part, tIn.decimals))
  }

  const details: ReviewDetails | null =
    quote.data && raw !== undefined && arcPrice
      ? {
          sideLabel: side === 'buy' ? 'Buy' : 'Sell',
          pairLabel: pair.id,
          tokenIn,
          tokenOut,
          amountIn: formatUnits(raw, tIn.decimals),
          quote: quote.data,
          rateText: `1 ${pair.base} = ${fmtPrice(arcPrice)} ${pair.quote}`,
          referenceText: refPrice ? `${pair.referenceLabel} ${fmtPrice(refPrice)} (reference only)` : 'Unavailable',
          slippagePct: slipText,
          networkFee: gasFee ? `≈ ${gasFee.amount} ${gasFee.token}` : 'Not provided',
          circleFee: providerFee ? `${providerFee.amount} ${providerFee.token}` : 'Not provided',
        }
      : null

  const record = records.find((r) => r.id === exec.activeId)
  const confirm = () => {
    if (details) void exec.execute({ tokenIn, tokenOut, amountIn: details.amountIn, slippageBps })
  }
  const done = () => {
    if (record?.status === 'completed') setAmount('')
    setReview(false)
    exec.reset()
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_auto] items-end gap-3">
        <div>
          <label htmlFor="dex-pair" className="label">
            Arc Testnet pair
          </label>
          <div className="inner mt-1.5">
            <select
              id="dex-pair"
              value={pairId}
              onChange={(e) => {
                setPairId(e.target.value)
                setAmount('')
              }}
              className="min-h-[44px] w-full cursor-pointer appearance-none bg-transparent px-3 text-sm font-semibold outline-none"
            >
              {ARC_PAIRS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="seg" role="group" aria-label="Buy or sell">
          {(['buy', 'sell'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="seg-btn capitalize"
              aria-pressed={side === s}
              onClick={() => {
                setSide(s)
                setAmount('')
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {wrongChain && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            Your wallet is on chain {chainId}. Trades only run on {DEX_CHAIN_NAME} (chain {DEX_CHAIN_ID}). Switch networks to trade. Nothing is ever sent on a mainnet.
          </span>
        </p>
      )}

      <div className="inner p-4">
        <div className="flex items-center justify-between">
          <label htmlFor="dex-amount" className="label">
            You pay ({tokenIn})
          </label>
          <span className="text-xs text-[var(--subtle)]">{balIn !== undefined ? `Balance ${fmtAmount(balIn, tIn.decimals)} ${tokenIn}` : isConnected ? 'Loading balance…' : 'Connect to see balance'}</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input
            id="dex-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(cleanAmount(e.target.value, tIn.decimals))}
            placeholder="0.00"
            autoComplete="off"
            aria-invalid={Boolean(amountError)}
            className="display min-w-0 flex-1 bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
          />
          <span className="text-sm font-semibold text-[var(--subtle)]">{tokenIn}</span>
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

      <div className="inner p-4">
        <div className="flex items-center justify-between">
          <span className="label">You receive ({tokenOut}, estimated)</span>
          <span className="text-xs text-[var(--subtle)]">{balOut !== undefined ? `Balance ${fmtAmount(balOut, tOut.decimals)} ${tokenOut}` : ''}</span>
        </div>
        <p className="display mt-2 truncate text-3xl font-bold tabular-nums" aria-live="polite" data-testid="dex-output">
          {quote.data && debounced === amount ? quote.data.amountOut : <span className="text-[var(--placeholder)]">0.00</span>}
        </p>
      </div>

      {noRoute && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-[var(--warn-bg)] p-3 text-xs text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Circle has no Arc Testnet route for {tokenIn} to {tokenOut} at this amount and {slipText} slippage right now, so this trade is unavailable. Testnet liquidity is thin: try another amount, a higher slippage, or the other side of the pair.
          </span>
        </p>
      )}
      {quote.isError && !noRoute && (
        <p role="alert" className="rounded-xl bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
          Could not get an Arc Testnet quote from Circle. Check your connection and try again.
        </p>
      )}

      <dl className="inner space-y-2 p-4 text-sm" aria-label="Trade details">
        <Line label="Arc Testnet price" value={arcPrice ? `1 ${pair.base} = ${fmtPrice(arcPrice)} ${pair.quote}` : '-'} />
        <div className="flex items-start justify-between gap-3">
          <dt className="text-[var(--muted)]">Global reference ({pair.referenceLabel})</dt>
          <dd className="text-right font-medium tabular-nums">
            {refPrice ? fmtPrice(refPrice) : 'Unavailable'}
            <span className="block text-[11px] font-normal text-[var(--subtle)]">Mainnet market price. Reference only, not executable.</span>
          </dd>
        </div>
        <Line label="Arc quote vs reference" value={diffPct === null ? '-' : `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(2)}%`} />
        <Line label={`Min. received (${slipText} slippage)`} value={quote.data?.minOut ? `${quote.data.minOut} ${tokenOut}` : '-'} />
        <Line label="Trading fee (Circle)" value={providerFee ? `${providerFee.amount} ${providerFee.token}` : '-'} />
        <Line label="Network fee (estimate)" value={gasFee ? `≈ ${gasFee.amount} ${gasFee.token}` : '-'} />
        <Line label="Route" value={quote.data ? `${quote.data.provider === 'lifi' ? 'LI.FI' : quote.data.provider}${quote.data.steps.length ? ` · ${quote.data.steps.join(', ')}` : ''}` : '-'} />
      </dl>
      <button type="button" className="text-xs font-semibold text-[var(--accent-hover)] hover:underline" onClick={() => onReference(pair.numerator.asset)}>
        Show the {pair.referenceLabel} global reference chart
      </button>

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

      <GateButton onClick={() => setReview(true)} disabled={status.blocked || wrongChain}>
        {status.cta}
      </GateButton>
      <p className="flex items-start gap-1.5 text-xs text-[var(--subtle)]">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        This trades Arc Testnet test tokens, not real {pair.base === 'cirBTC' ? 'Bitcoin' : 'money'}. Prices on Arc Testnet come from thin test liquidity and can differ a lot from global market prices.
      </p>

      <TradeReview open={review} details={details} record={record} onConfirm={confirm} onClose={() => !exec.busy && setReview(false)} onDone={done} />
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  )
}
