import { useEffect, useMemo, useRef, useState } from 'react'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { erc20Abi, isAddress, isAddressEqual, zeroAddress, type Address, type Hex } from 'viem'
import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { parseAmount } from '@/onchain-money'
import { ARC_CHAIN_ID, USDC_ADDRESS, displayUsdc, shortAddress } from '@/lib/arc'
import { Sheet } from './Sheet'

export interface SubmittedTx {
  hash: Hex
  to: Address
  amount: bigint
}

interface Props {
  open: boolean
  address?: Address
  balance?: bigint
  onClose: () => void
  onSubmitted: (tx: SubmittedTx) => void
  onSettled: (hash: Hex, ok: boolean) => void
}

function friendlyError(e: unknown): string {
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase()
  const code = (e as { code?: number } | null)?.code
  if (code === 4001 || msg.includes('user rejected') || msg.includes('user denied')) return 'Request cancelled in your wallet.'
  if (msg.includes('insufficient funds') || msg.includes('exceeds balance')) return 'Not enough USDC to cover the amount plus the network fee.'
  if (msg.includes('blocklist') || msg.includes('blacklist')) return 'This address cannot receive USDC.'
  if (msg.includes('network') || msg.includes('timeout') || msg.includes('fetch')) return 'Network issue. Check your connection and try again.'
  return 'The transaction could not be sent. Please try again.'
}

export function SendSheet({ open, address, balance, onClose, onSubmitted, onSettled }: Props) {
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, isPending, reset } = useWriteContract()

  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('')
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [hash, setHash] = useState<Hex>()
  const [sendError, setSendError] = useState<string | null>(null)
  const settled = useRef<Hex | null>(null)

  const receipt = useWaitForTransactionReceipt({ hash, chainId: ARC_CHAIN_ID })

  useEffect(() => {
    if (!hash || settled.current === hash || !receipt.data) return
    settled.current = hash
    onSettled(hash, receipt.data.status === 'success')
  }, [hash, receipt.data, onSettled])

  const to = recipient.trim()
  const recipientError = useMemo(() => {
    if (!to) return null
    if (!isAddress(to)) return 'Enter a valid address (0x…) with a correct checksum.'
    if (isAddressEqual(to, zeroAddress)) return 'The zero address cannot receive USDC.'
    if (isAddressEqual(to, USDC_ADDRESS)) return 'This is the USDC token contract, not a wallet.'
    if (address && isAddressEqual(to, address)) return 'This is your own address.'
    return null
  }, [to, address])

  const parsed = useMemo(() => {
    if (!amount) return { raw: null as bigint | null, error: null as string | null }
    try {
      const raw = parseAmount(ARC_CHAIN_ID, amount).raw
      if (raw <= 0n) return { raw: null, error: 'Enter an amount greater than 0.' }
      if (balance === undefined) return { raw: null, error: 'Loading your balance…' }
      if (raw > balance) return { raw: null, error: `Insufficient balance. You have ${displayUsdc(balance)} USDC.` }
      return { raw, error: null }
    } catch {
      return { raw: null, error: 'Enter a valid amount with up to 6 decimals.' }
    }
  }, [amount, balance])

  const ready = !!to && isAddress(to) && !recipientError && parsed.raw !== null
  const sending = isPending || receipt.isLoading

  const close = () => {
    if (isPending) return
    setRecipient('')
    setAmount('')
    setStep('form')
    setHash(undefined)
    setSendError(null)
    reset()
    onClose()
  }

  const submit = async () => {
    if (!ready || parsed.raw === null || !isAddress(to)) return
    setSendError(null)
    try {
      if (chainId !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
      const h = await writeContractAsync({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [to, parsed.raw],
        chainId: ARC_CHAIN_ID,
      })
      setHash(h)
      onSubmitted({ hash: h, to, amount: parsed.raw })
    } catch (e) {
      setSendError(friendlyError(e))
    }
  }

  const explorer = hash ? buildTxExplorerUrl(ARC_CHAIN_ID, hash) : null

  return (
    <Sheet open={open} title={step === 'form' ? 'Send USDC' : hash ? 'Transaction' : 'Confirm send'} onClose={close}>
      {step === 'form' && (
        <div className="flex flex-col gap-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Recipient
            </span>
            <input
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="0x…"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="mono inner w-full rounded-2xl px-4 py-3.5 text-sm outline-none"
            />
            {recipientError && (
              <span className="mt-1.5 block text-xs" style={{ color: 'var(--danger)' }}>
                {recipientError}
              </span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Amount
            </span>
            <div className="inner rounded-2xl px-4 py-3">
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  const v = e.target.value.replace(/,/g, '.')
                  if (/^\d*\.?\d{0,6}$/.test(v)) setAmount(v)
                }}
                placeholder="0.00"
                className="display w-full bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:text-slate-300"
              />
              <div className="mt-1 flex justify-between text-xs" style={{ color: 'var(--subtle)' }}>
                <span>USDC</span>
                <span className="tabular-nums">Balance: {balance === undefined ? '…' : displayUsdc(balance)}</span>
              </div>
            </div>
            {parsed.error && (
              <span className="mt-1.5 block text-xs" style={{ color: 'var(--danger)' }}>
                {parsed.error}
              </span>
            )}
          </label>

          <button className="btn btn-primary w-full" disabled={!ready} onClick={() => setStep('confirm')}>
            Review
          </button>
        </div>
      )}

      {step === 'confirm' && parsed.raw !== null && (
        <div className="flex flex-col gap-4">
          {!hash && (
            <>
              <div className="inner rounded-2xl p-4 text-center">
                <div className="display text-4xl font-bold tabular-nums">{displayUsdc(parsed.raw)}</div>
                <div className="text-sm" style={{ color: 'var(--muted)' }}>
                  USDC
                </div>
              </div>
              <dl className="flex flex-col gap-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt style={{ color: 'var(--muted)' }}>To</dt>
                  <dd className="mono break-all text-right text-xs">{to}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt style={{ color: 'var(--muted)' }}>Network</dt>
                  <dd>Arc Mainnet</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt style={{ color: 'var(--muted)' }}>Network fee</dt>
                  <dd>Paid in USDC</dd>
                </div>
              </dl>
              <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
                Transfers on mainnet are final and cannot be reversed. Check the address carefully.
              </p>
              {sendError && (
                <p className="text-sm" style={{ color: 'var(--danger)' }}>
                  {sendError}
                </p>
              )}
              <div className="flex gap-3">
                <button className="btn btn-ghost flex-1" onClick={() => setStep('form')} disabled={isPending}>
                  Back
                </button>
                <button className="btn btn-primary flex-[2]" onClick={() => void submit()} disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Confirm in wallet…
                    </>
                  ) : (
                    'Confirm and send'
                  )}
                </button>
              </div>
            </>
          )}

          {hash && (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              {sending && <Loader2 className="size-10 animate-spin" style={{ color: 'var(--accent-hover)' }} />}
              {receipt.data?.status === 'success' && <CheckCircle2 className="size-10" style={{ color: 'var(--success)' }} />}
              {(receipt.data?.status === 'reverted' || receipt.isError) && (
                <XCircle className="size-10" style={{ color: 'var(--danger)' }} />
              )}
              <p className="display text-xl font-semibold">
                {sending && 'Sending…'}
                {receipt.data?.status === 'success' && 'Sent'}
                {receipt.data?.status === 'reverted' && 'Transaction failed'}
                {receipt.isError && !receipt.data && 'Status unavailable'}
              </p>
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                {displayUsdc(parsed.raw)} USDC to {shortAddress(to)}
              </p>
              {explorer && (
                <a
                  href={explorer}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-medium"
                  style={{ color: 'var(--accent-hover)' }}
                >
                  View on explorer <ExternalLink className="size-3.5" />
                </a>
              )}
              <button className="btn btn-primary mt-2 w-full" onClick={close} disabled={sending}>
                Done
              </button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
