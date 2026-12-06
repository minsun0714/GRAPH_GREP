'use client'
import type { useSidebarResize } from '@/hooks/useSidebarResize'

type SidebarResizeHandleProps = {
  label: string
  resize: ReturnType<typeof useSidebarResize>
}
export default function SidebarResizeHandle({ label, resize }: SidebarResizeHandleProps) {
  return (
    <div
      role="separator"
      aria-label={label}
      title="드래그하거나 좌우 방향키로 너비 조절"
      aria-valuetext={`${resize.width}px`}
      aria-orientation="vertical"
      aria-valuemin={resize.minWidth}
      aria-valuemax={resize.maxWidth}
      aria-valuenow={resize.width}
      tabIndex={0}
      className="absolute inset-y-0 -right-1 z-10 hidden w-2 cursor-col-resize touch-none hover:bg-[var(--gg-accent)]/20 focus-visible:bg-[var(--gg-selection)] md:block"
      onPointerDown={resize.handlePointerDown}
      onPointerMove={resize.handlePointerMove}
      onPointerUp={resize.handlePointerUp}
      onPointerCancel={resize.handlePointerUp}
      onKeyDown={resize.handleKeyDown}
    />
  )
}
