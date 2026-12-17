import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown, BookOpen, ChevronDown, Filter, Gamepad2, Heart, Layers, Loader2, Search, SlidersHorizontal, Sparkles, Star, X,
} from 'lucide-react'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge, typeVars } from '../components/TypeBadge'
import { GENERATIONS, TYPE_LIST } from '../lib/constants'
import { TypeIcon } from '../components/icons'
import { GameKeyButton } from '../components/GameKey'
import { genRoman, normalizeName, padDex } from '../lib/pokemon'
import { PageFooter } from '../components/Layout'
import type { FormMode, SpecialFilter } from '../data/types'

type SortKey = 'dex' | 'az' | 'za' | 'bst-high' | 'bst-low' | 'speed-high' | 'gen-new' | 'gen-old'

const SORTS: { id: SortKey; label: string }[] = [
  { id: 'dex', label: 'Pokédex order' },
  { id: 'az', label: 'Name A → Z' },
  { id: 'za', label: 'Name Z → A' },
  { id: 'bst-high', label: 'Highest BST' },
  { id: 'bst-low', label: 'Lowest BST' },
  { id: 'speed-high', label: 'Fastest first' },
  { id: 'gen-new', label: 'Newest generation' },
  { id: 'gen-old', label: 'Oldest generation' },
]

const SPECIALS: { id: SpecialFilter; label: string }[] = [
  { id: 'any', label: 'Any Pokémon' },
  { id: 'starter', label: 'Starter families' },
  { id: 'legendary', label: 'Legendary' },
  { id: 'mythical', label: 'Mythical' },
  { id: 'baby', label: 'Baby' },
  { id: 'pseudo', label: 'Pseudo-legendary' },
  { id: 'fully-evolved', label: 'Fully evolved' },
  { id: 'unevolved', label: 'Can still evolve' },
]

export default function DexPage() {
  const { core, details, basePool } = useData()
  const { stats, toggleFavorite } = useApp()
  const [sp, setSp] = useSearchParams()

  const [query, setQuery] = useState(sp.get('q') || '')
  const [gens, setGens] = useState<number[]>(() => (sp.get('gen') || '').split(',').filter(Boolean).map(Number).filter((n) => n >= 1 && n <= 9))
  const [types, setTypes] = useState<string[]>(() => (sp.get('type') || '').split(',').filter((t) => TYPE_LIST.includes(t)))
  const [games, setGames] = useState<number[]>(() => (sp.get('game') || '').split(',').filter(Boolean).map(Number).filter((n) => core.games.some((g) => g.id === n)))
  const [formMode, setFormMode] = useState<FormMode>(() => {
    const v = sp.get('forms')
    return v === 'battle' || v === 'all' ? v : 'base'
  })
  const [special, setSpecial] = useState<SpecialFilter>(() => {
    const v = sp.get('special')
    return SPECIALS.some((s) => s.id === v) ? (v as SpecialFilter) : 'any'
  })
  const [matchAllTypes, setMatchAllTypes] = useState(sp.get('alltypes') === '1')
  const [matchAllGames, setMatchAllGames] = useState(sp.get('allgames') === '1')
  const [sort, setSort] = useState<SortKey>(() => (SORTS.some((s) => s.id === sp.get('sort')) ? (sp.get('sort') as SortKey) : 'dex'))
  const [showFilters, setShowFilters] = useState(() => !!(sp.get('type') || sp.get('game') || sp.get('forms') || sp.get('special')))
  const [visible, setVisible] = useState(36)

  const filtered = useMemo(() => {
    const pool = basePool({ gens, types, games, formMode, special, matchAllTypes, matchAllGames })
    const q = query.trim().toLowerCase()
    const qNorm = normalizeName(query)
    let list = !q ? pool : pool.filter((p) => {
      if (p.display.toLowerCase().includes(q) || p.name.includes(q) || p.genus.toLowerCase().includes(q)) return true
      if (qNorm.length >= 2 && normalizeName(p.display).includes(qNorm)) return true
      if (/^#?\d+$/.test(q)) {
        const n = Number(q.replace('#', ''))
        if (p.speciesId === n || p.id === n) return true
      }
      return p.types.some((t) => t.includes(q))
    })
    const sorted = [...list]
    switch (sort) {
      case 'az': sorted.sort((a, b) => a.display.localeCompare(b.display)); break
      case 'za': sorted.sort((a, b) => b.display.localeCompare(a.display)); break
      case 'bst-high': sorted.sort((a, b) => b.bst - a.bst || a.id - b.id); break
      case 'bst-low': sorted.sort((a, b) => a.bst - b.bst || a.id - b.id); break
      case 'speed-high': sorted.sort((a, b) => b.stats[5] - a.stats[5] || a.id - b.id); break
      case 'gen-new': sorted.sort((a, b) => b.gen - a.gen || a.speciesId - b.speciesId || (a.isDefault ? -1 : 1)); break
      case 'gen-old': sorted.sort((a, b) => a.gen - b.gen || a.speciesId - b.speciesId || (a.isDefault ? -1 : 1)); break
      default: break
    }
    return sorted
  }, [basePool, gens, types, games, formMode, special, matchAllTypes, matchAllGames, query, sort])

  // Sync shareable filters into the URL.
  useEffect(() => {
    const p = new URLSearchParams()
    if (query.trim()) p.set('q', query.trim())
    if (gens.length) p.set('gen', gens.join(','))
    if (types.length) p.set('type', types.join(','))
    if (games.length) p.set('game', games.join(','))
    if (formMode !== 'base') p.set('forms', formMode)
    if (special !== 'any') p.set('special', special)
    if (matchAllTypes) p.set('alltypes', '1')
    if (matchAllGames) p.set('allgames', '1')
    if (sort !== 'dex') p.set('sort', sort)
    setSp(p, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, gens, types, games, formMode, special, matchAllTypes, matchAllGames, sort])

  useEffect(() => { setVisible(36) }, [query, gens, types, games, formMode, special, matchAllTypes, matchAllGames, sort])

  const activeFilterCount = gens.length + types.length + games.length + (formMode !== 'base' ? 1 : 0) + (special !== 'any' ? 1 : 0)
  const clearAll = () => {
    setQuery(''); setGens([]); setTypes([]); setGames([]); setFormMode('base'); setSpecial('any'); setMatchAllTypes(false); setMatchAllGames(false)
  }
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  const totalEntries = useMemo(() => Object.values(details.species).reduce((sum, s) => sum + s.flavor.length, 0), [details.species])
  const shown = filtered.slice(0, visible)

  return (
    <div className="page dex-page">
      <div className="dex-hero">
        <div>
          <div className="eyebrow"><BookOpen size={13} /> The Encyclopedia</div>
          <h1 className="page-title">National Pokédex</h1>
          <p className="page-sub">
            Every species, every form, every stat, every Pokédex entry. Browse {core.meta.speciesCount.toLocaleString()} species and {core.meta.pokemonCount.toLocaleString()} forms from Generation I to Legends: Z-A and Pokémon Champions.
          </p>
        </div>
        <div className="dex-stats-row">
          <div><strong>{core.meta.speciesCount.toLocaleString()}</strong><span>species</span></div>
          <div><strong>{core.meta.pokemonCount.toLocaleString()}</strong><span>forms</span></div>
          <div><strong>{core.games.length}</strong><span>games</span></div>
          <div><strong>{totalEntries.toLocaleString()}</strong><span>dex entries</span></div>
        </div>
      </div>

      <div className="dex-toolbar card">
        <div className="search-wrap dex-search">
          <Search />
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 1,347 Pokémon by name, number, type or genus…"
            aria-label="Search the Pokédex"
          />
          {query && <button className="dex-clear" onClick={() => setQuery('')} aria-label="Clear search"><X size={15} /></button>}
        </div>
        <div className="dex-quick-gens">
          <button className={`chip gen ${gens.length === 0 ? 'active' : ''}`} onClick={() => setGens([])}>All gens</button>
          {GENERATIONS.map((g) => (
            <button key={g.id} className={`chip gen ${gens.includes(g.id) ? 'active' : ''}`} onClick={() => setGens(toggle(gens, g.id))} title={`${g.region} · ${g.games}`}>
              <span className="mono">{g.roman}</span>
            </button>
          ))}
        </div>
        <button className={`btn btn-secondary btn-sm ${showFilters ? 'is-open' : ''}`} onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal /> Filters {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>} <ChevronDown size={14} style={{ transform: showFilters ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
        </button>
        <div className="dex-sort">
          <ArrowUpDown size={14} />
          <select className="select select-sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort Pokémon">
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {showFilters && (
        <div className="dex-filters card card-pad">
          <div className="pool-section">
            <div className="pool-label">
              <span><Layers /> Types</span>
              <div className="row" style={{ gap: 10 }}>
                {types.length > 1 && (
                  <button className="pool-reset" onClick={() => setMatchAllTypes((v) => !v)}>{matchAllTypes ? 'Must have all selected types' : 'Any selected type'}</button>
                )}
                {types.length > 0 && <button className="pool-reset" onClick={() => setTypes([])}>Any type</button>}
              </div>
            </div>
            <div className="chips">
              {TYPE_LIST.map((t) => (
                <button key={t} className={`chip chip-ty ${types.includes(t) ? 'active' : ''}`} style={typeVars(t)} onClick={() => setTypes(toggle(types, t))}>
                  <TypeIcon type={t} size={14} />{t}
                </button>
              ))}
            </div>
          </div>
          <div className="pool-section">
            <div className="pool-label">
              <span><Gamepad2 /> Games (regional Pokédex availability)</span>
              <div className="row wrap" style={{ gap: 10 }}>
                <GameKeyButton games={core.games} />
                {games.length > 1 && (
                  <button className="pool-reset" onClick={() => setMatchAllGames((v) => !v)}>{matchAllGames ? 'Available in all selected' : 'Available in any selected'}</button>
                )}
                {games.length > 0 && <button className="pool-reset" onClick={() => setGames([])}>Any game</button>}
              </div>
            </div>
            <div className="chips">
              {core.games.map((g) => (
                <button key={g.id} className={`chip chip-game ${games.includes(g.id) ? 'active' : ''}`} style={{ ['--game-color' as string]: g.color }} onClick={() => setGames(toggle(games, g.id))} title={`${g.abbr} — ${g.name}`} aria-label={`${g.abbr} — ${g.name}`}>
                  {g.abbr}
                </button>
              ))}
            </div>
          </div>
          <div className="pool-section pool-grid-2">
            <div>
              <div className="pool-label"><span><Sparkles /> Forms</span></div>
              <div className="segmented full soft">
                {([['base', 'Base species'], ['battle', '+ Battle forms'], ['all', 'Every form']] as const).map(([v, label]) => (
                  <button key={v} className={formMode === v ? 'active' : ''} onClick={() => setFormMode(v)}>{label}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="pool-label"><span><Filter /> Special group</span></div>
              <select className="select" value={special} onChange={(e) => setSpecial(e.target.value as SpecialFilter)}>
                {SPECIALS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </div>
          <div className="row wrap" style={{ marginTop: 14 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>Showing <strong style={{ color: 'var(--text)' }}>{filtered.length.toLocaleString()}</strong> of {core.pokemon.length.toLocaleString()} forms</span>
            {activeFilterCount > 0 && <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={clearAll}><X /> Clear all filters</button>}
          </div>
        </div>
      )}

      {activeFilterCount > 0 && !showFilters && (
        <div className="dex-active-row">
          {gens.length > 0 && <span className="pill pill-accent">Gen {gens.map((g) => genRoman(g)).join(', ')} <button onClick={() => setGens([])} aria-label="Clear generations"><X size={11} /></button></span>}
          {types.map((t) => <span key={t} className="pill pill-accent cap">{t} <button onClick={() => setTypes(toggle(types, t))} aria-label={`Remove ${t}`}><X size={11} /></button></span>)}
          {games.map((id) => <span key={id} className="pill pill-accent">{core.games.find((g) => g.id === id)?.abbr} <button onClick={() => setGames(toggle(games, id))} aria-label="Remove game"><X size={11} /></button></span>)}
          {formMode !== 'base' && <span className="pill pill-accent">{formMode === 'all' ? 'Every form' : 'Battle forms'} <button onClick={() => setFormMode('base')} aria-label="Clear forms"><X size={11} /></button></span>}
          {special !== 'any' && <span className="pill pill-accent">{SPECIALS.find((s) => s.id === special)?.label} <button onClick={() => setSpecial('any')} aria-label="Clear special filter"><X size={11} /></button></span>}
          <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear all</button>
        </div>
      )}

      <div className="dex-result-head">
        <span><strong>{filtered.length.toLocaleString()}</strong> Pokémon found</span>
        {query && <span className="muted">for “{query}”</span>}
        {stats.favorites.length > 0 && <span className="muted" style={{ marginLeft: 'auto' }}><Heart size={12} style={{ display: 'inline', verticalAlign: -1, color: 'var(--bad)' }} /> {stats.favorites.length} favorited</span>}
      </div>

      {shown.length === 0 ? (
        <div className="card card-pad empty-state">
          <div className="empty-icon"><Search /></div>
          <h3>No Pokémon match those filters</h3>
          <p className="muted">Try removing a type, generation or game filter — or clear everything and search again.</p>
          <button className="btn btn-primary" onClick={clearAll}>Clear all filters</button>
        </div>
      ) : (
        <>
          <div className="dex-grid">
            {shown.map((p) => {
              const fav = stats.favorites.includes(p.id)
              return (
                <Link key={p.id} to={`/dex/${p.id}`} className="dex-card card card-hover" style={typeVars(p.types[0])}>
                  <div className="dex-card-glow" aria-hidden="true" />
                  <div className="dex-card-top">
                    <span className="dex-num mono">{padDex(p.speciesId)}</span>
                    {!p.isDefault && <span className="pill" style={{ fontSize: 10, padding: '2px 7px' }}>{p.formKind === 2 ? 'Cosmetic form' : 'Form'}</span>}
                    <button
                      className={`fav-btn ${fav ? 'active' : ''}`}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(p.id) }}
                      aria-label={fav ? `Remove ${p.display} from favorites` : `Favorite ${p.display}`}
                      title={fav ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Heart size={15} fill={fav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div className="dex-card-art">
                    <PokemonImage pokemon={p} className="dex-card-img" alt={p.display} />
                  </div>
                  <div className="dex-card-info">
                    <h3 className="dex-card-name">{p.display}</h3>
                    <div className="dex-card-types">{p.types.map((t) => <TypeBadge key={t} type={t} size="sm" />)}</div>
                    <div className="dex-card-meta">
                      <span>Gen {genRoman(p.gen)}</span>
                      <span>BST {p.bst}</span>
                      <span>{p.isLegendary ? 'Legendary' : p.isMythical ? 'Mythical' : p.genus.replace(' Pokémon', '')}</span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
          {visible < filtered.length && (
            <div className="load-more-row">
              <button className="btn btn-secondary btn-lg" onClick={() => setVisible((v) => v + 48)}>
                <Loader2 size={16} /> Load {Math.min(48, filtered.length - visible)} more
              </button>
              <span className="muted">Showing {shown.length.toLocaleString()} of {filtered.length.toLocaleString()}</span>
            </div>
          )}
        </>
      )}
      <PageFooter />
    </div>
  )
}
