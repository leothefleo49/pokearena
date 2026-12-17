import { Check, Dices, Filter, Gamepad2, Globe2, Layers, Sparkles, Users } from 'lucide-react'
import type { PoolFilter, SpecialFilter } from '../data/types'
import { GENERATIONS, TYPE_COLORS, TYPE_LIST } from '../lib/constants'
import type { GameInfo } from '../data/types'
import { typeVars } from './TypeBadge'
import { TypeIcon } from './icons'
import { GameKeyButton } from './GameKey'

const SPECIAL_OPTIONS: { value: SpecialFilter; label: string }[] = [
  { value: 'any', label: 'Any Pokémon' },
  { value: 'starter', label: 'Starter families' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'mythical', label: 'Mythical' },
  { value: 'baby', label: 'Baby Pokémon' },
  { value: 'pseudo', label: 'Pseudo-legendary' },
  { value: 'fully-evolved', label: 'Fully evolved' },
  { value: 'unevolved', label: 'Can still evolve' },
]

export function PoolSelector({
  filter, onChange, games, resultCount, showGames = true,
}: {
  filter: PoolFilter
  onChange: (f: PoolFilter) => void
  games: GameInfo[]
  resultCount?: number
  showGames?: boolean
}) {
  const patch = (p: Partial<PoolFilter>) => onChange({ ...filter, ...p })
  const toggleGen = (g: number) => patch({ gens: filter.gens.includes(g) ? filter.gens.filter((x) => x !== g) : [...filter.gens, g] })
  const toggleType = (t: string) => patch({ types: filter.types.includes(t) ? filter.types.filter((x) => x !== t) : [...filter.types, t] })
  const toggleGame = (g: number) => patch({ games: filter.games.includes(g) ? filter.games.filter((x) => x !== g) : [...filter.games, g] })

  return (
    <div className="pool-selector">
      <div className="pool-head">
        <div className="card-title"><Filter /> Pokémon pool</div>
        {resultCount != null && (
          <span className={`pill ${resultCount > 0 ? 'pill-accent' : 'pill-bad'}`}>
            <Sparkles /> {resultCount.toLocaleString()} Pokémon
          </span>
        )}
      </div>

      <div className="pool-section">
        <div className="pool-label">
          <span><Layers /> Generations</span>
          {filter.gens.length > 0 && <button className="pool-reset" onClick={() => patch({ gens: [] })}>Any generation</button>}
        </div>
        <div className="chips">
          <button type="button" className={`chip gen ${filter.gens.length === 0 ? 'active' : ''}`} onClick={() => patch({ gens: [] })}>All</button>
          {GENERATIONS.map((g) => (
            <button key={g.id} type="button" className={`chip gen ${filter.gens.includes(g.id) ? 'active' : ''}`} onClick={() => toggleGen(g.id)} title={`${g.region} · ${g.games}`}>
              <span className="mono">{g.roman}</span>
              <span className="muted" style={{ fontWeight: 500 }}>{g.region}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="pool-section">
        <div className="pool-label">
          <span><Dices /> Types</span>
          <div className="row" style={{ gap: 10 }}>
            {filter.types.length > 1 && (
              <button className="pool-reset" onClick={() => patch({ matchAllTypes: !filter.matchAllTypes })}>
                {filter.matchAllTypes ? 'Must have all' : 'Any of these'}
              </button>
            )}
            {filter.types.length > 0 && <button className="pool-reset" onClick={() => patch({ types: [], matchAllTypes: false })}>Any type</button>}
          </div>
        </div>
        <div className="chips">
          {TYPE_LIST.map((t) => (
            <button key={t} type="button" className={`chip chip-ty ${filter.types.includes(t) ? 'active' : ''}`} style={typeVars(t)} onClick={() => toggleType(t)}>
              <TypeIcon type={t} size={13} />{t}
              {filter.types.includes(t) && <Check size={12} />}
            </button>
          ))}
        </div>
      </div>

      {showGames && (
        <div className="pool-section">
          <div className="pool-label">
            <span><Gamepad2 /> Games</span>
            <div className="row wrap" style={{ gap: 10 }}>
              <GameKeyButton games={games} />
              {filter.games.length > 1 && (
                <button className="pool-reset" onClick={() => patch({ matchAllGames: !filter.matchAllGames })}>
                  {filter.matchAllGames ? 'In all selected' : 'In any selected'}
                </button>
              )}
              {filter.games.length > 0 && <button className="pool-reset" onClick={() => patch({ games: [], matchAllGames: false })}>Any game</button>}
            </div>
          </div>
          <div className="chips">
            {games.map((g) => (
              <button key={g.id} type="button" className={`chip chip-game ${filter.games.includes(g.id) ? 'active' : ''}`} style={{ ['--game-color' as string]: g.color }} onClick={() => toggleGame(g.id)} title={`${g.abbr} — ${g.name} · ${g.region}`} aria-label={`${g.abbr} — ${g.name}`}>
                {g.abbr}
              </button>
            ))}
          </div>
          {filter.games.length > 0 && (
            <div className="field-help">Pokémon appearing in the selected game’s regional Pokédex (DLC included). Mix and match generations, types and games — every filter stacks.</div>
          )}
        </div>
      )}

      <div className="pool-section pool-grid-2">
        <div>
          <div className="pool-label"><span><Users /> Forms</span></div>
          <div className="segmented full soft">
            {([
              ['base', 'Base species'],
              ['battle', '+ Battle forms'],
              ['all', 'Every form'],
            ] as const).map(([v, label]) => (
              <button key={v} type="button" className={filter.formMode === v ? 'active' : ''} onClick={() => patch({ formMode: v })}>{label}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="pool-label"><span><Globe2 /> Special group</span></div>
          <select className="select" value={filter.special} onChange={(e) => patch({ special: e.target.value as SpecialFilter })} aria-label="Special group">
            {SPECIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>
    </div>
  )
}

export const DEFAULT_POOL_FILTER: PoolFilter = {
  gens: [], types: [], games: [], formMode: 'base', special: 'any',
}

export function filterSummary(f: PoolFilter, games: GameInfo[]): string {
  const parts: string[] = []
  if (f.gens.length) parts.push('Gen ' + f.gens.map((g) => GENERATIONS.find((x) => x.id === g)?.roman).filter(Boolean).join(', '))
  else parts.push('All generations')
  if (f.types.length) parts.push(f.types.join(' / '))
  if (f.games.length) {
    const names = f.games.map((id) => games.find((g) => g.id === id)?.abbr).filter(Boolean)
    parts.push(names.join(', '))
  }
  if (f.special !== 'any') parts.push(SPECIAL_OPTIONS.find((s) => s.value === f.special)?.label || f.special)
  if (f.formMode !== 'base') parts.push(f.formMode === 'all' ? 'all forms' : 'battle forms')
  return parts.join(' · ')
}

export const TYPE_COLOR_LOOKUP = TYPE_COLORS
