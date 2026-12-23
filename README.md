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
- Cross-chain USDC with Circle CCTP V2: burn on one testnet, mint on another, with a live fee quote and wallet confirmation
- Circle Gateway: deposit USDC into one unified balance and spend it on any supported testnet
- Transfer tracking for burn, attestation and mint (or Gateway deposit and spend), with explorer links and pending, completed and failed states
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
