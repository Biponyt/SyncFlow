import { numberToHex, type Chain, type EIP1193Provider } from 'viem'
import type { Connector } from 'wagmi'
import type { AppKit, BridgeParams, UnifiedBalanceChainIdentifier } from '@circle-fin/app-kit'
import { XCHAINS } from './crosschain'

export type BridgeChain = BridgeParams['from']['chain']
export type GatewayChain = UnifiedBalanceChainIdentifier

/** Circle App Kit is large, so it loads on first use instead of with the dashboard. */
let kitPromise: Promise<AppKit> | undefined

export function getKit(): Promise<AppKit> {
  kitPromise ??= import('@circle-fin/app-kit').then((m) => new m.AppKit())
  return kitPromise
}

const isUnrecognizedChain = (error: unknown) => {
  const e = error as { code?: number; data?: { originalError?: { code?: number } } }
  return e?.code === 4902 || e?.data?.originalError?.code === 4902
}

/** A wallet that lacks a chain rejects the switch with 4902. Add the chain, then retry the switch. */
function withAddChainFallback(provider: EIP1193Provider, chains: readonly Chain[]): EIP1193Provider {
  const send = provider.request.bind(provider) as (args: { method: string; params?: unknown }) => Promise<unknown>
  const request = (async (args: { method: string; params?: unknown }) => {
    try {
      return await send(args)
    } catch (error) {
      if (args.method !== 'wallet_switchEthereumChain' || !isUnrecognizedChain(error)) throw error
      const [{ chainId }] = args.params as [{ chainId: string }]
      const chain = chains.find((c) => c.id === Number(chainId))
      if (!chain) throw error
      await send({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: numberToHex(chain.id),
            chainName: chain.name,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [...chain.rpcUrls.default.http],
            blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
          },
        ],
      })
      return send(args)
    }
  }) as EIP1193Provider['request']

  // A Proxy rather than a spread: wallet providers are class instances.
  return new Proxy(provider, {
    get(target, prop) {
      if (prop === 'request') return request
      const value = Reflect.get(target, prop, target) as unknown
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
    },
  })
}

/** Viem adapter around the connected wallet's own provider. The wallet signs every transaction. */
export async function getWalletAdapter(connector: Connector) {
  const { createViemAdapterFromProvider } = await import('@circle-fin/adapter-viem-v2')
  const provider = (await connector.getProvider()) as EIP1193Provider
  return createViemAdapterFromProvider({
    provider: withAddChainFallback(
      provider,
      XCHAINS.map((c) => c.viem),
    ),
  })
}

/**
 * Adapter for quotes only. Fee estimates read chain and Circle data and never sign, so an
 * ephemeral in-memory key stands in for the wallet. It is never given funds or used to send.
 */
export async function getQuoteAdapter() {
  const [{ createViemAdapterFromPrivateKey }, { generatePrivateKey }] = await Promise.all([
    import('@circle-fin/adapter-viem-v2'),
    import('viem/accounts'),
  ])
  return createViemAdapterFromPrivateKey({ privateKey: generatePrivateKey() })
}
