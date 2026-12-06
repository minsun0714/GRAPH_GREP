'use client'
import { createPortal } from 'react-dom'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

type ToastKind = 'error' | 'info'
type ToastAction = { label: string; onClick: () => void }
type ToastItem = { id: number; message: string; kind: ToastKind; action?: ToastAction }

type ToastContextValue = {
  show: (message: string, kind?: ToastKind, action?: ToastAction) => void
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
  const [host, setHost] = useState<Element | null>(null)
  useEffect(() => {
    const updateHost = () => {
      const dialogs = document.querySelectorAll('dialog[open]')
      setHost(dialogs.item(dialogs.length - 1) ?? document.body)
    }
    updateHost()
    const observer = new MutationObserver(updateHost)
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open'],
    })
    return () => observer.disconnect()
  }, [])

  const dismiss = useCallback(
    (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)),
    []
  )
  const show = useCallback((message: string, kind: ToastKind = 'error', action?: ToastAction) => {
    const id = ++counter.current
    setToasts((prev) => [...prev, { id, message, kind, action }])
  }, [])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {host &&
        createPortal(
          <div
            aria-live="polite"
            aria-atomic="false"
            className={`gg-system pointer-events-none fixed left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2 ${host.tagName === 'DIALOG' ? 'bottom-24' : 'bottom-6'}`}
          >
            {toasts.map((t) => (
              <ToastMessage key={t.id} item={t} dismiss={dismiss} />
            ))}
          </div>,
          host
        )}
    </ToastContext.Provider>
  )
}

function ToastMessage({ item, dismiss }: { item: ToastItem; dismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => dismiss(item.id), item.action ? 10000 : 4000)
    return () => clearTimeout(timer)
  }, [item.id, item.action, dismiss, paused])
  return (
    <div
      role={item.kind === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      className="bg-gg-toast pointer-events-auto flex max-w-full items-center gap-3 rounded-xl px-5 py-2 text-sm font-medium text-white shadow-lg"
    >
      {item.kind === 'error' && (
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
      <span className="min-w-0 py-1 break-words">{item.message}</span>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action!.onClick()
            dismiss(item.id)
          }}
          className="min-h-11 shrink-0 rounded-md px-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {item.action.label}
        </button>
      )}
    </div>
  )
}
