'use client'
import { useEffect, useRef, useState } from 'react'
import { errorMessage } from './chat/apiAdapter'
import type { Session } from '@/types/api'

type SessionActions = {
  rename: (id: string, title: string) => Promise<Session>
  remove: (id: string) => Promise<void>
  onDeleted: (id: string) => void
}
export function useSessionActions({ rename, remove, onDeleted }: SessionActions) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<{ session: Session; action: 'rename' | 'delete' } | null>(
    null
  )
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const trigger = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (target) dialogRef.current?.showModal()
  }, [target])
  function handleOpen(session: Session, action: 'rename' | 'delete') {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setTarget({ session, action })
    setTitle(session.title)
    setError('')
  }
  function handleClose() {
    if (lock.current) return
    dialogRef.current?.close()
    setTarget(null)
    if (trigger.current?.isConnected) trigger.current.focus()
  }
  async function handleConfirm() {
    if (!target || lock.current) return
    if (target.action === 'rename' && (!title.trim() || [...title.trim()].length > 100)) {
      setError('제목을 1~100자로 입력해 주세요.')
      return
    }
    lock.current = true
    setSaving(true)
    setError('')
    try {
      if (target.action === 'rename') await rename(target.session.id, title)
      else {
        await remove(target.session.id)
        onDeleted(target.session.id)
      }
      lock.current = false
      handleClose()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  return {
    dialogRef,
    target,
    title,
    setTitle,
    error,
    saving,
    handleOpen,
    handleClose,
    handleConfirm,
  }
}
