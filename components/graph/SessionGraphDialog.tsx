'use client'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import type { ConceptSelection } from '@/hooks/graph/contracts'
import type { GraphView } from '@/hooks/graph/layout'
import Button from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import ChatIcon from '@/components/chat/ChatIcon'
import SessionGraph from './SessionGraph'
import ConceptCard from './ConceptCard'
import { wikiJobSchema, type WikiJob } from '@/hooks/wiki/contracts'
import { useRouter } from 'next/navigation'
import { wikiHref } from '@/hooks/wiki/navigation'
import { readStored, writeStored } from '@/hooks/chat/storage'
import { graphReturnKey, graphReturnSchema } from '@/hooks/graph/returnState'
import { registerBatch, type BatchJobEntry } from '@/hooks/wiki/completions'

export default function SessionGraphDialog({
  sessionId,
  title,
  refreshKey,
  canExtract,
}: {
  sessionId: string
  title: string
  refreshKey: string
  canExtract: boolean
}) {
  const client = useQueryClient()
  const router = useRouter()
  const canvas = useRef<HTMLDivElement>(null)
  const { show: showToast } = useToast()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const lock = useRef(false)
  const backdropDown = useRef(false)
  const [open, setOpen] = useState(false)
  const [visited, setVisited] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState<'knowledge' | null>(null)
  const [selectionIds, setChosen] = useState<string[]>([])
  const [wiki, setWiki] = useState<ConceptSelection | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<GraphView | undefined>(undefined)
  const graph = useQuery({
    queryKey: queryKeys.graph(sessionId),
    queryFn: ({ signal }) => graphApiAdapter.graph(sessionId, signal),
    refetchInterval: (q) =>
      open &&
      (q.state.data?.extractions.some((e) => ['pending', 'running'].includes(e.status)) ||
        q.state.data?.nodes.some((node) =>
          ['pending', 'running'].includes(node.knowledgeStatus ?? '')
        ))
        ? 2000
        : false,
  })
  const disabledReasons = Object.fromEntries(
    (graph.data?.nodes ?? []).flatMap((node) => {
      const reason = mode && node.saved ? '내 지식에 추가됨' : ''
      return reason ? [[node.id, reason]] : []
    })
  )
  const chosen = selectionIds.filter(
    (id) => graph.data?.nodes.some((node) => node.id === id) && !disabledReasons[id]
  )
  const savedIds = new Set(graph.data?.nodes.filter((node) => node.saved).map((node) => node.id))
  const newLinks =
    graph.data?.edges.filter(
      (edge) => !edge.saved && savedIds.has(edge.source) && savedIds.has(edge.target)
    ).length ?? 0
  function startMode(next: 'knowledge' | null) {
    setWiki(null)
    setChosen([])
    setError('')
    setMode(next)
  }
  useEffect(() => {
    void client.invalidateQueries({ queryKey: queryKeys.graph(sessionId) })
  }, [client, sessionId, refreshKey])
  useEffect(() => {
    const saved = readStored(graphReturnKey(sessionId), graphReturnSchema)
    if (!saved) return
    const frame = requestAnimationFrame(() => {
      setChosen(saved.chosen)
      setView(saved.view)
      setVisited(true)
      setOpen(true)
      setWiki(null)
      writeStored(graphReturnKey(sessionId), null)
    })
    return () => cancelAnimationFrame(frame)
  }, [sessionId])
  function openWiki(selection: ConceptSelection) {
    const saved = { chosen, view }
    writeStored(graphReturnKey(sessionId), saved)
    setWiki(null)
    setOpen(false)
    dialog.current?.close()
    router.push(wikiHref(selection, `/chat/${sessionId}?graph=1`), { scroll: false })
  }
  const hasResult = Boolean(graph.data?.extractions.length || graph.data?.nodes.length)
  const pending = graph.data?.extractions.some((e) => ['pending', 'running'].includes(e.status))
  useEffect(() => {
    if (open) {
      if (!dialog.current?.open) dialog.current?.showModal()
    } else if (dialog.current?.open) dialog.current.close()
  }, [open])
  function close() {
    setWiki(null)
    setOpen(false)
    trigger.current?.focus()
  }
  async function extract() {
    if (lock.current) return
    lock.current = true
    setRequesting(true)
    setError('')
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/graph/extract`, {
        method: 'POST',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? '대화를 정리하지 못했어요.')
      if (!result.data.registeredCount) showToast('새로 반영할 답변이 없어요.', 'info')
      await client.invalidateQueries({ queryKey: queryKeys.graph(sessionId) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '다시 시도해 주세요.')
    } finally {
      lock.current = false
      setRequesting(false)
    }
  }
  async function show() {
    setVisited(true)
    setOpen(true)
    if (!hasResult && canExtract && !graph.isPending && !graph.isError) await extract()
  }
  async function save(ids = chosen) {
    if (saving || (!ids.length && !newLinks)) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch(
        `/api/sessions/${encodeURIComponent(sessionId)}/graph/selection`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conceptIds: ids }),
        }
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? '추가하지 못했어요.')
      const jobs = wikiJobSchema.array().parse(result.data.jobs ?? [])
      client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) => [
        ...new Map([...current, ...jobs].map((job) => [job.id, job])).values(),
      ])
      const nodeNameById = new Map(
        (graph.data?.nodes ?? []).map((n) => [n.id, n.name ?? '해당 개념'])
      )
      const batchId = crypto.randomUUID()
      const batchEntries: BatchJobEntry[] = jobs.map((job) => ({
        jobId: job.id,
        conceptId: job.conceptId,
        sessionId: job.sessionId,
      }))
      const conceptNames: Record<string, string> = {}
      for (const job of jobs)
        conceptNames[job.conceptId] = nodeNameById.get(job.conceptId) ?? '해당 개념'
      if (jobs.length > 0) registerBatch(client, batchId, batchEntries, conceptNames)
      for (const job of jobs) {
        client.setQueryData(['wiki-active-job', job.conceptId, job.sessionId], job)
        writeStored(`wiki-job:${job.conceptId}:${job.sessionId}`, job)
      }
      showToast(
        ids.length
          ? `${ids.length}개 개념을 내 지식에 추가했어요.${jobs.length ? ' 위키를 정리하고 있어요.' : ''}`
          : '새 연결을 반영했어요.',
        'info'
      )
      setChosen([])
      setMode(null)
      await client.invalidateQueries({ queryKey: queryKeys.graphs })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '다시 시도해 주세요.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => void show()}
        disabled={graph.isPending || (!hasResult && !canExtract)}
        className={`${!hasResult && !canExtract ? 'hidden md:inline-flex' : 'inline-flex'} border-gg-border text-gg-text hover:bg-gg-surface-raised bg-gg-surface mt-2 min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold disabled:opacity-45 md:mt-0 md:min-h-10 md:w-auto`}
        aria-haspopup="dialog"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4 md:hidden"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 6h4M7 9v6m10-6v6M10 18h4M4 3h6v6H4V3Zm10 0h6v6h-6V3ZM4 15h6v6H4v-6Zm10 0h6v6h-6v-6Z" />
        </svg>
        {hasResult ? '그래프 보기' : '대화 정리하기'}
        {hasResult && Boolean(graph.data?.unprocessedCount) && (
          <span className="text-gg-accent ml-2 text-xs">새 답변</span>
        )}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="session-graph-title"
        onKeyDownCapture={(event) => {
          const target = event.target as HTMLElement
          if (
            event.key === 'Escape' &&
            wiki &&
            !target.closest('details[open]') &&
            target.closest('dialog') === dialog.current
          ) {
            event.preventDefault()
            event.stopPropagation()
            const id = wiki.conceptId
            setWiki(null)
            requestAnimationFrame(() =>
              canvas.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus()
            )
          }
        }}
        onCancel={(event) => {
          event.preventDefault()
          if (wiki) {
            setWiki(null)
            canvas.current
              ?.querySelector<HTMLElement>(`[data-id="${CSS.escape(wiki.conceptId)}"]`)
              ?.focus()
          } else if (mode && !saving) startMode(null)
          else close()
        }}
        onClose={(event) => {
          if (event.target === event.currentTarget) setOpen(false)
        }}
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          backdropDown.current =
            event.target === event.currentTarget &&
            (event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom)
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          if (
            backdropDown.current &&
            event.target === event.currentTarget &&
            (event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom)
          )
            close()
          backdropDown.current = false
        }}
        className="gg-system text-gg-text bg-gg-surface m-auto h-[94dvh] max-h-none w-[96vw] max-w-none overflow-hidden rounded-xl p-0 shadow-2xl backdrop:bg-black/45 md:w-[92vw]"
      >
        <div className="flex h-full min-h-0 flex-col">
          <header className="border-gg-border flex shrink-0 items-center gap-2 border-b px-4 py-3 md:px-5">
            <h2
              id="session-graph-title"
              title={title}
              className="mr-auto min-w-0 flex-1 truncate text-lg font-semibold"
            >
              {title}
            </h2>
            {
              <>
                <Button
                  variant="quiet"
                  className="size-11 shrink-0 px-0"
                  aria-label={
                    requesting || pending
                      ? '대화 정리 중'
                      : hasResult
                        ? '새 대화 반영'
                        : '대화 정리하기'
                  }
                  title={hasResult ? '새 대화 반영' : '대화 정리하기'}
                  disabled={!canExtract || requesting || pending || saving}
                  onClick={() => void extract()}
                >
                  <ChatIcon
                    name="refresh"
                    className={`text-gg-text size-6 [stroke-width:2.2] ${requesting || pending ? 'motion-safe:animate-spin' : ''}`}
                  />
                </Button>
              </>
            }
            <Button
              variant="quiet"
              className="size-11 shrink-0 px-0"
              aria-label="그래프 닫기"
              title="닫기"
              onClick={close}
            >
              <ChatIcon name="close" className="text-gg-text size-6 [stroke-width:2.2]" />
            </Button>
          </header>
          {Boolean(graph.data?.nodes.length) && (
            <div className="bg-gg-canvas flex shrink-0 flex-wrap items-center justify-end gap-2 px-4 py-2 text-white/80">
              {!mode ? (
                <button
                  type="button"
                  aria-label="내 지식에 추가"
                  title="내 지식에 추가"
                  className="flex size-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  onClick={() => startMode('knowledge')}
                >
                  <ChatIcon name="plus" className="size-5" />
                </button>
              ) : (
                <>
                  <p className="mr-auto text-sm font-semibold">
                    내 지식으로 남길 개념을 선택하세요
                  </p>
                  <Button
                    variant="quiet"
                    className="text-white/70! hover:bg-white/10! hover:text-white!"
                    disabled={saving}
                    onClick={() =>
                      setChosen(
                        graph.data?.nodes
                          .filter((node) => !disabledReasons[node.id])
                          .map((node) => node.id) ?? []
                      )
                    }
                  >
                    전체 선택
                  </Button>
                </>
              )}
              {newLinks > 0 && !chosen.length && (
                <Button
                  variant="quiet"
                  className="text-white/70! hover:bg-white/10! hover:text-white!"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  새 연결 반영 · {newLinks}개
                </Button>
              )}
            </div>
          )}
          {error && (
            <div role="alert" className="text-gg-error px-5 py-3">
              {error}
              <Button
                variant="quiet"
                onClick={() => {
                  void graph.refetch()
                  setError('')
                }}
              >
                상태 다시 확인
              </Button>
            </div>
          )}
          <div
            ref={canvas}
            className="relative min-h-0 flex-1"
            onPointerDownCapture={(event) => {
              const target = event.target as HTMLElement
              if (!target.closest('.react-flow__node')) {
                setWiki(null)
              }
            }}
          >
            {visited && (
              <SessionGraph
                sessionId={sessionId}
                enabled={open}
                refreshKey={refreshKey}
                initialView={view}
                onViewChange={setView}
                onOpenWiki={(selection) => {
                  setWiki((current) =>
                    current?.conceptId === selection.conceptId ? null : selection
                  )
                }}
                detail={
                  wiki && graph.data?.nodes.find((node) => node.id === wiki.conceptId) ? (
                    <ConceptCard
                      key={wiki.conceptId}
                      node={graph.data.nodes.find((node) => node.id === wiki.conceptId)!}
                      sessionId={sessionId}
                      onClose={() => setWiki(null)}
                      onOpenWiki={() => openWiki(wiki)}
                      onAdd={() => save([wiki.conceptId])}
                      adding={saving}
                    />
                  ) : undefined
                }
                activeId={wiki?.conceptId}
                selectionIds={mode ? chosen : undefined}
                selectionDisabled={saving}
                disabledReasons={disabledReasons}
                onChoose={
                  mode
                    ? (id) =>
                        setChosen((ids) =>
                          ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
                        )
                    : undefined
                }
              />
            )}
          </div>
          {mode && (
            <footer
              aria-label="선택한 개념 추가"
              className="border-gg-border bg-gg-surface flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-3 md:px-5"
            >
              <span role="status" className="mr-auto text-sm font-semibold">
                {chosen.length}개 선택
              </span>
              <Button variant="quiet" disabled={saving} onClick={() => startMode(null)}>
                취소
              </Button>
              <Button disabled={saving || !chosen.length} onClick={() => void save()}>
                {saving ? '요청 중…' : `선택한 ${chosen.length}개 내 지식에 추가`}
              </Button>
            </footer>
          )}
        </div>
      </dialog>
    </>
  )
}
