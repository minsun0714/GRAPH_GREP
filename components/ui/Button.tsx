import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet'
}

export default function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const variants = {
    primary: 'bg-gg-accent text-gg-on-accent hover:bg-gg-accent-hover',
    secondary: 'border border-gg-border bg-gg-surface text-gg-text hover:bg-gg-surface-raised',
    quiet: 'text-gg-muted hover:bg-gg-surface-raised hover:text-gg-text',
  }
  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
