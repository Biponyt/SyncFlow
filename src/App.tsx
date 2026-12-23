import { lazy, Suspense, useCallback, useState } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Assistant, AssistantButton, type AssistantAction } from '@/components/Assistant'
import { BalanceCard, type Tab } from '@/components/BalanceCard'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Header } from '@/components/Header'
import { History } from '@/components/History'
import { QrScanner, type ScanResult } from '@/components/QrScanner'
import { ReceivePanel } from '@/components/ReceivePanel'
import { SendPanel, type Prefill } from '@/components/SendPanel'
import { SplitPanel, type SplitInitial } from '@/components/SplitPanel'
import { WalletModalProvider } from '@/components/WalletModal'
import { addressUrl, ARC_CHAIN, SPLIT_ADDRESS } from '@/lib/chain'
import { shortAddress } from '@/lib/format'
import type { BridgeInitial } from '@/modules/cctp/BridgeForm'

const TITLES: Record<Tab, { title: string; hint: string }> = {
  send: { title: 'Send USDC', hint: 'Pay any wallet on Arc Testnet.' },
  receive: { title: 'Receive USDC', hint: 'Share your address or QR code.' },
  split: { title: 'Split payment', hint: 'Pay several wallets in one transaction.' },
}

// Circle App Kit is large, so each Circle module loads only when its page is opened.
const BridgePage = lazy(() => import('@/modules/cctp/BridgePage'))
const GatewayPage = lazy(() => import('@/modules/gateway/GatewayPage'))
const AnalyticsPage = lazy(() => import('@/components/AnalyticsPage'))

const VIEWS = [
  { id: 'payments', label: 'Payments' },
  { id: 'cctp', label: 'CCTP V2 Bridge' },
  { id: 'gateway', label: 'Circle Gateway' },
  { id: 'analytics', label: 'Analytics' },
] as const

function CrossChainFallback() {
  return (
    <div className="card flex min-h-[240px] items-center justify-center gap-3 p-8 text-sm text-[var(--muted)]" role="status">
      <Loader2 className="size-5 animate-spin" /> Loading Circle tools…
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <Dashboard />
    </ErrorBoundary>
  )
}

function Dashboard() {
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('payments')
  const [tab, setTab] = useState<Tab>('send')
  const [scanning, setScanning] = useState(false)
  const [prefill, setPrefill] = useState<Prefill | null>(null)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [splitInit, setSplitInit] = useState<{ rows: SplitInitial[]; nonce: number } | null>(null)
  const [bridgeInit, setBridgeInit] = useState<BridgeInitial | null>(null)

  /** The assistant only fills in forms and opens pages; payments still need review and wallet confirmation. */
  const onAssistantAction = useCallback((action: AssistantAction) => {
    const nonce = Date.now()
    if (action.type === 'send') {
      setPrefill({ to: action.to, amount: action.amount, nonce })
      setTab('send')
      setView('payments')
    } else if (action.type === 'split') {
      setSplitInit({ rows: action.rows, nonce })
      setTab('split')
      setView('payments')
    } else if (action.type === 'bridge') {
      setBridgeInit({ from: action.from, to: action.to, amount: action.amount, nonce })
      setView('cctp')
    } else {
      setView(action.view)
    }
  }, [])

  const onScanned = useCallback((result: ScanResult) => {
    setScanning(false)
    setPrefill({ to: result.address, amount: result.amount, nonce: Date.now() })
    setTab('send')
    toast.success(result.amount ? `Payment request for ${result.amount} USDC loaded` : 'Recipient address loaded')
  }, [])

  return (
    <WalletModalProvider>
      <div className="min-h-dvh pb-20">
        <Header />

        <nav className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pt-2 sm:px-6" aria-label="Sections">
          <div className="flex min-w-0 max-w-full gap-1 overflow-x-auto rounded-2xl border border-[var(--border)] bg-white/60 p-1" role="tablist">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition sm:px-5 ${
                  view === v.id ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:bg-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <AssistantButton onClick={() => setAssistantOpen(true)} />
        </nav>

        {view !== 'payments' ? (
          <main className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
            <ErrorBoundary key={view}>
              <Suspense fallback={<CrossChainFallback />}>{view === 'cctp' ? <BridgePage initial={bridgeInit} /> : view === 'gateway' ? <GatewayPage /> : <AnalyticsPage />}</Suspense>
            </ErrorBoundary>
          </main>
        ) : (
        <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 pt-4 sm:px-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
          <div className="space-y-5">
            <BalanceCard tab={tab} onTab={setTab} onScan={() => setScanning(true)} />

            <section className="card p-5 sm:p-6" aria-label={TITLES[tab].title}>
              <div className="mb-4">
                <h2 className="display text-xl font-semibold">{TITLES[tab].title}</h2>
                <p className="text-sm text-[var(--muted)]">{TITLES[tab].hint}</p>
              </div>
              {tab === 'send' && <SendPanel key={prefill?.nonce ?? 0} prefill={prefill} onScan={() => setScanning(true)} />}
              {tab === 'receive' && <ReceivePanel />}
              {tab === 'split' && <SplitPanel key={splitInit?.nonce ?? 0} initial={splitInit?.rows} />}
            </section>
          </div>

          <div className="space-y-5">
            <History />
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-[var(--subtle)]">
              <span>Testnet only: {ARC_CHAIN.name}, test USDC with no real value.</span>
              {SPLIT_ADDRESS && (
                <a
                  href={addressUrl(SPLIT_ADDRESS)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-hover)]"
                >
                  Split contract {shortAddress(SPLIT_ADDRESS)} <ExternalLink className="size-3" />
                </a>
              )}
            </p>
          </div>
        </main>
        )}

        <Assistant open={assistantOpen} onClose={() => setAssistantOpen(false)} onAction={onAssistantAction} />
        <QrScanner open={scanning} onClose={() => setScanning(false)} onResult={onScanned} />
      </div>
    </WalletModalProvider>
  )
}
