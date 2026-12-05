import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet'
}

export default function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const variants = {
    primary: 'bg-[var(--gg-accent)] text-white hover:bg-[var(--gg-accent-hover)]',
    secondary:
      'border border-[var(--gg-border)] bg-white text-[var(--gg-text)] hover:bg-[var(--gg-ground)]',
    quiet: 'text-[var(--gg-muted)] hover:bg-[var(--gg-ground)] hover:text-[var(--gg-text)]',
  }
  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
