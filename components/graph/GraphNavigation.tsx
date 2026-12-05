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
      <Button variant="quiet" disabled={disabled} onClick={onZoomOut}>
        축소
      </Button>
      <Button variant="quiet" disabled={disabled} onClick={onZoomIn}>
        확대
      </Button>
      <Button variant="secondary" disabled={disabled} onClick={onFit}>
        화면 맞춤
      </Button>
    </div>
  )
}
