'use client'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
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
      <ErrorToast error={model.error} />
    </div>
  )
}
