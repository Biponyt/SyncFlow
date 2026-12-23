import { useCallback, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAccount, useSwitchChain } from 'wagmi'
import { getKit, getQuoteAdapter, getWalletAdapter, type BridgeChain, type GatewayChain } from '@/lib/circle'
import { xchain } from '@/lib/crosschain'
import { GENERIC_ERROR, parseOnchainError } from '@/lib/errors'
import { addTransfer, newTransferId, patchTransfer, type Transfer } from '@/lib/transferStore'

type KitInstance = Awaited<ReturnType<typeof getKit>>
type BridgeResultT = Awaited<ReturnType<KitInstance['bridge']>>
export type BridgeEstimate = Awaited<ReturnType<KitInstance['estimateBridge']>>

interface StepEvent {
  method?: string
  values?: { txHash?: string; transactionHash?: string }
}

/** Maps a finished or failed bridge result onto the persisted transfer. */
function applyResult(account: string, id: string, result: BridgeResultT) {
  const patch: Partial<Transfer> = {}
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
  patchTransfer(account, id, patch)
}

/**
 * Wallet-signed CCTP V2 bridging and Gateway unified-balance actions through Circle App Kit.
 * Every function runs only from an explicit user click; none starts on its own.
 */
export function useCrossChain() {
  const { address, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<string | null>(null)
  // Results of failed bridges from this session, so a failed step can resume instead of restarting.
  const failedResults = useRef(new Map<string, BridgeResultT>())

  const ensureChain = useCallback(
    async (key: string) => {
      if (!connector) throw new Error('Connector not connected')
      const target = xchain(key)
      if ((await connector.getChainId()) !== target.chainId) {
        await switchChainAsync({ chainId: target.chainId })
      }
    },
    [connector, switchChainAsync],
  )

  const finish = useCallback(
    (account: string, id: string, error: unknown) => {
      const parsed = parseOnchainError(error)
      // Circle SDK errors carry a specific reason (for example an amount below the fee); keep it.
      const detail = (error as { message?: string }).message?.slice(0, 220)
      const message = !parsed.rejected && parsed.message === GENERIC_ERROR && detail ? detail : parsed.message
      patchTransfer(account, id, { status: 'failed', error: message })
      if (parsed.rejected) toast(message)
      else toast.error(message)
      void queryClient.invalidateQueries({ queryKey: ['gateway-balances'] })
    },
    [queryClient],
  )

  const startBridge = useCallback(
    async (p: { from: string; to: string; amount: string; recipient: string }) => {
      if (!address || !connector) return
      const id = newTransferId()
      addTransfer({
        id,
        kind: 'cctp',
        account: address,
        from: p.from,
        to: p.to,
        amount: p.amount,
        recipient: p.recipient,
        status: 'pending',
        createdAt: Date.now(),
      })
      setBusy(id)
      const kit = await getKit()
      const onEvent = (payload: unknown) => {
        const e = payload as StepEvent
        const tx = e.values?.txHash ?? e.values?.transactionHash
        if (!tx) return
        if (e.method === 'bridge.approve') patchTransfer(address, id, { approveTx: tx })
        else if (e.method === 'bridge.burn') patchTransfer(address, id, { burnTx: tx })
        else if (e.method === 'bridge.mint') patchTransfer(address, id, { mintTx: tx })
      }
      kit.on('*', onEvent)
      try {
        await ensureChain(p.from)
        const adapter = await getWalletAdapter(connector)
        const result = await kit.bridge({
          from: { adapter, chain: p.from as BridgeChain },
          // Circle's Forwarding Service submits the destination mint, so only the source chain needs a signature.
          to: { chain: p.to as BridgeChain, recipientAddress: p.recipient, useForwarder: true },
          amount: p.amount,
          config: { transferSpeed: 'FAST' },
        })
        applyResult(address, id, result)
        if (result.state === 'error') failedResults.current.set(id, result)
      } catch (error) {
        finish(address, id, error)
      } finally {
        kit.off('*', onEvent)
        setBusy(null)
      }
    },
    [address, connector, ensureChain, finish],
  )

  const retryBridge = useCallback(
    async (id: string) => {
      const previous = failedResults.current.get(id)
      if (!previous || !address || !connector) return
      setBusy(id)
      patchTransfer(address, id, { status: 'pending', error: undefined })
      const kit = await getKit()
      try {
        const sourceKey = previous.source.chain.chain
        await ensureChain(sourceKey)
        const adapter = await getWalletAdapter(connector)
        const result = await kit.retryBridge(previous, { from: adapter, to: adapter })
        applyResult(address, id, result)
        if (result.state === 'error') failedResults.current.set(id, result)
        else failedResults.current.delete(id)
      } catch (error) {
        finish(address, id, error)
      } finally {
        setBusy(null)
      }
    },
    [address, connector, ensureChain, finish],
  )

  const canRetry = useCallback((id: string) => failedResults.current.has(id), [])

  const startDeposit = useCallback(
    async (p: { chain: string; amount: string }) => {
      if (!address || !connector) return
      const id = newTransferId()
      addTransfer({
        id,
        kind: 'gateway-deposit',
        account: address,
        from: p.chain,
        to: p.chain,
        amount: p.amount,
        recipient: address,
        status: 'pending',
        createdAt: Date.now(),
      })
      setBusy(id)
      try {
        const kit = await getKit()
        await ensureChain(p.chain)
        const adapter = await getWalletAdapter(connector)
        const result = await kit.unifiedBalance.deposit({
          from: { adapter, chain: p.chain as GatewayChain },
          amount: p.amount,
          token: 'USDC',
        })
        patchTransfer(address, id, { depositTx: result.txHash })
        void queryClient.invalidateQueries({ queryKey: ['gateway-balances'] })
      } catch (error) {
        finish(address, id, error)
      } finally {
        setBusy(null)
      }
    },
    [address, connector, ensureChain, finish, queryClient],
  )

  const startSpend = useCallback(
    async (p: { from: string; to: string; amount: string; recipient: string }) => {
      if (!address || !connector) return
      const id = newTransferId()
      addTransfer({
        id,
        kind: 'gateway-spend',
        account: address,
        from: p.from,
        to: p.to,
        amount: p.amount,
        recipient: p.recipient,
        status: 'pending',
        createdAt: Date.now(),
      })
      setBusy(id)
      try {
        const kit = await getKit()
        await ensureChain(p.from)
        const adapter = await getWalletAdapter(connector)
        const result = await kit.unifiedBalance.spend({
          from: { adapter, allocations: { amount: p.amount, chain: p.from as GatewayChain } },
          to: { chain: p.to as GatewayChain, recipientAddress: p.recipient, useForwarder: true },
          amount: p.amount,
        })
        patchTransfer(address, id, { transferId: result.transferId })
        void queryClient.invalidateQueries({ queryKey: ['gateway-balances'] })
      } catch (error) {
        finish(address, id, error)
      } finally {
        setBusy(null)
      }
    },
    [address, connector, ensureChain, finish, queryClient],
  )

  return { busy, startBridge, retryBridge, canRetry, startDeposit, startSpend }
}

/** Live fee quote from Circle for a CCTP V2 route. Read-only. */
export function useBridgeEstimate(p: { from: string; to: string; amount: string; recipient: string; enabled: boolean }) {
  return useQuery({
    queryKey: ['bridge-estimate', p.from, p.to, p.amount, p.recipient],
    enabled: p.enabled,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<BridgeEstimate> => {
      const [kit, adapter] = await Promise.all([getKit(), getQuoteAdapter()])
      return kit.estimateBridge({
        from: { adapter, chain: p.from as BridgeChain },
        to: { chain: p.to as BridgeChain, recipientAddress: p.recipient, useForwarder: true },
        amount: p.amount,
        config: { transferSpeed: 'FAST' },
      })
    },
  })
}
