import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchProgress } from '@/lib/transferProgress'
import { patchTransfer, type Transfer } from '@/lib/transferStore'

/**
 * Polls chain RPCs and Circle's APIs for one transfer until it completes or fails,
 * and saves the confirmed outcome so the history survives a reload.
 */
export function useTransferProgress(t: Transfer) {
  const query = useQuery({
    queryKey: ['transfer-progress', t.id, t.burnTx, t.depositTx, t.transferId, t.approveTx, t.status === 'pending'],
    queryFn: () => fetchProgress(t),
    // Keep polling until the onchain outcome is final.
    refetchInterval: (q) => (q.state.data && q.state.data.status !== 'pending' ? false : 6000),
    retry: 1,
  })

  const data = query.data
  useEffect(() => {
    if (!data) return
    patchTransfer(t.account, t.id, {
      status: data.status,
      error: data.status === 'failed' ? (data.error ?? t.error) : undefined,
      burnTx: data.burnTx ?? t.burnTx,
      mintTx: data.mintTx ?? t.mintTx,
    })
  }, [data, t.account, t.id, t.error, t.burnTx, t.mintTx])

  return query
}
