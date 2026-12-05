'use client'
import Link from 'next/link'
import type { Session } from '@/types/api'
import Button from '@/components/ui/Button'
import ChatIcon from '@/components/chat/ChatIcon'
import { useSessionActions } from '@/hooks/useSessionActions'

type SessionSidebarProps = {
  sessions: Session[]
  currentId: string | null
  cursor: string | null
  loading: boolean
  error: string
  onNew: () => void
  onSelect: () => void
  onDeleted: (id: string) => void
  refresh: () => Promise<void>
  loadMore: () => Promise<void>
  rename: (id: string, title: string) => Promise<Session>
  remove: (id: string) => Promise<void>
}
export default function SessionSidebar(props: SessionSidebarProps) {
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
      <div className="px-4">
        <Button variant="secondary" className="w-full justify-start" onClick={props.onNew}>
          <ChatIcon name="plus" />새 대화 시작
        </Button>
      </div>
      <nav aria-label="최근 대화" className="mt-8 min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        <h2 className="mb-3 px-2 text-xs font-semibold text-[var(--gg-muted)]">최근 대화</h2>
        {props.loading && !props.sessions.length && (
          <p role="status" className="px-2 text-sm text-[var(--gg-muted)]">
            대화를 불러오고 있어요…
          </p>
        )}
        {!props.loading && !props.error && !props.sessions.length && (
          <p className="px-2 text-sm leading-6 text-[var(--gg-muted)]">
            첫 질문을 보내면
            <br />
            이곳에 대화가 쌓여요.
          </p>
        )}
        <ul className="space-y-1">
          {props.sessions.map((session) => (
            <li
              key={session.id}
              className={`group rounded-lg ${props.currentId === session.id ? 'bg-[var(--gg-selection)]' : 'hover:bg-white'}`}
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
                    <span className="mt-1 block text-xs font-normal text-[var(--gg-muted)]">
                      답변 생성 중
                    </span>
                  )}
                </Link>
                <Button
                  variant="quiet"
                  className="min-h-10 px-2"
                  aria-label={`${session.title} 제목 변경`}
                  onClick={() => handleOpen(session, 'rename')}
                >
                  <ChatIcon name="edit" className="size-4" />
                </Button>
                <Button
                  variant="quiet"
                  className="min-h-10 px-2"
                  aria-label={`${session.title} 삭제`}
                  onClick={() => handleOpen(session, 'delete')}
                >
                  <ChatIcon name="delete" className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {props.error && (
          <div className="mt-3 px-2">
            <p role="alert" className="text-sm leading-6 text-[#a33c36]">
              {props.error}
            </p>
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
      <dialog
        ref={dialogRef}
        aria-labelledby="session-action-title"
        aria-describedby="session-action-description"
        onCancel={(event) => {
          event.preventDefault()
          handleClose()
        }}
        className="gg-system gg-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-[var(--gg-text)] backdrop:bg-black/30"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleConfirm()
          }}
        >
          <h2 id="session-action-title" className="text-xl font-semibold">
            {target?.action === 'delete' ? '이 대화를 삭제할까요?' : '대화 제목 변경'}
          </h2>
          <p
            id="session-action-description"
            className="mt-3 text-sm leading-6 text-[var(--gg-muted)]"
          >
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
                className="mt-2 w-full rounded-lg border border-[var(--gg-border)] px-3 py-3"
              />
            </label>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-[#a33c36]">
              {error}
            </p>
          )}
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
              className={target?.action === 'delete' ? 'bg-[#a33c36] hover:bg-[#86312c]' : ''}
            >
              {saving ? '처리 중…' : '확인'}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  )
}
