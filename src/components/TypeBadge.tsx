import type { CSSProperties } from 'react'
import { TYPE_COLORS, TYPE_ICONS } from '../lib/constants'

export function typeVars(type: string): CSSProperties {
  const c = TYPE_COLORS[type] || TYPE_COLORS.normal
  return {
    ['--type-main' as string]: c.main,
    ['--type-soft' as string]: c.soft,
    ['--type-deep' as string]: c.deep,
    ['--type-text' as string]: c.text,
  }
}

export function TypeBadge({ type, size = 'md', noIcon = false }: { type: string; size?: 'sm' | 'md' | 'lg'; noIcon?: boolean }) {
  return (
    <span className={`type-badge ${size === 'sm' ? 'sm' : size === 'lg' ? 'lg' : ''}`} style={typeVars(type)}>
      {!noIcon && <em aria-hidden="true">{TYPE_ICONS[type] || '✦'}</em>}
      {type}
    </span>
  )
}

export function TypeDots({ types }: { types: string[] }) {
  return (
    <span className="row" style={{ gap: 3 }}>
      {types.map((t) => (
        <span key={t} className="type-dot" style={typeVars(t)} title={t} />
      ))}
    </span>
  )
}
