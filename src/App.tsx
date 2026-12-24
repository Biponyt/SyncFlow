import { lazy, Suspense, useCallback, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Assistant, type AssistantAction } from '@/components/Assistant'
import type { QuickAction } from '@/components/BalanceCard'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Header } from '@/components/Header'
import { ActivityPage } from '@/components/pages/ActivityPage'
import { HomePage } from '@/components/pages/HomePage'
import { NetworkPage } from '@/components/pages/NetworkPage'
import { SplitPage } from '@/components/pages/SplitPage'
import { TransferPage, type TransferTab } from '@/components/pages/TransferPage'
import { QrScanner, type ScanResult } from '@/components/QrScanner'
import type { Prefill } from '@/components/SendPanel'
import { BottomNav } from '@/components/shell/BottomNav'
import { VIEW_TITLES, type View } from '@/components/shell/nav'
import { Sidebar } from '@/components/shell/Sidebar'
import type { SplitInitial } from '@/components/SplitPanel'
import { WalletModalProvider } from '@/components/WalletModal'
import type { BridgeInitial } from '@/modules/cctp/BridgeForm'

// Circle App Kit is large, so each Circle module and the chart page load only when opened.
const BridgePage = lazy(() => import('@/modules/cctp/BridgePage'))
const GatewayPage = lazy(() => import('@/modules/gateway/GatewayPage'))
const AnalyticsPage = lazy(() => import('@/components/AnalyticsPage'))
const SwapPage = lazy(() => import('@/modules/swap/SwapPage'))
const DexPage = lazy(() => import('@/modules/dex/DexPage'))

function PageFallback() {
  return (
    <div className="card flex min-h-[240px] items-center justify-center gap-3 p-8 text-sm text-[var(--muted)]" role="status">
      <Loader2 className="size-5 animate-spin" /> Loading…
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
  const [view, setView] = useState<View>('home')
  const [transferTab, setTransferTab] = useState<TransferTab>('send')
  const [scanning, setScanning] = useState(false)
  const [prefill, setPrefill] = useState<Prefill | null>(null)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [splitInit, setSplitInit] = useState<{ rows: SplitInitial[]; nonce: number } | null>(null)
  const [bridgeInit, setBridgeInit] = useState<BridgeInitial | null>(null)

  const go = useCallback((v: View) => {
    setView(v)
    window.scrollTo({ top: 0 })
  }, [])

  const onScanned = useCallback(
    (result: ScanResult) => {
      setScanning(false)
      setPrefill({ to: result.address, amount: result.amount, nonce: Date.now() })
      setTransferTab('send')
      go('transfer')
      toast.success(result.amount ? `Payment request for ${result.amount} USDC loaded` : 'Recipient address loaded')
    },
    [go],
  )

  /** Quick action tiles on the dashboard. */
  const onQuickAction = useCallback(
    (action: QuickAction) => {
      if (action === 'scan') setScanning(true)
      else if (action === 'history') go('activity')
      else if (action === 'split') go('split')
      else {
        setTransferTab(action === 'receive' ? 'receive' : 'send')
        go('transfer')
      }
    },
    [go],
  )

  /** The assistant only fills in forms and opens pages; payments still need review and wallet confirmation. */
  const onAssistantAction = useCallback(
    (action: AssistantAction) => {
      const nonce = Date.now()
      if (action.type === 'send') {
        setPrefill({ to: action.to, amount: action.amount, nonce })
        setTransferTab('send')
        go('transfer')
      } else if (action.type === 'split') {
        setSplitInit({ rows: action.rows, nonce })
        go('split')
      } else if (action.type === 'bridge') {
        setBridgeInit({ from: action.from, to: action.to, amount: action.amount, nonce })
        go('cctp')
      } else {
        go(action.view === 'payments' ? 'home' : action.view)
      }
    },
    [go],
  )

  const openAssistant = useCallback(() => setAssistantOpen(true), [])
  const viewAll = useCallback(() => go('activity'), [go])
  const titles = VIEW_TITLES[view]

  return (
    <WalletModalProvider>
      <div className="min-h-dvh">
        <Sidebar view={view} onView={go} />

        <div className="sm:pl-[72px] lg:pl-[264px]">
          <Header title={titles.title} subtitle={titles.sub} onAssistant={openAssistant} />

          <main className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-1 sm:px-6 sm:pb-12">
            {/* Phones show the logo in the top bar, so each inner page gets its own title here. */}
            <h1 className={`display mb-3 text-2xl font-bold sm:hidden ${view === 'home' ? 'sr-only' : ''}`}>{titles.title}</h1>
            <ErrorBoundary key={view}>
              {view === 'home' && <HomePage prefill={prefill} onScan={() => setScanning(true)} onAction={onQuickAction} onViewAll={viewAll} />}
              {view === 'transfer' && (
                <TransferPage tab={transferTab} onTab={setTransferTab} prefill={prefill} onScan={() => setScanning(true)} onViewAll={viewAll} />
              )}
              {view === 'split' && <SplitPage init={splitInit} onViewAll={viewAll} />}
              {view === 'activity' && <ActivityPage />}
              {view === 'network' && <NetworkPage />}
              {(view === 'analytics' || view === 'cctp' || view === 'gateway' || view === 'swap' || view === 'dex') && (
                <Suspense fallback={<PageFallback />}>
                  {view === 'cctp' ? <BridgePage initial={bridgeInit} /> : view === 'gateway' ? <GatewayPage /> : view === 'swap' ? <SwapPage /> : view === 'dex' ? <DexPage /> : <AnalyticsPage />}
                </Suspense>
              )}
            </ErrorBoundary>
          </main>
        </div>

        <BottomNav view={view} onView={go} onAssistant={openAssistant} />
        <Assistant open={assistantOpen} onClose={() => setAssistantOpen(false)} onAction={onAssistantAction} />
        <QrScanner open={scanning} onClose={() => setScanning(false)} onResult={onScanned} />
      </div>
    </WalletModalProvider>
  )
}
