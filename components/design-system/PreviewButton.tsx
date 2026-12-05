import type { ComponentProps } from 'react'
import Button from '@/components/ui/Button'

type PreviewButtonProps = ComponentProps<typeof Button>

/** Review-only action styling. The production button stays unchanged. */
export default function PreviewButton({
  variant = 'primary',
  className = '',
  ...props
}: PreviewButtonProps) {
  const actionClass =
    variant === 'primary' ? 'bg-[var(--gg-action)]! hover:bg-[var(--gg-action-hover)]!' : ''
  return (
    <Button
      {...props}
      variant={variant}
      className={`rounded-md! font-medium! ${actionClass} ${className}`}
    />
  )
}
