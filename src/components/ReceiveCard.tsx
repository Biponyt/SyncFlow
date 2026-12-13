import { Copy } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import type { Address } from 'viem'

export function ReceiveCard({ address }: { address: Address }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      toast.success('Address copied')
    } catch {
      toast.error('Copy failed. Select the address and copy it manually.')
    }
  }

  return (
    <section className="sf-section">
      <h2 className="sf-h2">Receive</h2>
      <div className="sf-receive">
        <div className="sf-qr">
          <QRCodeSVG value={address} size={148} marginSize={1} />
        </div>
        <p className="sf-address">{address}</p>
        <button className="sf-btn ghost" onClick={() => void copy()}>
          <Copy size={16} /> Copy address
        </button>
        <p className="sf-hint">Only send USDC on Arc Testnet to this address.</p>
      </div>
    </section>
  )
}
