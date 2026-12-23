/**
 * wagmi configuration: Arc Testnet only, any EVM wallet.
 *
 * Connection paths:
 *  - Injected wallets: every browser wallet that announces itself via EIP-6963
 *    (MetaMask, Rabby, OKX, Trust, Coinbase and others) gets its own connector,
 *    plus a generic injected connector for wallets that only set window.ethereum
 *    (including in-app wallet browsers on mobile).
 *  - Coinbase Wallet (extension and mobile app) through its SDK.
 *  - WalletConnect for mobile and desktop wallets that are not injected.
 *
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { arcTestnet } from 'viem/chains'
import { coinbaseWallet, injected, walletConnect } from 'wagmi/connectors'
import { requireChain } from './onchain-facts'
import { registerChain } from './tracing'

const arcRpc = requireChain(arcTestnet.id).rpcUrls[0]

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, arcRpc)

export const walletConnectProjectId = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() || ''

const appUrl = window.location.origin

export const config = createConfig({
  chains: [arcTestnet],
  // Discover every installed EVM wallet announced through EIP-6963.
  multiInjectedProviderDiscovery: true,
  connectors: [
    // Fallback for wallets that only expose window.ethereum.
    injected(),
    coinbaseWallet({ appName: 'SyncFlow', preference: 'all' }),
    ...(walletConnectProjectId
      ? [
          walletConnect({
            projectId: walletConnectProjectId,
            showQrModal: true,
            metadata: {
              name: 'SyncFlow',
              description: 'Send, receive, and split USDC on Arc Testnet',
              url: appUrl,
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
