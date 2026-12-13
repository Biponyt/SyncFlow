import { isAddress } from 'viem'
import { SYNCFLOW_CONTRACT_ADDRESS } from '@/config/contract'

export const shortAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

export const shortHash = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-6)}`

/** False while the placeholder "0xYourContractAddressHere" is still in src/config/contract.ts. */
export const isContractConfigured = isAddress(SYNCFLOW_CONTRACT_ADDRESS, { strict: false })

export function formatTime(ms: number): string {
  if (!ms) return 'Just now'
  const diff = Date.now() - ms
  if (diff < 60_000) return 'Just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Walks the error cause chain looking for an EIP-1193 user rejection (code 4001). */
export function isUserRejection(error: unknown): boolean {
  let current: unknown = error
  for (let i = 0; i < 6 && current; i++) {
    const e = current as { code?: number; name?: string; message?: string; cause?: unknown }
    if (e.code === 4001 || e.name === 'UserRejectedRequestError' || /user rejected|user denied/i.test(e.message ?? '')) {
      return true
    }
    current = e.cause
  }
  return false
}

/** Turns wallet / RPC / revert errors into one friendly sentence. */
export function friendlyError(error: unknown): string {
  const e = error as { shortMessage?: string; message?: string } | undefined
  const text = `${e?.shortMessage ?? ''} ${e?.message ?? ''}`
  if (/insufficient funds|exceeds balance/i.test(text)) return 'Insufficient balance to cover the amount plus network fee.'
  if (/MemoTooLong/i.test(text)) return 'Memo is too long (max 140 bytes).'
  if (/TransferFailed/i.test(text)) return 'The recipient could not accept the transfer.'
  if (/ZeroAddress|InvalidRecipient/i.test(text)) return 'That recipient address is not allowed.'
  if (/timeout|network|fetch/i.test(text)) return 'Network issue. Check your connection and try again.'
  return e?.shortMessage ?? 'Something went wrong. Please try again.'
}
