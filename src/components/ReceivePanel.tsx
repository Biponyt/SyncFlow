import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import { useArcNetwork } from '@/hooks/useArcNetwork'
import { ARC_CHAIN } from '@/lib/chain'
import { sanitizeAmountInput } from '@/lib/format'
import { buildPaymentUri } from '@/lib/paymentUri'
import { parseUsdc } from '@/onchain-money'
import { useWalletModal } from './WalletModal'

export function ReceivePanel() {
  const { address, isConnected } = useArcNetwork()
  const wallet = useWalletModal()
  const [amount, setAmount] = useState('')
  const [copied, setCopied] = useState(false)

  const validAmount = useMemo(() => {
    if (!amount) return undefined
    try {
      return parseUsdc(amount) > 0n ? amount : undefined
    } catch {
      return undefined
    }
  }, [amount])

  const payload = address ? buildPaymentUri(address, validAmount) : null

  const { data: qr } = useQuery({
    queryKey: ['qr', payload],
    enabled: Boolean(payload),
    staleTime: Infinity,
    queryFn: () =>
      QRCode.toDataURL(payload as string, {
        width: 480,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#122d45', light: '#ffffff' },
      }),
  })

  const copy = async () => {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Could not copy the address.')
    }
  }

  if (!isConnected || !address) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-[var(--surface-muted)] px-4 py-10 text-center">
        <p className="display text-lg font-semibold">Your receiving address</p>
        <p className="max-w-[30ch] text-pretty text-sm text-[var(--muted)]">Connect a wallet to show your address and a QR code for incoming USDC.</p>
        <button type="button" className="btn btn-primary" onClick={wallet.open}>
          Connect wallet
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface-strong)] p-3 shadow-sm">
          {qr ? (
            <img src={qr} alt={`QR code to pay ${address}`} className="size-52 sm:size-56" width={224} height={224} />
          ) : (
            <div className="skeleton size-52 sm:size-56" />
          )}
        </div>
        <p className="text-center text-xs text-[var(--muted)]">
          {validAmount ? `Scanning requests ${validAmount} USDC` : 'Scan to send USDC to this wallet'} on {ARC_CHAIN.name}
        </p>
      </div>

      <div className="inner flex items-center gap-2 p-3">
        <p className="mono min-w-0 flex-1 break-all text-xs text-[var(--ink-2)]">{address}</p>
        <button type="button" onClick={() => void copy()} className="btn btn-ghost !min-h-[40px] shrink-0 !px-3" aria-label="Copy address">
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div>
        <label htmlFor="req-amount" className="label">
          Request an amount (optional)
        </label>
        <div className="inner mt-1.5 flex items-center gap-2 px-4">
          <input
            id="req-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
            placeholder="0.00"
            autoComplete="off"
            className="display min-h-[48px] w-full bg-transparent text-xl font-semibold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
          />
          <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
        </div>
      </div>
    </div>
  )
}
