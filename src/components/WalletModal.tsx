import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Loader2, QrCode, Wallet } from 'lucide-react'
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

function WalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connectors, connectAsync, isPending, variables } = useConnect()
  const { isConnected } = useAccount()
  const [error, setError] = useState<string | null>(null)

  const metaMask = connectors.find((c) => c.id === 'metaMask' || c.type === 'injected')
  const walletConnect = connectors.find((c) => c.id === 'walletConnect')

  const choose = async (connector: Connector, label: string) => {
    setError(null)
    try {
      await connectAsync({ connector })
      onClose()
    } catch (e) {
      const msg = (e as { message?: string }).message?.toLowerCase() ?? ''
      if (msg.includes('rejected') || msg.includes('denied') || msg.includes('closed')) {
        setError(`${label} connection was cancelled.`)
      } else if (label === 'MetaMask' && (msg.includes('provider') || msg.includes('not found'))) {
        setError('MetaMask was not detected in this browser. Install it, or connect with WalletConnect.')
      } else {
        setError(`Could not connect to ${label}. Please try again.`)
      }
    }
  }

  const busyId = isPending ? variables?.connector && 'id' in variables.connector ? variables.connector.id : null : null

  return (
    <Sheet open={open && !isConnected} onClose={onClose} title="Connect a wallet">
      <div className="space-y-3">
        <p className="text-sm text-[var(--muted)]">Connect to start sending and receiving USDC on Arc Testnet.</p>

        <WalletRow
          icon={<Wallet className="size-5" />}
          title="MetaMask"
          caption="Browser extension"
          busy={busyId === metaMask?.id}
          disabled={!metaMask || isPending}
          onClick={() => metaMask && void choose(metaMask, 'MetaMask')}
        />
        <WalletRow
          icon={<QrCode className="size-5" />}
          title="WalletConnect"
          caption={walletConnect ? 'Mobile and desktop wallets' : 'Project ID required'}
          busy={busyId === walletConnect?.id}
          disabled={!walletConnect || isPending}
          onClick={() => walletConnect && void choose(walletConnect, 'WalletConnect')}
        />

        {!walletConnectProjectId && (
          <p className="rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)]">
            WalletConnect is switched off until a project ID is set. Add <span className="mono">VITE_WALLETCONNECT_PROJECT_ID</span> in
            the project's .env file (free at cloud.reown.com), then restart the dev server.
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
      <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--surface-muted)]">{props.icon}</span>
      <span className="flex-1">
        <span className="block text-sm font-semibold">{props.title}</span>
        <span className="block text-xs text-[var(--muted)]">{props.caption}</span>
      </span>
      {props.busy && <Loader2 className="size-4 animate-spin" />}
    </button>
  )
}
