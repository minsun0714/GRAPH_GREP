'use client'

import { useMemo, type ReactNode } from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-tsx'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-sql'
import { useCodeCopy } from '@/hooks/useCodeCopy'

// React owns the DOM; use tokenization only, never Prism's automatic DOM rewrite.
Prism.manual = true

type CodeBlockProps = { code: string; language?: string }
const ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  html: 'markup',
  xml: 'markup',
}
const COLORS: Record<string, string> = {
  comment: 'text-gg-syn-comment',
  prolog: 'text-gg-syn-comment',
  keyword: 'text-gg-syn-keyword',
  boolean: 'text-gg-syn-keyword',
  string: 'text-gg-syn-string',
  'attr-value': 'text-gg-syn-string',
  function: 'text-gg-syn-function',
  'class-name': 'text-gg-syn-function',
  number: 'text-gg-syn-number',
  constant: 'text-gg-syn-number',
  operator: 'text-gg-syn-operator',
  tag: 'text-gg-syn-operator',
  property: 'text-gg-syn-function',
  'attr-name': 'text-gg-syn-keyword',
}
function renderTokens(tokens: string | Prism.Token | (string | Prism.Token)[]): ReactNode {
  if (typeof tokens === 'string') return tokens
  if (Array.isArray(tokens))
    return tokens.map((token, index) => <span key={index}>{renderTokens(token)}</span>)
  return <span className={COLORS[tokens.type]}>{renderTokens(tokens.content)}</span>
}

export default function CodeBlock({ code, language = '' }: CodeBlockProps) {
  const { status, handleCopy } = useCodeCopy(code)
  const normalized = language.toLowerCase()
  const grammarName = ALIASES[normalized] ?? normalized
  const highlighted = useMemo(() => {
    const grammar = Object.hasOwn(Prism.languages, grammarName)
      ? Prism.languages[grammarName]
      : undefined
    // Bound synchronous work while streaming very large blocks; never inject HTML.
    if (!grammar || typeof grammar !== 'object' || code.length > 20000) return code
    return renderTokens(Prism.tokenize(code, grammar))
  }, [code, grammarName])
  let label = '복사'
  if (status === 'copied') label = '복사됨'
  if (status === 'failed') label = '복사 실패 · 다시 시도'
  return (
    <div className="border-gg-code-border bg-gg-code-bg my-5 max-w-full overflow-hidden rounded-xl border">
      <div className="border-gg-code-border bg-gg-code-bg flex min-h-11 items-center justify-between gap-3 border-b px-4">
        <span className="text-gg-code-btn truncate font-mono text-xs font-medium">
          {language || '코드'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="코드 복사"
          className="text-gg-code-btn hover:bg-gg-code-btn-hover focus-visible:outline-gg-accent flex min-h-11 shrink-0 items-center gap-2 rounded px-2 text-xs font-medium focus-visible:outline-2"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
          </svg>
          <span role="status">{label}</span>
        </button>
      </div>
      <pre
        tabIndex={0}
        aria-label="코드 블록"
        className="text-gg-code-text selection:bg-gg-code-select focus-visible:outline-gg-accent max-w-full overflow-x-auto p-5 text-sm leading-7 whitespace-pre focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        <code>{highlighted}</code>
      </pre>
    </div>
  )
}
