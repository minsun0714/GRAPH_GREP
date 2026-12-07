'use client'
import { useId } from 'react'
import type { Source } from '@/types/api'

type WikiSourceChoicesProps = {
  sources: Source[]
  value: string
  disabled: boolean
  onChange: (value: string) => void
}
export default function WikiSourceChoices({
  sources,
  value,
  disabled,
  onChange,
}: WikiSourceChoicesProps) {
  const name = useId()
  const unique = [...new Map(sources.map((source) => [source.sessionId, source])).values()]
  const choices = [{ sessionId: '', sessionTitle: '기본 문단 보기' }, ...unique]
  return (
    <fieldset disabled={disabled}>
      <legend className="text-gg-muted mb-2 text-sm font-medium">출처 대화</legend>
      <div className="border-gg-border max-h-[40dvh] space-y-1 overflow-y-auto rounded-xl border p-1">
        {choices.map((choice) => (
          <label
            key={choice.sessionId}
            className="hover:bg-gg-surface-raised has-checked:bg-gg-selection has-checked:text-gg-accent has-focus-visible:outline-gg-accent flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm leading-6 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2"
          >
            <input
              type="radio"
              name={name}
              value={choice.sessionId}
              checked={value === choice.sessionId}
              onChange={() => onChange(choice.sessionId)}
              className="accent-gg-accent size-4 shrink-0"
            />
            <span className="min-w-0 break-words">{choice.sessionTitle}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
