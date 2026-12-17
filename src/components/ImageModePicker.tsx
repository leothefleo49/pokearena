import { Check, Circle, Eye, EyeOff, Info, Palette, Shuffle } from 'lucide-react'
import { Segmented } from './Toggle'

export type ImageStageMode = 'color' | 'silhouette' | 'mixed'

const MODE_OPTIONS: { value: ImageStageMode; title: string; desc: string; icon: React.ReactNode }[] = [
  {
    value: 'color',
    title: 'Original',
    desc: 'Normal full-color artwork, exactly as released. No tint, no silhouette.',
    icon: <Eye size={16} />,
  },
  {
    value: 'silhouette',
    title: 'Silhouette',
    desc: 'Shape only. Choose pure black or type colors below.',
    icon: <EyeOff size={16} />,
  },
  {
    value: 'mixed',
    title: 'Mixed rounds',
    desc: 'Randomly flips Original or Silhouette each round. The tint applies to silhouette rounds.',
    icon: <Shuffle size={16} />,
  },
]

/**
 * Single, consistent image-stage control used by local Who's That setup and the online lobby.
 * Image mode is always directly editable — no separate "colored silhouettes" toggle elsewhere.
 */
export function ImageModePicker({
  mode, tint, onModeChange, onTintChange, className = '', compact = false,
}: {
  mode: ImageStageMode
  /** true = type-colored silhouettes, false = pure black silhouettes */
  tint: boolean
  onModeChange: (mode: ImageStageMode) => void
  onTintChange: (tint: boolean) => void
  className?: string
  compact?: boolean
}) {
  const activeOption = MODE_OPTIONS.find((o) => o.value === mode) || MODE_OPTIONS[0]
  const tintBox = mode === 'color' ? (
    <div className="image-tint-note">
      <Info size={14} />
      <span>Original mode keeps the artwork untouched. Pick <b>Silhouette</b> or <b>Mixed rounds</b> to choose a silhouette tint.</span>
    </div>
  ) : (
    <div className="image-tint-box">
      <div className="image-tint-head">
        <strong>Silhouette tint</strong>
        <span className="pill">{mode === 'mixed' ? 'Used on silhouette rounds' : 'Applies to every round'}</span>
      </div>
      <Segmented
        full
        value={tint ? 'type' : 'black'}
        onChange={(v) => onTintChange(v === 'type')}
        ariaLabel="Silhouette tint"
        options={[
          { value: 'black', label: 'Pure black', icon: <Circle size={14} /> },
          { value: 'type', label: 'Type colors', icon: <Palette size={14} /> },
        ]}
      />
      <div className="field-help">
        {tint
          ? 'Type colors tints each silhouette with its primary type color. Dual-type Pokémon blend both of their type colors into one gradient — just the silhouette, never a background.'
          : 'Pure black turns the Pokémon’s shape into a solid black silhouette — no type color, no background.'}
      </div>
    </div>
  )

  if (compact) {
    return (
      <div className={`image-mode-picker compact ${className}`}>
        <Segmented
          full
          value={mode}
          onChange={onModeChange}
          ariaLabel="Image mode"
          options={MODE_OPTIONS.map((o) => ({ value: o.value, label: o.title, icon: o.icon, title: o.desc }))}
        />
        <div className="image-mode-compact-desc">{activeOption.desc}</div>
        {tintBox}
      </div>
    )
  }

  return (
    <div className={`image-mode-picker ${className}`}>
      <div className="image-mode-grid" role="radiogroup" aria-label="Image mode">
        {MODE_OPTIONS.map((o) => {
          const active = mode === o.value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              className={`image-mode-card ${active ? 'active' : ''}`}
              onClick={() => onModeChange(o.value)}
            >
              <span className="image-mode-card-head">
                <span className="image-mode-icon">{o.icon}</span>
                <strong>{o.title}</strong>
                {active && <span className="image-mode-check"><Check size={13} /></span>}
              </span>
              <small>{o.desc}</small>
            </button>
          )
        })}
      </div>
      {tintBox}
    </div>
  )
}
