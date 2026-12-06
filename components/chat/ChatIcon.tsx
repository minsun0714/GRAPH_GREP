type ChatIconProps = {
  name:
    | 'refresh'
    | 'sidebar'
    | 'plus'
    | 'send'
    | 'stop'
    | 'edit'
    | 'delete'
    | 'close'
    | 'logout'
    | 'arrow-down'
    | 'sparkle'
  className?: string
}
const paths = {
  refresh: 'M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.5-1L20 9M4 15l2.4 3a7 7 0 0 0 11.5-1',
  'arrow-down': 'M12 5v14M5 12l7 7 7-7',
  logout: 'M9 4H4v16h5M13 8l4 4-4 4M8 12h12',
  sidebar: 'M9 4v16M4 4h16v16H4z',
  plus: 'M12 5v14M5 12h14',
  send: 'm5 12 7-7 7 7M12 5v15',
  stop: 'M6 6h12v12H6z',
  edit: 'm15 5 4 4M5 19l4-1L20 7l-4-4L5 14z',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7',
  close: 'm6 6 12 12M6 18 18 6',
  sparkle:
    'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3z',
}
export default function ChatIcon({ name, className = 'size-5' }: ChatIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
