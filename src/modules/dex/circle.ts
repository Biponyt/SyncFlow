import type { AppKit } from '@circle-fin/app-kit'
import type { Connector } from 'wagmi'
import type { EIP1193Provider } from 'viem'
import { generatePrivateKey } from 'viem/accounts'

export type DexSwapParams = Parameters<AppKit['swap']>[0]
export type DexChainId = DexSwapParams['from']['chain']
export type DexTokenId = DexSwapParams['tokenIn']

export const asSwapChain = (chain: string) => chain as DexChainId
export const asSwapToken = (token: string) => token

let kit: Promise<AppKit> | undefined

/** The DEX module's own App Kit instance, loaded on demand because the SDK is large. */
export function getDexKit(): Promise<AppKit> {
  kit ??= import('@circle-fin/app-kit').then((m) => new m.AppKit())
  return kit
}

/** Adapter backed by the connected EVM wallet; the wallet signs every transaction. */
export async function getDexWalletAdapter(connector: Connector) {
  const { createViemAdapterFromProvider } = await import('@circle-fin/adapter-viem-v2')
  const provider = (await connector.getProvider()) as EIP1193Provider
  return createViemAdapterFromProvider({ provider })
}

type WalletAdapter = Awaited<ReturnType<typeof getDexWalletAdapter>>
let quoteAdapter: Promise<WalletAdapter> | undefined

/**
 * Read-only adapter used only to request quotes. It is backed by a throwaway in-memory key that is
 * never funded, never stored and never signs anything; real swaps always use the wallet adapter.
 */
export function getDexQuoteAdapter(): Promise<WalletAdapter> {
  quoteAdapter ??= import('@circle-fin/adapter-viem-v2').then(({ createViemAdapterFromPrivateKey }) =>
    createViemAdapterFromPrivateKey({ privateKey: generatePrivateKey() }),
  )
  return quoteAdapter
}
