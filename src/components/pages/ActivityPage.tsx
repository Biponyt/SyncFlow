import { History } from '../History'
import { NetworkStatusCard } from '../NetworkStatusCard'

/** Full transaction history, including pending and failed payments started in this browser. */
export function ActivityPage() {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <History variant="full" />
      <NetworkStatusCard />
    </div>
  )
}
