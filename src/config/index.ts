/**
 * wagmi configuration. Injected wallets only (MetaMask etc.).
 * Built with Arc Studio — https://studio.arc.io
 */
import { createConfig, fallback, http } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { registerChain } from '../tracing'
import { ARC_CHAIN_ID, RPC_URLS, arcChain } from './chain'

registerChain(ARC_CHAIN_ID, RPC_URLS[0])

// One http transport per RPC URL, each with retries + timeout; `fallback` moves to the next URL on failure.
// `batch: true` merges simultaneous JSON-RPC calls into a single request.
const transports = RPC_URLS.map((url) => http(url, { retryCount: 3, retryDelay: 500, timeout: 15_000, batch: true }))

export const config = createConfig({
  chains: [arcChain],
  connectors: [injected()],
  transports: { [ARC_CHAIN_ID]: fallback(transports, { retryCount: 3, retryDelay: 500 }) },
})
