import type { Hex, TransactionReceipt } from 'viem'
import { getChain } from '@/onchain-facts'
import { formatUnitsFixed } from '@/onchain-money'
import { GATEWAY_API, gatewayChain, gatewayClient } from './config'
import type { GatewayStatus, GatewayTransfer } from './store'

export type StageState = 'waiting' | 'active' | 'done' | 'failed'

export interface Stage {
  label: string
  state: StageState
  /** Chain key the stage's transaction lives on. */
  chain?: string
  txHash?: string
  detail?: string
}

export interface GatewayProgress {
  stages: Stage[]
  status: GatewayStatus
  error?: string
  mintTx?: string
  /** Network fee the wallet paid, from the transaction receipt. */
  gasPaid?: string
}

async function getReceipt(chain: string, hash: string): Promise<TransactionReceipt | null> {
  try {
    return await gatewayClient(chain).getTransactionReceipt({ hash: hash as Hex })
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionReceiptNotFoundError') return null
    throw error
  }
}

const stateOf = (r: TransactionReceipt | null): StageState => (r === null ? 'active' : r.status === 'success' ? 'done' : 'failed')

function gasPaid(chain: string, receipt: TransactionReceipt | null): string | undefined {
  if (!receipt) return undefined
  const native = getChain(gatewayChain(chain).chainId)?.nativeCurrency
  if (!native) return undefined
  return `${formatUnitsFixed(receipt.gasUsed * (receipt.effectiveGasPrice ?? 0n), native.decimals, 6)} ${native.symbol}`
}

const LABEL: Record<'deposit' | 'withdraw-start' | 'withdraw-complete', string> = {
  deposit: 'Deposit to Gateway',
  'withdraw-start': 'Start withdrawal',
  'withdraw-complete': 'Complete withdrawal',
}

/** Deposits and the two withdrawal steps are each one wallet transaction, confirmed from its receipt. */
async function singleTxProgress(t: GatewayTransfer, kind: keyof typeof LABEL): Promise<GatewayProgress> {
  const label = LABEL[kind]
  if (!t.txHash) {
    const failed = t.status === 'failed'
    return {
      stages: [{ label, state: failed ? 'failed' : 'active', chain: t.from, detail: failed ? undefined : 'Waiting for your wallet' }],
      status: failed ? 'failed' : 'pending',
      error: t.error,
    }
  }
  const receipt = await getReceipt(t.from, t.txHash)
  const state = stateOf(receipt)
  return {
    stages: [{ label, state, chain: t.from, txHash: t.txHash }],
    status: state === 'done' ? 'completed' : state === 'failed' ? 'failed' : 'pending',
    error: state === 'failed' ? 'The transaction reverted onchain.' : undefined,
    gasPaid: gasPaid(t.from, receipt),
  }
}

interface GatewayTransferInfo {
  status?: 'pending' | 'confirmed' | 'finalized' | 'failed' | 'expired'
  transactionHash?: string
  forwardingDetails?: { failureReason?: string }
}

async function spendProgress(t: GatewayTransfer): Promise<GatewayProgress> {
  if (!t.transferId) {
    const failed = t.status === 'failed'
    return {
      stages: [
        { label: 'Sign spend', state: failed ? 'failed' : 'active', chain: t.from, detail: failed ? undefined : 'Waiting for your wallet' },
        { label: 'Mint on destination', state: 'waiting', chain: t.to },
      ],
      status: failed ? 'failed' : 'pending',
      error: t.error,
    }
  }
  const res = await fetch(`${GATEWAY_API}/v1/transfer/${t.transferId}`)
  if (!res.ok) throw new Error(`Circle Gateway API responded with ${res.status}`)
  const info = (await res.json()) as GatewayTransferInfo
  const submitted: Stage = { label: 'Spend submitted to Gateway', state: 'done', chain: t.from }

  if (info.status === 'failed' || info.status === 'expired') {
    return {
      stages: [submitted, { label: 'Mint on destination', state: 'failed', chain: t.to, txHash: info.transactionHash }],
      status: 'failed',
      error: info.forwardingDetails?.failureReason ?? (info.status === 'expired' ? 'The Gateway attestation expired.' : 'The Gateway transfer failed.'),
      mintTx: info.transactionHash,
    }
  }
  if ((info.status === 'confirmed' || info.status === 'finalized') && info.transactionHash) {
    const receipt = await getReceipt(t.to, info.transactionHash)
    const state = stateOf(receipt)
    return {
      stages: [submitted, { label: 'Mint on destination', state, chain: t.to, txHash: info.transactionHash }],
      status: state === 'done' ? 'completed' : state === 'failed' ? 'failed' : 'pending',
      mintTx: info.transactionHash,
    }
  }
  return {
    stages: [submitted, { label: 'Mint on destination', state: 'active', chain: t.to, detail: 'Circle is submitting the mint' }],
    status: 'pending',
  }
}

/** Reads the live state of a Gateway action from chain RPCs and Circle's Gateway API. */
export function fetchGatewayProgress(t: GatewayTransfer): Promise<GatewayProgress> {
  return t.kind === 'spend' ? spendProgress(t) : singleTxProgress(t, t.kind)
}
