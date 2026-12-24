import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, formatUnits, type Hex } from 'viem'
import { useAccount, useSwitchChain } from 'wagmi'
import type { Connector } from 'wagmi'
import { getDexKit, getDexQuoteAdapter, getDexWalletAdapter } from './circle'
import { DEX_CHAIN, DEX_CHAIN_ID, DEX_CHAIN_NAME, DEX_TOKENS, dexClient, dexToken } from './config'
import type { DexSymbol } from './config'
import { addTradeRecord, newTradeId, patchTradeRecord } from './store'
import type { TradeRecord } from './store'

export const NO_ROUTE = 'NO_ROUTE'

export function useDebounced<T>(value: T, ms = 450): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** The wallet's Arc Testnet balance of each tradable token, read from the chain. */
export function useDexBalances(address: string | undefined) {
  return useQuery({
    queryKey: ['dex-balances', address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: async (): Promise<Record<DexSymbol, bigint>> => {
      const entries = await Promise.all(
        DEX_TOKENS.map(async (t) => [t.symbol, await dexClient().readContract({ address: t.address, abi: erc20Abi, functionName: 'balanceOf', args: [address as Hex] })] as const),
      )
      return Object.fromEntries(entries) as Record<DexSymbol, bigint>
    },
  })
}

export interface TradeFee {
  type: string
  token: string
  amount: string
}

/** A real Arc Testnet quote from Circle's swap service. */
export interface TradeQuote {
  amountOut: string
  minOut?: string
  fees: TradeFee[]
  provider: string
  steps: string[]
}

interface QuoteInput {
  tokenIn: DexSymbol
  tokenOut: DexSymbol
  amountIn: string
  slippageBps: number
  enabled: boolean
}

export function useTradeQuote({ tokenIn, tokenOut, amountIn, slippageBps, enabled }: QuoteInput) {
  return useQuery({
    queryKey: ['dex-quote', tokenIn, tokenOut, amountIn, slippageBps],
    enabled,
    staleTime: 10_000,
    refetchInterval: 20_000,
    retry: (count, error) => (error.message === NO_ROUTE ? false : count < 1),
    queryFn: async (): Promise<TradeQuote> => {
      const kit = await getDexKit()
      const adapter = await getDexQuoteAdapter()
      try {
        const est = await kit.estimateSwap({
          from: { adapter, chain: DEX_CHAIN },
          tokenIn: dexToken(tokenIn).kitSymbol,
          tokenOut: dexToken(tokenOut).kitSymbol,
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
    },
  })
}

/**
 * Refuses to go on unless the wallet is on Arc Testnet. It tries one network switch, then re-reads the chain
 * id from the wallet itself. Any other chain, mainnet or not, rejects the trade.
 */
export async function assertArcTestnet(connector: Connector, switchChain: (id: number) => Promise<unknown>): Promise<void> {
  let id = await connector.getChainId()
  if (id !== DEX_CHAIN_ID) {
    await switchChain(DEX_CHAIN_ID)
    id = await connector.getChainId()
  }
  if (id !== DEX_CHAIN_ID) throw new Error(`Your wallet is on chain ${id}, not ${DEX_CHAIN_NAME} (${DEX_CHAIN_ID}). The trade was rejected. Nothing was sent.`)
  const provider = (await connector.getProvider()) as { request: (a: { method: string }) => Promise<unknown> }
  const live = Number(BigInt(String(await provider.request({ method: 'eth_chainId' }))))
  if (live !== DEX_CHAIN_ID) throw new Error(`Your wallet reports chain ${live}, not ${DEX_CHAIN_NAME}. The trade was rejected. Nothing was sent.`)
}

export interface TradeRequest {
  tokenIn: DexSymbol
  tokenOut: DexSymbol
  amountIn: string
  slippageBps: number
}

/** Runs one trade through the wallet. It starts only from the user's Confirm click and only on Arc Testnet. */
export function useTradeExecute() {
  const { address, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const qc = useQueryClient()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const execute = useCallback(
    async (req: TradeRequest): Promise<void> => {
      if (!address || !connector) return
      const id = newTradeId()
      const record: TradeRecord = { id, account: address, tokenIn: req.tokenIn, tokenOut: req.tokenOut, amountIn: req.amountIn, slippageBps: req.slippageBps, status: 'pending', createdAt: Date.now() }
      addTradeRecord(record)
      setActiveId(id)
      setBusy(true)
      const switchChain = (chainId: number) => switchChainAsync({ chainId })
      try {
        await assertArcTestnet(connector, switchChain)
        const [kit, adapter] = await Promise.all([getDexKit(), getDexWalletAdapter(connector)])
        // Checked again right before the SDK asks the wallet to sign.
        await assertArcTestnet(connector, switchChain)
        const result = await kit.swap({
          from: { adapter, chain: DEX_CHAIN },
          tokenIn: dexToken(req.tokenIn).kitSymbol,
          tokenOut: dexToken(req.tokenOut).kitSymbol,
          amountIn: req.amountIn,
          config: { slippageBps: req.slippageBps },
        })
        const txHash = result.txHash as Hex | undefined
        patchTradeRecord(address, id, { txHash, amountOut: result.amountOut })
        if (txHash) {
          // Success is decided by the on-chain receipt, not by the SDK response alone.
          const receipt = await dexClient().waitForTransactionReceipt({ hash: txHash, timeout: 120_000 })
          patchTradeRecord(address, id, receipt.status === 'success' ? { status: 'completed' } : { status: 'failed', error: 'The trade transaction reverted on Arc Testnet.' })
        } else {
          patchTradeRecord(address, id, { status: 'failed', error: 'Circle returned no transaction hash for this trade.' })
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message.replace(/\s+/g, ' ').slice(0, 240) : 'Something went wrong.'
        const rejected = /user (cancel|reject|denied)|cancelled|rejected the request|user rejected/i.test(msg) && !/trade was rejected/i.test(msg)
        patchTradeRecord(address, id, { status: 'failed', error: rejected ? 'You rejected the request in your wallet. No funds moved.' : msg })
      } finally {
        setBusy(false)
        void qc.invalidateQueries({ queryKey: ['dex-balances'] })
        void qc.invalidateQueries({ queryKey: ['dex-history'] })
        setTimeout(() => void qc.invalidateQueries({ queryKey: ['dex-history'] }), 5000)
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
