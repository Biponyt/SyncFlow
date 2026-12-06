import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import type { Address } from 'viem'
import { Sheet } from './Sheet'

export function ReceiveSheet({ open, address, onClose }: { open: boolean; address?: Address; onClose: () => void }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      toast.success('Address copied')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy. Select the address and copy it manually.')
    }
  }

  return (
    <Sheet open={open} title="Receive USDC" onClose={onClose}>
      {address && (
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-3xl bg-white p-4 shadow-sm" style={{ border: '1px solid var(--border)' }}>
            <QRCodeSVG value={address} size={208} level="M" fgColor="#122d45" />
          </div>
          <p className="mono w-full break-all rounded-2xl p-4 text-center text-sm inner select-all">{address}</p>
          <button onClick={() => void copy()} className="btn btn-primary w-full">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Copied' : 'Copy address'}
          </button>
          <p className="text-pretty text-center text-xs" style={{ color: 'var(--muted)' }}>
            Only send USDC on Arc Mainnet to this address.
          </p>
        </div>
      )}
    </Sheet>
  )
}
