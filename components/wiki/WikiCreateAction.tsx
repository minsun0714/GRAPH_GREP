'use client'
import Button from '@/components/ui/Button'
import { useWikiCreateAction } from '@/hooks/useWikiCreateAction'
import type { WikiSelection } from '@/hooks/wiki/contracts'
type WikiCreateActionProps = { selection: WikiSelection }
export default function WikiCreateAction({ selection }: WikiCreateActionProps) {
  const model = useWikiCreateAction(selection)
  let label = '위키 만들기'
  if (model.failed) label = '위키 다시 시도'
  if (model.ongoing) label = '작성 중인 위키 열기'
  return (
    <div className="py-2">
      <Button disabled={model.busy && !model.ongoing} onClick={() => void model.handleCreate()}>
        {label}
      </Button>
      {model.error && (
        <p role="alert" className="mt-2 text-sm text-[var(--gg-muted)]">
          {model.error}
        </p>
      )}
    </div>
  )
}
