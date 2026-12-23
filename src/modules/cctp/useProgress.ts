import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchCctpProgress } from './progress'
import { patchCctpTransfer, type CctpTransfer } from './store'

/**
 * Polls chain RPCs and Circle's attestation API for one CCTP transfer until it completes or
 * fails, and saves the confirmed outcome so the history survives a reload.
 */
export function useCctpProgress(t: CctpTransfer) {
  const query = useQuery({
    queryKey: ['cctp-progress', t.id, t.approveTx, t.burnTx, t.status === 'pending'],
    queryFn: () => fetchCctpProgress(t),
    // Keep polling until the onchain outcome is final.
    refetchInterval: (q) => (q.state.data && q.state.data.status !== 'pending' ? false : 6000),
    retry: 1,
  })

  const data = query.data
  useEffect(() => {
    if (!data) return
    patchCctpTransfer(t.account, t.id, {
      status: data.status,
      error: data.status === 'failed' ? (data.error ?? t.error) : undefined,
      burnTx: data.burnTx ?? t.burnTx,
      mintTx: data.mintTx ?? t.mintTx,
    })
  }, [data, t.account, t.id, t.error, t.burnTx, t.mintTx])

  return query
}
