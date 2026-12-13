import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Address } from 'viem'
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config/chain'
import { SYNCFLOW_ABI, SYNCFLOW_CONTRACT_ADDRESS } from '@/config/contract'
import { friendlyError, isUserRejection } from '@/lib/format'
import { saveCacheItem } from '@/lib/history'
import { parseAmount, usdcToGasToken } from '@/onchain-money'
import { HISTORY_QUERY_KEY } from './useHistory'

export type SendPhase = 'idle' | 'confirm' | 'pending' | 'confirmed' | 'failed'

interface SendInput {
  to: Address
  amount: string
  memo: string
}

/**
 * Wallet confirmation flow:
 *   idle -> confirm (wallet prompt open) -> pending (tx hash known, waiting for receipt)
 *        -> confirmed (receipt.status === "success") | failed (reverted / error)
 * A user rejection (code 4001) resets to idle with a friendly toast instead of an error.
 */
export function useSend() {
  const { address } = useAccount()
  const queryClient = useQueryClient()
  const { writeContract, data: hash, isPending, error: writeError, reset } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: ARC_CHAIN_ID })
  const pendingItem = useRef<{ to: Address; amount: bigint; memo: string } | null>(null)
  const handledHash = useRef<string | null>(null)

  const rejected = Boolean(writeError && isUserRejection(writeError))
  const reverted = receipt.data?.status === 'reverted'
  const succeeded = receipt.data?.status === 'success'

  let phase: SendPhase = 'idle'
  if (isPending) phase = 'confirm'
  else if (succeeded) phase = 'confirmed'
  else if (reverted || receipt.isError || (writeError && !rejected)) phase = 'failed'
  else if (hash) phase = 'pending'

  const errorMessage = reverted
    ? 'The transaction was reverted onchain.'
    : receipt.error
      ? friendlyError(receipt.error)
      : writeError && !rejected
        ? friendlyError(writeError)
        : undefined

  // Receipt arrived: update the local cache, refresh balance + history, notify once per hash.
  useEffect(() => {
    if (!hash || !receipt.data || !address || handledHash.current === hash) return
    handledHash.current = hash
    const item = pendingItem.current
    if (item) {
      saveCacheItem(address, {
        hash,
        type: 'sent',
        amount: item.amount,
        counterparty: item.to,
        timestamp: Date.now(),
        status: receipt.data.status === 'success' ? 'success' : 'failed',
        memo: item.memo || undefined,
      })
    }
    if (receipt.data.status === 'success') toast.success('Payment confirmed')
    else toast.error('Payment failed onchain')
    void queryClient.invalidateQueries({ queryKey: ['readContract'] }) // balance
    void queryClient.invalidateQueries({ queryKey: [HISTORY_QUERY_KEY] })
  }, [hash, receipt.data, address, queryClient])

  // A friendly note instead of an error when the user closes the wallet prompt.
  useEffect(() => {
    if (rejected) {
      toast('Transaction cancelled in your wallet.')
      reset()
    }
  }, [rejected, reset])

  function send({ to, amount, memo }: SendInput) {
    if (isPending || phase === 'pending' || !address) return // block double-submit
    const parsed = parseAmount(ARC_CHAIN_ID, amount)
    // msg.value is the 18-decimal native view of the same USDC.
    const value = usdcToGasToken(ARC_CHAIN_ID, parsed).raw
    const contract = { address: SYNCFLOW_CONTRACT_ADDRESS as Address, abi: SYNCFLOW_ABI, chainId: ARC_CHAIN_ID, value }
    const callbacks = {
      onSuccess: (txHash: `0x${string}`) => {
        pendingItem.current = { to, amount: parsed.raw, memo }
        saveCacheItem(address, {
          hash: txHash,
          type: 'sent',
          amount: parsed.raw,
          counterparty: to,
          timestamp: Date.now(),
          status: 'pending',
          memo: memo || undefined,
        })
        void queryClient.invalidateQueries({ queryKey: [HISTORY_QUERY_KEY] })
      },
      onError: (error: Error) => {
        if (!isUserRejection(error)) toast.error(friendlyError(error))
      },
    }
    if (memo) writeContract({ ...contract, functionName: 'sendFundsWithMemo', args: [to, memo] }, callbacks)
    else writeContract({ ...contract, functionName: 'sendFunds', args: [to] }, callbacks)
  }

  return { phase, hash, errorMessage, send, reset }
}
