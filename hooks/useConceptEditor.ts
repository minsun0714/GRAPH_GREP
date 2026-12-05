'use client'
import { useEffect, useRef, useState } from 'react'
import type { Concept, GraphAdapter, GraphNode } from './graph/contracts'
import { conceptUpdateSchema } from './graph/contracts'
import { graphErrorMessage } from './graph/apiAdapter'
import { notifyGraphChanged } from './graph/controller'

export function useConceptEditor(
  node: GraphNode,
  sessionId: string,
  adapter: GraphAdapter,
  onDeleted: () => void
) {
  const [detail, setDetail] = useState<Concept | null>(null)
  const [mode, setMode] = useState<'edit' | 'delete' | null>(null)
  const [name, setName] = useState(node.name)
  const [description, setDescription] = useState(node.description)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const alive = useRef(true)
  const lock = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    alive.current = true
    const request = new AbortController()
    async function load() {
      try {
        const result = await adapter.concept(node.id, sessionId, request.signal)
        if (!request.signal.aborted) {
          setDetail(result)
          setError('')
        }
      } catch (error) {
        if (!request.signal.aborted) setError(graphErrorMessage(error))
      }
    }
    void load()
    return () => {
      alive.current = false
      request.abort()
    }
  }, [adapter, node.id, sessionId, loadAttempt])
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
      if (mode === 'delete') await adapter.remove(node.id)
      else if (parsed.success) {
        const updated = await adapter.update(node.id, parsed.data)
        if (alive.current) setDetail(updated)
      }
      notifyGraphChanged()
      if (alive.current) {
        setMode(null)
        if (mode === 'delete') onDeleted()
      }
    } catch (error) {
      if (alive.current) setError(graphErrorMessage(error))
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return {
    detail,
    mode,
    name,
    description,
    confirmed,
    busy,
    error,
    dialogRef,
    handleOpen,
    handleClose,
    handleSubmit,
    handleName: setName,
    handleDescription: setDescription,
    handleConfirmed: setConfirmed,
    handleReload: () => setLoadAttempt((n) => n + 1),
  }
}
