import type { ReactNode } from 'react'

export function Toggle({
  checked, onChange, label, disabled = false, ariaLabel,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: ReactNode
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <label className="switch" style={disabled ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}>
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={ariaLabel} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" />
      {label && <span>{label}</span>}
    </label>
  )
}

export function ToggleRow({
  checked, onChange, title, desc, icon, disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  title: ReactNode
  desc?: ReactNode
  icon?: ReactNode
  disabled?: boolean
}) {
  return (
    <div className="switch-row">
      <div className="switch-row-text">
        <div className="switch-row-title">{icon}{title}</div>
        {desc && <div className="switch-row-desc">{desc}</div>}
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} ariaLabel={typeof title === 'string' ? title : undefined} />
    </div>
  )
}

export interface SegOption<T extends string | number> {
  value: T
  label: ReactNode
  icon?: ReactNode
  title?: string
}

export function Segmented<T extends string | number>({
  value, onChange, options, full = false, soft = false, ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: SegOption<T>[]
  full?: boolean
  soft?: boolean
  ariaLabel?: string
}) {
  return (
    <div className={`segmented ${full ? 'full' : ''} ${soft ? 'soft' : ''}`} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" title={o.title} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  )
}

export function StatBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.max(2, Math.min(100, (value / max) * 100))
  return (
    <div className="stat-row">
      <span className="stat-label">{label}</span>
      <span className="stat-val mono">{value}</span>
      <div className="stat-bar"><i style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  )
}
