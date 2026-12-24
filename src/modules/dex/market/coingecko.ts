export interface CoinMarket {
  id: string
  rank: number | null
  price: number
  change24hPct: number | null
  volume24h: number | null
  marketCap: number | null
  high24h: number | null
  low24h: number | null
  lastUpdated: string
}

interface CgRow {
  id: string
  current_price: number
  market_cap: number | null
  market_cap_rank: number | null
  total_volume: number | null
  high_24h: number | null
  low_24h: number | null
  price_change_percentage_24h: number | null
  last_updated: string
}

/** Rank, market cap and global volume from CoinGecko's public markets endpoint. */
export async function fetchCoinMarkets(ids: string[]): Promise<Record<string, CoinMarket>> {
  const res = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids.join(',')}&order=market_cap_desc&per_page=50&price_change_percentage=24h`)
  if (res.status === 429) throw new Error('CoinGecko rate limit reached')
  if (!res.ok) throw new Error(`CoinGecko responded with ${res.status}`)
  const rows = (await res.json()) as CgRow[]
  return Object.fromEntries(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        rank: r.market_cap_rank,
        price: r.current_price,
        change24hPct: r.price_change_percentage_24h,
        volume24h: r.total_volume,
        marketCap: r.market_cap,
        high24h: r.high_24h,
        low24h: r.low_24h,
        lastUpdated: r.last_updated,
      } satisfies CoinMarket,
    ]),
  )
}
