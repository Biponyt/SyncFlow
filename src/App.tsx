import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAccount, useSwitchChain } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { ArrowDownLeft, ArrowUpRight, Loader2, Wallet } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import type { Hex } from 'viem'
import { ARC_CHAIN_ID, displayUsdc, shortAddress } from '@/lib/arc'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { useHistory, type HistoryEntry } from '@/hooks/useHistory'
import { SendSheet, type SubmittedTx } from '@/components/SendSheet'
import { ReceiveSheet } from '@/components/ReceiveSheet'
import { HistoryList } from '@/components/HistoryList'

export default function App() {
  const { address, isConnected, isConnecting, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()
  const wrongChain = isConnected && chainId !== ARC_CHAIN_ID

  const balance = useUsdcBalance(address)
  const history = useHistory(wrongChain ? undefined : address)
  const [sendOpen, setSendOpen] = useState(false)
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [local, setLocal] = useState<HistoryEntry[]>([])

  // Add or switch to Arc Mainnet once per connection; the button below is the fallback.
  const autoSwitched = useRef<string | null>(null)
  useEffect(() => {
    if (!wrongChain || !address || autoSwitched.current === address) return
    autoSwitched.current = address
    switchChain({ chainId: ARC_CHAIN_ID })
  }, [wrongChain, address, switchChain])

  const onSubmitted = useCallback((tx: SubmittedTx) => {
    setLocal((prev) => [
      {
        id: tx.hash,
        hash: tx.hash,
        blockNumber: 0n,
        logIndex: 0,
        direction: 'sent',
        counterparty: tx.to,
        amount: tx.amount,
        timestamp: Math.floor(Date.now() / 1000),
        status: 'pending',
      },
      ...prev,
    ])
  }, [])

  const { refetch: refetchBalance } = balance
  const { refresh } = history
  const onSettled = useCallback(
    (hash: Hex, ok: boolean) => {
      setLocal((prev) => prev.map((e) => (e.hash === hash ? { ...e, status: ok ? 'confirmed' : 'failed' } : e)))
      void refetchBalance()
      if (ok) void refresh()
    },
    [refetchBalance, refresh],
  )

  const items = useMemo(() => {
    const onchain = new Set(history.entries.map((e) => e.hash))
    return [...local.filter((e) => !onchain.has(e.hash)), ...history.entries]
  }, [local, history.entries])

  const canAct = isConnected && !wrongChain

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pb-24 pt-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-xl text-white" style={{ background: 'var(--accent)' }}>
            <ArrowUpRight className="size-5" />
          </div>
          <span className="display text-xl font-bold">SyncFlow</span>
        </div>
        <ConnectKitButton.Custom>
          {({ isConnected: connected, show }) => (
            <button onClick={show} className="btn btn-ghost !min-h-11 !px-4">
              {connected && address ? shortAddress(address) : 'Connect'}
            </button>
          )}
        </ConnectKitButton.Custom>
      </header>

      <section className="card rounded-3xl p-5">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          <TokenUSDC variant="branded" size={16} />
          USDC balance · Arc Mainnet
        </div>

        {!isConnected ? (
          <>
            <p className="display mt-3 text-4xl font-bold" style={{ color: 'var(--subtle)' }}>
              —
            </p>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
              Connect a wallet to send, receive and track USDC.
            </p>
            <ConnectKitButton.Custom>
              {({ show }) => (
                <button onClick={show} disabled={isConnecting} className="btn btn-primary mt-5 w-full">
                  {isConnecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
                  Connect wallet
                </button>
              )}
            </ConnectKitButton.Custom>
          </>
        ) : wrongChain ? (
          <>
            <p className="display mt-3 text-4xl font-bold" style={{ color: 'var(--subtle)' }}>
              —
            </p>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
              Your wallet is on another network. Switch to Arc Mainnet (chain ID {ARC_CHAIN_ID}).
            </p>
            <button
              onClick={() => switchChain({ chainId: ARC_CHAIN_ID })}
              disabled={switching}
              className="btn btn-primary mt-5 w-full"
            >
              {switching && <Loader2 className="size-4 animate-spin" />}
              Switch to Arc Mainnet
            </button>
          </>
        ) : (
          <>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="display text-5xl font-bold tabular-nums">
                {balance.data !== undefined ? displayUsdc(balance.data) : balance.isError ? '—' : '…'}
              </span>
              <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>
                USDC
              </span>
            </div>
            {balance.isError && (
              <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                Could not load your balance.{' '}
                <button className="underline" onClick={() => void balance.refetch()}>
                  Retry
                </button>
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => setSendOpen(true)} className="btn btn-primary">
                <ArrowUpRight className="size-4" /> Send
              </button>
              <button onClick={() => setReceiveOpen(true)} className="btn btn-ghost">
                <ArrowDownLeft className="size-4" /> Receive
              </button>
            </div>
          </>
        )}
      </section>

      <HistoryList
        connected={canAct}
        items={items}
        loading={history.loading}
        error={history.error}
        reachedStart={history.reachedStart}
        scannedBack={history.scannedBack}
        onLoadOlder={history.loadOlder}
      />

      <SendSheet
        open={sendOpen}
        address={address}
        balance={balance.data}
        onClose={() => setSendOpen(false)}
        onSubmitted={onSubmitted}
        onSettled={onSettled}
      />
      <ReceiveSheet open={receiveOpen} address={address} onClose={() => setReceiveOpen(false)} />
    </div>
  )
}
