import { useCallback, useRef, useState } from 'react'
import { erc20Abi, type Address } from 'viem'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAccount, useSwitchChain } from 'wagmi'
import { GENERIC_ERROR, parseOnchainError } from '@/lib/errors'
import { getCctpKit, getCctpQuoteAdapter, getCctpWalletAdapter, type CctpChainId } from './circle'
import { cctpChain, cctpClient } from './config'
import { addCctpTransfer, newCctpId, patchCctpTransfer, type CctpTransfer } from './store'

type KitInstance = Awaited<ReturnType<typeof getCctpKit>>
type BridgeResultT = Awaited<ReturnType<KitInstance['bridge']>>
export type BridgeEstimate = Awaited<ReturnType<KitInstance['estimateBridge']>>

interface StepEvent {
  method?: string
  values?: { txHash?: string; transactionHash?: string }
}

/** Maps a finished or failed bridge result onto the persisted transfer. */
function applyResult(account: string, id: string, result: BridgeResultT) {
  const patch: Partial<CctpTransfer> = {}
  for (const step of result.steps) {
    const name = step.name.toLowerCase()
    if (!step.txHash) continue
    if (name.includes('approve')) patch.approveTx = step.txHash
    else if (name.includes('burn')) patch.burnTx = step.txHash
    else if (name.includes('mint')) patch.mintTx = step.txHash
  }
  if (result.state === 'error') {
    const failed = result.steps.find((s) => s.state === 'error')
    patch.status = 'failed'
    patch.error = failed?.errorMessage ?? `The ${failed?.name ?? 'transfer'} step failed.`
  }
  patchCctpTransfer(account, id, patch)
}

function failTransfer(account: string, id: string, error: unknown) {
  const parsed = parseOnchainError(error)
  // Circle SDK errors carry a specific reason (for example an amount below the fee); keep it.
  const detail = (error as { message?: string }).message?.slice(0, 220)
  const message = !parsed.rejected && parsed.message === GENERIC_ERROR && detail ? detail : parsed.message
  patchCctpTransfer(account, id, { status: 'failed', error: message })
  if (parsed.rejected) toast(message)
  else toast.error(message)
}

/**
 * Wallet-signed CCTP V2 bridging through Circle App Kit. Runs only from an explicit user click.
 * This hook shares no state or code with the Circle Gateway module.
 */
export function useCctpBridge() {
  const { address, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const [busy, setBusy] = useState<string | null>(null)
  // Results of failed bridges from this session, so a failed step can resume instead of restarting.
  const failedResults = useRef(new Map<string, BridgeResultT>())

  const ensureChain = useCallback(
    async (key: string) => {
      if (!connector) throw new Error('Connector not connected')
      const target = cctpChain(key)
      if ((await connector.getChainId()) !== target.chainId) {
        await switchChainAsync({ chainId: target.chainId })
      }
    },
    [connector, switchChainAsync],
  )

  const startBridge = useCallback(
    async (p: { from: string; to: string; amount: string; recipient: string }) => {
      if (!address || !connector) return
      const id = newCctpId()
      addCctpTransfer({ id, account: address, from: p.from, to: p.to, amount: p.amount, recipient: p.recipient, status: 'pending', createdAt: Date.now() })
      setBusy(id)
      const kit = await getCctpKit()
      const onEvent = (payload: unknown) => {
        const e = payload as StepEvent
        const tx = e.values?.txHash ?? e.values?.transactionHash
        if (!tx) return
        if (e.method === 'bridge.approve') patchCctpTransfer(address, id, { approveTx: tx })
        else if (e.method === 'bridge.burn') patchCctpTransfer(address, id, { burnTx: tx })
        else if (e.method === 'bridge.mint') patchCctpTransfer(address, id, { mintTx: tx })
      }
      kit.on('*', onEvent)
      try {
        await ensureChain(p.from)
        const adapter = await getCctpWalletAdapter(connector)
        const result = await kit.bridge({
          from: { adapter, chain: p.from as CctpChainId },
          // Circle's Forwarding Service submits the destination mint, so only the source chain needs a signature.
          to: { chain: p.to as CctpChainId, recipientAddress: p.recipient, useForwarder: true },
          amount: p.amount,
          config: { transferSpeed: 'FAST' },
        })
        applyResult(address, id, result)
        if (result.state === 'error') failedResults.current.set(id, result)
      } catch (error) {
        failTransfer(address, id, error)
      } finally {
        kit.off('*', onEvent)
        setBusy(null)
      }
    },
    [address, connector, ensureChain],
  )

  const retryBridge = useCallback(
    async (id: string) => {
      const previous = failedResults.current.get(id)
      if (!previous || !address || !connector) return
      setBusy(id)
      patchCctpTransfer(address, id, { status: 'pending', error: undefined })
      const kit = await getCctpKit()
      try {
        await ensureChain(previous.source.chain.chain)
        const adapter = await getCctpWalletAdapter(connector)
        const result = await kit.retryBridge(previous, { from: adapter, to: adapter })
        applyResult(address, id, result)
        if (result.state === 'error') failedResults.current.set(id, result)
        else failedResults.current.delete(id)
      } catch (error) {
        failTransfer(address, id, error)
      } finally {
        setBusy(null)
      }
    },
    [address, connector, ensureChain],
  )

  const canRetry = useCallback((id: string) => failedResults.current.has(id), [])

  return { busy, startBridge, retryBridge, canRetry }
}

/** Live fee quote from Circle for a CCTP V2 route. Read-only. */
export function useCctpQuote(p: { from: string; to: string; amount: string; recipient: string; enabled: boolean }) {
  return useQuery({
    queryKey: ['cctp-quote', p.from, p.to, p.amount, p.recipient],
    enabled: p.enabled,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<BridgeEstimate> => {
      const [kit, adapter] = await Promise.all([getCctpKit(), getCctpQuoteAdapter()])
      return kit.estimateBridge({
        from: { adapter, chain: p.from as CctpChainId },
        to: { chain: p.to as CctpChainId, recipientAddress: p.recipient, useForwarder: true },
        amount: p.amount,
        config: { transferSpeed: 'FAST' },
      })
    },
  })
}

/** The wallet's ERC-20 USDC balance on a CCTP network, read straight from that chain. */
export function useCctpBalance(chainKey: string, address: Address | undefined) {
  return useQuery({
    queryKey: ['cctp-usdc-balance', chainKey, address],
    enabled: Boolean(address),
    refetchInterval: 15_000,
    queryFn: () =>
      cctpClient(chainKey).readContract({
        address: cctpChain(chainKey).usdc,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [address as Address],
      }),
  })
}
