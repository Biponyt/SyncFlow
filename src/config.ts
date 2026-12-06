/**
 * wagmi configuration: Arc Mainnet only.
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { defineChain } from 'viem'
import { injected } from 'wagmi/connectors'
import { requireChain } from '@/onchain-facts'
import { registerChain } from './tracing'

const fact = requireChain(5042)

export const arcMainnet = defineChain({
  id: 5042,
  name: 'Arc',
  // Native gas USDC uses 18 decimals (the ERC-20 view uses 6).
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: fact.nativeCurrency.decimals },
  rpcUrls: { default: { http: [...fact.rpcUrls] } },
  blockExplorers: { default: { name: 'ArcScan', url: fact.explorerBase } },
})

registerChain(arcMainnet.id, arcMainnet.rpcUrls.default.http[0])

export const config = createConfig({
  chains: [arcMainnet],
  connectors: [injected()],
  transports: {
    [arcMainnet.id]: http(arcMainnet.rpcUrls.default.http[0], { retryCount: 6, retryDelay: 500 }),
  },
})
