'use client'
type GraphNavigationProps = {
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
  disabled: boolean
}
export default function GraphNavigation({
  onZoomIn,
  onZoomOut,
  onFit,
  disabled,
}: GraphNavigationProps) {
  const controlClass =
    'flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white/80 disabled:cursor-not-allowed disabled:opacity-35'
  return (
    <div
      role="group"
      aria-label="그래프 화면 조절"
      className="bg-gg-canvas/95 flex items-center rounded-lg border border-white/10 p-1"
    >
      <button
        type="button"
        aria-label="축소"
        title="축소"
        className={controlClass}
        disabled={disabled}
        onClick={onZoomOut}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M5 12h14" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="확대"
        title="확대"
        className={controlClass}
        disabled={disabled}
        onClick={onZoomIn}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M5 12h14M12 5v14" />
        </svg>
      </button>
      <button
        type="button"
        className={controlClass}
        title="화면 맞춤"
        disabled={disabled}
        onClick={onFit}
      >
        화면 맞춤
      </button>
    </div>
  )
}
