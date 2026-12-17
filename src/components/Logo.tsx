import { useId } from 'react'

export function LogoMark({ size = 38, className = '' }: { size?: number; className?: string }) {
  const rawId = useId()
  const gid = `pa-logo-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg className={`brand-mark ${className}`} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="17" fill="rgba(var(--accent-rgb), 0.08)" stroke={`url(#${gid})`} strokeWidth="2.2" />
      <circle cx="32" cy="32" r="18" stroke={`url(#${gid})`} strokeWidth="3.6" />
      <path d="M14 32h36" stroke={`url(#${gid})`} strokeWidth="3.6" />
      <circle cx="32" cy="32" r="7.5" fill="var(--bg)" stroke={`url(#${gid})`} strokeWidth="3.6" />
      <circle cx="32" cy="32" r="2.2" fill="var(--accent)" />
    </svg>
  )
}

export function Brand({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="brand">
      <LogoMark />
      <div>
        <div className="brand-word">Poké<span>Arena</span></div>
        {subtitle && <span className="brand-sub">Dex · Games · Game Night</span>}
      </div>
    </div>
  )
}
