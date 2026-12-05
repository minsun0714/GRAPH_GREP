import { streamEventSchema, type StreamEvent } from './contracts'

/** Product SSE, not AI SDK's UIMessageStream. Handles UTF-8 and CRLF across chunks. */
export async function consumeSse(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: StreamEvent) => void
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let eventName = ''
  let data: string[] = []
  let terminal = false
  function line(value: string) {
    if (!value) {
      if (data.length && eventName) {
        const parsed = streamEventSchema.parse({
          event: eventName,
          data: JSON.parse(data.join('\n')),
        })
        onEvent(parsed)
        terminal = ['completed', 'failed', 'cancelled'].includes(parsed.event)
      }
      eventName = ''
      data = []
    } else if (value.startsWith('event:')) eventName = value.slice(6).trim()
    else if (value.startsWith('data:')) data.push(value.slice(5).replace(/^ /, ''))
  }
  try {
    while (!terminal) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let end: number
      while ((end = buffer.indexOf('\n')) >= 0) {
        line(buffer.slice(0, end).replace(/\r$/, ''))
        buffer = buffer.slice(end + 1)
        if (terminal) break
      }
      if (done) break
      if (buffer.length > 1_000_000) throw new Error('Invalid stream frame')
    }
    if (!terminal) throw new Error('Stream ended without a terminal event')
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
