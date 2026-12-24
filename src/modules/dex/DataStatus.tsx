import type { FeedStatus } from './market/useMarketData'
import { useNow } from './market/useMarketData'

const STALE_MS = 45_000

/** Shows which provider the numbers come from, whether they are live, and how old they are. */
export function DataStatus({ status, label }: { status: FeedStatus; label?: string }) {
  const now = useNow()
  const age = status.lastUpdate ? Math.max(0, Math.round((now - status.lastUpdate) / 1000)) : undefined
  const stale = age !== undefined && age * 1000 > STALE_MS && status.mode !== 'down'

  const view =
    status.mode === 'down'
      ? { text: 'Unavailable', cls: 'chip-danger' }
      : stale
        ? { text: 'Stale', cls: 'chip-warn' }
        : status.mode === 'live'
          ? { text: 'Live', cls: 'chip-success' }
          : status.mode === 'polling'
            ? { text: 'Polling', cls: 'chip-success' }
            : status.mode === 'reconnecting'
              ? { text: 'Reconnecting', cls: 'chip-warn' }
              : { text: 'Connecting…', cls: '' }

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--muted)]" role="status">
      <span className={`chip ${view.cls} !px-2 !py-0.5 !text-[10px]`}>{view.text}</span>
      <span>
        {label ? `${label}: ` : ''}
        {status.provider}
        {age !== undefined ? ` · updated ${age < 2 ? 'just now' : `${age}s ago`}` : ''}
      </span>
      {status.mode === 'down' && status.error && <span className="text-[var(--danger)]">{status.error}</span>}
    </p>
  )
}
