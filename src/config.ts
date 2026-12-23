/**
 * wagmi configuration.
 *
 * Arc Testnet is the primary network and the only one used for payments. The other
 * testnets are listed so wallets (injected and WalletConnect) can be switched to them
 * for CCTP V2 and Gateway transfers.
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
import {
  arbitrumSepolia,
  arcTestnet,
  avalancheFuji,
  baseSepolia,
  optimismSepolia,
  polygonAmoy,
  sepolia,
  unichainSepolia,
} from 'viem/chains'
import { coinbaseWallet, injected, walletConnect } from 'wagmi/connectors'
import { requireChain } from './onchain-facts'
import { registerChain } from './tracing'

// The Ethereum Sepolia public RPC in the facts list rate-limits browsers (HTTP 429 without CORS headers), so reads use PublicNode.
const rpc = (chainId: number) => (chainId === 11155111 ? 'https://ethereum-sepolia-rpc.publicnode.com' : requireChain(chainId).rpcUrls[0])

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, rpc(arcTestnet.id))

export const walletConnectProjectId = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() || ''

const appUrl = window.location.origin

export const config = createConfig({
  chains: [arcTestnet, sepolia, baseSepolia, arbitrumSepolia, avalancheFuji, optimismSepolia, polygonAmoy, unichainSepolia],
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
            // The WalletConnect modal is third-party: it takes the theme that is active when the app starts.
            qrModalOptions: { themeMode: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' },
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
    [arcTestnet.id]: http(rpc(arcTestnet.id)),
    [sepolia.id]: http(rpc(sepolia.id)),
    [baseSepolia.id]: http(rpc(baseSepolia.id)),
    [arbitrumSepolia.id]: http(rpc(arbitrumSepolia.id)),
    [avalancheFuji.id]: http(rpc(avalancheFuji.id)),
    [optimismSepolia.id]: http(rpc(optimismSepolia.id)),
    [polygonAmoy.id]: http(rpc(polygonAmoy.id)),
    [unichainSepolia.id]: http(rpc(unichainSepolia.id)),
  },
})
