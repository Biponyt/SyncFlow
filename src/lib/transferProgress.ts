import type { Hex, TransactionReceipt } from 'viem'
import { getChain } from '@/onchain-facts'
import { formatUnitsFixed } from '@/onchain-money'
import { publicClientFor, xchain } from './crosschain'
import type { Transfer, TransferStatus } from './transferStore'

/** Circle's public sandbox APIs (testnet). Both allow browser requests. */
const IRIS = 'https://iris-api-sandbox.circle.com'
const GATEWAY_API = 'https://gateway-api-testnet.circle.com'

export type StageState = 'waiting' | 'active' | 'done' | 'failed'

export interface Stage {
  label: string
  state: StageState
  /** Chain key the stage's transaction lives on. */
  chain?: string
  txHash?: string
  detail?: string
}

export interface Progress {
  stages: Stage[]
  status: TransferStatus
  error?: string
  burnTx?: string
  mintTx?: string
  /** Network fee the wallet paid on the source chain, from transaction receipts. */
  gasPaid?: string
}

async function getReceipt(chain: string, hash: string): Promise<TransactionReceipt | null> {
  try {
    return await publicClientFor(chain).getTransactionReceipt({ hash: hash as Hex })
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionReceiptNotFoundError') return null
    throw error
  }
}

const stateOf = (r: TransactionReceipt | null, pending: StageState = 'active'): StageState =>
  r === null ? pending : r.status === 'success' ? 'done' : 'failed'

function gasPaid(chain: string, receipts: (TransactionReceipt | null)[]): string | undefined {
  const done = receipts.filter((r): r is TransactionReceipt => r !== null)
  if (done.length === 0) return undefined
  const total = done.reduce((sum, r) => sum + r.gasUsed * (r.effectiveGasPrice ?? 0n), 0n)
  const native = getChain(xchain(chain).chainId)?.nativeCurrency
  if (!native) return undefined
  return `${formatUnitsFixed(total, native.decimals, 6)} ${native.symbol}`
}

interface IrisMessage {
  status?: string
  delayReason?: string | null
  forwardState?: string
  forwardTxHash?: string
  destinationMintTxHash?: string
}

async function fetchIris(sourceDomain: number, burnTx: string): Promise<IrisMessage | null> {
  const res = await fetch(`${IRIS}/v2/messages/${sourceDomain}?transactionHash=${burnTx}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Circle attestation API responded with ${res.status}`)
  const json = (await res.json()) as { messages?: IrisMessage[] }
  return json.messages?.[0] ?? null
}

async function cctpProgress(t: Transfer): Promise<Progress> {
  const src = xchain(t.from)
  const stages: Stage[] = []

  const approveReceipt = t.approveTx ? await getReceipt(t.from, t.approveTx) : null
  stages.push({
    label: 'Approve USDC',
    state: t.approveTx ? stateOf(approveReceipt) : t.burnTx ? 'done' : 'active',
    chain: t.from,
    txHash: t.approveTx,
    detail: t.approveTx ? undefined : t.burnTx ? 'Not needed' : 'Waiting for your wallet',
  })

  if (!t.burnTx) {
    stages.push({ label: 'Burn on source', state: 'waiting', chain: t.from })
    stages.push({ label: 'Circle attestation', state: 'waiting' })
    stages.push({ label: 'Mint on destination', state: 'waiting', chain: t.to })
    return { stages, status: t.status === 'failed' ? 'failed' : 'pending', error: t.error }
  }

  const burnReceipt = await getReceipt(t.from, t.burnTx)
  const burnState = stateOf(burnReceipt)
  stages.push({ label: 'Burn on source', state: burnState, chain: t.from, txHash: t.burnTx })
  const gas = gasPaid(t.from, [approveReceipt, burnReceipt])

  if (burnState === 'failed') {
    stages.push({ label: 'Circle attestation', state: 'waiting' })
    stages.push({ label: 'Mint on destination', state: 'waiting', chain: t.to })
    return { stages, status: 'failed', error: 'The burn transaction reverted onchain. No USDC was burned.', burnTx: t.burnTx, gasPaid: gas }
  }
  if (burnState === 'active') {
    stages.push({ label: 'Circle attestation', state: 'waiting' })
    stages.push({ label: 'Mint on destination', state: 'waiting', chain: t.to })
    return { stages, status: 'pending', burnTx: t.burnTx, gasPaid: gas }
  }

  const msg = await fetchIris(src.domain, t.burnTx)
  const attested = msg?.status === 'complete'
  stages.push({
    label: 'Circle attestation',
    state: attested ? 'done' : 'active',
    detail: attested
      ? undefined
      : msg?.delayReason
        ? `Delayed: ${msg.delayReason.replace(/_/g, ' ')}`
        : 'Waiting for Circle to attest the burn',
  })

  const mintTx = msg?.destinationMintTxHash ?? msg?.forwardTxHash ?? t.mintTx
  if (msg?.forwardState?.toUpperCase() === 'FAILED') {
    stages.push({ label: 'Mint on destination', state: 'failed', chain: t.to, txHash: mintTx, detail: 'Circle could not complete the forwarded mint' })
    return { stages, status: 'failed', error: 'Circle could not complete the mint on the destination chain.', burnTx: t.burnTx, mintTx, gasPaid: gas }
  }
  if (!mintTx) {
    stages.push({ label: 'Mint on destination', state: attested ? 'active' : 'waiting', chain: t.to, detail: attested ? 'Waiting for the mint to land on the destination' : undefined })
    return { stages, status: 'pending', burnTx: t.burnTx, gasPaid: gas }
  }

  const mintReceipt = await getReceipt(t.to, mintTx)
  const mintState = stateOf(mintReceipt)
  stages.push({ label: 'Mint on destination', state: mintState, chain: t.to, txHash: mintTx })
  return {
    stages,
    status: mintState === 'done' ? 'completed' : mintState === 'failed' ? 'failed' : 'pending',
    error: mintState === 'failed' ? 'The mint transaction reverted on the destination chain.' : undefined,
    burnTx: t.burnTx,
    mintTx,
    gasPaid: gas,
  }
}

async function depositProgress(t: Transfer): Promise<Progress> {
  if (!t.depositTx) {
    return {
      stages: [{ label: 'Deposit to Gateway', state: t.status === 'failed' ? 'failed' : 'active', chain: t.from, detail: t.status === 'failed' ? undefined : 'Waiting for your wallet' }],
      status: t.status === 'failed' ? 'failed' : 'pending',
      error: t.error,
    }
  }
  const receipt = await getReceipt(t.from, t.depositTx)
  const state = stateOf(receipt)
  return {
    stages: [{ label: 'Deposit to Gateway', state, chain: t.from, txHash: t.depositTx }],
    status: state === 'done' ? 'completed' : state === 'failed' ? 'failed' : 'pending',
    error: state === 'failed' ? 'The deposit transaction reverted onchain.' : undefined,
    gasPaid: gasPaid(t.from, [receipt]),
  }
}

interface GatewayTransfer {
  status?: 'pending' | 'confirmed' | 'finalized' | 'failed' | 'expired'
  transactionHash?: string
  forwardingDetails?: { failureReason?: string }
}

async function spendProgress(t: Transfer): Promise<Progress> {
  if (!t.transferId) {
    return {
      stages: [
        { label: 'Gateway spend', state: t.status === 'failed' ? 'failed' : 'active', chain: t.from, detail: t.status === 'failed' ? undefined : 'Waiting for your wallet' },
        { label: 'Mint on destination', state: 'waiting', chain: t.to },
      ],
      status: t.status === 'failed' ? 'failed' : 'pending',
      error: t.error,
    }
  }
  const res = await fetch(`${GATEWAY_API}/v1/transfer/${t.transferId}`)
  if (!res.ok) throw new Error(`Circle Gateway API responded with ${res.status}`)
  const info = (await res.json()) as GatewayTransfer
  const submitted: Stage = { label: 'Gateway spend', state: 'done', chain: t.from }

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

/** Reads the live state of a transfer from chain RPCs and Circle's CCTP and Gateway APIs. */
export function fetchProgress(t: Transfer): Promise<Progress> {
  if (t.kind === 'cctp') return cctpProgress(t)
  if (t.kind === 'gateway-deposit') return depositProgress(t)
  return spendProgress(t)
}
