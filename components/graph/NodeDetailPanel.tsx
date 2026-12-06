'use client'
import type { GraphAdapter, GraphNode } from '@/hooks/graph/contracts'
import { useConceptEditor } from '@/hooks/useConceptEditor'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
type NodeDetailPanelProps = {
  node: GraphNode
  sessionId: string
  adapter: GraphAdapter
  onClose: () => void
}
export default function NodeDetailPanel({
  node,
  sessionId,
  adapter,
  onClose,
}: NodeDetailPanelProps) {
  const { dialogRef, ...editor } = useConceptEditor(node, sessionId, adapter, onClose)
  const deleting = editor.mode === 'delete'
  let submitLabel = deleting ? '모든 세션에서 삭제' : '모든 세션에 저장'
  if (editor.busy) submitLabel = '처리 중…'
  return (
    <section
      aria-label="선택한 개념"
      className="max-h-[45%] shrink-0 overflow-y-auto border-t border-[var(--gg-border)] bg-white p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-lg font-semibold wrap-anywhere">{node.name}</h3>
        <Button variant="quiet" onClick={onClose} className="shrink-0">
          선택 닫기
        </Button>
      </div>
      <p className="mt-2 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
        {node.description || '등록된 개념 설명이 없어요.'}
      </p>
      <p className="mt-3 text-sm text-[var(--gg-muted)]">
        {node.wikiTarget
          ? '연결된 위키가 있어요. 그래프에서 개념을 선택하면 바로 읽을 수 있어요.'
          : '아직 작성된 위키가 없어요.'}
      </p>
      {editor.detail && (
        <p className="mt-2 text-xs text-[var(--gg-muted)]">
          연결된 출처 {editor.detail.sources.length}개
        </p>
      )}
      <ErrorToast error={!editor.mode ? editor.error : null} />
      {!editor.mode && editor.error && (
        <div className="mt-3">
          <Button variant="quiet" onClick={editor.handleReload}>
            개념 다시 불러오기
          </Button>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="quiet" onClick={() => editor.handleOpen('edit')}>
          개념 수정
        </Button>
        <Button variant="quiet" onClick={() => editor.handleOpen('delete')}>
          개념 삭제
        </Button>
      </div>
      <dialog
        ref={dialogRef}
        aria-labelledby="concept-dialog-title"
        aria-describedby="concept-dialog-impact"
        onCancel={(event) => {
          event.preventDefault()
          editor.handleClose()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.handleClose()
        }}
        className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-6 text-[var(--gg-text)] shadow-xl backdrop:bg-black/30"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void editor.handleSubmit()
          }}
        >
          <h2 id="concept-dialog-title" className="text-xl font-semibold">
            {deleting ? '모든 대화에서 이 개념을 삭제할까요?' : '개념 수정'}
          </h2>
          <p id="concept-dialog-impact" className="mt-3 text-sm leading-6 text-[var(--gg-muted)]">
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
                  className="mt-2 w-full rounded-lg border border-[var(--gg-border)] p-3"
                />
              </label>
              <label className="block text-sm">
                설명
                <textarea
                  rows={4}
                  value={editor.description}
                  onChange={(event) => editor.handleDescription(event.target.value)}
                  disabled={editor.busy}
                  className="mt-2 w-full rounded-lg border border-[var(--gg-border)] p-3"
                />
              </label>
              <p className="text-xs text-[var(--gg-muted)]">개념명 1–100자 · 설명 최대 2,000자</p>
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
