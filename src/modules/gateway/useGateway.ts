import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAccount, useSwitchChain } from 'wagmi'
import { GENERIC_ERROR, parseOnchainError } from '@/lib/errors'
import { getGatewayKit, getGatewayWalletAdapter, type GatewayChainId } from './circle'
import { gatewayChain } from './config'
import { addGatewayTransfer, newGatewayId, patchGatewayTransfer, type GatewayKind } from './store'

/**
 * Wallet-signed Circle Gateway actions through App Kit: deposit, spend, and the two-step
 * withdrawal. Every function runs only from an explicit user click. This hook shares no
 * state or code with the CCTP V2 Bridge module.
 */
export function useGatewayActions() {
  const { address, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['gateway-balances'] })
    void queryClient.invalidateQueries({ queryKey: ['gateway-pending-withdrawals'] })
    void queryClient.invalidateQueries({ queryKey: ['gateway-wallet-usdc'] })
  }, [queryClient])

  const ensureChain = useCallback(
    async (key: string) => {
      if (!connector) throw new Error('Connector not connected')
      const target = gatewayChain(key)
      if ((await connector.getChainId()) !== target.chainId) {
        await switchChainAsync({ chainId: target.chainId })
      }
    },
    [connector, switchChainAsync],
  )

  /** Records the action, runs it, and marks it failed with a readable reason if it throws. */
  const run = useCallback(
    async (
      p: { kind: GatewayKind; from: string; to?: string; amount: string; recipient?: string },
      action: (ctx: { id: string; account: string }) => Promise<Record<string, unknown>>,
    ) => {
      if (!address || !connector) return
      const id = newGatewayId()
      addGatewayTransfer({
        id,
        kind: p.kind,
        account: address,
        from: p.from,
        to: p.to ?? p.from,
        amount: p.amount,
        recipient: p.recipient ?? address,
        status: 'pending',
        createdAt: Date.now(),
      })
      setBusy(id)
      try {
        await ensureChain(p.from)
        patchGatewayTransfer(address, id, await action({ id, account: address }))
        refresh()
      } catch (error) {
        const parsed = parseOnchainError(error)
        // Circle SDK errors carry a specific reason (for example a balance below the fee); keep it.
        const detail = (error as { message?: string }).message?.slice(0, 220)
        const message = !parsed.rejected && parsed.message === GENERIC_ERROR && detail ? detail : parsed.message
        patchGatewayTransfer(address, id, { status: 'failed', error: message })
        if (parsed.rejected) toast(message)
        else toast.error(message)
      } finally {
        setBusy(null)
      }
    },
    [address, connector, ensureChain, refresh],
  )

  const adapter = useCallback(() => {
    if (!connector) throw new Error('Connector not connected')
    return getGatewayWalletAdapter(connector)
  }, [connector])

  const startDeposit = useCallback(
    (p: { chain: string; amount: string }) =>
      run({ kind: 'deposit', from: p.chain, amount: p.amount }, async () => {
        const [kit, wallet] = await Promise.all([getGatewayKit(), adapter()])
        const result = await kit.unifiedBalance.deposit({ from: { adapter: wallet, chain: p.chain as GatewayChainId }, amount: p.amount, token: 'USDC' })
        return { txHash: result.txHash }
      }),
    [run, adapter],
  )

  const startSpend = useCallback(
    (p: { from: string; to: string; amount: string; recipient: string }) =>
      run({ kind: 'spend', from: p.from, to: p.to, amount: p.amount, recipient: p.recipient }, async () => {
        const [kit, wallet] = await Promise.all([getGatewayKit(), adapter()])
        const result = await kit.unifiedBalance.spend({
          from: { adapter: wallet, allocations: { amount: p.amount, chain: p.from as GatewayChainId } },
          // Circle's Forwarding Service submits the destination mint, so the wallet signs only the spend.
          to: { chain: p.to as GatewayChainId, recipientAddress: p.recipient, useForwarder: true },
          amount: p.amount,
        })
        return { transferId: result.transferId }
      }),
    [run, adapter],
  )

  /** Step 1 of a withdrawal: starts the delayed, trustless exit of USDC from the unified balance. */
  const startWithdrawal = useCallback(
    (p: { chain: string; amount: string }) =>
      run({ kind: 'withdraw-start', from: p.chain, amount: p.amount }, async () => {
        const [kit, wallet] = await Promise.all([getGatewayKit(), adapter()])
        const result = await kit.unifiedBalance.initiateRemoveFund({ from: { adapter: wallet, chain: p.chain as GatewayChainId }, amount: p.amount })
        return { txHash: result.txHash, withdrawalBlock: result.withdrawalBlock }
      }),
    [run, adapter],
  )

  /** Step 2: after the delay, returns the withdrawn USDC to the wallet on that network. */
  const completeWithdrawal = useCallback(
    (p: { chain: string; amount: string }) =>
      run({ kind: 'withdraw-complete', from: p.chain, amount: p.amount }, async () => {
        const [kit, wallet] = await Promise.all([getGatewayKit(), adapter()])
        const result = await kit.unifiedBalance.removeFund({ from: { adapter: wallet, chain: p.chain as GatewayChainId } })
        return { txHash: result.txHash }
      }),
    [run, adapter],
  )

  return { busy, startDeposit, startSpend, startWithdrawal, completeWithdrawal }
}
