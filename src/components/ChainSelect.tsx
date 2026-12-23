import { ChevronDown } from 'lucide-react'
import { XCHAINS } from '@/lib/crosschain'

interface ChainSelectProps {
  id: string
  label: string
  value: string
  onChange: (key: string) => void
  /** Chain keys to offer; defaults to every supported testnet. */
  options?: readonly string[]
}

export function ChainSelect({ id, label, value, onChange, options }: ChainSelectProps) {
  const chains = options ? XCHAINS.filter((c) => options.includes(c.key)) : XCHAINS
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
          className="min-h-[48px] w-full cursor-pointer appearance-none bg-transparent pl-4 pr-10 text-sm font-semibold outline-none"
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
