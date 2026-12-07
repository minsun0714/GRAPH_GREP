'use client'
import Link from 'next/link'
import { useId } from 'react'
import type { Session } from '@/types/api'
import Button from '@/components/ui/Button'
import SessionMenu from './SessionMenu'
import { ErrorToast } from '@/components/ui/Toast'
import { useSessionActions } from '@/hooks/useSessionActions'

type SessionSidebarProps = {
  actionsOnly?: boolean
  sessions: Session[]
  currentId: string | null
  cursor: string | null
  loading: boolean
  error: string
  onSelect: () => void
  onDeleted: (id: string) => void
  refresh: () => Promise<void>
  loadMore: () => Promise<void>
  rename: (id: string, title: string) => Promise<Session>
  remove: (id: string) => Promise<void>
}
export default function SessionSidebar(props: SessionSidebarProps) {
  const id = useId()
  const current = props.sessions.find((session) => session.id === props.currentId)
  const {
    dialogRef,
    target,
    title,
    setTitle,
    error,
    saving,
    handleOpen,
    handleClose,
    handleConfirm,
  } = useSessionActions(props)
  return (
    <>
      {props.actionsOnly ? (
        current && (
          <SessionMenu title={current.title} onAction={(action) => handleOpen(current, action)} />
        )
      ) : (
        <nav aria-label="최근 대화" className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          {props.loading && !props.sessions.length && (
            <ul aria-label="대화를 불러오고 있어요…" aria-busy="true" className="space-y-1">
              {Array.from({ length: 6 }).map((_, i) => (
                <li key={i} className="rounded-lg px-2 py-3">
                  <div
                    className="bg-gg-border h-3.5 rounded-full motion-safe:animate-pulse"
                    style={{ width: `${[72, 55, 85, 60, 78, 50][i]}%` }}
                  />
                </li>
              ))}
            </ul>
          )}
          {!props.loading && !props.error && !props.sessions.length && (
            <p className="text-gg-muted px-2 text-sm leading-6">
              첫 질문을 보내면
              <br />
              이곳에 대화가 쌓여요.
            </p>
          )}
          <ul className="space-y-1">
            {props.sessions.map((session) => (
              <li
                key={session.id}
                className={`group rounded-lg ${props.currentId === session.id ? 'bg-gg-selection' : 'hover:bg-gg-surface'}`}
              >
                <div className="flex items-center gap-1 pl-2">
                  <Link
                    href={`/chat/${encodeURIComponent(session.id)}`}
                    prefetch={false}
                    onClick={props.onSelect}
                    aria-current={props.currentId === session.id ? 'page' : undefined}
                    className="min-w-0 flex-1 py-3 text-sm font-medium"
                  >
                    <span className="block truncate">{session.title}</span>
                    {session.activeGenerationId && (
                      <span className="text-gg-muted mt-1 block text-xs font-normal">
                        답변 생성 중
                      </span>
                    )}
                  </Link>
                  <SessionMenu
                    title={session.title}
                    onAction={(action) => handleOpen(session, action)}
                  />
                </div>
              </li>
            ))}
          </ul>
          <ErrorToast error={props.error} />
          {props.error && (
            <div className="mt-3 px-2">
              <Button variant="quiet" onClick={() => void props.refresh()}>
                목록 다시 불러오기
              </Button>
            </div>
          )}
          {props.cursor && (
            <Button
              variant="quiet"
              disabled={props.loading}
              onClick={() => void props.loadMore()}
              className="mt-4 w-full"
            >
              {props.loading ? '불러오는 중…' : '대화 더 보기'}
            </Button>
          )}
        </nav>
      )}
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onCancel={(event) => {
          event.preventDefault()
          handleClose()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose()
        }}
        className="gg-system gg-dialog text-gg-text bg-gg-surface m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-6 backdrop:bg-black/30"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleConfirm()
          }}
        >
          <h2 id={`${id}-title`} className="text-xl font-semibold">
            {target?.action === 'delete' ? '이 대화를 삭제할까요?' : '대화 제목 변경'}
          </h2>
          <p id={`${id}-description`} className="text-gg-muted mt-3 text-sm leading-6">
            {target?.action === 'delete'
              ? '대화의 질문과 답변이 삭제되고, 생성 중인 답변도 중단돼요. 삭제한 대화는 되돌릴 수 없어요.'
              : '다시 찾기 쉬운 제목을 붙여 주세요. 직접 바꾼 제목은 자동으로 변경되지 않아요.'}
          </p>
          {target?.action === 'rename' && (
            <label className="mt-5 block text-sm font-medium">
              제목
              <input
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                disabled={saving}
                className="border-gg-border mt-2 w-full rounded-lg border px-3 py-3"
              />
            </label>
          )}
          <ErrorToast error={error} />
          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              autoFocus={target?.action === 'delete'}
              disabled={saving}
              onClick={handleClose}
            >
              취소
            </Button>
            <Button
              disabled={saving}
              type="submit"
              className={target?.action === 'delete' ? 'bg-gg-error hover:bg-gg-error/85' : ''}
            >
              {saving ? '처리 중…' : '확인'}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  )
}
