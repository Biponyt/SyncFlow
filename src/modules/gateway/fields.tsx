import { ChevronDown } from 'lucide-react'
import { formatUsdcDisplay, sanitizeAmountInput } from '@/lib/format'
import { formatUsdc } from '@/onchain-money'
import { GATEWAY_CHAINS } from './config'

interface NetworkSelectProps {
  id: string
  label: string
  value: string
  onChange: (key: string) => void
  /** Chain keys to offer; defaults to every supported network. */
  options?: readonly string[]
}

export function NetworkSelect({ id, label, value, onChange, options }: NetworkSelectProps) {
  const chains = options ? GATEWAY_CHAINS.filter((c) => options.includes(c.key)) : GATEWAY_CHAINS
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="inner relative mt-1.5">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[48px] w-full cursor-pointer appearance-none bg-transparent pl-3 pr-8 text-[13px] font-semibold outline-none sm:pl-4 sm:pr-10 sm:text-sm"
        >
          {chains.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
      </div>
    </div>
  )
}

interface AmountInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  /** Describes where the available balance lives, e.g. "Wallet on Arc Testnet". */
  scope: string
  available: bigint | undefined
  connected: boolean
  error: string | null
  showError: boolean
}

export function AmountInput({ id, value, onChange, scope, available, connected, error, showError }: AmountInputProps) {
  return (
    <div>
      <label htmlFor={id} className="label">
        Amount
      </label>
      <div className={`inner mt-1.5 p-4 ${showError && error ? 'invalid' : ''}`}>
        <div className="flex items-baseline gap-2">
          <input
            id={id}
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(sanitizeAmountInput(e.target.value))}
            placeholder="0.00"
            autoComplete="off"
            className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-[var(--placeholder)]"
          />
          <span className="text-sm font-semibold text-[var(--subtle)]">USDC</span>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-[var(--subtle)]">{scope}</span>
          <button
            type="button"
            disabled={available === undefined || available === 0n}
            onClick={() => available !== undefined && onChange(formatUsdc(available))}
            className="font-semibold text-[var(--accent-hover)] disabled:opacity-40"
          >
            {!connected ? 'Connect to see balance' : available !== undefined ? `Balance ${formatUsdcDisplay(available)} · Max` : 'Loading balance…'}
          </button>
        </div>
      </div>
      {showError && error && <p className="mt-1.5 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  )
}
