import { isAddress } from 'viem'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import type { Range } from './analytics'

/**
 * Plain-English command reader for the Payment Assistant. It runs entirely in the browser:
 * it only turns a sentence into a structured request. It never signs or sends anything,
 * every payment still goes through the normal review screen and wallet confirmation.
 */

export type QueryKind = 'balance' | 'sent' | 'received' | 'net' | 'largest' | 'top_recipient' | 'top_sender' | 'count' | 'last' | 'summary'

export type View = 'payments' | 'cctp' | 'gateway' | 'analytics'

export type Intent =
  | { type: 'send'; to: string; amount: string }
  | { type: 'split'; rows: { address: string; amount: string }[] }
  | { type: 'bridge'; from?: string; to?: string; amount?: string }
  | { type: 'navigate'; view: View }
  | { type: 'query'; query: QueryKind; range: Range }
  | { type: 'help' }
  | { type: 'reply'; message: string }

const ADDRESS_RE = /0x[a-fA-F0-9]{40}/g
const NUMBER_RE = /(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g

/** Longest names first, so "base sepolia" is never read as plain "sepolia". */
const CHAIN_ALIASES: [RegExp, string][] = [
  [/arbitrum(?: sepolia)?/g, 'Arbitrum_Sepolia'],
  [/avalanche(?: fuji)?|fuji/g, 'Avalanche_Fuji'],
  [/optimism(?: sepolia)?|op sepolia/g, 'Optimism_Sepolia'],
  [/polygon(?: amoy)?|amoy/g, 'Polygon_Amoy_Testnet'],
  [/unichain(?: sepolia)?/g, 'Unichain_Sepolia'],
  [/base(?: sepolia)?/g, 'Base_Sepolia'],
  [/ethereum(?: sepolia)?|eth sepolia|sepolia/g, 'Ethereum_Sepolia'],
  [/\barc(?: testnet)?\b/g, 'Arc_Testnet'],
]

export const chainLabel = (key: string) => key.replace(/_/g, ' ')

interface ChainMention {
  key: string
  index: number
  end: number
}

function findChains(text: string): ChainMention[] {
  const taken: ChainMention[] = []
  for (const [re, key] of CHAIN_ALIASES) {
    for (const m of text.matchAll(re)) {
      const index = m.index ?? 0
      const end = index + m[0].length
      if (taken.some((t) => index < t.end && end > t.index)) continue
      taken.push({ key, index, end })
    }
  }
  return taken.sort((a, b) => a.index - b.index)
}

function rangeOf(text: string): Range {
  if (/\btoday\b/.test(text)) return 'today'
  if (/(this|last|past) week|7 days|\bweek\b/.test(text)) return '7d'
  if (/(this|last|past) month|30 days|\bmonth\b/.test(text)) return '30d'
  return 'all'
}

function queryOf(text: string): QueryKind | null {
  if (/(top|most|biggest|largest).*(recipient|payee)|who (did i|have i) (pay|paid|send|sent).*most|paid most/.test(text)) return 'top_recipient'
  if (/(top|most|biggest|largest).*(sender|payer)|who (sent|paid) me|sent me the most/.test(text)) return 'top_sender'
  if (/how many (transactions|transfers|payments)|number of (transactions|transfers|payments)/.test(text)) return 'count'
  if (/largest|biggest|highest/.test(text)) return 'largest'
  if (/\b(last|latest|most recent)\b/.test(text)) return 'last'
  if (/received|earned|incoming|got paid|money in/.test(text)) return 'received'
  if (/\bsent\b|\bsend\b|\bsending\b|\bspent\b|spend|spending|\bpaid\b|outgoing|money out/.test(text)) return 'sent'
  if (/\bnet\b|cash ?flow|profit/.test(text)) return 'net'
  if (/balance|how much (usdc )?do i have|how much (usdc )?(is )?in my wallet/.test(text)) return 'balance'
  if (/summary|overview|stats|statistics|report|analytics/.test(text)) return 'summary'
  return null
}

const NAV_RE = /^(?:please )?(?:open|go to|go|show|take me to|switch to|navigate to)(?: me)?(?: the)? (analytics|gateway|circle gateway|bridge|cctp|cctp v2 bridge|payments|home)(?: page| tab)?$/

function splitEqually(total: bigint, count: number): bigint[] {
  const base = total / BigInt(count)
  const remainder = total - base * BigInt(count)
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base))
}

const SAMPLE = 'Try "send 5 USDC to 0x…", "split 30 USDC between 0x…, 0x… and 0x…", "bridge 10 USDC from Arc to Base Sepolia", or "how much did I send this week?"'

export const HELP_TEXT =
  'I can prepare payments and answer questions about your activity. I never move money myself: I fill in the form and you confirm in your wallet.'

export function parseCommand(input: string): Intent {
  const raw = input.trim()
  if (!raw) return { type: 'reply', message: SAMPLE }
  const text = raw.toLowerCase().replace(/\s+/g, ' ')

  if (/^(hi|hello|hey|help|what can you do|commands)\b/.test(text) || text === '?') return { type: 'help' }

  const nav = text.match(NAV_RE)
  if (nav) {
    const word = nav[1]
    const view: View = word === 'analytics' ? 'analytics' : word.includes('gateway') ? 'gateway' : word === 'payments' || word === 'home' ? 'payments' : 'cctp'
    return { type: 'navigate', view }
  }

  const addresses = raw.match(ADDRESS_RE) ?? []
  const withoutAddresses = raw.replace(ADDRESS_RE, ' ')
  const numbers = [...withoutAddresses.matchAll(NUMBER_RE)].map((m) => m[0])
  const lowerNoAddr = withoutAddresses.toLowerCase().replace(/\s+/g, ' ')

  for (const a of addresses) {
    if (!isAddress(a)) return { type: 'reply', message: `${a.slice(0, 10)}… is not a valid address (the checksum does not match). Please check it and try again.` }
  }

  const wantsBridge = /\bbridge\b|cross[- ]?chain|\bcctp\b/.test(lowerNoAddr)
  const chains = findChains(lowerNoAddr)
  const sendVerb = /\b(send|pay|transfer|give|move)\b/.test(lowerNoAddr)
  const wantsSplit = /\b(split|divide|share)\b/.test(lowerNoAddr)

  // Bridge: a bridge word, or a send/move verb with a network name and no wallet address.
  if (addresses.length === 0 && chains.length > 0 && (wantsBridge || sendVerb)) {
    if (chains.length >= 2 && new Set(chains.map((c) => c.key)).size === 1) return { type: 'reply', message: 'Pick two different networks to bridge between.' }
    const fromMatch = lowerNoAddr.match(/\bfrom\b/)
    const toMatch = lowerNoAddr.match(/\bto\b/)
    const fromIdx = fromMatch?.index ?? -1
    const toIdx = toMatch?.index ?? -1
    let from: string | undefined
    let to: string | undefined
    if (fromIdx >= 0) from = chains.find((c) => c.index > fromIdx)?.key
    if (toIdx >= 0) to = chains.find((c) => c.index > toIdx && c.key !== from)?.key
    if (!from && !to) {
      from = chains[0]?.key
      to = chains[1]?.key
    } else if (!to && chains.length > 1) {
      to = chains.find((c) => c.key !== from)?.key
    } else if (!from && chains.length > 1) {
      from = chains.find((c) => c.key !== to)?.key
    }
    if (!from && to) from = 'Arc_Testnet'
    if (!to && from && !fromMatch) {
      to = from
      from = 'Arc_Testnet'
    }
    if (from && to && from === to) return { type: 'reply', message: 'Pick two different networks to bridge between.' }
    return { type: 'bridge', from, to, amount: numbers[0] }
  }
  if (wantsBridge) return { type: 'bridge', amount: numbers[0] }

  // Split: several wallets in one transaction.
  if (addresses.length >= 2 && (wantsSplit || sendVerb)) {
    if (numbers.length === addresses.length) {
      return { type: 'split', rows: addresses.map((address, i) => ({ address, amount: numbers[i] })) }
    }
    if (numbers.length === 1) {
      try {
        const parts = splitEqually(parseUsdc(numbers[0]), addresses.length)
        return { type: 'split', rows: addresses.map((address, i) => ({ address, amount: formatUsdc(parts[i]) })) }
      } catch {
        return { type: 'reply', message: 'I could not read that amount. USDC has at most 6 decimal places.' }
      }
    }
    return { type: 'reply', message: `I found ${addresses.length} addresses. Give one total to split equally, or one amount per address (for example "split 0x… 5 and 0x… 10").` }
  }
  if (wantsSplit && addresses.length < 2) {
    return { type: 'reply', message: 'A split needs at least two wallet addresses, for example: "split 30 USDC between 0x… and 0x…".' }
  }

  // Single payment.
  const isQuestion = /\b(how|what|which|who|when|did|do|have)\b/.test(lowerNoAddr)
  if (sendVerb && (addresses.length >= 1 || numbers.length >= 1) && !isQuestion) {
    if (addresses.length === 1 && numbers.length >= 1) return { type: 'send', to: addresses[0], amount: numbers[0] }
    if (addresses.length === 0) return { type: 'reply', message: 'Who should I send it to? Include the full wallet address, for example "send 5 USDC to 0x…".' }
    return { type: 'reply', message: 'How much should I send? For example "send 5 USDC to 0x…".' }
  }

  const query = queryOf(lowerNoAddr)
  if (query) return { type: 'query', query, range: rangeOf(lowerNoAddr) }

  return { type: 'reply', message: `I did not understand that. ${SAMPLE}` }
}
