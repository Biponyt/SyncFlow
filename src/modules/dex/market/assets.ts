export type Timeframe = '1m' | '5m' | '15m' | '1H' | '4H' | '1D' | '1W'

export const TIMEFRAMES: { id: Timeframe; binance: string; kraken: number }[] = [
  { id: '1m', binance: '1m', kraken: 1 },
  { id: '5m', binance: '5m', kraken: 5 },
  { id: '15m', binance: '15m', kraken: 15 },
  { id: '1H', binance: '1h', kraken: 60 },
  { id: '4H', binance: '4h', kraken: 240 },
  { id: '1D', binance: '1d', kraken: 1440 },
  { id: '1W', binance: '1w', kraken: 10080 },
]

export interface Candle {
  /** Candle open time, in milliseconds. */
  t: number
  o: number
  h: number
  l: number
  c: number
  /** Volume in the base asset. */
  v: number
}

export interface Ticker {
  symbol: string
  price: number
  open24h: number
  high24h: number
  low24h: number
  /** 24-hour volume in USDT. */
  quoteVolume24h: number
  updatedAt: number
}

/** A priced instrument on global spot markets. This is Mainnet reference data only. */
export interface MarketAsset {
  symbol: string
  name: string
  coingeckoId: string
  /** Binance spot symbol, quoted in USDT. */
  binance: string
  /** Kraken pair, used only as a fallback for charts. Kraken does not list every asset. */
  kraken?: string
}

export const ASSETS: MarketAsset[] = [
  { symbol: 'BTC', name: 'Bitcoin', coingeckoId: 'bitcoin', binance: 'BTCUSDT', kraken: 'XBTUSD' },
  { symbol: 'ETH', name: 'Ethereum', coingeckoId: 'ethereum', binance: 'ETHUSDT', kraken: 'ETHUSD' },
  { symbol: 'BNB', name: 'BNB', coingeckoId: 'binancecoin', binance: 'BNBUSDT' },
  { symbol: 'SOL', name: 'Solana', coingeckoId: 'solana', binance: 'SOLUSDT', kraken: 'SOLUSD' },
  { symbol: 'XRP', name: 'XRP', coingeckoId: 'ripple', binance: 'XRPUSDT', kraken: 'XRPUSD' },
  { symbol: 'DOGE', name: 'Dogecoin', coingeckoId: 'dogecoin', binance: 'DOGEUSDT', kraken: 'XDGUSD' },
  { symbol: 'ADA', name: 'Cardano', coingeckoId: 'cardano', binance: 'ADAUSDT', kraken: 'ADAUSD' },
  { symbol: 'TRX', name: 'TRON', coingeckoId: 'tron', binance: 'TRXUSDT', kraken: 'TRXUSD' },
  { symbol: 'AVAX', name: 'Avalanche', coingeckoId: 'avalanche-2', binance: 'AVAXUSDT', kraken: 'AVAXUSD' },
  { symbol: 'LINK', name: 'Chainlink', coingeckoId: 'chainlink', binance: 'LINKUSDT', kraken: 'LINKUSD' },
  { symbol: 'LTC', name: 'Litecoin', coingeckoId: 'litecoin', binance: 'LTCUSDT', kraken: 'LTCUSD' },
  { symbol: 'DOT', name: 'Polkadot', coingeckoId: 'polkadot', binance: 'DOTUSDT', kraken: 'DOTUSD' },
]

/** Euro against the dollar: the global reference for EURC. Not a crypto asset, so it is not in the market table. */
export const EUR_REFERENCE: MarketAsset = { symbol: 'EUR', name: 'Euro (EUR/USD)', coingeckoId: '', binance: 'EURUSDT', kraken: 'EURUSD' }

export const assetBySymbol = (symbol: string): MarketAsset => (symbol === 'EUR' ? EUR_REFERENCE : ASSETS.find((a) => a.symbol === symbol) ?? ASSETS[0])
