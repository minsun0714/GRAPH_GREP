'use client'
import { useId } from 'react'
import type { Source } from '@/types/api'
import { useWikiSources } from '@/hooks/useWikiSources'

type WikiSourceButtonProps = { sources: Source[]; onSource: (source: Source) => void }
export default function WikiSourceButton({ sources, onSource }: WikiSourceButtonProps) {
  const id = useId()
  const { triggerRef, panelRef, containerRef, ...model } = useWikiSources(sources, onSource)
  const missing = model.unique.length === 0
  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) model.setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && model.open) {
          event.preventDefault()
          model.handleClose()
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={missing}
        aria-label={missing ? '원본 대화 없음' : '원본 대화 보기'}
        aria-describedby={missing ? `${id}-missing` : undefined}
        title={missing ? '원본 대화가 삭제되었거나 연결된 출처가 없어요.' : '원본 대화 보기'}
        aria-expanded={model.unique.length > 1 ? model.open : undefined}
        aria-controls={model.unique.length > 1 ? id : undefined}
        onClick={model.handleToggle}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 text-sm text-[var(--gg-muted)] hover:bg-[var(--gg-ground)] hover:text-[var(--gg-text)] disabled:opacity-50"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3.5-.7L4 20l1.2-4.5A8 8 0 1 1 20 11.5Z" />
        </svg>
      </button>
      {missing && (
        <span id={`${id}-missing`} className="sr-only">
          원본 대화가 삭제되었거나 연결된 출처가 없어요.
        </span>
      )}
      {model.open && (
        <div
          ref={panelRef}
          id={id}
          role="region"
          aria-label="원본 대화 선택"
          className="absolute top-full right-0 z-30 mt-1 max-h-80 w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-[var(--gg-border)] bg-white p-1 shadow-md"
        >
          {model.unique.map((source) => (
            <button
              key={source.sessionId}
              type="button"
              onClick={() => model.handleSelect(source)}
              className="min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm break-words hover:bg-[var(--gg-ground)] focus:bg-[var(--gg-ground)]"
            >
              {source.sessionTitle}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
