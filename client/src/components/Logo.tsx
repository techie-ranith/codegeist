import { Link } from 'react-router-dom'

type LogoProps = {
  className?: string
  showWordmark?: boolean
  variant?: 'dark' | 'light'
  /** React Router path or hash anchor */
  to?: string
}

export function Logo({
  className = '',
  showWordmark = true,
  variant = 'dark',
  to = '/',
}: LogoProps) {
  const light = variant === 'light'
  const content = (
    <>
      <span className="relative flex h-7 w-7 items-center justify-center" aria-hidden>
        <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none">
          <circle cx="16" cy="16" r="4" fill="#22C55E" />
          <circle cx="6" cy="10" r="2.5" fill="#16A34A" opacity="0.9" />
          <circle cx="26" cy="10" r="2.5" fill="#16A34A" opacity="0.9" />
          <circle cx="8" cy="24" r="2.5" fill="#16A34A" opacity="0.85" />
          <circle cx="24" cy="24" r="2.5" fill="#16A34A" opacity="0.85" />
          <path
            d="M8.5 11.5 L13.5 14.5 M23.5 11.5 L18.5 14.5 M9.5 22.5 L13.5 18 M22.5 22.5 L18.5 18"
            stroke="#22C55E"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.75"
          />
          <circle cx="16" cy="16" r="7" stroke="#22C55E" strokeWidth="1" opacity="0.3" />
        </svg>
        {!light && (
          <span className="absolute inset-0 rounded-full bg-neon/20 blur-md" />
        )}
      </span>
      {showWordmark && (
        <span
          className={`text-[15px] font-semibold tracking-tight ${
            light ? 'text-slate-800' : 'text-white'
          }`}
        >
          Impact
          <span className={light ? 'text-emerald-600' : 'text-emerald'}>Mesh</span>
        </span>
      )}
    </>
  )

  const classes = `inline-flex items-center gap-2.5 ${className}`

  if (to.startsWith('#')) {
    return (
      <a href={to} className={classes}>
        {content}
      </a>
    )
  }

  return (
    <Link to={to} className={classes}>
      {content}
    </Link>
  )
}
