import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, formatUnits, parseUnits, type Hex } from 'viem'
import { useAccount, useSwitchChain } from 'wagmi'
import { parseOnchainError } from '@/lib/errors'
import { getSwapKit, getSwapQuoteAdapter, getSwapWalletAdapter } from './circle'
import { SWAP_CHAIN, SWAP_CHAIN_ID, SWAP_TOKENS, swapClient, swapToken } from './config'
import type { SwapSymbol } from './config'
import { addSwapRecord, newSwapId, patchSwapRecord } from './store'
import type { SwapRecord } from './store'

export const NO_ROUTE = 'NO_ROUTE'

/** Debounces fast-changing input such as the amount field. */
export function useDebounced<T>(value: T, ms = 450): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** The wallet's Arc Testnet balance of each swappable token, read from the chain. */
export function useSwapBalances(address: string | undefined) {
  return useQuery({
    queryKey: ['swap-balances', address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: async (): Promise<Record<SwapSymbol, bigint>> => {
      const entries = await Promise.all(
        SWAP_TOKENS.map(
          async (t) =>
            [t.symbol, await swapClient().readContract({ address: t.address, abi: erc20Abi, functionName: 'balanceOf', args: [address as Hex] })] as const,
        ),
      )
      return Object.fromEntries(entries) as Record<SwapSymbol, bigint>
    },
  })
}

export interface SwapFee {
  type: string
  token: string
  amount: string
}

export interface SwapQuote {
  amountOut: string
  minOut?: string
  fees: SwapFee[]
  provider: string
  steps: string[]
}

interface QuoteInput {
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  amountIn: string
  slippageBps: number
  enabled: boolean
}

/** One live quote request to Circle's swap service. A pair, amount or slippage without a route throws NO_ROUTE. */
async function fetchSwapQuote(tokenIn: SwapSymbol, tokenOut: SwapSymbol, amountIn: string, slippageBps: number): Promise<SwapQuote> {
  const kit = await getSwapKit()
  const adapter = await getSwapQuoteAdapter()
  try {
    const est = await kit.estimateSwap({
      from: { adapter, chain: SWAP_CHAIN },
      tokenIn: swapToken(tokenIn).kitSymbol,
      tokenOut: swapToken(tokenOut).kitSymbol,
      amountIn,
      config: { slippageBps },
    })
    const route = (est as { route?: { provider?: string; steps?: { toolName?: string; tool?: string }[] } }).route
    return {
      amountOut: est.estimatedOutput.amount,
      minOut: est.stopLimit?.amount,
      fees: (est.fees ?? []).map((f) => ({ type: String(f.type), token: String(f.token), amount: String(f.amount) })),
      provider: route?.provider ?? 'unknown',
      steps: (route?.steps ?? []).map((s) => s.toolName ?? s.tool ?? 'swap'),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/no route/i.test(message)) throw new Error(NO_ROUTE)
    throw error
  }
}

/** A live quote from Circle's swap service. A pair or amount without a route comes back as NO_ROUTE. */
export function useSwapQuote({ tokenIn, tokenOut, amountIn, slippageBps, enabled }: QuoteInput) {
  return useQuery({
    queryKey: ['swap-quote', tokenIn, tokenOut, amountIn, slippageBps],
    enabled,
    staleTime: 10_000,
    refetchInterval: 20_000,
    retry: (count, error) => (error.message === NO_ROUTE ? false : count < 1),
    queryFn: () => fetchSwapQuote(tokenIn, tokenOut, amountIn, slippageBps),
  })
}

/** Slippage levels tried when the current setting has no route. Never goes above 10%. */
const HELP_SLIPPAGE_BPS = [300, 500, 700, 1000]
/** Nearby amounts tried (as multiples of the entered amount) when the current amount has no route. */
const HELP_AMOUNT_FACTORS = [1.3, 1.5, 2, 3]

export interface RouteHelp {
  /** The lowest slippage above the current one at which Circle returns a real route for this exact amount. */
  slippage?: { bps: number; quote: SwapQuote }
  /** Larger amounts that Circle can route at the current slippage. */
  amounts: { amountIn: string; quote: SwapQuote }[]
  /** True when a check failed for a reason other than "no route" (for example the service was busy), so the result may be incomplete. */
  incomplete: boolean
}

interface RouteHelpInput {
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  amountIn: string
  slippageBps: number
  /** Largest amount the wallet can swap, in the input token's smallest unit. Larger suggestions are skipped. */
  maxRaw: bigint | undefined
  enabled: boolean
}

/**
 * When Circle has no route, asks it again with a few real alternatives: higher slippage for the same amount,
 * and larger amounts at the same slippage. Requests run one at a time so Circle's rate limit is not hit, and
 * every suggestion comes from an actual Circle response; nothing is assumed.
 */
export function useRouteHelp({ tokenIn, tokenOut, amountIn, slippageBps, maxRaw, enabled }: RouteHelpInput) {
  return useQuery({
    queryKey: ['swap-route-help', tokenIn, tokenOut, amountIn, slippageBps, maxRaw?.toString()],
    enabled,
    staleTime: 20_000,
    retry: false,
    queryFn: async (): Promise<RouteHelp> => {
      const decimals = swapToken(tokenIn).decimals
      const base = Number(amountIn)
      const state = { incomplete: false }
      const tryQuote = async (amount: string, bps: number): Promise<SwapQuote | undefined> => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return await fetchSwapQuote(tokenIn, tokenOut, amount, bps)
          } catch (error) {
            if (error instanceof Error && error.message === NO_ROUTE) return undefined
            if (attempt === 1) state.incomplete = true
            await new Promise((r) => setTimeout(r, 800))
          }
        }
        return undefined
      }

      let slippage: RouteHelp['slippage']
      for (const bps of HELP_SLIPPAGE_BPS.filter((b) => b > slippageBps)) {
        const quote = await tryQuote(amountIn, bps)
        if (quote) {
          slippage = { bps, quote }
          break
        }
      }

      const amounts: RouteHelp['amounts'] = []
      for (const f of HELP_AMOUNT_FACTORS) {
        if (amounts.length >= 2) break
        const amount = Number((base * f).toFixed(Math.min(decimals, 6))).toString()
        let raw: bigint | undefined
        try {
          raw = parseUnits(amount, decimals)
        } catch {
          raw = undefined
        }
        if (raw === undefined || raw <= 0n || (maxRaw !== undefined && raw > maxRaw)) continue
        const quote = await tryQuote(amount, slippageBps)
        if (quote) amounts.push({ amountIn: amount, quote })
      }
      return { slippage, amounts, incomplete: state.incomplete }
    },
  })
}

/** Reference USD prices from Circle, used only to show price impact. cirBTC has no reference price on testnet. */
export function useSwapRates() {
  return useQuery({
    queryKey: ['swap-rates'],
    staleTime: 60_000,
    queryFn: async (): Promise<Record<string, number>> => {
      const kit = await getSwapKit()
      const res = (await (kit as unknown as { getTokenRates: (p: { chain: string }) => Promise<{ rates: Record<string, Record<string, { priceUSD: string }>> }> }).getTokenRates({
        chain: SWAP_CHAIN,
      }))
      const arc = res.rates?.[SWAP_CHAIN] ?? {}
      return Object.fromEntries(Object.entries(arc).map(([addr, r]) => [addr.toLowerCase(), Number(r.priceUSD)]))
    },
  })
}

/** Percent the output is worth less than the input at reference prices (negative means better). Null if a price is missing. */
export function priceImpactPct(rates: Record<string, number> | undefined, tokenIn: SwapSymbol, tokenOut: SwapSymbol, amountIn: number, amountOut: number): number | null {
  const pIn = rates?.[swapToken(tokenIn).address.toLowerCase()]
  const pOut = rates?.[swapToken(tokenOut).address.toLowerCase()]
  if (!pIn || !pOut || amountIn <= 0) return null
  const inUsd = amountIn * pIn
  return ((inUsd - amountOut * pOut) / inUsd) * 100
}

export interface SwapRequest {
  tokenIn: SwapSymbol
  tokenOut: SwapSymbol
  amountIn: string
  slippageBps: number
}

/** Runs one swap through the wallet. Nothing runs until `execute` is called from the user's confirm click. */
export function useSwapExecute() {
  const { address, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const qc = useQueryClient()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const execute = useCallback(
    async (req: SwapRequest): Promise<void> => {
      if (!address || !connector) return
      const id = newSwapId()
      const record: SwapRecord = { id, account: address, tokenIn: req.tokenIn, tokenOut: req.tokenOut, amountIn: req.amountIn, slippageBps: req.slippageBps, status: 'pending', createdAt: Date.now() }
      addSwapRecord(record)
      setActiveId(id)
      setBusy(true)
      try {
        if ((await connector.getChainId()) !== SWAP_CHAIN_ID) await switchChainAsync({ chainId: SWAP_CHAIN_ID })
        const [kit, adapter] = await Promise.all([getSwapKit(), getSwapWalletAdapter(connector)])
        const result = await kit.swap({
          from: { adapter, chain: SWAP_CHAIN },
          tokenIn: swapToken(req.tokenIn).kitSymbol,
          tokenOut: swapToken(req.tokenOut).kitSymbol,
          amountIn: req.amountIn,
          config: { slippageBps: req.slippageBps },
        })
        const txHash = result.txHash as Hex | undefined
        patchSwapRecord(address, id, { txHash, amountOut: result.amountOut })
        if (txHash) {
          // Success is decided by the on-chain receipt, not by the SDK response alone.
          const receipt = await swapClient().waitForTransactionReceipt({ hash: txHash, timeout: 120_000 })
          patchSwapRecord(address, id, receipt.status === 'success' ? { status: 'completed' } : { status: 'failed', error: 'The swap transaction reverted on Arc Testnet.' })
        } else {
          patchSwapRecord(address, id, { status: 'failed', error: 'Circle returned no transaction hash for this swap.' })
        }
      } catch (error) {
        const parsed = parseOnchainError(error)
        const sdk = error instanceof Error ? error.message.replace(/\s+/g, ' ').slice(0, 220) : ''
        patchSwapRecord(address, id, { status: 'failed', error: parsed.rejected || /user (cancel|reject|denied)|cancelled|rejected/i.test(sdk) ? 'You rejected the request in your wallet. No funds moved.' : sdk || parsed.message })
      } finally {
        setBusy(false)
        void qc.invalidateQueries({ queryKey: ['swap-balances'] })
        void qc.invalidateQueries({ queryKey: ['swap-history'] })
        setTimeout(() => void qc.invalidateQueries({ queryKey: ['swap-history'] }), 5000)
      }
    },
    [address, connector, switchChainAsync, qc],
  )

  return { execute, busy, activeId, reset: () => setActiveId(null) }
}

export const fmtAmount = (raw: bigint, decimals: number, max = decimals): string => {
  const s = formatUnits(raw, decimals)
  const [i, f = ''] = s.split('.')
  const frac = f.slice(0, max).replace(/0+$/, '')
  return `${Number(i).toLocaleString('en-US')}${frac ? `.${frac}` : ''}`
}
