import { useState } from 'react'
import { Header } from '@/components/Header'
import { HistoryTab } from '@/components/HistoryTab'
import { ReceiveTab } from '@/components/ReceiveTab'
import { SendTab } from '@/components/SendTab'
import { VERIFY_NOTE } from '@/config/chain'

type Tab = 'send' | 'receive' | 'history'

const TABS: [Tab, string][] = [
  ['send', 'Send'],
  ['receive', 'Receive'],
  ['history', 'History'],
]

export default function App() {
  const [tab, setTab] = useState<Tab>('send')

  return (
    <main className="sf-page">
      <div className="sf-card">
        <Header />
        <nav className="sf-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="sf-body">{tab === 'send' ? <SendTab /> : tab === 'receive' ? <ReceiveTab /> : <HistoryTab />}</div>
      </div>
      <p className="sf-footnote">{VERIFY_NOTE}</p>
    </main>
  )
}
