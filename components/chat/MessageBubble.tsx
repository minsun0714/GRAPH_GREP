import type { Message } from '@/types/api'
import MarkdownMessage from './MarkdownMessage'

type MessageBubbleProps = { role: Message['role']; content: string; temporary?: boolean }
/** Deliberately no raw HTML or executable links from model output. */
export default function MessageBubble({ role, content, temporary = false }: MessageBubbleProps) {
  return (
    <article aria-label={role === 'user' ? '내 질문' : 'AI 답변'} className="py-6 first:pt-2">
      <h2
        className={`mb-3 text-sm font-semibold ${role === 'assistant' ? 'text-gg-accent' : 'text-gg-muted'}`}
      >
        {role === 'user' ? '나' : 'GraphGrep'}
      </h2>
      <div
        className={`text-base leading-8 wrap-anywhere ${role === 'user' ? 'bg-gg-ground rounded-xl px-5 py-4' : ''}`}
      >
        {role === 'assistant' ? (
          <MarkdownMessage content={content} />
        ) : (
          <div className="whitespace-pre-wrap">{content}</div>
        )}
      </div>
      {temporary && <p className="text-gg-muted mt-2 text-xs">생성 중 · 아직 저장되지 않은 답변</p>}
    </article>
  )
}
