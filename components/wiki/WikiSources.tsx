'use client'
import type { Source } from '@/types/api'
type WikiSourcesProps = { sources: Source[]; onSource: (source: Source) => void }
export default function WikiSources({ sources, onSource }: WikiSourcesProps) {
  if (!sources.length)
    return (
      <p className="mt-4 text-sm text-[var(--gg-muted)]">
        출처 없음 · 원본 대화가 삭제되었거나 연결된 출처가 없어요.
      </p>
    )
  return (
    <ul aria-label="출처 대화" className="mt-4 flex flex-col items-start gap-1">
      {sources.map((source, index) => (
        <li key={`${source.sessionId}:${source.messageId}:${index}`}>
          <button
            onClick={() => onSource(source)}
            className="min-h-11 rounded px-1 text-left text-sm text-[var(--gg-accent)] underline underline-offset-4 hover:text-[var(--gg-accent-hover)]"
          >
            원본 대화: {source.sessionTitle}
          </button>
        </li>
      ))}
    </ul>
  )
}
