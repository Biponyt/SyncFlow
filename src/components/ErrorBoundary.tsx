import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Shows a recoverable message instead of a blank page when a component throws while rendering. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SyncFlow render error:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="display text-2xl font-bold">Something went wrong</p>
        <p className="text-pretty text-sm text-[var(--muted)]">
          SyncFlow hit an unexpected error while loading. Your funds are not affected. Reload to try again.
        </p>
        <p className="mono max-w-full break-words rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-[var(--ink-2)]">
          {this.state.error.message}
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}
