import { describe, it, expect } from 'vitest'
import { consumeSse } from './sse'
import type { StreamEvent } from './contracts'

function stream(text: string, bytewise = false) {
  const bytes = new TextEncoder().encode(text)
  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (bytewise) for (const byte of bytes) controller.enqueue(new Uint8Array([byte]))
      else controller.enqueue(bytes)
      controller.close()
    },
  })
}
describe('product SSE parser', () => {
  it('handles split Korean UTF-8, CRLF, comments, and terminal events', async () => {
    const events: StreamEvent[] = []
    await consumeSse(
      stream(
        ': ping\r\nevent: accepted\r\ndata: {"sessionId":"s","generationId":"g","userMessageId":"u"}\r\n\r\nevent: delta\r\ndata: {"generationId":"g","seq":1,"text":"안녕하세요"}\r\n\r\nevent: completed\r\ndata: {"generationId":"g","assistantMessageId":"a","extractionId":null}\r\n\r\n',
        true
      ),
      (event) => events.push(event)
    )
    expect(events.map((event) => event.event)).toEqual(['accepted', 'delta', 'completed'])
    expect(events[1].data).toMatchObject({ text: '안녕하세요' })
  })
  it('does not treat EOF as completion', async () => {
    await expect(
      consumeSse(
        stream(
          'event: accepted\ndata: {"sessionId":"s","generationId":"g","userMessageId":"u"}\n\n'
        ),
        () => {}
      )
    ).rejects.toThrow('terminal')
  })
  it('rejects malformed payloads', async () => {
    await expect(
      consumeSse(stream('event: delta\ndata: {"text":5}\n\n'), () => {})
    ).rejects.toThrow()
  })
})
