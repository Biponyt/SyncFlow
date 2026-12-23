import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Hex, PublicClient } from 'viem'
import { useAccount, usePublicClient, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID } from '@/lib/chain'
import { parseOnchainError } from '@/lib/errors'
import { addLocalTx, updateLocalTx, type LocalTx } from '@/lib/txLog'

export type FlowPhase = 'idle' | 'approving' | 'wallet' | 'confirming' | 'success' | 'failed'

export interface FlowState {
  phase: FlowPhase
  hash?: Hex
  error?: string
  /** Network fee paid by the wallet, in the gas token's smallest unit (18 decimals on Arc). */
  gasFee?: bigint
}

type WriteAsync = ReturnType<typeof useWriteContract>['writeContractAsync']

export interface FlowContext {
  write: WriteAsync
  client: PublicClient
  setPhase: (phase: FlowPhase) => void
}

export type FlowMeta = Pick<LocalTx, 'kind' | 'to' | 'recipients' | 'amountRaw'>

/**
 * Runs a payment: wallet confirmation, then onchain confirmation. Every state shown to
 * the user comes from the wallet prompt or the real receipt, never from a timer.
 */
export function useTxFlow() {
  const { address } = useAccount()
  const client = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { writeContractAsync } = useWriteContract()
  const queryClient = useQueryClient()
  const [state, setState] = useState<FlowState>({ phase: 'idle' })

  const reset = useCallback(() => setState({ phase: 'idle' }), [])

  const run = useCallback(
    async (meta: FlowMeta, execute: (ctx: FlowContext) => Promise<Hex>) => {
      if (!address || !client) {
        setState({ phase: 'failed', error: 'Connect your wallet to continue.' })
        return
      }
      setState({ phase: 'wallet' })
      let hash: Hex | undefined
      try {
        hash = await execute({
          write: writeContractAsync,
          client: client,
          setPhase: (phase) => setState((s) => ({ ...s, phase })),
        })
        addLocalTx({ ...meta, hash, from: address, status: 'pending', timestamp: Date.now() })
        setState({ phase: 'confirming', hash })

        const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 })
        if (receipt.status === 'success') {
          updateLocalTx(address, hash, 'success')
          // Real network fee from the receipt, in the chain's gas token (USDC on Arc). Always paid by the wallet.
          const gasFee = receipt.gasUsed * (receipt.effectiveGasPrice ?? 0n)
          setState({ phase: 'success', hash, gasFee: gasFee > 0n ? gasFee : undefined })
          toast.success('Payment confirmed')
        } else {
          updateLocalTx(address, hash, 'failed')
          setState({ phase: 'failed', hash, error: 'The transaction was reverted onchain. No funds moved.' })
        }
      } catch (error) {
        const parsed = parseOnchainError(error)
        if (hash) updateLocalTx(address, hash, 'failed')
        if (parsed.rejected) {
          setState({ phase: 'idle' })
          toast(parsed.message)
        } else {
          setState({ phase: 'failed', hash, error: parsed.message })
        }
      } finally {
        void queryClient.invalidateQueries()
        // The explorer index trails the chain by a few seconds.
        setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['history'] }), 5000)
      }
    },
    [address, client, writeContractAsync, queryClient],
  )

  return { state, run, reset }
}
