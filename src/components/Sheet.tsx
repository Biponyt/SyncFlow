import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Blocks closing while a wallet prompt or confirmation is in flight. */
  locked?: boolean
}

export function Sheet({ open, onClose, title, children, locked }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, locked, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !locked && onClose()}
        >
          <div className="absolute inset-0 bg-[#0d1b2f]/30 backdrop-blur-sm" />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative max-h-[92dvh] w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl"
            style={{
              background: 'rgba(255,255,255,0.94)',
              backdropFilter: 'blur(40px) saturate(200%)',
              WebkitBackdropFilter: 'blur(40px) saturate(200%)',
              boxShadow: '0 24px 64px -16px rgba(18,45,69,0.35)',
            }}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <h2 className="display text-lg font-semibold">{title}</h2>
              <button
                type="button"
                aria-label="Close"
                disabled={locked}
                onClick={onClose}
                className="flex size-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-black/5 disabled:opacity-30"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[calc(92dvh-4.5rem)] overflow-y-auto px-5 pb-6 pt-1">{children}</div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
