import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { compactNumber, niceTicks, type SeriesPoint, type VolumeBar } from '@/lib/chartData'

interface AreaChartProps {
  points: SeriesPoint[]
  bars?: VolumeBar[]
  height?: number
  ariaLabel: string
  /** Label for the hover tooltip value, for example "Balance". */
  valueLabel?: string
}

const M = { top: 14, right: 14, bottom: 26, left: 46 }

function xLabel(t: number, spanMs: number) {
  const d = new Date(t)
  return spanMs <= 36 * 3600_000
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

/** Responsive SVG area chart (blue to teal) with optional volume bars and a hover readout. */
export function AreaChart({ points, bars, height = 230, ariaLabel, valueLabel = 'Balance' }: AreaChartProps) {
  const id = useId().replace(/:/g, '')
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, Math.round(el.clientWidth))))
    ro.observe(el)
    setWidth(Math.max(240, Math.round(el.clientWidth)))
    return () => ro.disconnect()
  }, [])

  const geo = useMemo(() => {
    const t0 = points[0]?.t ?? 0
    const t1 = points[points.length - 1]?.t ?? 1
    const span = Math.max(1, t1 - t0)
    const maxV = Math.max(...points.map((p) => p.v), 0)
    const ticks = niceTicks(maxV * 1.05)
    const top = ticks[ticks.length - 1] || 1
    const w = width - M.left - M.right
    const h = height - M.top - M.bottom
    const x = (t: number) => M.left + ((t - t0) / span) * w
    const y = (v: number) => M.top + h - (v / top) * h
    // Balances change only when a transfer lands, so the line steps instead of sloping between points.
    const line = points
      .map((p, i) => (i ? `L${x(p.t).toFixed(1)},${y(points[i - 1].v).toFixed(1)} L${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}` : `M${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`))
      .join(' ')
    const area = `${line} L${x(t1).toFixed(1)},${(M.top + h).toFixed(1)} L${x(t0).toFixed(1)},${(M.top + h).toFixed(1)} Z`
    const maxBar = Math.max(...(bars ?? []).map((b) => b.v), 0)
    const xTicks = Array.from({ length: 5 }, (_, k) => t0 + (span * k) / 4)
    return { t0, t1, span, ticks, top, w, h, x, y, line, area, maxBar, xTicks }
  }, [points, bars, width, height])

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    let bestD = Infinity
    points.forEach((p, i) => {
      const d = Math.abs(geo.x(p.t) - px)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    setHover(best)
  }

  const hp = hover !== null ? points[hover] : null

  return (
    <div ref={wrap} className="relative w-full" style={{ height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        className="block touch-pan-y"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-a)" stopOpacity="0.42" />
            <stop offset="100%" stopColor="var(--chart-b)" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--chart-b)" />
            <stop offset="100%" stopColor="var(--chart-a)" />
          </linearGradient>
        </defs>

        {geo.ticks.map((tick) => (
          <g key={tick}>
            <line x1={M.left} x2={width - M.right} y1={geo.y(tick)} y2={geo.y(tick)} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={M.left - 8} y={geo.y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--subtle)">
              {compactNumber(tick)}
            </text>
          </g>
        ))}

        {geo.xTicks.map((t, k) => (
          <text key={k} x={Math.min(Math.max(geo.x(t), M.left + 14), width - M.right - 14)} y={height - 6} textAnchor="middle" fontSize="11" fill="var(--subtle)">
            {xLabel(t, geo.span)}
          </text>
        ))}

        {bars?.map((b, k) => {
          if (!(b.v > 0) || !(geo.maxBar > 0)) return null
          const bh = (b.v / geo.maxBar) * geo.h * 0.28
          const bw = Math.max(3, ((b.t1 - b.t0) / geo.span) * geo.w - 3)
          return <rect key={k} x={geo.x(b.t0) + 1.5} y={M.top + geo.h - bh} width={bw} height={bh} rx={2} fill="var(--chart-b)" opacity="0.4" />
        })}

        <path d={geo.area} fill={`url(#${id}-fill)`} />
        <path d={geo.line} fill="none" stroke={`url(#${id}-line)`} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {hp && (
          <g>
            <line x1={geo.x(hp.t)} x2={geo.x(hp.t)} y1={M.top} y2={M.top + geo.h} stroke="var(--border-strong)" strokeDasharray="4 4" />
            <circle cx={geo.x(hp.t)} cy={geo.y(hp.v)} r="5" fill="var(--chart-a)" stroke="var(--card)" strokeWidth="2" />
          </g>
        )}
      </svg>

      {hp && (
        <div
          className="pointer-events-none absolute z-10 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs shadow-[var(--shadow-pop)]"
          style={{ left: Math.min(Math.max(geo.x(hp.t) - 56, 4), width - 124), top: 4 }}
        >
          <p className="text-[var(--subtle)]">{new Date(hp.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
          <p className="font-semibold tabular-nums">
            {valueLabel}: {hp.v.toLocaleString(undefined, { maximumFractionDigits: 2 })} USDC
          </p>
        </div>
      )}
    </div>
  )
}
