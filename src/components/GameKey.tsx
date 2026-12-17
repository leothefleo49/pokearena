import { useState } from 'react'
import { CircleHelp, Gamepad2 } from 'lucide-react'
import type { GameInfo } from '../data/types'
import { genRoman } from '../lib/pokemon'
import { Modal } from './Modal'

/**
 * Touch-friendly key for game abbreviations. Short codes like Sw/Sh or S/V stay compact,
 * and tapping "Game key" opens the full titles, years and regions.
 */
export function GameKeyButton({ games, className = '', label = 'Game key' }: { games: GameInfo[]; className?: string; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={`btn btn-ghost btn-sm game-key-btn ${className}`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true) }}
        title="What do the game abbreviations mean?"
        aria-label="Open game abbreviations key"
        aria-haspopup="dialog"
      >
        <CircleHelp /> {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={<span className="row" style={{ gap: 8 }}><Gamepad2 size={20} style={{ color: 'var(--accent)' }} /> Game abbreviations key</span>}
        subtitle="Every abbreviation used in PokéArena, with its full title, region and release year."
        size="lg"
      >
        <div className="gkey-grid">
          {games.map((g) => (
            <div key={g.id} className="gkey-item" style={{ ['--game-color' as string]: g.color }}>
              <span className="gkey-abbr">{g.abbr}</span>
              <div style={{ minWidth: 0 }}>
                <strong>{g.name}</strong>
                <small>Gen {genRoman(g.gen)} · {g.year} · {g.region}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="field-help" style={{ marginTop: 12 }}>
          On phones and tablets, tap <b>Game key</b> any time to check an abbreviation. On desktop you can also hover an abbreviation for its full title.
        </div>
      </Modal>
    </>
  )
}
