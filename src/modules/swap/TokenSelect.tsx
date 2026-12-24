import { ChevronDown } from 'lucide-react'
import { SWAP_TOKENS, type SwapSymbol } from './config'

interface TokenSelectProps {
  id: string
  label: string
  value: SwapSymbol
  onChange: (symbol: SwapSymbol) => void
}

export function TokenSelect({ id, label, value, onChange }: TokenSelectProps) {
  return (
    <div className="w-[8.5rem] shrink-0">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="inner relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as SwapSymbol)}
          className="min-h-[48px] w-full cursor-pointer appearance-none bg-transparent pl-3 pr-8 text-sm font-semibold outline-none"
        >
          {SWAP_TOKENS.map((t) => (
            <option key={t.symbol} value={t.symbol}>
              {t.symbol}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
      </div>
    </div>
  )
}
