import { useMemo, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useAccount } from 'wagmi'
import { ChartPanel } from './ChartPanel'
import { DEX_CHAIN_NAME, DEX_TOKENS } from './config'
import { DexHistory } from './DexHistory'
import { ASSETS, EUR_REFERENCE, type Timeframe } from './market/assets'
import { useCoinMarkets, useLiveTickers } from './market/useMarketData'
import { MarketTable } from './MarketTable'
import { TradePanel } from './TradePanel'
import { fmtAmount, useDexBalances } from './useTrade'

/** DEX Trading page: live global market data for reference, and Arc Testnet-only trading with test tokens. */
export default function DexPage() {
  const { address } = useAccount()
  const [symbol, setSymbol] = useState('BTC')
  const [tf, setTf] = useState<Timeframe>('1H')
  const symbols = useMemo(() => [...ASSETS.map((a) => a.binance), EUR_REFERENCE.binance], [])
  const live = useLiveTickers(symbols)
  const coins = useCoinMarkets()
  const balances = useDexBalances(address)
  const selected = ASSETS.find((a) => a.symbol === symbol) ?? (symbol === 'EUR' ? EUR_REFERENCE : ASSETS[0])

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2 rounded-2xl border border-[var(--border)] bg-[var(--field)] p-4 text-sm text-[var(--ink-2)]">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[var(--success)]" />
        <span>
          Market data is real Mainnet data and is shown for reference only. Every trade here runs on {DEX_CHAIN_NAME} with test tokens. You are never buying real BTC, ETH or any other mainnet asset, and no transaction is ever sent to a mainnet.
        </span>
      </p>

      <MarketTable tickers={live.tickers} tickerStatus={live.status} coins={coins} selected={symbol} onSelect={setSymbol} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start">
        <div className="min-w-0 space-y-5">
          <ChartPanel symbol={symbol} onSymbol={setSymbol} tf={tf} onTf={setTf} ticker={live.tickers[selected.binance]} />
          <section className="card p-5 sm:p-6" aria-label="Arc Testnet balances">
            <h2 className="display text-xl font-semibold">Arc Testnet balances</h2>
            <p className="mb-3 text-sm text-[var(--muted)]">Test tokens in your wallet on {DEX_CHAIN_NAME}, read from the chain.</p>
            <ul className="divide-y divide-[var(--border)]">
              {DEX_TOKENS.map((t) => (
                <li key={t.symbol} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold">{t.symbol}</p>
                    <p className="text-xs text-[var(--subtle)]">{t.name}</p>
                  </div>
                  <span className="display text-lg font-semibold tabular-nums">{!address ? '-' : balances.data ? fmtAmount(balances.data[t.symbol], t.decimals) : <span className="skeleton inline-block h-5 w-16 align-middle" />}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <section className="card p-5 sm:p-6" aria-label="Arc Testnet trade">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="display text-xl font-semibold">Trade</h2>
              <span className="chip chip-success !text-[10px]">{DEX_CHAIN_NAME} only</span>
            </div>
            <TradePanel balances={balances.data} tickers={live.tickers} onReference={setSymbol} />
          </section>
        </div>
      </div>

      <DexHistory />
    </div>
  )
}
