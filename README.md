# SyncFlow

SyncFlow is a USDC payment dashboard for Arc Testnet. Connect MetaMask or WalletConnect, send and receive testnet USDC, pay or request payments with QR codes, split one payment across several wallets, and review your transaction history.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect any EVM wallet: installed browser wallets (MetaMask, Rabby, OKX, Trust, Coinbase and others), Coinbase Wallet, or WalletConnect for mobile and desktop wallets
- Automatic wallet detection, reconnect on reload, disconnect, and Arc Testnet detection with one-tap network switching
- Live USDC balance, send, and receive
- QR codes for your address or a specific USDC amount, and a scanner to pay from a QR code
- Split payments to several wallets in one transaction, with the total shown before you confirm
- Transaction history with status, amounts, dates, and explorer links
- **Premium dashboard design** with light and dark themes (Sun / Moon toggle, saved in your browser and applied before the page paints). Desktop has a fixed left sidebar and a card dashboard; phones get a bottom navigation bar. Charts and the Arc Testnet status card read live data from your transfers and the network
- **Payment Assistant**: type a request in plain English, such as "send 5 USDC to 0x…", "split 30 USDC between 0x…, 0x… and 0x…" or "bridge 10 USDC from Arc to Base Sepolia", and it fills in the right form for you to review. It also answers questions about your activity ("how much did I send this week?"). It never sends anything itself, and it runs in your browser
- **Analytics** page: totals sent and received, net flow, average and largest transfers, daily volume, and top senders and recipients, calculated from your real USDC transfers on Arc Testnet
- **CCTP V2 Bridge** page: pick a source and destination testnet, enter a USDC amount, and bridge with Circle CCTP V2. Wallet confirmation, a live fee quote, and burn, attestation and mint progress with source and destination transaction links
- **Circle Gateway** page: one unified USDC balance across testnets, with deposits, cross-chain spends, delayed withdrawals, supported-network details, and transaction status with explorer links
- **Circle Swap** page (Arc Testnet): swap USDC, EURC and cirBTC with Circle's swap service. Live quotes with rate, price impact, slippage, fees and route, a review step, wallet confirmation, transaction status with explorer links, and swap history read from the chain. A pair or amount without a route is shown as unavailable, never faked
- **DEX Trading** page: a live global market dashboard (price, 24h change, volume, market cap, rank, high and low for BTC, ETH, SOL, BNB, XRP, DOGE and more, with candlestick charts from 1m to 1W) next to an Arc Testnet trading form. Market data is real Mainnet reference data from Binance, CoinGecko and Kraken. Every trade runs only on Arc Testnet with test tokens (USDC, EURC, cirBTC), only where Circle returns a live route, and is blocked if the wallet is on any other network
- The three Circle pages (CCTP V2 Bridge, Circle Gateway, Circle Swap) are fully independent: each has its own SDK setup, settings, transaction code, and saved history
- Honest gas status: every network fee is shown as paid by your wallet. Circle Paymaster is not deployed on Arc Testnet, and Gas Station sponsorship needs a Circle smart-account wallet, so nothing is shown as sponsored

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, Circle App Kit (CCTP V2 and Gateway), Solidity (Foundry)

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh) (only needed for the contract).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_SYNCFLOW_SPLIT_ADDRESS`: address of the deployed split-payment contract on Arc Testnet.
- `VITE_WALLETCONNECT_PROJECT_ID`: WalletConnect project ID from cloud.reown.com. WalletConnect stays switched off without it; installed browser wallets and Coinbase Wallet work either way.

Restart the dev server after changing `.env`.
