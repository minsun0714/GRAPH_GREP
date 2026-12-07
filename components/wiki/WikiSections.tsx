import MarkdownMessage from '@/components/chat/MarkdownMessage'

type Section = { stableKey: string; heading: string; content: string }
/** Shared document body; fetching, navigation and editing belong to the reader. */
export default function WikiSections({ sections }: { sections: readonly Section[] }) {
  return (
    <>
      {sections.map((section, index) => (
        <section
          key={section.stableKey}
          data-section-key={section.stableKey}
          tabIndex={-1}
          aria-label={section.heading}
          className={`${index === 0 ? 'mt-4' : 'mt-10'} data-[arrival=true]:bg-gg-selection scroll-mt-6 rounded-lg outline-offset-4 transition-colors duration-500 motion-reduce:transition-none`}
        >
          <h3 className="mb-3 text-xl leading-8 font-semibold">{section.heading}</h3>
          <div className="text-base leading-8 break-words">
            <MarkdownMessage content={section.content} />
          </div>
        </section>
      ))}
    </>
  )
}
