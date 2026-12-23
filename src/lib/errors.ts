export const GENERIC_ERROR = 'Something went wrong. Please try again.'

export type ParsedError = { rejected: boolean; message: string }

interface ErrorLike {
  code?: number
  message?: string
  shortMessage?: string
  cause?: ErrorLike
  details?: string
}

function collect(error: ErrorLike | undefined, depth = 0): string {
  if (!error || depth > 4) return ''
  return `${error.shortMessage ?? ''} ${error.details ?? ''} ${error.message ?? ''} ${collect(error.cause, depth + 1)}`.toLowerCase()
}

function hasCode(error: ErrorLike | undefined, code: number, depth = 0): boolean {
  if (!error || depth > 4) return false
  return error.code === code || hasCode(error.cause, code, depth + 1)
}

/** Turns wallet, RPC, and contract errors into short, actionable copy. */
export function parseOnchainError(error: unknown): ParsedError {
  const e = error as ErrorLike
  const text = collect(e)

  if (hasCode(e, 4001) || text.includes('user rejected') || text.includes('user denied') || text.includes('rejected the request')) {
    return { rejected: true, message: 'Cancelled in your wallet. No funds moved.' }
  }
  if (text.includes('insufficient funds') || text.includes('exceeds balance') || text.includes('transfer amount exceeds')) {
    return { rejected: false, message: 'Insufficient USDC for this payment plus the network fee.' }
  }
  if (text.includes('insufficient allowance') || text.includes('allowance')) {
    return { rejected: false, message: 'USDC spending approval is missing or too low. Try again to re-approve.' }
  }
  if (text.includes('chain mismatch') || text.includes('does not match the target chain') || text.includes('wrong chain')) {
    return { rejected: false, message: 'Your wallet is on the wrong network. Switch to Arc Testnet and retry.' }
  }
  if (text.includes('reverted') || text.includes('execution reverted')) {
    return { rejected: false, message: 'The transaction was reverted onchain. Check the recipients and amounts, then retry.' }
  }
  if (text.includes('connector not connected') || text.includes('not connected')) {
    return { rejected: false, message: 'Your wallet is disconnected. Reconnect and try again.' }
  }
  if (text.includes('network') || text.includes('timeout') || text.includes('fetch failed') || text.includes('http request failed')) {
    return { rejected: false, message: 'Network issue reaching Arc Testnet. Check your connection and retry.' }
  }
  return { rejected: false, message: GENERIC_ERROR }
}
