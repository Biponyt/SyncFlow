import { useAccount } from 'wagmi'
import { formatBalance, useUsdcBalance } from '@/hooks/useBalance'
import { ReceiveCard } from './ReceiveCard'

export function ReceiveTab() {
  const { address, isConnected } = useAccount()
  const balance = useUsdcBalance(address)

  if (!isConnected || !address) {
    return (
      <div className="sf-empty">
        <h2 className="sf-h2">Connect your wallet</h2>
        <p>Connect to get your address and QR code for receiving USDC.</p>
      </div>
    )
  }

  return (
    <>
      <section className="sf-balance">
        <span className="sf-label">Balance</span>
        <p className="sf-balance-amount">
          {balance.isLoading ? '…' : formatBalance(balance.data)} <small>USDC</small>
        </p>
      </section>
      <ReceiveCard address={address} />
    </>
  )
}
