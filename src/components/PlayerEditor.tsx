import { Minus, Plus, UserRound } from 'lucide-react'
import { PLAYER_COLORS } from '../lib/constants'
import type { PoolFilter } from '../data/types'

export function PlayerEditor({
  players, onChange, min = 1, max = 32,
}: {
  players: string[]
  onChange: (names: string[]) => void
  min?: number
  max?: number
}) {
  const rename = (i: number, v: string) => onChange(players.map((p, idx) => (idx === i ? v : p)))
  const remove = (i: number) => {
    if (players.length <= min) return
    onChange(players.filter((_, idx) => idx !== i))
  }
  const add = () => {
    if (players.length >= max) return
    onChange([...players, `Player ${players.length + 1}`])
  }
  return (
    <div className="player-editor">
      {players.map((name, i) => (
        <div className="player-row" key={i}>
          <span className="player-color" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
          <UserRound size={15} className="muted" />
          <input
            className="input input-sm"
            value={name}
            maxLength={18}
            placeholder={`Player ${i + 1}`}
            onChange={(e) => rename(i, e.target.value)}
            aria-label={`Player ${i + 1} name`}
          />
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => remove(i)} disabled={players.length <= min} aria-label={`Remove player ${i + 1}`}>
            <Minus />
          </button>
        </div>
      ))}
      {players.length < max && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={add}>
          <Plus /> Add player
        </button>
      )}
    </div>
  )
}

export const DEFAULT_PLAYERS = ['Player 1', 'Player 2', 'Player 3']

export function playerColor(i: number): string {
  return PLAYER_COLORS[i % PLAYER_COLORS.length]
}

export function sanitizePlayers(players: string[]): { id: string; name: string; color: string }[] {
  return players
    .map((n, i) => ({ name: n.trim() || `Player ${i + 1}`, i }))
    .map(({ name, i }) => ({ id: `p${i}`, name, color: PLAYER_COLORS[i % PLAYER_COLORS.length] }))
}

export type PoolFilterAlias = PoolFilter
