import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useWalletModal } from '@/components/WalletModal'
import { isValidAddress } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { GATEWAY_CHAINS, GATEWAY_DEFAULT_CHAIN, GATEWAY_DEFAULT_DEST, gatewayChainName } from './config'
import { AmountInput, NetworkSelect } from './fields'
import type { GatewayBalances } from './useBalances'
import { useGatewayWalletUsdc } from './useBalances'
import type { useGatewayActions } from './useGateway'

type Actions = ReturnType<typeof useGatewayActions>

function useAmount() {
  const [amount, setAmount] = useState('')
  const raw = useMemo(() => {
    try {
      return amount ? parseUsdc(amount) : undefined
    } catch {
      return undefined
    }
  }, [amount])
  const base = !amount ? 'Enter an amount.' : raw === undefined || raw <= 0n ? 'Enter a valid USDC amount.' : null
  return { amount, setAmount, raw, base }
}

function SubmitButton({ busy, label, onClick, disabled }: { busy: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  const { isConnected } = useAccount()
  const wallet = useWalletModal()
  if (!isConnected) {
    return (
      <button type="button" className="btn btn-primary w-full" onClick={wallet.open}>
        Connect wallet
      </button>
    )
  }
  return (
    <button type="button" className="btn btn-primary w-full" disabled={busy || disabled} onClick={onClick}>
      {busy ? (
        <>
          <Loader2 className="size-4 animate-spin" /> Confirm in your wallet…
        </>
      ) : (
        label
      )}
    </button>
  )
}

const fundedChains = (balances: GatewayBalances | undefined) => GATEWAY_CHAINS.filter((c) => (balances?.perChain[c.key] ?? 0n) > 0n).map((c) => c.key)

export function DepositForm({ actions }: { actions: Actions }) {
  const { address, isConnected } = useAccount()
  const [chain, setChain] = useState(GATEWAY_DEFAULT_CHAIN)
  const [touched, setTouched] = useState(false)
  const { amount, setAmount, raw, base } = useAmount()
  const wallet = useGatewayWalletUsdc(chain, address)
  const error = base ?? (wallet.data !== undefined && raw !== undefined && raw > wallet.data ? `Amount is more than your ${gatewayChainName(chain)} wallet balance.` : null)

  const submit = () => {
    setTouched(true)
    if (error || actions.busy || raw === undefined) return
    void actions.startDeposit({ chain, amount: formatUsdc(raw) })
    setAmount('')
  }

  return (
    <div className="space-y-4">
      <NetworkSelect id="gw-deposit-chain" label="Deposit from" value={chain} onChange={setChain} />
      <AmountInput id="gw-deposit-amount" value={amount} onChange={setAmount} scope={`Wallet on ${gatewayChainName(chain)}`} available={wallet.data} connected={isConnected} error={error} showError={touched} />
      <SubmitButton busy={actions.busy !== null} label="Deposit to Gateway" onClick={submit} />
      <p className="text-xs text-[var(--muted)]">
        Your wallet moves USDC into Circle Gateway on {gatewayChainName(chain)}. It joins one unified balance after the network finalizes the deposit.
      </p>
    </div>
  )
}

export function SpendForm({ actions, balances }: { actions: Actions; balances: GatewayBalances | undefined }) {
  const { address, isConnected } = useAccount()
  const funded = fundedChains(balances)
  const [chain, setChain] = useState(GATEWAY_DEFAULT_CHAIN)
  const [dest, setDest] = useState(GATEWAY_DEFAULT_DEST)
  const [recipient, setRecipient] = useState('')
  const [touched, setTouched] = useState(false)
  const { amount, setAmount, raw, base } = useAmount()

  const from = funded.includes(chain) ? chain : (funded[0] ?? chain)
  const available = balances?.perChain[from]
  const effectiveRecipient = recipient.trim() || address || ''
  const error =
    funded.length === 0
      ? 'Deposit USDC first. Spending uses your confirmed Gateway balance.'
      : from === dest
        ? 'Choose a different destination network.'
        : !isValidAddress(effectiveRecipient)
          ? 'Enter a valid recipient address.'
          : (base ?? (available !== undefined && raw !== undefined && raw > available ? `Amount is more than your confirmed Gateway balance on ${gatewayChainName(from)}.` : null))

  const submit = () => {
    setTouched(true)
    if (error || actions.busy || raw === undefined) return
    void actions.startSpend({ from, to: dest, amount: formatUsdc(raw), recipient: effectiveRecipient })
    setAmount('')
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NetworkSelect id="gw-spend-from" label="Spend from" value={from} onChange={setChain} options={funded.length ? funded : [from]} />
        <NetworkSelect id="gw-spend-to" label="Receive on" value={dest} onChange={setDest} />
      </div>
      <AmountInput id="gw-spend-amount" value={amount} onChange={setAmount} scope={`Gateway on ${gatewayChainName(from)}`} available={available} connected={isConnected} error={null} showError={false} />
      <div>
        <label htmlFor="gw-spend-recipient" className="label">
          Recipient on {gatewayChainName(dest)}
        </label>
        <div className="inner mt-1.5">
          <input
            id="gw-spend-recipient"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder={address ?? 'Your connected wallet'}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            className="mono min-h-[48px] w-full bg-transparent px-4 text-sm outline-none placeholder:text-[var(--subtle)]"
          />
        </div>
      </div>
      {touched && error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
      <SubmitButton busy={actions.busy !== null} label="Spend to destination" onClick={submit} />
      <p className="text-xs text-[var(--muted)]">
        Spending signs a burn intent from your confirmed Gateway balance. Circle then mints on the destination and charges its fees from that balance, so keep a little extra above the amount.
      </p>
    </div>
  )
}
