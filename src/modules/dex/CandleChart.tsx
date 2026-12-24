import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Candle, Timeframe } from './market/assets'

export function fmtPrice(n: number): string {
  if (!Number.isFinite(n)) return '-'
  const abs = Math.abs(n)
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 3 : abs >= 0.1 ? 4 : 5
  return n.toLocaleString('en-US', { minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits })
}

export function fmtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '-'
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
}

const intraday = (tf: Timeframe) => tf !== '1D' && tf !== '1W'
const fmtTime = (t: number, tf: Timeframe) =>
  intraday(tf)
    ? new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
    : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const fmtFull = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

interface CandleChartProps {
  candles: Candle[]
  tf: Timeframe
  height?: number
  ariaLabel: string
}

const M = { top: 10, right: 62, bottom: 24, left: 6 }

/** Candlesticks with a volume strip, last-price line and a hover read-out. Drawn as plain SVG. */
export function CandleChart({ candles, tf, height = 340, ariaLabel }: CandleChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)
  const id = useId().replace(/:/g, '')

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const geo = useMemo(() => {
    const plotW = width - M.left - M.right
    const plotH = height - M.top - M.bottom
    const volH = plotH * 0.2
    const priceH = plotH - volH - 8
    const count = Math.max(10, Math.floor(plotW / 7))
    const vis = candles.slice(-count)
    if (vis.length === 0) return null
    const lo = Math.min(...vis.map((c) => c.l))
    const hi = Math.max(...vis.map((c) => c.h))
    const pad = (hi - lo || hi * 0.01 || 1) * 0.06
    const min = lo - pad
    const max = hi + pad
    const maxV = Math.max(...vis.map((c) => c.v), 1e-12)
    const step = plotW / vis.length
    const y = (p: number) => M.top + ((max - p) / (max - min)) * priceH
    const x = (i: number) => M.left + step * i + step / 2
    const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4)
    return { plotW, plotH, volH, priceH, vis, min, max, maxV, step, y, x, ticks }
  }, [candles, width, height])

  if (!geo) return <div ref={ref} className="w-full" style={{ height }} />
  const { vis, step, y, x, maxV, volH, plotH, ticks } = geo
  const last = vis[vis.length - 1]
  const up = last.c >= last.o
  const shown = hover !== null ? vis[hover] : last
  const bodyW = Math.max(2, Math.min(14, step * 0.7))
  const labelIdx = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.min(vis.length - 1, Math.round((vis.length - 1) * f)))

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const i = Math.floor(((e.clientX - rect.left - M.left) / (rect.width / width)) / step)
    setHover(Math.max(0, Math.min(vis.length - 1, i)))
  }

  return (
    <div ref={ref} className="w-full">
      <div className="mb-1 flex min-h-[34px] flex-wrap content-start gap-x-3 gap-y-0.5 px-1 text-[11px] tabular-nums" aria-live="off">
        <span className="text-[var(--subtle)]">{fmtFull(shown.t)}</span>
        <span>
          O <b className="font-semibold">{fmtPrice(shown.o)}</b>
        </span>
        <span>
          H <b className="font-semibold">{fmtPrice(shown.h)}</b>
        </span>
        <span>
          L <b className="font-semibold">{fmtPrice(shown.l)}</b>
        </span>
        <span className={shown.c >= shown.o ? 'text-[var(--success)]' : 'text-[var(--danger)]'}>
          C <b className="font-semibold">{fmtPrice(shown.c)}</b>
        </span>
        <span>
          Vol <b className="font-semibold">{fmtCompact(shown.v)}</b>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        className="block touch-pan-y select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect x={M.left} y={M.top} width={geo.plotW} height={plotH} />
          </clipPath>
        </defs>
        {ticks.map((p) => (
          <g key={p}>
            <line x1={M.left} x2={width - M.right} y1={y(p)} y2={y(p)} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={width - M.right + 6} y={y(p) + 3.5} fontSize="10.5" fill="var(--subtle)" className="tabular-nums">
              {fmtPrice(p)}
            </text>
          </g>
        ))}
        <g clipPath={`url(#${id}-clip)`}>
          {vis.map((c, i) => {
            const color = c.c >= c.o ? 'var(--success)' : 'var(--danger)'
            const top = y(Math.max(c.o, c.c))
            const bodyH = Math.max(1, Math.abs(y(c.o) - y(c.c)))
            const vh = (c.v / maxV) * volH
            return (
              <g key={c.t}>
                <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} stroke={color} strokeWidth="1.2" />
                <rect x={x(i) - bodyW / 2} y={top} width={bodyW} height={bodyH} fill={color} rx="1" />
                <rect x={x(i) - bodyW / 2} y={M.top + plotH - vh} width={bodyW} height={vh} fill={color} opacity="0.32" />
              </g>
            )
          })}
        </g>
        <line x1={M.left} x2={width - M.right} y1={y(last.c)} y2={y(last.c)} stroke={up ? 'var(--success)' : 'var(--danger)'} strokeDasharray="4 3" opacity="0.8" />
        <g transform={`translate(${width - M.right + 2}, ${y(last.c) - 9})`}>
          <rect width={M.right - 4} height="18" rx="4" fill={up ? 'var(--success)' : 'var(--danger)'} />
          <text x={(M.right - 4) / 2} y="12.5" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#fff" className="tabular-nums">
            {fmtPrice(last.c)}
          </text>
        </g>
        {labelIdx.map((i, k) => (
          <text key={`${i}-${k}`} x={Math.min(Math.max(x(i), 24), width - M.right - 20)} y={height - 7} textAnchor="middle" fontSize="10.5" fill="var(--subtle)">
            {fmtTime(vis[i].t, tf)}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + plotH} stroke="var(--muted)" strokeDasharray="3 3" opacity="0.7" />
            <line x1={M.left} x2={width - M.right} y1={y(vis[hover].c)} y2={y(vis[hover].c)} stroke="var(--muted)" strokeDasharray="3 3" opacity="0.5" />
          </g>
        )}
      </svg>
    </div>
  )
}
