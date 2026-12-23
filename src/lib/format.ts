import { isAddress } from 'viem'
import { formatUnitsFixed } from '@/onchain-money'
import { USDC_DECIMALS_ARC } from './chain'

export const shortAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

export const isValidAddress = (value: string) => isAddress(value.trim(), { strict: false })

/** "1,234.56" from a raw 6-decimal USDC amount. */
export function formatUsdcDisplay(raw: bigint, fractionDigits = 2): string {
  const fixed = formatUnitsFixed(raw, USDC_DECIMALS_ARC, fractionDigits)
  const [whole, fraction] = fixed.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return fraction ? `${grouped}.${fraction}` : grouped
}

/** Keep digits and one decimal point, max 6 fraction digits. */
export function sanitizeAmountInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  if (rest.length === 0) return whole
  return `${whole}.${rest.join('').slice(0, USDC_DECIMALS_ARC)}`
}

export function formatDate(iso: string | number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}
