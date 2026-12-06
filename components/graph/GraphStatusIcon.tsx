export default function GraphStatusIcon({
  kind,
}: {
  kind: 'wiki' | 'saved' | 'pending' | 'failed'
}) {
  const label =
    kind === 'wiki'
      ? '위키 있음'
      : kind === 'saved'
        ? '내 지식에 추가됨'
        : kind === 'failed'
          ? '위키 정리 실패 · 지식은 저장됨'
          : '위키 정리 중 · 지식은 저장됨'
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full ${kind === 'saved' ? 'bg-gg-saved-bg text-gg-saved' : kind === 'pending' || kind === 'failed' ? 'bg-gg-warning-bg text-gg-warning' : 'bg-gg-selection text-gg-accent'}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-3.5"
      >
        {kind === 'wiki' ? (
          <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" />
        ) : kind === 'saved' ? (
          <>
            <path d="M7 7l4 9M17 7l-4 9M8 5h8" />
            <circle cx="5" cy="5" r="3" fill="currentColor" stroke="none" />
            <circle cx="19" cy="5" r="3" fill="currentColor" stroke="none" />
            <circle cx="12" cy="19" r="3" fill="currentColor" stroke="none" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="8" />
            <path d={kind === 'failed' ? 'M12 7v6M12 16v1' : 'M12 7v5l3 2'} />
          </>
        )}
      </svg>
    </span>
  )
}
