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
  comment: 'text-[#68766f]',
  prolog: 'text-[#68766f]',
  keyword: 'text-[#8051a1]',
  boolean: 'text-[#8051a1]',
  string: 'text-[#187353]',
  'attr-value': 'text-[#187353]',
  function: 'text-[#23649b]',
  'class-name': 'text-[#23649b]',
  number: 'text-[#a14d22]',
  constant: 'text-[#a14d22]',
  operator: 'text-[#8b4256]',
  tag: 'text-[#8b4256]',
  property: 'text-[#23649b]',
  'attr-name': 'text-[#8051a1]',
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
    <div className="my-5 max-w-full overflow-hidden rounded-xl border border-[#dce4df] bg-white">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-[#dce4df] bg-white px-4">
        <span className="truncate font-mono text-xs font-medium text-[#42594c]">
          {language || '코드'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="코드 복사"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded px-2 text-xs font-medium text-[#42594c] hover:bg-[#dce7df] focus-visible:outline-2 focus-visible:outline-[var(--gg-accent)]"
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
        className="max-w-full overflow-x-auto p-5 text-sm leading-7 whitespace-pre text-[#283d32] selection:bg-[#cfe5d8] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--gg-accent)]"
      >
        <code>{highlighted}</code>
      </pre>
    </div>
  )
}
