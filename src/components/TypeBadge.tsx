import type { CSSProperties } from 'react'
import { TYPE_COLORS } from '../lib/constants'
import { TypeIcon } from './icons'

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
      {!noIcon && <TypeIcon type={type} className="type-ico" strokeWidth={2.5} />}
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
