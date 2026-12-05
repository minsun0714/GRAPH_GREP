import Markdown from 'react-markdown'
import CodeBlock from './CodeBlock'
import remarkGfm from 'remark-gfm'

type MarkdownMessageProps = { content: string }

/** Model output is untrusted: no raw HTML or automatically loaded remote images. */
export default function MarkdownMessage({ content }: MarkdownMessageProps) {
  return (
    <div className="min-w-0 [&_code]:rounded [&_code]:bg-[var(--gg-ground)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em] [&_li]:my-1 [&_li]:pl-1 [&_li>p]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h3 className="mt-7 mb-3 text-xl leading-8 font-semibold">{children}</h3>
          ),
          h2: ({ children }) => (
            <h3 className="mt-6 mb-3 text-lg leading-7 font-semibold">{children}</h3>
          ),
          h3: ({ children }) => <h4 className="mt-5 mb-2 font-semibold">{children}</h4>,
          h4: ({ children }) => <h5 className="mt-4 mb-2 font-semibold">{children}</h5>,
          h5: ({ children }) => <h6 className="mt-4 mb-2 font-semibold">{children}</h6>,
          h6: ({ children }) => <h6 className="mt-4 mb-2 font-semibold">{children}</h6>,
          pre: ({ node, children }) => {
            const child = node?.children[0]
            if (!child || child.type !== 'element' || child.tagName !== 'code')
              return <pre>{children}</pre>
            const classes = child.properties.className
            const languageClass = Array.isArray(classes)
              ? classes.find((value) => typeof value === 'string' && value.startsWith('language-'))
              : undefined
            const language = typeof languageClass === 'string' ? languageClass.slice(9) : ''
            const code = child.children
              .map((value) => (value.type === 'text' ? value.value : ''))
              .join('')
            return <CodeBlock code={code} language={language} />
          },
          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-2 border-[var(--gg-accent)] pl-4 text-[var(--gg-muted)]">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-6 border-[var(--gg-border)]" />,
          a: ({ href, children }) =>
            href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--gg-accent)] underline underline-offset-4 hover:text-[var(--gg-accent-hover)] focus-visible:outline-2"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => (
            <span className="text-sm text-[var(--gg-muted)]">[이미지: {alt || '설명 없음'}]</span>
          ),
          table: ({ children }) => (
            <div
              tabIndex={0}
              role="region"
              aria-label="답변 표"
              className="my-4 max-w-full overflow-x-auto rounded-lg border border-[var(--gg-border)] focus-visible:outline-2 focus-visible:outline-[var(--gg-accent)]"
            >
              <table className="w-full border-collapse text-left text-sm leading-6">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-[var(--gg-border)] bg-[var(--gg-ground)] px-4 py-3 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[var(--gg-border)] px-4 py-3 align-top">{children}</td>
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
