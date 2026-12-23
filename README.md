# SyncFlow

SyncFlow is a USDC payment dashboard for Arc Testnet. Connect MetaMask or WalletConnect, send and receive testnet USDC, pay or request payments with QR codes, split one payment across several wallets, and review your transaction history.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect with MetaMask or WalletConnect, with Arc Testnet detection and one-tap network switching
- Live USDC balance, send, and receive
- QR codes for your address or a specific USDC amount, and a scanner to pay from a QR code
- Split payments to several wallets in one transaction, with the total shown before you confirm
- Transaction history with status, amounts, dates, and explorer links

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, Solidity (Foundry)

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh) (only needed for the contract).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_SYNCFLOW_SPLIT_ADDRESS`: address of the deployed split-payment contract on Arc Testnet.
- `VITE_WALLETCONNECT_PROJECT_ID`: WalletConnect project ID from cloud.reown.com. WalletConnect stays switched off without it; MetaMask works either way.

Restart the dev server after changing `.env`.
