import { getAddress, isAddress } from 'viem'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { ARC_CHAIN_ID, USDC_ADDRESS } from './chain'

/**
 * QR payloads use the EIP-681 request format.
 *   address only:      ethereum:<address>@5042002
 *   USDC with amount:  ethereum:<usdc>@5042002/transfer?address=<to>&uint256=<raw>
 * A bare 0x address is also accepted when scanning.
 */
export function buildPaymentUri(to: string, amount?: string): string {
  if (amount && Number(amount) > 0) {
    const raw = parseUsdc(amount)
    return `ethereum:${USDC_ADDRESS}@${ARC_CHAIN_ID}/transfer?address=${to}&uint256=${raw.toString()}`
  }
  return `ethereum:${to}@${ARC_CHAIN_ID}`
}

export type ParsedPayment = { ok: true; address: string; amount?: string } | { ok: false; reason: string }

export function parsePaymentUri(input: string): ParsedPayment {
  const text = input.trim()
  if (!text) return { ok: false, reason: 'The QR code is empty.' }

  if (isAddress(text, { strict: false })) return { ok: true, address: getAddress(text) }

  const match = /^ethereum:(?:pay-)?([^@/?]+)(?:@(\d+))?(?:\/([^?]+))?(?:\?(.*))?$/i.exec(text)
  if (!match) return { ok: false, reason: 'This QR code is not a wallet address or payment request.' }

  const [, target, chain, fn, query] = match
  if (chain && Number(chain) !== ARC_CHAIN_ID) {
    return { ok: false, reason: 'This payment request is for a different network. SyncFlow only supports Arc Testnet.' }
  }

  const params = new URLSearchParams(query ?? '')

  if (fn?.toLowerCase() === 'transfer') {
    if (target.toLowerCase() !== USDC_ADDRESS.toLowerCase()) {
      return { ok: false, reason: 'This request is for a token other than USDC.' }
    }
    const to = params.get('address') ?? ''
    if (!isAddress(to, { strict: false })) return { ok: false, reason: 'The payment request has no valid recipient.' }
    const rawParam = params.get('uint256')
    if (rawParam && /^\d+$/.test(rawParam)) {
      return { ok: true, address: getAddress(to), amount: formatUsdc(BigInt(rawParam)) }
    }
    return { ok: true, address: getAddress(to) }
  }

  if (!fn && isAddress(target, { strict: false })) return { ok: true, address: getAddress(target) }

  return { ok: false, reason: 'This QR code is not a wallet address or USDC payment request.' }
}
