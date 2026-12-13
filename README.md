# SyncFlow

A small dApp for sending and receiving USDC on Arc Testnet, with a history of your recent payments. Connect an injected wallet (such as MetaMask), send USDC with an optional memo, share your address with a QR code, and review past transactions.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

- Vite, React, TypeScript, plain CSS
- wagmi v2, viem, @tanstack/react-query
- Solidity 0.8.28 + Foundry for the contract (`contracts/SyncFlow.sol`)

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh/) (Foundry is only needed to build or deploy the contract).

```bash
bun install
cp .env.example .env     # optional, see below
bun run dev              # http://localhost:5173
bun run build            # production build
bun run check            # lint + typecheck
```

### Environment variables

| Name | Purpose |
| --- | --- |
| `VITE_ARC_RPC_URL` | Optional. Primary Arc Testnet RPC (defaults to the built-in public endpoint). |
| `VITE_ARC_RPC_URL_2` | Optional. Second RPC, used automatically if the first one fails. |
| `ARC_TESTNET_RPC_URL` | Used only by the deploy command below. |
| `PRIVATE_KEY` | Used only by the deploy command below. Never prefix with `VITE_`. |

Network settings (chain ID, RPC list, explorer) live in `src/config/chain.ts`. Verify these values at docs.arc.network if anything fails.

## Deploy the contract

You need a wallet with Arc Testnet USDC (it is also the gas token). Get some from the faucet at https://faucet.circle.com.

```bash
export ARC_TESTNET_RPC_URL=https://rpc.testnet.arc.io
export PRIVATE_KEY=0x...   # a throwaway testnet key
forge script contracts/script/DeploySyncFlow.s.sol:DeploySyncFlow \
  --rpc-url $ARC_TESTNET_RPC_URL --broadcast
```

**Deploy, then paste the address into `src/config/contract.ts`.** That one line is the only thing to edit:

```ts
export const SYNCFLOW_CONTRACT_ADDRESS = "0xYourContractAddressHere";
```

Until it is set, the app loads but Send is disabled.

## Using the app

1. Click **Connect Wallet**. The app asks your wallet to add or switch to Arc Testnet.
2. **Send**: enter a recipient and amount (memo optional), then confirm in your wallet. Status goes from "Confirm in wallet" to "Pending" to "Confirmed". If you are on the wrong network, the Send button becomes **Switch to Arc Testnet**.
3. **Receive**: your full address with a Copy button and QR code.
4. **History**: recent sent and received payments, each linking to the explorer. It refreshes every 15 seconds while open, or press Refresh.

History combines the explorer API, the contract's `Transfer` events, and a small local cache of payments sent from this browser.
