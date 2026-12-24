import { Activity, ArrowLeftRight, BarChart3, CandlestickChart, Home, Landmark, Repeat, Route, Settings, Split, type LucideIcon } from 'lucide-react'

export type View = 'home' | 'transfer' | 'split' | 'activity' | 'analytics' | 'cctp' | 'gateway' | 'swap' | 'dex' | 'network'

export interface NavItem {
  id: View
  label: string
  sub: string
  icon: LucideIcon
}

/** Sidebar items, in order. The Circle modules stay separate pages. */
export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', sub: 'Dashboard', icon: Home },
  { id: 'transfer', label: 'Transfer', sub: 'Send & Receive', icon: ArrowLeftRight },
  { id: 'split', label: 'Split', sub: 'Smart split payments', icon: Split },
  { id: 'activity', label: 'Activity', sub: 'Transactions', icon: Activity },
  { id: 'analytics', label: 'Analytics', sub: 'Totals & history', icon: BarChart3 },
  { id: 'cctp', label: 'CCTP V2 Bridge', sub: 'Burn & mint USDC', icon: Route },
  { id: 'gateway', label: 'Circle Gateway', sub: 'Unified balance', icon: Landmark },
  { id: 'swap', label: 'Circle Swap', sub: 'USDC, EURC, cirBTC', icon: Repeat },
  { id: 'dex', label: 'DEX Trading', sub: 'Live markets, Arc trades', icon: CandlestickChart },
  { id: 'network', label: 'Network', sub: 'Wallet, gas & theme', icon: Settings },
]

export const VIEW_TITLES: Record<View, { title: string; sub: string }> = {
  home: { title: 'Dashboard', sub: 'Overview of your USDC on Arc Testnet' },
  transfer: { title: 'Transfer', sub: 'Send, receive and scan USDC payments' },
  split: { title: 'Split', sub: 'Pay several wallets in one transaction' },
  activity: { title: 'Activity', sub: 'Your USDC transactions and their status' },
  analytics: { title: 'Analytics', sub: 'Totals, volume and top counterparties' },
  cctp: { title: 'CCTP V2 Bridge', sub: 'Move USDC between testnets with Circle CCTP V2' },
  gateway: { title: 'Circle Gateway', sub: 'One unified USDC balance across testnets' },
  swap: { title: 'Circle Swap', sub: 'Swap USDC, EURC and cirBTC on Arc Testnet' },
  dex: { title: 'DEX Trading', sub: 'Live global market data and Arc Testnet trading' },
  network: { title: 'Network', sub: 'Wallet, Arc Testnet status, gas and appearance' },
}
