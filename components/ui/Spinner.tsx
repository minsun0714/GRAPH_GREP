type SpinnerProps = {
  label?: string
  size?: 'sm' | 'md'
}
export default function Spinner({ label = '불러오는 중…', size = 'md' }: SpinnerProps) {
  return (
    <div role="status" className="flex items-center justify-center gap-2">
      <svg
        aria-hidden="true"
        className={`text-[var(--gg-accent)] motion-safe:animate-spin ${size === 'sm' ? 'size-4' : 'size-5'}`}
        viewBox="0 0 24 24"
        fill="none"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  )
}
