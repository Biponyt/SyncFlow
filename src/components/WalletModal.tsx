import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Globe, Loader2, QrCode, Wallet } from 'lucide-react'
import { useAccount, useConnect, type Connector } from 'wagmi'
import { walletConnectProjectId } from '@/config'
import { Sheet } from './Sheet'

interface WalletModalCtx {
  open: () => void
}

const Ctx = createContext<WalletModalCtx>({ open: () => undefined })

export const useWalletModal = () => useContext(Ctx)

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const open = useCallback(() => setOpen(true), [])
  const value = useMemo(() => ({ open }), [open])

  return (
    <Ctx.Provider value={value}>
      {children}
      <WalletModal open={isOpen} onClose={() => setOpen(false)} />
    </Ctx.Provider>
  )
}

const hasWindowEthereum = () => typeof window !== 'undefined' && 'ethereum' in window

function WalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connectors, connectAsync, isPending } = useConnect()
  const { isConnected } = useAccount()
  const [error, setError] = useState<string | null>(null)
  const [pendingUid, setPendingUid] = useState<string | null>(null)

  // Wallets announced through EIP-6963 (MetaMask, Rabby, OKX, Trust, Coinbase extension, ...).
  const detected = connectors.filter((c) => c.type === 'injected' && c.id !== 'injected')
  // Wallets that only set window.ethereum, including in-app browsers inside mobile wallets.
  const generic = connectors.find((c) => c.id === 'injected')
  const showGeneric = Boolean(generic) && detected.length === 0 && hasWindowEthereum()
  const coinbase = connectors.find((c) => c.type === 'coinbaseWallet')
  const showCoinbase = Boolean(coinbase) && !detected.some((c) => /coinbase/i.test(`${c.id} ${c.name}`))
  const walletConnect = connectors.find((c) => c.type === 'walletConnect')

  const choose = async (connector: Connector) => {
    setError(null)
    setPendingUid(connector.uid)
    try {
      await connectAsync({ connector })
      onClose()
    } catch (e) {
      const msg = (e as { message?: string }).message?.toLowerCase() ?? ''
      if (msg.includes('rejected') || msg.includes('denied') || msg.includes('closed') || msg.includes('cancel')) {
        setError(`${connector.name} connection was cancelled.`)
      } else if (msg.includes('already pending') || msg.includes('-32002')) {
        setError(`${connector.name} already has a pending request. Open the wallet and finish it.`)
      } else if (msg.includes('provider') || msg.includes('not found')) {
        setError(`${connector.name} was not detected. Install it, or connect with WalletConnect.`)
      } else {
        setError(`Could not connect to ${connector.name}. Please try again.`)
      }
    } finally {
      setPendingUid(null)
    }
  }

  const nothingAvailable = detected.length === 0 && !showGeneric && !walletConnect

  return (
    <Sheet open={open && !isConnected} onClose={onClose} title="Connect a wallet">
      <div className="space-y-3">
        <p className="text-sm text-[var(--muted)]">Choose any EVM wallet to use SyncFlow on Arc Testnet.</p>

        {(detected.length > 0 || showGeneric) && <p className="label pt-1">Detected on this device</p>}
        {detected.map((c) => (
          <WalletRow
            key={c.uid}
            icon={c.icon ? <img src={c.icon} alt="" className="size-7 rounded-md" /> : <Wallet className="size-5" />}
            title={c.name}
            caption="Browser wallet"
            busy={pendingUid === c.uid}
            disabled={isPending}
            onClick={() => void choose(c)}
          />
        ))}
        {showGeneric && generic && (
          <WalletRow
            icon={<Globe className="size-5" />}
            title="Browser wallet"
            caption="Injected wallet, including in-app wallet browsers"
            busy={pendingUid === generic.uid}
            disabled={isPending}
            onClick={() => void choose(generic)}
          />
        )}

        <p className="label pt-1">More ways to connect</p>
        {walletConnect ? (
          <WalletRow
            icon={<QrCode className="size-5" />}
            title="WalletConnect"
            caption="Scan or open a mobile or desktop wallet: Trust, MetaMask, OKX, Rabby, Coinbase and more"
            busy={pendingUid === walletConnect.uid}
            disabled={isPending}
            onClick={() => void choose(walletConnect)}
          />
        ) : (
          <WalletRow
            icon={<QrCode className="size-5" />}
            title="WalletConnect"
            caption="Needs a project ID to be switched on"
            busy={false}
            disabled
            onClick={() => undefined}
          />
        )}
        {showCoinbase && coinbase && (
          <WalletRow
            icon={<Wallet className="size-5" />}
            title="Coinbase Wallet"
            caption="Extension or mobile app"
            busy={pendingUid === coinbase.uid}
            disabled={isPending}
            onClick={() => void choose(coinbase)}
          />
        )}

        {!walletConnectProjectId && (
          <p className="rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)]">
            WalletConnect is switched off until a project ID is set. Add <span className="mono">VITE_WALLETCONNECT_PROJECT_ID</span> in
            the project's .env file (free at cloud.reown.com), then restart the dev server. Installed wallets work without it.
          </p>
        )}
        {nothingAvailable && (
          <p className="rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)]">
            No wallet was detected in this browser. Install an EVM wallet such as MetaMask, Rabby, or Trust Wallet, or open SyncFlow
            inside your wallet's browser.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-[rgba(186,43,76,0.08)] p-3 text-xs text-[var(--danger)]">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}

function WalletRow(props: {
  icon: ReactNode
  title: string
  caption: string
  busy: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={props.onClick}
      className="inner flex min-h-[64px] w-full items-center gap-3 p-3 text-left transition hover:border-[var(--border-strong)] disabled:opacity-50"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)]">{props.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{props.title}</span>
        <span className="block text-pretty text-xs text-[var(--muted)]">{props.caption}</span>
      </span>
      {props.busy && <Loader2 className="size-4 shrink-0 animate-spin" />}
    </button>
  )
}
