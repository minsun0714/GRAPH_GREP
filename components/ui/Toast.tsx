'use client'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

type ToastKind = 'error' | 'info'
type ToastItem = { id: number; message: string; kind: ToastKind }

type ToastContextValue = {
  show: (message: string, kind?: ToastKind) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}

export function ErrorToast({ error }: { error: string | null | undefined }) {
  const { show } = useToast()
  useEffect(() => {
    if (error) show(error)
  }, [error, show])
  return null
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const show = useCallback((message: string, kind: ToastKind = 'error') => {
    const id = ++counter.current
    setToasts((prev) => [...prev, { id, message, kind }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }, [])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div
        aria-live="assertive"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className="bg-gg-toast pointer-events-auto flex items-center gap-3 rounded-xl px-5 py-3 text-sm font-medium text-white shadow-lg"
          >
            {t.kind === 'error' && (
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="size-4 shrink-0 text-red-400"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            )}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
