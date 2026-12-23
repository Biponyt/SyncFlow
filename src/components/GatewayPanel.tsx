import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useAccount } from 'wagmi'
import { useChainUsdcBalance } from '@/hooks/useChainUsdcBalance'
import { useCrossChain } from '@/hooks/useCrossChain'
import { useGatewayBalances } from '@/hooks/useGatewayBalances'
import { ARC_KEY, XCHAINS, xchainName } from '@/lib/crosschain'
import { formatUsdcDisplay, isValidAddress, sanitizeAmountInput } from '@/lib/format'
import { formatUsdc, parseUsdc } from '@/onchain-money'
import { ChainSelect } from './ChainSelect'
import { useWalletModal } from './WalletModal'

type Mode = 'deposit' | 'spend'

export function GatewayPanel() {
  const { address, isConnected } = useAccount()
  const wallet = useWalletModal()
  const cross = useCrossChain()
  const balances = useGatewayBalances(address)
  const [mode, setMode] = useState<Mode>('deposit')
  const [chain, setChain] = useState(ARC_KEY)
  const [dest, setDest] = useState('Base_Sepolia')
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')
  const [touched, setTouched] = useState(false)

  const funded = XCHAINS.filter((c) => (balances.data?.perChain[c.key] ?? 0n) > 0n).map((c) => c.key)
  const spendFrom = funded.includes(chain) ? chain : (funded[0] ?? chain)
  const sourceChain = mode === 'spend' ? spendFrom : chain

  const walletBalance = useChainUsdcBalance(chain, address)
  const available = mode === 'deposit' ? walletBalance.data : balances.data?.perChain[spendFrom]

  const effectiveRecipient = recipient.trim() || address || ''
  const raw = useMemo(() => {
    try {
      return amount ? parseUsdc(amount) : undefined
    } catch {
      return undefined
    }
  }, [amount])

  const amountError = !amount
    ? 'Enter an amount.'
    : raw === undefined || raw <= 0n
      ? 'Enter a valid USDC amount.'
      : available !== undefined && raw > available
        ? mode === 'deposit'
          ? `Amount is more than your ${xchainName(chain)} wallet balance.`
          : `Amount is more than your confirmed Gateway balance on ${xchainName(spendFrom)}.`
        : null
  const spendError =
    mode === 'spend'
      ? funded.length === 0
        ? 'Deposit USDC first. Spending uses your confirmed Gateway balance.'
        : sourceChain === dest
          ? 'Choose a different destination network.'
          : !isValidAddress(effectiveRecipient)
            ? 'Enter a valid recipient address.'
            : null
      : null
  const formError = amountError ?? spendError
  const busy = cross.busy !== null

  const submit = () => {
    setTouched(true)
    if (formError || busy || raw === undefined) return
    if (mode === 'deposit') void cross.startDeposit({ chain, amount: formatUsdc(raw) })
    else void cross.startSpend({ from: spendFrom, to: dest, amount: formatUsdc(raw), recipient: effectiveRecipient })
    setAmount('')
  }

  return (
    <div className="space-y-4">
      <section className="inner p-4" aria-label="Unified USDC balance">
        <div className="flex items-center gap-2">
          <TokenUSDC variant="branded" size={18} />
          <span className="label">Unified Gateway balance</span>
        </div>
        {!isConnected ? (
          <p className="mt-2 text-sm text-[var(--muted)]">Connect a wallet to see your confirmed Gateway balance across networks.</p>
        ) : balances.isLoading ? (
          <div className="skeleton mt-3 h-9 w-36" aria-label="Loading Gateway balance" />
        ) : balances.isError ? (
          <div className="mt-2 flex items-center justify-between gap-3 text-sm text-[var(--danger)]">
            <span>Could not load your Gateway balance.</span>
            <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={() => void balances.refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <>
            <p className="display mt-2 text-4xl font-bold tabular-nums">
              {formatUsdcDisplay(balances.data?.total ?? 0n)} <span className="text-base font-medium text-[var(--subtle)]">USDC</span>
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              {XCHAINS.map((c) => (
                <li key={c.key} className="flex justify-between gap-2">
                  <span className="text-[var(--muted)]">{c.name}</span>
                  <span className="tabular-nums">{formatUsdcDisplay(balances.data?.perChain[c.key] ?? 0n, 2)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-[var(--subtle)]">Only confirmed deposits count. A new deposit appears after its network finalizes it.</p>
          </>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-muted)] p-1" role="tablist" aria-label="Gateway action">
        {(['deposit', 'spend'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m)
              setTouched(false)
            }}
            className={`min-h-[40px] rounded-xl text-sm font-semibold capitalize transition ${mode === m ? 'bg-white shadow-sm' : 'text-[var(--muted)]'}`}
          >
            {m === 'deposit' ? 'Deposit' : 'Spend cross-chain'}
          </button>
        ))}
      </div>

      {mode === 'deposit' ? (
        <ChainSelect id="gw-chain" label="Deposit from" value={chain} onChange={setChain} />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ChainSelect id="gw-from" label="Spend from" value={spendFrom} onChange={setChain} options={funded.length ? funded : [spendFrom]} />
          <ChainSelect id="gw-to" label="Receive on" value={dest} onChange={setDest} />
        </div>
      )}

      <div>
        <label htmlFor="gw-amount" className="label">
          Amount
        </label>
        <div className={`inner mt-1.5 p-4 ${touched && amountError ? 'invalid' : ''}`}>
          <div className="flex items-baseline gap-2">
            <input
              id="gw-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
              placeholder="0.00"
              autoComplete="off"
              className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-slate-300"
            />
            <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[var(--subtle)]">{mode === 'deposit' ? `Wallet on ${xchainName(chain)}` : `Gateway on ${xchainName(spendFrom)}`}</span>
            <button
              type="button"
              disabled={available === undefined || available === 0n}
              onClick={() => available !== undefined && setAmount(formatUsdc(available))}
              className="font-semibold text-[var(--accent-hover)] disabled:opacity-40"
            >
              {!isConnected ? 'Connect to see balance' : available !== undefined ? `Balance ${formatUsdcDisplay(available)} · Max` : 'Loading balance…'}
            </button>
          </div>
        </div>
        {touched && amountError && <p className="mt-1.5 text-xs text-[var(--danger)]">{amountError}</p>}
      </div>

      {mode === 'spend' && (
        <div>
          <label htmlFor="gw-recipient" className="label">
            Recipient on {xchainName(dest)}
          </label>
          <div className="inner mt-1.5">
            <input
              id="gw-recipient"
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
      )}

      {!isConnected ? (
        <button type="button" className="btn btn-primary w-full" onClick={wallet.open}>
          Connect wallet
        </button>
      ) : (
        <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={submit}>
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Confirm in your wallet…
            </>
          ) : mode === 'deposit' ? (
            'Deposit to Gateway'
          ) : (
            'Spend to destination'
          )}
        </button>
      )}
      {touched && spendError && <p className="text-xs text-[var(--danger)]">{spendError}</p>}
      <p className="text-xs text-[var(--muted)]">
        {mode === 'deposit'
          ? 'Deposits move USDC from your wallet into Circle Gateway on the selected network and add to one balance you can spend on any supported network.'
          : 'Spending signs a burn intent from your confirmed Gateway balance. Circle then mints on the destination and charges its fees from that balance, so keep a little extra above the amount.'}
      </p>
    </div>
  )
}
