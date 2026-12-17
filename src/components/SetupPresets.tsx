import type { ReactNode } from 'react'
import { Check, SlidersHorizontal } from 'lucide-react'

export interface SetupPreset<T extends string = string> {
  id: T
  title: string
  desc: string
  icon?: ReactNode
}

/** Prebuilt play-style cards. Selecting one applies a complete, clearly summarised rule set. */
export function PresetPicker<T extends string>({
  presets, activeId, onPick, ariaLabel = 'Quick presets', customNote, compact = false,
}: {
  presets: SetupPreset<T>[]
  activeId: T | null
  onPick: (id: T) => void
  ariaLabel?: string
  customNote?: string
  compact?: boolean
}) {
  return (
    <div className={`preset-picker ${compact ? 'compact' : ''}`}>
      <div className="preset-grid" role="radiogroup" aria-label={ariaLabel}>
        {presets.map((p) => {
          const active = activeId === p.id
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`preset-card ${active ? 'active' : ''}`}
              onClick={() => onPick(p.id)}
            >
              {p.icon && <span className="preset-icon">{p.icon}</span>}
              <span className="preset-text">
                <strong>{p.title}</strong>
                <small>{p.desc}</small>
              </span>
              {active && <span className="preset-check"><Check size={13} /></span>}
            </button>
          )
        })}
      </div>
      {activeId === null && customNote && (
        <div className="preset-custom-note">
          <SlidersHorizontal size={13} /> <span>{customNote}</span>
        </div>
      )}
    </div>
  )
}
