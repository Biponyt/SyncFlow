import type { Hex, TransactionReceipt } from 'viem'
import { getChain } from '@/onchain-facts'
import { formatUnitsFixed } from '@/onchain-money'
import { cctpChain, cctpClient, IRIS_API } from './config'
import type { CctpStatus, CctpTransfer } from './store'

export type StageState = 'waiting' | 'active' | 'done' | 'failed'

export interface Stage {
  label: string
  state: StageState
  /** Chain key the stage's transaction lives on. */
  chain?: string
  txHash?: string
  detail?: string
}

export interface CctpProgress {
  stages: Stage[]
  status: CctpStatus
  error?: string
  burnTx?: string
  mintTx?: string
  /** Network fee the wallet paid on the source chain, summed from transaction receipts. */
  gasPaid?: string
}

async function getReceipt(chain: string, hash: string): Promise<TransactionReceipt | null> {
  try {
    return await cctpClient(chain).getTransactionReceipt({ hash: hash as Hex })
  } catch (error) {
    if ((error as { name?: string }).name === 'TransactionReceiptNotFoundError') return null
    throw error
  }
}

const stateOf = (r: TransactionReceipt | null): StageState => (r === null ? 'active' : r.status === 'success' ? 'done' : 'failed')

function gasPaid(chain: string, receipts: (TransactionReceipt | null)[]): string | undefined {
  const done = receipts.filter((r): r is TransactionReceipt => r !== null)
  if (done.length === 0) return undefined
  const total = done.reduce((sum, r) => sum + r.gasUsed * (r.effectiveGasPrice ?? 0n), 0n)
  const native = getChain(cctpChain(chain).chainId)?.nativeCurrency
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
  const res = await fetch(`${IRIS_API}/v2/messages/${sourceDomain}?transactionHash=${burnTx}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Circle attestation API responded with ${res.status}`)
  const json = (await res.json()) as { messages?: IrisMessage[] }
  return json.messages?.[0] ?? null
}

/** Reads the live state of a CCTP V2 transfer from chain RPCs and Circle's attestation API. */
export async function fetchCctpProgress(t: CctpTransfer): Promise<CctpProgress> {
  const src = cctpChain(t.from)
  const stages: Stage[] = []
  const rest = (burn: Stage['state'] = 'waiting') => {
    stages.push({ label: 'Burn on source', state: burn, chain: t.from, txHash: t.burnTx })
    stages.push({ label: 'Circle attestation', state: 'waiting' })
    stages.push({ label: 'Mint on destination', state: 'waiting', chain: t.to })
  }

  const approveReceipt = t.approveTx ? await getReceipt(t.from, t.approveTx) : null
  stages.push({
    label: 'Approve USDC',
    state: t.approveTx ? stateOf(approveReceipt) : t.burnTx ? 'done' : 'active',
    chain: t.from,
    txHash: t.approveTx,
    detail: t.approveTx ? undefined : t.burnTx ? 'Not needed' : 'Waiting for your wallet',
  })

  if (!t.burnTx) {
    rest()
    return { stages, status: t.status === 'failed' ? 'failed' : 'pending', error: t.error }
  }

  const burnReceipt = await getReceipt(t.from, t.burnTx)
  const burnState = stateOf(burnReceipt)
  const gas = gasPaid(t.from, [approveReceipt, burnReceipt])

  if (burnState !== 'done') {
    stages.push({ label: 'Burn on source', state: burnState, chain: t.from, txHash: t.burnTx })
    stages.push({ label: 'Circle attestation', state: 'waiting' })
    stages.push({ label: 'Mint on destination', state: 'waiting', chain: t.to })
    return burnState === 'failed'
      ? { stages, status: 'failed', error: 'The burn transaction reverted onchain. No USDC was burned.', burnTx: t.burnTx, gasPaid: gas }
      : { stages, status: 'pending', burnTx: t.burnTx, gasPaid: gas }
  }
  stages.push({ label: 'Burn on source', state: 'done', chain: t.from, txHash: t.burnTx })

  const msg = await fetchIris(src.domain, t.burnTx)
  const attested = msg?.status === 'complete'
  stages.push({
    label: 'Circle attestation',
    state: attested ? 'done' : 'active',
    detail: attested ? undefined : msg?.delayReason ? `Delayed: ${msg.delayReason.replace(/_/g, ' ')}` : 'Waiting for Circle to attest the burn',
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
