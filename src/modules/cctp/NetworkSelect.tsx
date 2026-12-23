import { ChevronDown } from 'lucide-react'
import { CCTP_CHAINS } from './config'

interface NetworkSelectProps {
  id: string
  label: string
  value: string
  onChange: (key: string) => void
}

export function NetworkSelect({ id, label, value, onChange }: NetworkSelectProps) {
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
          {CCTP_CHAINS.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 sm:right-3 -translate-y-1/2 text-[var(--muted)]" />
      </div>
    </div>
  )
}
