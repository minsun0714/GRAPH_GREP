'use client'
import type { ReactNode } from 'react'
import type { GraphAdapter, GraphNode } from '@/hooks/graph/contracts'
import { useConceptEditor } from '@/hooks/useConceptEditor'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
type NodeDetailPanelProps = {
  node: GraphNode
  sessionId: string
  adapter: GraphAdapter
  children?: ReactNode
  renderActions?: (edit: () => void, remove: () => void) => ReactNode
  menuOnly?: boolean
  embedded?: boolean
  onClose: () => void
}
export default function NodeDetailPanel({
  node,
  sessionId,
  adapter,
  onClose,
  embedded = false,
  menuOnly = false,
  renderActions,
  children,
}: NodeDetailPanelProps) {
  const { dialogRef, ...editor } = useConceptEditor(node, sessionId, adapter, onClose)
  const deleting = editor.mode === 'delete'
  let submitLabel = deleting ? '모든 세션에서 삭제' : '모든 세션에 저장'
  if (editor.busy) submitLabel = '처리 중…'
  return (
    <section
      aria-label="선택한 개념"
      className={
        menuOnly
          ? 'relative'
          : embedded
            ? 'min-w-0'
            : 'border-gg-border bg-gg-surface max-h-[45%] shrink-0 overflow-y-auto border-t p-5'
      }
    >
      {!embedded && !menuOnly && (
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-lg font-semibold wrap-anywhere">{node.name}</h3>
          <Button variant="quiet" onClick={onClose} className="shrink-0">
            선택 닫기
          </Button>
        </div>
      )}
      {!menuOnly && (
        <p
          className={
            menuOnly
              ? 'relative'
              : embedded
                ? 'text-base leading-7 wrap-anywhere whitespace-pre-wrap'
                : 'mt-2 text-sm leading-6 wrap-anywhere whitespace-pre-wrap'
          }
        >
          {node.description || '등록된 개념 설명이 없어요.'}
        </p>
      )}
      {!embedded && !menuOnly && (
        <p className="text-gg-muted mt-3 text-sm">
          {node.wikiTarget
            ? '연결된 위키가 있어요. 그래프에서 개념을 선택하면 바로 읽을 수 있어요.'
            : '아직 작성된 위키가 없어요.'}
        </p>
      )}
      {!menuOnly && editor.detail && (
        <p className="text-gg-muted mt-2 text-xs">출처 {editor.detail.sources.length}개</p>
      )}
      <ErrorToast error={!editor.mode ? editor.error : null} />
      {!editor.mode && editor.error && (
        <div className="mt-3">
          <Button variant="quiet" onClick={editor.handleReload}>
            개념 다시 불러오기
          </Button>
        </div>
      )}
      {children}
      {renderActions ? (
        renderActions(
          () => editor.handleOpen('edit'),
          () => editor.handleOpen('delete')
        )
      ) : menuOnly ? (
        <details
          className="relative"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
            }
          }}
        >
          <summary
            aria-label="개념 메뉴"
            title="개념 메뉴"
            className="text-gg-muted hover:bg-gg-surface-raised flex size-10 cursor-pointer list-none items-center justify-center rounded-lg [&::-webkit-details-marker]:hidden"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="1.7" />
              <circle cx="12" cy="12" r="1.7" />
              <circle cx="12" cy="19" r="1.7" />
            </svg>
          </summary>
          <div className="border-gg-border bg-gg-surface absolute top-full right-0 z-10 w-36 rounded-lg border p-1">
            <Button variant="quiet" className="w-full" onClick={() => editor.handleOpen('edit')}>
              개념 수정
            </Button>
            <Button variant="quiet" className="w-full" onClick={() => editor.handleOpen('delete')}>
              지식 삭제
            </Button>
          </div>
        </details>
      ) : (
        <div
          className={
            embedded
              ? 'border-gg-border mt-8 flex flex-wrap gap-1 border-t pt-3'
              : 'mt-3 flex gap-2'
          }
        >
          <Button variant="quiet" onClick={() => editor.handleOpen('edit')}>
            개념 수정
          </Button>
          <Button variant="quiet" onClick={() => editor.handleOpen('delete')}>
            지식 삭제
          </Button>
        </div>
      )}
      <dialog
        ref={dialogRef}
        onClose={(event) => event.stopPropagation()}
        aria-labelledby="concept-dialog-title"
        aria-describedby="concept-dialog-impact"
        onCancel={(event) => {
          event.stopPropagation()
          event.preventDefault()
          editor.handleClose()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.handleClose()
        }}
        className="text-gg-text bg-gg-surface m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl p-6 shadow-xl backdrop:bg-black/30"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void editor.handleSubmit()
          }}
        >
          <h2 id="concept-dialog-title" className="text-xl font-semibold">
            {deleting ? '이 지식을 삭제할까요?' : '개념 수정'}
          </h2>
          <p id="concept-dialog-impact" className="text-gg-muted mt-3 text-sm leading-6">
            {deleting
              ? '이 대화에서만 숨기는 것이 아니에요. 모든 세션의 개념 연결, 관계, 해당 위키와 출처가 삭제돼요. 되돌릴 수 없어요.'
              : '개념명과 설명은 이 개념을 사용하는 모든 세션과 전체 그래프에 반영돼요.'}
          </p>
          {!deleting && (
            <div className="mt-5 space-y-4">
              <label className="block text-sm">
                개념명
                <input
                  autoFocus
                  value={editor.name}
                  onChange={(event) => editor.handleName(event.target.value)}
                  disabled={editor.busy}
                  className="border-gg-border mt-2 w-full rounded-lg border p-3"
                />
              </label>
              <label className="block text-sm">
                설명
                <textarea
                  rows={4}
                  value={editor.description}
                  onChange={(event) => editor.handleDescription(event.target.value)}
                  disabled={editor.busy}
                  className="border-gg-border mt-2 w-full rounded-lg border p-3"
                />
              </label>
              <p className="text-gg-muted text-xs">개념명 1–100자 · 설명 최대 2,000자</p>
            </div>
          )}
          <label className="mt-5 flex items-start gap-3 text-sm leading-6">
            <input
              type="checkbox"
              checked={editor.confirmed}
              disabled={editor.busy}
              onChange={(event) => editor.handleConfirmed(event.target.checked)}
              className="mt-1 size-4 shrink-0"
            />
            모든 세션에 적용되는 것을 확인했어요.
          </label>
          <ErrorToast error={editor.error} />
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" disabled={editor.busy} onClick={editor.handleClose}>
              취소
            </Button>
            <Button type="submit" disabled={!editor.confirmed || editor.busy}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
