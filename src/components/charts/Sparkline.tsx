import { useId } from 'react'
import type { SeriesPoint } from '@/lib/chartData'

/** Compact blue-to-teal trend line for small cards. */
export function Sparkline({ points, height = 64, ariaLabel }: { points: SeriesPoint[]; height?: number; ariaLabel: string }) {
  const id = useId().replace(/:/g, '')
  const W = 200
  const pad = 6
  const t0 = points[0]?.t ?? 0
  const span = Math.max(1, (points[points.length - 1]?.t ?? 1) - t0)
  const vals = points.map((p) => p.v)
  const lo = Math.min(...vals, 0)
  const hi = Math.max(...vals, 1e-9)
  const x = (t: number) => pad + ((t - t0) / span) * (W - pad * 2)
  const y = (v: number) => height - pad - ((v - lo) / Math.max(1e-9, hi - lo)) * (height - pad * 2)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={ariaLabel} className="block">
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--chart-a)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--chart-b)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-l`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--chart-b)" />
          <stop offset="100%" stopColor="var(--chart-a)" />
        </linearGradient>
      </defs>
      <path d={`${line} L${x(points[points.length - 1]?.t ?? 1)},${height} L${x(t0)},${height} Z`} fill={`url(#${id}-f)`} />
      <path d={line} fill="none" stroke={`url(#${id}-l)`} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
