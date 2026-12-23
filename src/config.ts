/**
 * wagmi configuration: Arc Testnet only, MetaMask + WalletConnect.
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { arcTestnet } from 'viem/chains'
import { injected, walletConnect } from 'wagmi/connectors'
import { requireChain } from './onchain-facts'
import { registerChain } from './tracing'

const arcRpc = requireChain(arcTestnet.id).rpcUrls[0]

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, arcRpc)

export const walletConnectProjectId = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() || ''

export const config = createConfig({
  chains: [arcTestnet],
  // Only the two supported wallets: skip auto-discovered extension wallets.
  multiInjectedProviderDiscovery: false,
  connectors: [
    injected({ target: 'metaMask' }),
    ...(walletConnectProjectId
      ? [
          walletConnect({
            projectId: walletConnectProjectId,
            showQrModal: true,
            metadata: {
              name: 'SyncFlow',
              description: 'Send, receive, and split USDC on Arc Testnet',
              url: window.location.origin,
              icons: [],
            },
          }),
        ]
      : []),
  ],
  transports: {
    [arcTestnet.id]: http(arcRpc),
  },
})
