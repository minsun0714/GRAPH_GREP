import Markdown from 'react-markdown'
import CodeBlock from './CodeBlock'
import remarkGfm from 'remark-gfm'

type MarkdownMessageProps = { content: string }

/** Model output is untrusted: no raw HTML or automatically loaded remote images. */
export default function MarkdownMessage({ content }: MarkdownMessageProps) {
  const normalized = content.replace(/\\n/g, '\n')
  return (
    <div className="[&_code]:bg-gg-ground min-w-0 [&_code]:rounded [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-sm [&_li]:my-1 [&_li]:pl-1 [&_li>p]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6">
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
            <blockquote className="border-gg-accent text-gg-muted my-4 border-l-2 pl-4">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="border-gg-border my-6" />,
          a: ({ href, children }) =>
            href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gg-accent hover:text-gg-accent-hover underline underline-offset-4 focus-visible:outline-2"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => (
            <span className="text-gg-muted text-sm">[이미지: {alt || '설명 없음'}]</span>
          ),
          table: ({ children }) => (
            <div
              tabIndex={0}
              role="region"
              aria-label="답변 표"
              className="border-gg-border focus-visible:outline-gg-accent my-4 max-w-full overflow-x-auto rounded-lg border focus-visible:outline-2"
            >
              <table className="w-full border-collapse text-left text-sm leading-6">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-gg-border bg-gg-ground border-b px-4 py-3 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-gg-border border-b px-4 py-3 align-top">{children}</td>
          ),
        }}
      >
        {normalized}
      </Markdown>
    </div>
  )
}
