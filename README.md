# SyncFlow

A simple, mobile-friendly wallet app on Arc Mainnet (chain ID 5042) for USDC: connect a browser wallet, see your balance, send USDC with a confirmation step, receive via address and QR code, and review your sent and received history with explorer links.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

React, TypeScript, Vite, Tailwind CSS, wagmi, viem, ConnectKit.

## Development

Prerequisites: [Bun](https://bun.sh).

```
bun install
bun run dev      # start the dev server
bun run build    # production build
bun run check    # lint and typecheck
```

### Environment variables

None.

### Notes

- The app only talks to Arc Mainnet and never asks for a private key or seed phrase.
- History is read directly from the chain's public RPC, which limits how many blocks can be searched per request. The app searches recent activity first and offers "Search older activity" to go further back.
