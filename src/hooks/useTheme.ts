import { useCallback, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'syncflow-theme'

const listeners = new Set<() => void>()

/** The theme that index.html applied before first paint. */
function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  // One frame without transitions, so switching never animates or shifts the layout.
  root.classList.add('no-theme-transition')
  root.dataset.theme = theme
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a1326' : '#eef3f9')
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage can be blocked (private mode); the theme still applies for this visit.
  }
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-theme-transition')))
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current, () => 'light')
  const toggle = useCallback(() => applyTheme(current() === 'dark' ? 'light' : 'dark'), [])
  return { theme, toggle, setTheme: applyTheme }
}
