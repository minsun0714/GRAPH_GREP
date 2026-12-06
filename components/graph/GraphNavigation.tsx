'use client'
import Button from '@/components/ui/Button'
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
  return (
    <div role="group" aria-label="그래프 화면 조절" className="flex flex-wrap gap-1">
      <Button
        variant="quiet"
        aria-label="축소"
        title="축소"
        className="px-3"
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
      </Button>
      <Button
        variant="quiet"
        aria-label="확대"
        title="확대"
        className="px-3"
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
      </Button>
      <Button variant="secondary" disabled={disabled} onClick={onFit}>
        화면 맞춤
      </Button>
    </div>
  )
}
