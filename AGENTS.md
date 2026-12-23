# SyncFlow

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

SyncFlow is a USDC payment dashboard for Arc Testnet: connect MetaMask or WalletConnect, send and receive USDC, pay or request via QR codes, split one payment across several wallets through a smart contract, and browse transaction history with explorer links. Phase 1 scope only; no swaps, bridges, or other modules.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS (Arc Light tokens in `src/index.css`)
- Web3: wagmi v2, viem v2 (custom wallet sheet, no ConnectKit UI), `qrcode` (generate), `jsqr` (scan)
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol` (34 passing). Build `bun run contracts:build`, test `bun run contracts:test`.
- Wallets: any EVM wallet. EIP-6963 discovered injected wallets (multiInjectedProviderDiscovery on) plus a generic injected fallback, Coinbase Wallet SDK, and WalletConnect (needs `VITE_WALLETCONNECT_PROJECT_ID`). Chooser UI in `src/components/WalletModal.tsx`.
- Chain: Arc Testnet (Chain ID: 5042002) for payments. Other testnets are configured only for CCTP V2 and Gateway transfers.
- Token: USDC ERC-20 view (6 decimals) at 0x3600000000000000000000000000000000000000. On Arc the gas token is the same USDC pool, so only one balance is shown.

## Deployed Contracts

- `SyncFlowSplit` on Arc Testnet: `0xcaaddb83ec45abd9acd86b9e7991d7bc8b8821dc` (tx `0x1a80ff2d13b64d1cdc171303b2d6321b6978ad01827b3f36aecca5e0181d3c45`). Stateless splitter, no owner: `splitPay(address[],uint256[],bytes32)` pulls USDC from the payer straight to each recipient (needs prior `approve`). Address lives in `.env` as `VITE_SYNCFLOW_SPLIT_ADDRESS`; ABI in `src/lib/syncflowAbi.ts` (generated from `contracts/out`).

## Key Files

- `src/App.tsx` - layout and tab/scan wiring
- `src/components/` - Header, BalanceCard, SendPanel, ReceivePanel, SplitPanel, QrScanner, History, TxSheet, WalletModal
- `src/hooks/useTxFlow.ts` - wallet prompt, receipt wait, and local log for every payment
- `src/hooks/useHistory.ts` - history from the Arc Testnet explorer API (Blockscout)
- `src/lib/paymentUri.ts` - QR payload (EIP-681 style) build and parse
- `src/lib/txLog.ts` - per-wallet pending/failed payments kept in localStorage
- `src/components/CrossChainView.tsx` - lazy-loaded Cross-chain section: `BridgePanel` (CCTP V2), `GatewayPanel` (unified balance), `TransferTracker`, `GasStatus`
- `src/hooks/useCrossChain.ts` - wallet-signed bridge, retry, Gateway deposit and spend through Circle App Kit (`src/lib/circle.ts`); every bridge uses Circle's Forwarding Service for the destination mint
- `src/lib/transferProgress.ts` - transfer status from chain RPC receipts, Circle Iris (CCTP attestation, forward state) and the Gateway transfer API; `src/lib/transferStore.ts` keeps transfers per wallet in localStorage
- `src/lib/crosschain.ts` - the 8 supported testnets (Arc, Ethereum, Base, Arbitrum, Avalanche, OP, Polygon Amoy, Unichain Sepolia), checked against onchain facts at load
- Gas sponsorship: NOT active. Circle Paymaster (v0.7, v0.8) has no code on Arc Testnet (checked with eth_getCode); Gas Station only sponsors Circle SCA wallets with a Console policy. Never label a transaction sponsored unless a paymaster or Gas Station actually paid.
- `src/config.ts` - wagmi config (Arc Testnet, injected, Coinbase, WalletConnect when a project ID is set)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret in the URL path or query. Keep the `installShareSync()` call in `src/main.tsx`.

## To Run

```bash
bun install
bun run dev
```
