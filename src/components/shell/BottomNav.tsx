import { useState } from 'react'
import { Activity, ArrowLeftRight, BarChart3, CandlestickChart, ChevronRight, Home, Landmark, MoreHorizontal, Repeat, Route, Settings, Sparkles, Split, type LucideIcon } from 'lucide-react'
import { Sheet } from '../Sheet'
import { ThemeToggle } from './ThemeToggle'
import { useTheme } from '@/hooks/useTheme'
import type { View } from './nav'

const MAIN: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
  { id: 'cctp', label: 'Bridge', icon: Route },
  { id: 'gateway', label: 'Gateway', icon: Landmark },
]

const MORE: { id: View; label: string; sub: string; icon: LucideIcon }[] = [
  { id: 'split', label: 'Split', sub: 'Pay several wallets at once', icon: Split },
  { id: 'activity', label: 'Activity', sub: 'Your transactions and status', icon: Activity },
  { id: 'swap', label: 'Circle Swap', sub: 'USDC, EURC and cirBTC', icon: Repeat },
  { id: 'dex', label: 'DEX Trading', sub: 'Live markets and Arc trades', icon: CandlestickChart },
  { id: 'analytics', label: 'Analytics', sub: 'Totals, volume, top wallets', icon: BarChart3 },
  { id: 'network', label: 'Network', sub: 'Wallet, Arc Testnet, gas', icon: Settings },
]

interface BottomNavProps {
  view: View
  onView: (v: View) => void
  onAssistant: () => void
}

/** Phone navigation: four main pages plus a More sheet. Hidden from 640px up. */
export function BottomNav({ view, onView, onAssistant }: BottomNavProps) {
  const [more, setMore] = useState(false)
  const { theme } = useTheme()
  const inMore = MORE.some((m) => m.id === view)

  const go = (v: View) => {
    setMore(false)
    onView(v)
  }

  return (
    <>
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--sidebar)] sm:hidden"
        aria-label="Main navigation"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {MAIN.map(({ id, label, icon: Icon }) => {
            const active = view === id
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onView(id)}
                  className={`relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                    active ? 'text-[var(--accent-hover)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {active && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-[var(--accent)]" />}
                  <Icon className="size-[22px]" />
                  {label}
                </button>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-current={inMore ? 'page' : undefined}
              onClick={() => setMore(true)}
              className={`relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                inMore ? 'text-[var(--accent-hover)]' : 'text-[var(--muted)]'
              }`}
            >
              {inMore && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-[var(--accent)]" />}
              <MoreHorizontal className="size-[22px]" />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title="More">
        <ul className="space-y-1.5">
          {MORE.map(({ id, label, sub, icon: Icon }) => (
            <li key={id}>
              <button type="button" onClick={() => go(id)} className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3 text-left transition hover:bg-[var(--hover)]">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--accent-hover)]">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs text-[var(--subtle)]">{sub}</span>
                </span>
                <ChevronRight className="size-4 text-[var(--subtle)]" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => {
                setMore(false)
                onAssistant()
              }}
              className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3 text-left transition hover:bg-[var(--hover)]"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--accent-hover)]">
                <Sparkles className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Assistant</span>
                <span className="block text-xs text-[var(--subtle)]">Ask in plain English</span>
              </span>
              <ChevronRight className="size-4 text-[var(--subtle)]" />
            </button>
          </li>
        </ul>
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--field)] px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Appearance</p>
            <p className="text-xs text-[var(--subtle)]">{theme === 'dark' ? 'Dark theme' : 'Light theme'}</p>
          </div>
          <ThemeToggle />
        </div>
      </Sheet>
    </>
  )
}
