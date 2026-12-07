'use client'
import { useId } from 'react'
import { useWikiActions } from '@/hooks/useWikiActions'
import type { WikiAdapter, WikiSelection } from '@/hooks/wiki/contracts'
import type { Source } from '@/types/api'
import Button from '@/components/ui/Button'
import Select from '@/components/ui/Select'
import WikiSourceChoices from './WikiSourceChoices'
import { ErrorToast } from '@/components/ui/Toast'
type WikiActionsProps = {
  adapter: WikiAdapter
  selection: WikiSelection
  sources: Source[]
  busy: boolean
  onEditConcept?: () => void
  onDeleteConcept?: () => void
  title: string
}
export default function WikiActions({
  adapter,
  selection,
  sources,
  busy,
  title,
  onEditConcept,
  onDeleteConcept,
}: WikiActionsProps) {
  const { triggerRef, menuRef, setDialogElement, ...actions } = useWikiActions(adapter, selection)
  const titleId = useId()
  let heading = '다른 대화 기준으로 읽기'
  let confirm = '관련 문단 보기'
  if (actions.action === 'update') {
    heading = '대화로 내용 보완하기'
    confirm = '보완하기'
  }
  if (actions.action === 'delete') {
    heading = '위키를 삭제할까요?'
    confirm = '위키 삭제'
  }
  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        title="위키 메뉴"
        aria-label="위키 메뉴"
        aria-haspopup="menu"
        aria-expanded={actions.menuOpen}
        onClick={actions.handleToggle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !actions.menuOpen) {
            event.preventDefault()
            actions.handleToggle()
          }
        }}
        className="text-gg-muted hover:bg-gg-surface-raised flex size-11 items-center justify-center rounded-lg"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="12" cy="19" r="1.7" />
        </svg>
      </button>
      {actions.menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="위키 메뉴"
          onKeyDown={actions.handleMenuKey}
          className="border-gg-border bg-gg-surface absolute top-full right-0 z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border p-1 text-sm"
        >
          <button
            role="menuitem"
            className="hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left"
            onClick={() => actions.handleAction('read')}
          >
            다른 대화 기준으로 읽기
          </button>
          <button
            role="menuitem"
            disabled={busy}
            className="hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left disabled:opacity-50"
            onClick={() => actions.handleAction('update')}
          >
            대화로 내용 보완하기
          </button>
          {onEditConcept && (
            <button
              role="menuitem"
              className="hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left"
              onClick={() => {
                actions.handleDismissMenu()
                onEditConcept()
              }}
            >
              개념 수정
            </button>
          )}
          {onDeleteConcept && (
            <button
              role="menuitem"
              className="hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left"
              onClick={() => {
                actions.handleDismissMenu()
                onDeleteConcept()
              }}
            >
              지식 삭제
            </button>
          )}
          <div role="separator" className="border-gg-border my-1 border-t" />
          {!onDeleteConcept && (
            <button
              role="menuitem"
              disabled={busy}
              className="text-gg-error hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left disabled:opacity-50"
              onClick={() => actions.handleAction('delete')}
            >
              위키 삭제
            </button>
          )}
        </div>
      )}
      <dialog
        ref={setDialogElement}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault()
          actions.handleClose()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) actions.handleClose()
        }}
        className="border-gg-border text-gg-text bg-gg-surface m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border p-6 backdrop:bg-black/30"
      >
        <h2 id={titleId} className="text-xl font-semibold">
          {heading}
        </h2>
        {actions.action === 'delete' ? (
          <p className="mt-4 text-sm leading-7">
            ‘{title}’의 본문과 출처 연결을 삭제해요. 개념과 그래프, 원본 대화는 남아요. 삭제는
            되돌릴 수 없어요.
          </p>
        ) : (
          <div className="mt-5">
            {actions.action === 'read' && (
              <WikiSourceChoices
                sources={sources}
                value={actions.sourceId}
                disabled={actions.pending}
                onChange={actions.setSourceId}
              />
            )}
            {actions.action !== 'read' &&
              (sources.length ? (
                <Select
                  portalContainer={actions.dialogElement}
                  label="출처 대화"
                  value={actions.sourceId}
                  onValueChange={actions.setSourceId}
                  options={sources.map((source) => ({
                    value: source.sessionId,
                    label: source.sessionTitle,
                  }))}
                  placeholder="대화를 선택해 주세요"
                  disabled={actions.pending}
                />
              ) : (
                <p className="text-gg-muted text-sm leading-7">남아 있는 출처 대화가 없어요.</p>
              ))}
            <p className="text-gg-muted mt-3 text-sm leading-6">
              {actions.action === 'read'
                ? '선택한 대화와 관련된 문단으로 이동해요. 내용은 바뀌지 않아요.'
                : '선택한 대화를 바탕으로 기존 위키 내용을 보완해요.'}
            </p>
          </div>
        )}
        <ErrorToast error={actions.error} />
        <div className="mt-6 flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={actions.pending}
            onClick={actions.handleClose}
            autoFocus
          >
            취소
          </Button>
          <Button
            disabled={
              actions.pending ||
              (actions.action === 'update' && (!actions.sourceId || busy || !sources.length))
            }
            onClick={() => void actions.handleConfirm()}
          >
            {actions.pending ? '처리 중…' : confirm}
          </Button>
        </div>
      </dialog>
    </div>
  )
}
