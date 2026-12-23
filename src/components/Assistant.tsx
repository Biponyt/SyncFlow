import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useAnalyticsData } from '@/hooks/useAnalyticsData'
import { useUsdcBalance } from '@/hooks/useUsdcBalance'
import { inRange, RANGE_LABEL, summarize, topCounterparties, type Range } from '@/lib/analytics'
import { chainLabel, HELP_TEXT, parseCommand, type Intent, type QueryKind, type View } from '@/lib/assistant'
import { formatDate, formatUsdcDisplay, shortAddress } from '@/lib/format'
import { parseUsdc } from '@/onchain-money'
import { Sheet } from './Sheet'

/** What the assistant asks the app to open. The app fills a form; the user still confirms in their wallet. */
export type AssistantAction =
  | { type: 'send'; to: string; amount: string }
  | { type: 'split'; rows: { address: string; amount: string }[] }
  | { type: 'bridge'; from?: string; to?: string; amount?: string }
  | { type: 'navigate'; view: View }

interface Message {
  id: number
  role: 'user' | 'assistant'
  text: string
  action?: { label: string; run: AssistantAction }
}

const SUGGESTIONS = ['How much did I send this week?', "What's my balance?", 'Give me a summary of this month', 'Bridge 5 USDC from Arc to Base Sepolia']

const usdc = (raw: bigint) => `${formatUsdcDisplay(raw)} USDC`

function validAmount(amount: string): boolean {
  try {
    return parseUsdc(amount) > 0n
  } catch {
    return false
  }
}

interface Context {
  isConnected: boolean
  address?: string
  balanceRaw?: bigint
  analytics: ReturnType<typeof useAnalyticsData>
}

function answerQuery(query: QueryKind, range: Range, ctx: Context): string {
  if (!ctx.isConnected || !ctx.address) return 'Connect your wallet first, then ask again. I read your activity from the wallet you connect.'
  if (query === 'balance') {
    return ctx.balanceRaw === undefined ? 'I cannot read your balance right now. Try again in a moment.' : `Your balance is ${usdc(ctx.balanceRaw)} on Arc Testnet.`
  }
  if (ctx.analytics.isLoading) return 'I am still loading your transfers. Ask again in a moment.'
  if (ctx.analytics.isError || !ctx.analytics.data) return 'I could not load your transfers from the explorer. Try again shortly.'

  const { items, truncated } = ctx.analytics.data
  const scoped = inRange(items, range)
  const s = summarize(scoped, ctx.address)
  const when = RANGE_LABEL[range]
  const note = range === 'all' && truncated ? '\n(Based on your most recent transfers; older ones are not loaded.)' : ''
  if (s.count === 0) return `You have no USDC transfers in ${when}.`

  switch (query) {
    case 'sent':
      return s.sentCount === 0 ? `You have not sent anything in ${when}.` : `You sent ${usdc(s.sentRaw)} in ${when}, across ${s.sentCount} payment${s.sentCount === 1 ? '' : 's'}.${note}`
    case 'received':
      return s.receivedCount === 0
        ? `You have not received anything in ${when}.`
        : `You received ${usdc(s.receivedRaw)} in ${when}, across ${s.receivedCount} payment${s.receivedCount === 1 ? '' : 's'}.${note}`
    case 'net':
      return `Net flow for ${when}: ${s.netRaw < 0n ? '-' : '+'}${usdc(s.netRaw < 0n ? -s.netRaw : s.netRaw)} (received ${usdc(s.receivedRaw)}, sent ${usdc(s.sentRaw)}).${note}`
    case 'count':
      return `You have ${s.count} transfer${s.count === 1 ? '' : 's'} in ${when}: ${s.sentCount} sent and ${s.receivedCount} received.${note}`
    case 'largest': {
      const lines = [
        s.largestSent && `Largest payment you sent: ${usdc(s.largestSent.amountRaw)} to ${shortAddress(s.largestSent.to)} on ${formatDate(s.largestSent.timestamp)}.`,
        s.largestReceived && `Largest payment you received: ${usdc(s.largestReceived.amountRaw)} from ${shortAddress(s.largestReceived.from)} on ${formatDate(s.largestReceived.timestamp)}.`,
      ].filter(Boolean)
      return `${lines.join('\n')}${note}`
    }
    case 'last': {
      const t = s.last
      if (!t) return `You have no transfers in ${when}.`
      const out = t.direction === 'out'
      return `Your latest transfer: ${out ? 'sent' : 'received'} ${usdc(t.amountRaw)} ${out ? 'to' : 'from'} ${shortAddress(out ? t.to : t.from)} on ${formatDate(t.timestamp)}.`
    }
    case 'top_recipient':
    case 'top_sender': {
      const out = query === 'top_recipient'
      const top = topCounterparties(scoped, out ? 'out' : 'in', 3)
      if (top.length === 0) return out ? `You have not sent anything in ${when}.` : `You have not received anything in ${when}.`
      const lines = top.map((t, i) => `${i + 1}. ${shortAddress(t.address)}: ${usdc(t.totalRaw)} (${t.count} payment${t.count === 1 ? '' : 's'})`)
      return `${out ? 'You paid these wallets the most' : 'These wallets paid you the most'} in ${when}:\n${lines.join('\n')}${note}`
    }
    default:
      return [
        `Summary for ${when}:`,
        `Sent ${usdc(s.sentRaw)} (${s.sentCount}), received ${usdc(s.receivedRaw)} (${s.receivedCount}).`,
        `Net ${s.netRaw < 0n ? '-' : '+'}${usdc(s.netRaw < 0n ? -s.netRaw : s.netRaw)}. Average transfer ${usdc(s.averageRaw)}.`,
        `${s.splitPayments} split payment${s.splitPayments === 1 ? '' : 's'}, ${s.counterparties} wallet${s.counterparties === 1 ? '' : 's'}.${note}`,
      ].join('\n')
  }
}

function respond(intent: Intent, ctx: Context): Omit<Message, 'id' | 'role'> {
  switch (intent.type) {
    case 'help':
      return {
        text: `${HELP_TEXT}\n\nTry:\n• send 5 USDC to 0x…\n• split 30 USDC between 0x…, 0x… and 0x…\n• bridge 10 USDC from Arc to Base Sepolia\n• how much did I send this week?\n• who did I pay the most?\n• open analytics`,
      }
    case 'reply':
      return { text: intent.message }
    case 'navigate':
      return { text: `Opening ${intent.view === 'cctp' ? 'the CCTP V2 Bridge' : intent.view === 'gateway' ? 'Circle Gateway' : intent.view === 'analytics' ? 'Analytics' : 'Payments'}.`, action: { label: 'Open', run: intent } }
    case 'query':
      return { text: answerQuery(intent.query, intent.range, ctx) }
    case 'send':
      if (!validAmount(intent.amount)) return { text: 'That amount is not valid. USDC allows up to 6 decimal places and must be above zero.' }
      return {
        text: `Ready to send ${intent.amount} USDC to ${shortAddress(intent.to)} on Arc Testnet.\nNothing has been sent yet. Open it in Send to review, then confirm in your wallet.`,
        action: { label: 'Open in Send', run: intent },
      }
    case 'split': {
      if (intent.rows.some((r) => !validAmount(r.amount))) return { text: 'One of the amounts is not valid. Each amount must be above zero with up to 6 decimal places.' }
      const total = intent.rows.reduce((sum, r) => sum + parseUsdc(r.amount), 0n)
      const lines = intent.rows.map((r) => `• ${shortAddress(r.address)}: ${r.amount} USDC`)
      return {
        text: `Ready to split ${usdc(total)} between ${intent.rows.length} wallets:\n${lines.join('\n')}\nNothing has been sent yet. Open it in Split to review and confirm in your wallet.`,
        action: { label: 'Open in Split', run: intent },
      }
    }
    case 'bridge': {
      const route = intent.from && intent.to ? ` from ${chainLabel(intent.from)} to ${chainLabel(intent.to)}` : ''
      return {
        text: `I will prepare the CCTP V2 Bridge${intent.amount ? ` for ${intent.amount} USDC` : ''}${route}.\nOpen it to see the fee quote, then confirm in your wallet.`,
        action: { label: 'Open the bridge', run: intent },
      }
    }
  }
}

export function Assistant({ open, onClose, onAction }: { open: boolean; onClose: () => void; onAction: (action: AssistantAction) => void }) {
  const { address, isConnected } = useAccount()
  const balance = useUsdcBalance()
  const analytics = useAnalyticsData()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(1)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, open])

  const ask = (text: string) => {
    const clean = text.trim()
    if (!clean) return
    const reply = respond(parseCommand(clean), { isConnected, address, balanceRaw: balance.raw, analytics })
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text: clean }, { id: nextId.current++, role: 'assistant', ...reply }])
    setInput('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(input)
  }

  const run = (action: AssistantAction) => {
    onAction(action)
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Payment Assistant">
      <p className="mb-3 text-xs text-[var(--subtle)]">
        Describe a payment or ask about your activity. I prepare the form for you and never send anything myself: you review and confirm in your wallet.
      </p>

      <div className="max-h-[42dvh] min-h-[160px] space-y-3 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-left text-xs font-medium text-[var(--ink-2)] transition hover:border-[var(--focus)]">
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm ${m.role === 'user' ? 'bg-[var(--accent)] text-white' : 'border border-[var(--border)] bg-white text-[var(--ink)]'}`}>
              <p className="whitespace-pre-line break-words">{m.text}</p>
              {m.action && (
                <button type="button" className="btn btn-primary mt-2.5 w-full" onClick={() => run(m.action!.run)}>
                  {m.action.label}
                </button>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="mt-3 flex items-center gap-2">
        <label htmlFor="assistant-input" className="sr-only">
          Message the Payment Assistant
        </label>
        <div className="inner min-w-0 flex-1">
          <input
            id="assistant-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. send 5 USDC to 0x…"
            autoComplete="off"
            spellCheck={false}
            className="min-h-[44px] w-full bg-transparent px-4 text-sm outline-none placeholder:text-slate-400"
          />
        </div>
        <button type="submit" aria-label="Send message" disabled={!input.trim()} className="btn btn-primary !min-h-[44px] !w-11 shrink-0 !p-0">
          <ArrowUp className="size-4" />
        </button>
      </form>
    </Sheet>
  )
}

export function AssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--border)] bg-white/70 px-4 text-sm font-semibold text-[var(--ink)] transition hover:bg-white">
      <Sparkles className="size-4 text-[var(--accent-hover)]" /> Assistant
    </button>
  )
}
