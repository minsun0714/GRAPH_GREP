'use client'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import type { GraphAdapter, GraphNode } from './graph/contracts'
import { conceptUpdateSchema } from './graph/contracts'
import { graphErrorMessage } from './graph/apiAdapter'

export function useConceptEditor(
  node: GraphNode,
  sessionId: string,
  adapter: GraphAdapter,
  onDeleted: () => void
) {
  const client = useQueryClient()
  const detailQuery = useQuery({
    queryKey: queryKeys.concept(node.id, sessionId),
    queryFn: ({ signal }) => adapter.concept(node.id, sessionId, signal),
  })
  const update = useMutation({
    mutationFn: (input: { name: string; description: string }) => adapter.update(node.id, input),
  })
  const remove = useMutation({ mutationFn: () => adapter.remove(node.id) })
  const [mode, setMode] = useState<'edit' | 'delete' | null>(null)
  const [name, setName] = useState(node.name)
  const [description, setDescription] = useState(node.description)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const alive = useRef(true)
  const lock = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    if (mode) dialogRef.current?.showModal()
    else dialogRef.current?.close()
  }, [mode])
  function handleOpen(next: 'edit' | 'delete') {
    setName(node.name)
    setDescription(node.description)
    setConfirmed(false)
    setError('')
    setMode(next)
  }
  function handleClose() {
    if (!lock.current) setMode(null)
  }
  async function handleSubmit() {
    if (!mode || !confirmed || lock.current) return
    const parsed = conceptUpdateSchema.safeParse({ name, description })
    if (mode === 'edit' && !parsed.success) {
      setError('개념명은 1–100자, 설명은 2,000자 이내로 입력해 주세요.')
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      if (mode === 'delete') await remove.mutateAsync()
      else if (parsed.success) {
        const updated = await update.mutateAsync(parsed.data)
        client.setQueryData(queryKeys.concept(node.id, sessionId), updated)
      }
      // Leave the deleted reader before refetching can unmount its action owner.
      if (mode === 'delete' && alive.current) {
        setMode(null)
        onDeleted()
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.graphs }),
        client.invalidateQueries({ queryKey: queryKeys.concepts }),
        client.invalidateQueries({ queryKey: ['wiki-concept', node.id] }),
        client.invalidateQueries({ queryKey: ['wiki', node.id] }),
        client.invalidateQueries({ queryKey: ['wiki-list'] }),
      ])
      if (alive.current) {
        setMode(null)
      }
    } catch (error) {
      if (alive.current) setError(graphErrorMessage(error))
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return {
    detail: detailQuery.data ?? null,
    mode,
    name,
    description,
    confirmed,
    busy,
    error: error || (detailQuery.error ? graphErrorMessage(detailQuery.error) : ''),
    dialogRef,
    handleOpen,
    handleClose,
    handleSubmit,
    handleName: setName,
    handleDescription: setDescription,
    handleConfirmed: setConfirmed,
    handleReload: () => {
      void detailQuery.refetch()
    },
  }
}
