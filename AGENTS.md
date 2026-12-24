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
- Design system: all colors are CSS variables in `src/index.css` (`:root` = light, `[data-theme="dark"]` = dark). Never hard-code colors in components; use `var(--...)` tokens and the shared classes (`card`, `inner`, `btn`, `chip`, `tile`, `seg`). Component classes live in `@layer components` so Tailwind utilities can override them. `index.html` sets `data-theme` before first paint from localStorage key `syncflow-theme` (falls back to the system preference); `src/hooks/useTheme.ts` switches it.
- Shell: `src/App.tsx` owns navigation state and the assistant handoff; `src/components/shell/` has the Sidebar (desktop and tablet rail), BottomNav + More sheet (phones) and ThemeToggle; `src/components/Header.tsx` is the top bar; pages live in `src/components/pages/` and `src/modules/*`.
- Charts are hand-written SVG (`src/components/charts/`), fed by `src/lib/chartData.ts` from real explorer transfers. No mock data anywhere.
- Ethereum Sepolia reads use PublicNode because the facts-list RPC rate-limits browsers (HTTP 429 without CORS headers).
- Payment Assistant: `src/components/Assistant.tsx` (chat sheet) and `src/lib/assistant.ts` (pure rule-based command reader, no LLM and no network). It only produces a structured request; `App.tsx` turns it into prefilled Send, Split or Bridge forms. It must never sign or send anything.
- Analytics: `src/components/AnalyticsPage.tsx`, `src/lib/analytics.ts` (pure math), `src/hooks/useAnalyticsData.ts` (up to 6 explorer pages of USDC transfers for the connected wallet). The assistant's questions use the same data.
- `src/modules/cctp/` - CCTP V2 Bridge page (`BridgePage.tsx`), fully self-contained: `config.ts` (8 testnets, Iris API), `circle.ts` (its own App Kit instance and wallet adapter), `store.ts` (localStorage key `syncflow:cctp:transfers:v1`), `progress.ts` (burn, attestation and mint status from RPC receipts and Circle Iris), `useBridge.ts` (wallet-signed bridge, retry, quote, balance). Every bridge uses Circle's Forwarding Service for the destination mint.
- `src/modules/gateway/` - Circle Gateway page (`GatewayPage.tsx`), fully self-contained: `config.ts`, `circle.ts` (its own App Kit instance and wallet adapter), `store.ts` (key `syncflow:gateway:transfers:v1`), `progress.ts` (receipts and the Gateway transfer API), `useGateway.ts` (deposit, spend, start and complete withdrawal), `useBalances.ts` (unified balance, network info from App Kit chain definitions, pending withdrawals read from the Gateway Wallet contract).
- `src/modules/swap/` - Circle Swap page (`SwapPage.tsx`), Arc Testnet only, self-contained: `config.ts` (tokens USDC, EURC, cirBTC with provenance notes), `circle.ts` (its own App Kit instance, wallet adapter, and a throwaway read-only adapter used only for quotes), `store.ts` (key `syncflow:swap:v1`), `useSwap.ts` (balances, live quote, reference rates, wallet-signed swap confirmed by receipt), `useSwapHistory.ts` (swaps detected from explorer token transfers), `SwapForm.tsx`, `SwapReview.tsx`, `SwapHistory.tsx`. Route availability depends on pair, amount AND slippage, and is decided only by a live quote. On NO_ROUTE the form asks Circle (one request at a time) for real alternatives: a higher slippage up to 10% for the same amount, and larger amounts; the user must click to apply either. Never invent a route.
- `src/modules/dex/` - DEX Trading page (`DexPage.tsx`), self-contained. Market side (reference only, Mainnet data): `market/binance.ts` (REST + WebSocket on data-api.binance.vision and data-stream.binance.vision, because api.binance.com is geo-blocked in some regions), `market/kraken.ts` (candle fallback), `market/coingecko.ts` (rank, market cap, global volume), `market/useMarketData.ts` (live tickers batched once a second, candle feed). `CandleChart.tsx` is a hand-written SVG candlestick chart. Trading side (Arc Testnet ONLY): `config.ts` (tokens and pairs), `circle.ts` (own App Kit instance), `useTrade.ts` (quote, and `assertArcTestnet` which re-reads the wallet chain id before and right before signing and rejects anything but chain 5042002), `store.ts` (key `syncflow:dex:v1`), `useDexHistory.ts`. Reference prices must never be presented as executable Arc Testnet prices.
- RULE: the CCTP, Gateway, Swap and DEX modules never import from each other and share no transaction, store, or SDK code. They share only the wallet chooser, `src/lib/format.ts`, `src/lib/errors.ts`, onchain facts, and the read-only `GasStatus` card.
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
