import { useState, type FormEvent } from 'react'
import { isAddress, zeroAddress } from 'viem'
import { useAccount } from 'wagmi'
import { ARC_CHAIN_ID } from '@/config/chain'
import { formatBalance, useUsdcBalance } from '@/hooks/useBalance'
import { useSend } from '@/hooks/useSend'
import { isContractConfigured, shortAddress } from '@/lib/format'
import { parseAmount } from '@/onchain-money'
import { useEnsureArc } from './Header'
import { TxStatus } from './TxStatus'

const MEMO_MAX_BYTES = 140

export function SendTab() {
  const { address, isConnected, chainId } = useAccount()
  const wrongNetwork = isConnected && chainId !== ARC_CHAIN_ID
  const balance = useUsdcBalance(address)
  const { phase, hash, errorMessage, send, reset } = useSend()
  const { switchToArc, isSwitching } = useEnsureArc()

  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')

  // Clear the form once a payment is confirmed (adjusting state while rendering, no effect needed).
  const [prevPhase, setPrevPhase] = useState(phase)
  if (phase !== prevPhase) {
    setPrevPhase(phase)
    if (phase === 'confirmed') {
      setTo('')
      setAmount('')
      setMemo('')
    }
  }

  if (!isConnected || !address) {
    return (
      <div className="sf-empty">
        <h2 className="sf-h2">Connect your wallet</h2>
        <p>Use “Connect Wallet” above to send USDC on Arc Testnet.</p>
      </div>
    )
  }

  // ---- validation ----
  const busy = phase === 'confirm' || phase === 'pending'
  const toError = !to
    ? ''
    : !isAddress(to)
      ? 'Enter a valid wallet address.'
      : to.toLowerCase() === zeroAddress
        ? 'You cannot send to the zero address.'
        : ''

  let amountRaw: bigint | undefined
  let amountError = ''
  if (amount) {
    try {
      const parsed = parseAmount(ARC_CHAIN_ID, amount)
      if (parsed.raw > 0n) amountRaw = parsed.raw
      else amountError = 'Enter an amount above 0.'
    } catch {
      amountError = 'Enter a valid amount (up to 6 decimals).'
    }
  }
  if (amountRaw !== undefined && balance.data !== undefined && amountRaw > balance.data) {
    amountError = 'Amount is more than your balance.'
  }
  const memoError =
    new TextEncoder().encode(memo).length > MEMO_MAX_BYTES ? `Memo is limited to ${MEMO_MAX_BYTES} bytes.` : ''

  const valid =
    isAddress(to) && !toError && amountRaw !== undefined && !amountError && !memoError && balance.data !== undefined
  const canSend = valid && isContractConfigured && !busy

  // Editing after a finished payment clears the old status.
  const edit = (set: (v: string) => void) => (value: string) => {
    if (phase === 'confirmed' || phase === 'failed') reset()
    set(value)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSend || wrongNetwork) return
    send({ to: to, amount, memo: memo.trim() })
  }

  const buttonLabel = phase === 'confirm' ? 'Confirm in wallet…' : phase === 'pending' ? 'Pending…' : 'Send'

  return (
    <>
      <section className="sf-balance">
        <span className="sf-label">Balance</span>
        <p className="sf-balance-amount">
          {balance.isLoading ? '…' : formatBalance(balance.data)} <small>USDC</small>
        </p>
        <span className="sf-hint">{shortAddress(address)}</span>
      </section>

      <section className="sf-section">
        <h2 className="sf-h2">Send</h2>
        {!isContractConfigured && (
          <p className="sf-banner">
            Sending is off until you deploy the contract and set <code>SYNCFLOW_CONTRACT_ADDRESS</code> in{' '}
            <code>src/config/contract.ts</code>. See the README.
          </p>
        )}
        <form onSubmit={onSubmit} className="sf-form" noValidate>
          <label className="sf-field">
            <span className="sf-label">Recipient</span>
            <input
              value={to}
              onChange={(e) => edit(setTo)(e.target.value.trim())}
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
            />
            {toError && <span className="sf-error">{toError}</span>}
          </label>
          <label className="sf-field">
            <span className="sf-label">Amount (USDC)</span>
            <input
              value={amount}
              onChange={(e) => edit(setAmount)(e.target.value.trim())}
              placeholder="0.00"
              inputMode="decimal"
              autoComplete="off"
              disabled={busy}
            />
            {amountError ? (
              <span className="sf-error">{amountError}</span>
            ) : (
              <span className="sf-hint">Keep a little USDC to cover the network fee.</span>
            )}
          </label>
          <label className="sf-field">
            <span className="sf-label">Memo (optional)</span>
            <input
              value={memo}
              onChange={(e) => edit(setMemo)(e.target.value)}
              placeholder="What is this for?"
              disabled={busy}
            />
            {memoError && <span className="sf-error">{memoError}</span>}
          </label>

          {wrongNetwork ? (
            <button type="button" className="sf-btn primary block" onClick={switchToArc} disabled={isSwitching}>
              {isSwitching ? 'Switching…' : 'Switch to Arc Testnet'}
            </button>
          ) : (
            <button type="submit" className="sf-btn primary block" disabled={!canSend}>
              {buttonLabel}
            </button>
          )}
        </form>
        <TxStatus phase={phase} hash={hash} error={errorMessage} />
      </section>
    </>
  )
}
