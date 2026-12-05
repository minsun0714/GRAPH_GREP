import { z } from 'zod'
import { pendingSchema } from './contracts'

export function readStored<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? schema.parse(JSON.parse(raw)) : null
  } catch {
    return null
  }
}
export function writeStored(key: string, value: unknown): boolean {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export const recoverySchema = z.object({
  question: z.string(),
  pending: pendingSchema.nullable(),
  generationId: z.string().nullable(),
})
export const activeGeneration = (status?: string) => status === 'queued' || status === 'streaming'
export function sessionsChanged() {
  window.dispatchEvent(new Event('graphgrep:sessions-changed'))
}
