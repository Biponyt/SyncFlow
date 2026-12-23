import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchGatewayProgress } from './progress'
import { patchGatewayTransfer, type GatewayTransfer } from './store'

/**
 * Polls chain RPCs and Circle's Gateway API for one Gateway action until it completes or
 * fails, and saves the confirmed outcome so the history survives a reload.
 */
export function useGatewayProgress(t: GatewayTransfer) {
  const query = useQuery({
    queryKey: ['gateway-progress', t.id, t.txHash, t.transferId, t.status === 'pending'],
    queryFn: () => fetchGatewayProgress(t),
    refetchInterval: (q) => (q.state.data && q.state.data.status !== 'pending' ? false : 6000),
    retry: 1,
  })

  const data = query.data
  useEffect(() => {
    if (!data) return
    patchGatewayTransfer(t.account, t.id, {
      status: data.status,
      error: data.status === 'failed' ? (data.error ?? t.error) : undefined,
      mintTx: data.mintTx ?? t.mintTx,
    })
  }, [data, t.account, t.id, t.error, t.mintTx])

  return query
}
