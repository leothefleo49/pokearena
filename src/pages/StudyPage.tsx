import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight, ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, Download, Dices, Disc3, Eye, FlaskConical,
  Grid3X3, Heart, Layers, Lightbulb, ListChecks, Plus, RefreshCw, RotateCcw, Search, Shield, Shuffle, Sparkles, Swords,
  Target, Trash2, TrendingUp, Trophy, Users, X, Zap, ZoomIn, ZoomOut,
} from 'lucide-react'
import type { Pokemon } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useLocalState } from '../hooks/useLocalState'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge, typeVars } from '../components/TypeBadge'
import { Typeahead } from '../components/Typeahead'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { Segmented } from '../components/Toggle'
import { ClueIcon } from '../components/ClueIcon'
import { ScrollTabs } from '../components/ScrollTabs'
import { PageFooter } from '../components/Layout'
import {
  COLOR_LABELS, GENERATIONS, MOVE_CLASS_LABELS, STAT_META, TYPE_LIST, labelFor,
} from '../lib/constants'
import { TypeIcon } from '../components/icons'
import { RULES_META, availableTypes, defensiveProfile, formatMult, getTypeChart, type RulesGen } from '../lib/typeChart'
import { buildFacts } from '../lib/facts'
import {
  findPokemon, flavorFor, formatHeight, formatWeight, genRoman, latestFlavor, padDex, shuffle, statTotalAtLevel,
} from '../lib/pokemon'

type StudyTab = 'typechart' | 'flashcards' | 'team' | 'compare' | 'facts' | 'library'

const TABS: { id: StudyTab; label: string; icon: typeof BookOpen }[] = [
  { id: 'typechart', label: 'Type Chart', icon: Grid3X3 },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'team', label: 'Team Builder', icon: Shield },
  { id: 'compare', label: 'Compare', icon: ArrowLeftRight },
  { id: 'facts', label: 'Fun Facts', icon: Lightbulb },
  { id: 'library', label: 'Moves & Abilities', icon: Disc3 },
]

export default function StudyPage() {
  const [sp, setSp] = useSearchParams()
  const rawTab = sp.get('tab') as StudyTab | null
  const tab: StudyTab = TABS.some((t) => t.id === rawTab) ? (rawTab as StudyTab) : 'typechart'
  const setTab = (t: StudyTab) => {
    const next = new URLSearchParams(sp)
    next.set('tab', t)
    setSp(next, { replace: true })
  }
  return (
    <div className="page study-page">
      <div className="page-head">
        <div>
          <div className="eyebrow"><FlaskConical size={13} /> Study Lab</div>
          <h1 className="page-title">Learn it. Drill it. Master it.</h1>
          <p className="page-sub">
            Interactive type charts across three eras, flashcards with progress tracking, a team coverage analyzer, side-by-side comparisons, auto-generated fun facts and a searchable move &amp; ability library.
          </p>
        </div>
      </div>
      <ScrollTabs className="study-tabs" ariaLabel="Study Lab sections">
        {TABS.map((t) => {
          const Icon = t.icon
          return <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}><Icon /> {t.label}</button>
        })}
      </ScrollTabs>
      <div className="study-body">
        {tab === 'typechart' && <TypeChartTab />}
        {tab === 'flashcards' && <FlashcardsTab />}
        {tab === 'team' && <TeamTab />}
        {tab === 'compare' && <CompareTab />}
        {tab === 'facts' && <FactsTab />}
        {tab === 'library' && <LibraryTab />}
      </div>
      <PageFooter />
    </div>
  )
}

/* ================================================================== */
/* Type chart                                                          */
/* ================================================================== */

function TypeChartTab() {
  const { core } = useData()
  const [rules, setRules] = useState<RulesGen>('modern')
  const [mode, setMode] = useState<'attack' | 'defend'>('attack')
  const [zoom, setZoom] = useState(1)
  const [hover, setHover] = useState<{ r: string | null; c: string | null }>({ r: null, c: null })
  const chart = useMemo(() => getTypeChart(core.typeChart, rules), [core.typeChart, rules])
  const types = availableTypes(rules)
  const meta = RULES_META.find((r) => r.id === rules)!
  const zoomIn = () => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))
  const zoomOut = () => setZoom((z) => Math.max(1, Math.round((z - 0.25) * 100) / 100))
  const cellHeightPx = Math.round(36 + (zoom - 1) * 20)
  const cellFontPx = Math.round(12 + (zoom - 1) * 4)
  const cellBg = (m: number) => {
    if (mode === 'defend') {
      // transposed: row is defender, col is attacker
    }
    if (m === 0) return 'rgba(126, 138, 164, .26)'
    if (m === 0.25) return 'rgba(251, 113, 133, .2)'
    if (m === 0.5) return 'rgba(251, 113, 133, .42)'
    if (m === 1) return 'rgba(255,255,255,.035)'
    if (m === 2) return 'rgba(52, 211, 153, .5)'
    if (m >= 4) return 'rgba(52, 211, 153, .82)'
    return 'transparent'
  }
  const cellLabel = (m: number) => (m === 0 ? '0' : m === 0.25 ? '¼' : m === 0.5 ? '½' : m === 1 ? '·' : String(m))

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card card-pad">
        <div className="row between wrap" style={{ gap: 12 }}>
          <div>
            <div className="card-title"><Grid3X3 /> {meta.label} type chart <span className="pill">{types.length} types</span></div>
            <p className="card-sub">{meta.desc} Rows = attacker, columns = defender in attack mode; switch to defence mode to read it the other way around.</p>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <Segmented value={rules} onChange={(v) => setRules(v)} options={RULES_META.map((r) => ({ value: r.id, label: r.label }))} />
            <Segmented value={mode} onChange={(v) => setMode(v)} options={[{ value: 'attack', label: 'Attack →' }, { value: 'defend', label: 'Defend ↓' }]} />
          </div>
        </div>
      </div>

      <div className="card card-pad typechart-card">
        <div className="typechart-toolbar">
          <div className="typechart-toolbar-info">
            <Grid3X3 size={14} />
            <span>The whole chart fits your screen by default. Zoom in for detail — the page still scrolls normally.</span>
          </div>
          <div className="tc-zoom-controls" role="group" aria-label="Chart zoom">
            <button type="button" className="btn btn-secondary btn-sm tc-zoom-btn" onClick={zoomOut} disabled={zoom <= 1} aria-label="Zoom out" title="Zoom out"><ZoomOut size={15} /></button>
            <span className="tc-zoom-value mono" aria-live="polite">{zoom === 1 ? 'Fit · 100%' : `${Math.round(zoom * 100)}%`}</span>
            <button type="button" className="btn btn-secondary btn-sm tc-zoom-btn" onClick={zoomIn} disabled={zoom >= 2.5} aria-label="Zoom in" title="Zoom in"><ZoomIn size={15} /></button>
            <button type="button" className="btn btn-secondary btn-sm tc-zoom-reset" onClick={() => setZoom(1)} disabled={zoom === 1}><RotateCcw size={13} /> Reset fit</button>
          </div>
        </div>
        {zoom > 1 && (
          <div className="scroll-hint">
            <ArrowLeftRight size={14} /> Zoomed to {Math.round(zoom * 100)}% — drag the slider or swipe sideways on the chart. The page itself still scrolls with the mouse wheel or vertical swipe.
          </div>
        )}
        <div className={`typechart-scroll ${zoom > 1 ? 'is-zoomed' : ''}`}>
          <table
            className="typechart"
            style={{ width: `${Math.round(zoom * 100)}%`, ['--tc-cell-h' as string]: `${cellHeightPx}px`, ['--tc-font-size' as string]: `${cellFontPx}px` }}
          >
            <colgroup>
              <col className="tc-col-corner" />
              {types.map((t) => <col key={t} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="tc-corner">{mode === 'attack' ? 'ATK ↓ / DEF →' : 'DEF ↓ / ATK →'}</th>
                {types.map((t) => {
                  const dim = hover.c === t
                  return (
                    <th key={t} className={`tc-col-head ${dim ? 'hl' : ''}`} style={typeVars(t)} title={t}>
                      <TypeIcon type={t} size={16} />
                      <small>{t.slice(0, 3).toUpperCase()}</small>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {types.map((rowT) => (
                <tr key={rowT} className={hover.r === rowT ? 'hl' : ''}>
                  <th className="tc-row-head" style={typeVars(rowT)}>
                    <TypeIcon type={rowT} size={14} /> <span>{rowT[0].toUpperCase() + rowT.slice(1)}</span>
                  </th>
                  {types.map((colT) => {
                    const mult = mode === 'attack' ? chart[rowT]?.[colT] ?? 1 : chart[colT]?.[rowT] ?? 1
                    const isHover = hover.r === rowT || hover.c === colT
                    return (
                      <td
                        key={colT}
                        className={`tc-cell ${mult !== 1 ? (mult > 1 ? 'super' : 'resist') : ''} ${isHover ? 'hl' : ''}`}
                        style={{ background: cellBg(mult) }}
                        onMouseEnter={() => setHover({ r: rowT, c: colT })}
                        onMouseLeave={() => setHover({ r: null, c: null })}
                        title={mode === 'attack' ? `${rowT} attacking ${colT}: ${formatMult(mult)}` : `${colT} attacking ${rowT}: ${formatMult(mult)}`}
                      >
                        {cellLabel(mult)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tc-legend">
          <span><i style={{ background: 'rgba(52,211,153,.82)' }} /> 4× (double weakness)</span>
          <span><i style={{ background: 'rgba(52,211,153,.5)' }} /> 2× super effective</span>
          <span><i style={{ background: 'rgba(255,255,255,.08)' }} /> neutral</span>
          <span><i style={{ background: 'rgba(251,113,133,.42)' }} /> ½× resistant</span>
          <span><i style={{ background: 'rgba(251,113,133,.2)' }} /> ¼× double resist</span>
          <span><i style={{ background: 'rgba(126,138,164,.3)' }} /> 0× immune</span>
        </div>
        <div className="field-help">Tip: hover any row or column to highlight it. Dual-type defenders multiply the two values together: 2× × 2× = 4×, 2× × ½× = 1×, and any 0× makes the whole attack deal nothing.</div>
      </div>

      <div className="rules-notes-grid">
        {RULES_META.map((r) => (
          <div key={r.id} className={`card card-pad rule-note ${rules === r.id ? 'active' : ''}`}>
            <div className="row between"><strong>{r.label}</strong><span className="pill">{r.years}</span></div>
            <p>{r.desc}</p>
            {r.id === 'gen1' && <ul className="mini-list"><li>Ghost → Psychic: 0× (famous bug)</li><li>Bug → Poison &amp; Poison → Bug: both 2×</li><li>Ice → Fire: neutral 1×</li><li>No Dark, Steel or Fairy</li></ul>}
            {r.id === 'gen2' && <ul className="mini-list"><li>Dark &amp; Steel added; no Fairy yet</li><li>Steel resists Ghost and Dark (½×)</li><li>Bug → Poison ½×, Poison → Bug 1×, Ghost → Psychic 2×, Ice → Fire ½×</li></ul>}
            {r.id === 'modern' && <ul className="mini-list"><li>Fairy added — immune to Dragon, resists Dark/Fighting/Bug</li><li>Steel no longer resists Ghost or Dark</li><li>Current since X &amp; Y (2013)</li></ul>}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ================================================================== */
/* Flashcards                                                          */
/* ================================================================== */

function FlashcardsTab() {
  const { core, basePool, details } = useData()
  const { stats, toggleMastered, settings } = useApp()
  const [filter, setFilter] = useLocalState('pokearena.flashcards.filter.v1', { ...DEFAULT_POOL_FILTER })
  const [direction, setDirection] = useLocalState<'art-name' | 'name-art' | 'name-types'>('pokearena.flashcards.direction.v1', 'art-name' as const)
  const pool = useMemo(() => basePool(filter), [basePool, filter])
  const [order, setOrder] = useState<number[]>(() => [])
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [seen, setSeen] = useState(0)
  const [gotIt, setGotIt] = useState(0)
  const [shuffleKey, setShuffleKey] = useState(0)

  // (Re)build the study queue whenever the pool or shuffle key changes.
  useEffect(() => {
    setOrder(shuffle(pool.map((p) => p.id)))
    setIdx(0); setFlipped(false); setSeen(0); setGotIt(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, shuffleKey])

  const current: Pokemon | undefined = order.length ? core.pokemon.find((p) => p.id === order[idx % order.length]) : undefined
  const mastered = current ? stats.studyMastered.includes(current.speciesId) : false
  const sp = current ? details.species[String(current.speciesId)] : undefined
  const perfect = pool.length > 0 && gotIt >= Math.min(pool.length, 25)

  const next = (master: boolean) => {
    if (!current) return
    if (master && !mastered) {
      toggleMastered(current.speciesId)
      setGotIt((n) => n + 1)
    }
    setSeen((n) => n + 1)
    setFlipped(false)
    setIdx((i) => i + 1)
  }

  // Space flips the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.code === 'Space') { e.preventDefault(); setFlipped((f) => !f) }
      if (flipped && (e.key === 'ArrowRight' || e.key === '1')) next(true)
      if (flipped && (e.key === 'ArrowLeft' || e.key === '2')) next(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipped, current?.id, mastered])

  return (
    <div className="config-layout">
      <div className="col" style={{ gap: 18 }}>
        <div className="card card-pad">
          <div className="row between wrap" style={{ gap: 12 }}>
            <div>
              <div className="card-title"><Layers /> Flashcard drill</div>
              <p className="card-sub">Click the card or press Space to flip. Mark “Got it” to add the species to your mastered list, or “Again” to cycle it back later. Keyboard: Space = flip, → = got it, ← = again.</p>
            </div>
            <Segmented value={direction} onChange={(v) => setDirection(v)} options={[{ value: 'art-name', label: 'Art → Name' }, { value: 'name-art', label: 'Name → Art' }, { value: 'name-types', label: 'Name → Types' }]} />
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 14 }}>
            <span className="pill"><Eye /> Card {order.length ? (idx % order.length) + 1 : 0} of {order.length}</span>
            <span className="pill pill-accent"><Check /> {stats.studyMastered.length} species mastered</span>
            <span className="pill"><Sparkles /> This session: {seen} seen · {gotIt} got it</span>
            <button className="btn btn-secondary btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShuffleKey((k) => k + 1)}><Shuffle /> Shuffle deck</button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setOrder(shuffle(pool.map((p) => p.id).filter((id) => !stats.studyMastered.includes(id)))); setIdx(0); setFlipped(false); setSeen(0); setGotIt(0) }}><Target /> Drill unmastered only</button>
          </div>
        </div>

        {current ? (
          <div className="flash-stage">
            <button className={`flashcard ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped((f) => !f)} aria-label="Flip flashcard">
              {!flipped ? (
                <div className="flash-face flash-front">
                  <span className="flash-tag">{direction === 'art-name' ? 'Who’s this Pokémon?' : direction === 'name-art' ? 'Picture this Pokémon' : 'What are its types?'}</span>
                  {direction === 'art-name' ? (
                    <>
                      <PokemonImage pokemon={current} style={settings.imageStyle} className="flash-art" loading="eager" alt="Mystery Pokémon" />
                      <span className="flash-hint"><Sparkles size={13} /> Click or press Space to reveal</span>
                    </>
                  ) : (
                    <>
                      <div className="flash-name">{current.display}</div>
                      <div className="muted">Gen {genRoman(current.gen)} · {current.genus}</div>
                      <span className="flash-hint"><Sparkles size={13} /> Click or press Space to reveal</span>
                    </>
                  )}
                </div>
              ) : (
                <div className="flash-face flash-back">
                  <span className="flash-tag">Answer</span>
                  {direction === 'name-types' ? (
                    <>
                      <div className="flash-name" style={{ fontSize: 'clamp(26px, 4vw, 42px)' }}>{current.display}</div>
                      <div className="row wrap" style={{ gap: 8, justifyContent: 'center', marginTop: 10 }}>{current.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
                      <div className="muted" style={{ marginTop: 10 }}>{current.genus} · {current.types.length === 1 ? 'Single type' : 'Dual type'}</div>
                    </>
                  ) : (
                    <>
                      <div className="row wrap" style={{ justifyContent: 'center', alignItems: 'center', gap: 16 }}>
                        {direction === 'name-art' && <PokemonImage pokemon={current} style={settings.imageStyle} className="flash-art-sm" loading="eager" alt={current.display} />}
                        <div>
                          <div className="flash-name">{current.display}</div>
                          <div className="row wrap" style={{ gap: 6, justifyContent: direction === 'name-art' ? 'flex-start' : 'center', marginTop: 8 }}>{current.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
                          <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>{current.genus} · Gen {genRoman(current.gen)} · BST {current.bst}</div>
                        </div>
                      </div>
                      {sp?.flavor.length ? <p className="reveal-flavor" style={{ textAlign: 'left', maxWidth: 560 }}>“{sp.flavor[sp.flavor.length - 1][1]}”<span>— {sp.flavor[sp.flavor.length - 1][0]} Pokédex</span></p> : null}
                    </>
                  )}
                </div>
              )}
            </button>
            <div className="row wrap" style={{ gap: 10, justifyContent: 'center', marginTop: 14 }}>
              <button className="btn btn-secondary btn-lg" onClick={() => next(false)}><RotateCcw /> Again <kbd className="kbd">←</kbd></button>
              <button className="btn btn-primary btn-lg" onClick={() => next(true)}><Check /> Got it {mastered ? '(mastered)' : ''} <kbd className="kbd">→</kbd></button>
            </div>
            {perfect && <div className="alert alert-good mt-3" style={{ justifyContent: 'center' }}><Trophy size={16} /> Great session — 25+ cards locked in. Keep going to finish the deck!</div>}
          </div>
        ) : (
          <div className="card card-pad empty-state"><div className="empty-icon"><Layers /></div><h3>No cards in this pool</h3><p className="muted">Loosen the filters to add Pokémon to your study deck.</p></div>
        )}
      </div>

      <aside className="config-aside">
        <div className="card card-pad">
          <PoolSelector filter={filter} onChange={setFilter} games={core.games} resultCount={pool.length} />
        </div>
      </aside>
    </div>
  )
}

/* ================================================================== */
/* Team builder                                                        */
/* ================================================================== */

function TeamTab() {
  const { core, details, basePool } = useData()
  const [teamIds, setTeamIds] = useLocalState<number[]>('pokearena.team.v1', [])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const base = useMemo(() => basePool({}), [basePool])
  const team = teamIds.map((id) => core.pokemon.find((p) => p.id === id)).filter(Boolean) as Pokemon[]

  const add = (p: Pokemon | null) => {
    if (!p) { setError('Pick a recognized Pokémon name.'); return }
    if (teamIds.includes(p.id)) { setError(`${p.display} is already on the team.`); return }
    if (teamIds.length >= 6) { setError('A team can hold at most 6 Pokémon.'); return }
    setTeamIds([...teamIds, p.id]); setQuery(''); setError('')
  }
  const remove = (id: number) => setTeamIds(teamIds.filter((x) => x !== id))
  const totals = STAT_META.map((_, i) => team.reduce((s, p) => s + p.stats[i], 0))
  const avgBst = team.length ? Math.round(team.reduce((s, p) => s + p.bst, 0) / team.length) : 0

  const analysis = useMemo(() => {
    const incoming = TYPE_LIST.map((atk) => {
      let weak = 0, resist = 0, neutral = 0
      const weakMembers: string[] = []
      for (const p of team) {
        const mult = p.types.reduce((m, t) => m * (core.typeChart[atk]?.[t] ?? 1), 1)
        if (mult > 1) { weak += 1; weakMembers.push(p.display) } else if (mult < 1) resist += 1; else neutral += 1
      }
      return { atk, weak, resist, neutral, weakMembers }
    }).sort((a, b) => b.weak - a.weak || a.resist - b.resist)
    const defensivelyCovered = incoming.filter((x) => x.weak > 0).length
    const uncoveredThreats = incoming.filter((x) => x.weak > 0 && x.resist === 0)
    const offense = TYPE_LIST.map((def) => {
      const hitters = team.filter((p) => p.types.some((atk) => (core.typeChart[atk]?.[def] ?? 1) > 1))
      return { def, hitters: hitters.map((h) => h.display) }
    })
    const uncoveredOffense = offense.filter((o) => o.hitters.length === 0)
    return { incoming, defensivelyCovered, uncoveredThreats, offense, uncoveredOffense }
  }, [team, core.typeChart])

  const sample = [6, 9, 3, 25, 448, 282]
  const exportTeam = () => {
    const data = { app: 'pokearena', kind: 'team', exportedAt: new Date().toISOString(), pokemon: team.map((p) => ({ id: p.id, name: p.display })) }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'pokearena-team.json'; a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card card-pad">
        <div className="row between wrap" style={{ gap: 12, marginBottom: 12 }}>
          <div>
            <div className="card-title"><Shield /> Team Builder &amp; Coverage Analyzer</div>
            <p className="card-sub">Build a team of up to six. The analyzer shows shared weaknesses, uncovered attacking types and average stats — perfect for planning a playthrough or drafting with friends.</p>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setTeamIds(sample)}><Sparkles /> Load sample team</button>
            <button className="btn btn-secondary btn-sm" onClick={exportTeam} disabled={!team.length}><Download /> Export team JSON</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setTeamIds([])} disabled={!team.length}><Trash2 /> Clear</button>
          </div>
        </div>
        <div className="team-slots">
          {Array.from({ length: 6 }).map((_, i) => {
            const p = team[i]
            return p ? (
              <div key={p.id} className="team-slot filled" style={typeVars(p.types[0])}>
                <button className="team-remove" onClick={() => remove(p.id)} aria-label={`Remove ${p.display}`}><X size={13} /></button>
                <Link to={`/dex/${p.id}`}><PokemonImage pokemon={p} className="team-slot-art" alt={p.display} /></Link>
                <strong>{p.display}</strong>
                <div className="row" style={{ gap: 4, justifyContent: 'center' }}>{p.types.map((t) => <TypeBadge key={t} type={t} size="sm" />)}</div>
                <small className="muted">BST {p.bst}</small>
              </div>
            ) : (
              <div key={`empty-${i}`} className="team-slot empty">
                <Plus size={20} />
                <span>Slot {i + 1}</span>
              </div>
            )
          })}
        </div>
        <div className="row wrap mt-2" style={{ gap: 10 }}>
          <div style={{ flex: 1, minWidth: 260, maxWidth: 520 }}>
            <Typeahead
              pool={base}
              value={query}
              onChange={(v) => { setQuery(v); if (error) setError('') }}
              onPick={(p) => add(p)}
              onSubmit={(match, raw) => add(match || findPokemon(base, raw))}
              allowSuggestions
              placeholder={team.length >= 6 ? 'Team is full — remove someone to add another' : 'Add a Pokémon to your team…'}
              disabled={team.length >= 6}
              size="md"
              hintText="Suggestions help with spelling. Pick one or type a full name and press Enter."
            />
          </div>
          <button className="btn btn-primary" onClick={() => add(findPokemon(base, query))} disabled={team.length >= 6 || !query.trim()}><Plus /> Add to team</button>
        </div>
        {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
      </div>

      {team.length === 0 ? (
        <div className="card card-pad empty-state">
          <div className="empty-icon"><Shield /></div>
          <h3>Your team sheet is empty</h3>
          <p className="muted">Add Pokémon above or load the sample team to see the coverage analyzer in action.</p>
        </div>
      ) : (
        <>
          <div className="team-overview-grid">
            <div className="card card-pad">
              <div className="card-title" style={{ marginBottom: 10 }}><TrendingUp /> Team stats</div>
              <div className="stat-bars">
                {STAT_META.map((s, i) => (
                  <div className="stat-row" key={s.key}>
                    <span className="stat-label">{s.label}</span>
                    <span className="stat-val mono">{totals[i]}</span>
                    <div className="stat-bar"><i style={{ width: `${Math.min(100, (totals[i] / (s.max * Math.max(1, team.length))) * 100)}%`, background: s.color }} /></div>
                  </div>
                ))}
              </div>
              <div className="fact-grid mt-2">
                <div className="fact"><span>Members</span><strong>{team.length} / 6</strong></div>
                <div className="fact"><span>Average BST</span><strong>{avgBst}</strong></div>
                <div className="fact"><span>Total BST</span><strong>{team.reduce((s, p) => s + p.bst, 0)}</strong></div>
                <div className="fact"><span>Defensive coverage</span><strong>{analysis.defensivelyCovered}/{TYPE_LIST.length} attacking types hit someone super effectively</strong></div>
              </div>
            </div>
            <div className="card card-pad">
              <div className="card-title" style={{ marginBottom: 10 }}><Target /> Offensive coverage</div>
              <p className="card-sub" style={{ marginBottom: 10 }}>Defending types your team can hit for 2× or more using STAB (the Pokémon’s own types).</p>
              <div className="chips">
                {TYPE_LIST.map((t) => {
                  const hit = analysis.offense.find((o) => o.def === t)
                  const covered = !!hit?.hitters.length
                  return (
                    <span key={t} className={`pill ${covered ? 'pill-good' : 'pill-bad'}`} style={{ opacity: covered ? 1 : 0.85 }} title={covered ? `Hitters: ${hit?.hitters.join(', ')}` : 'No team member has a super-effective STAB type'}>
                      <TypeIcon type={t} size={12} /> {t} {covered ? <Check size={11} /> : <X size={11} />}
                    </span>
                  )
                })}
              </div>
              {analysis.uncoveredOffense.length > 0 && <div className="field-help">Not super-effectively covered by STAB: {analysis.uncoveredOffense.map((o) => o.def).join(', ')}. Coverage moves via TMs can fill these gaps.</div>}
            </div>
          </div>

          <div className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><Swords /> Incoming damage — shared weaknesses</div>
            <div className="threat-grid">
              {analysis.incoming.map((x) => (
                <div key={x.atk} className={`threat-card ${x.weak > 0 ? (x.resist > 0 ? 'mixed' : 'danger') : x.resist > 0 ? 'safe' : ''}`} style={typeVars(x.atk)}>
                  <div className="row between"><span className="row" style={{ gap: 6, fontWeight: 700 }}><TypeIcon type={x.atk} size={14} /> {x.atk}</span><span className="mono" style={{ fontSize: 12 }}>{x.weak} weak · {x.resist} resist</span></div>
                  <div className="threat-bars">
                    <i className="w" style={{ width: `${(x.weak / team.length) * 100}%` }} />
                    <i className="r" style={{ width: `${(x.resist / team.length) * 100}%` }} />
                  </div>
                  {x.weak > 0 && <small>{x.weakMembers.join(', ')}</small>}
                </div>
              ))}
            </div>
            {analysis.uncoveredThreats.length > 0 && (
              <div className="alert alert-warn mt-3"><Zap size={15} /><div><strong>Pressure points:</strong> no team member resists {analysis.uncoveredThreats.map((t) => t.atk).join(', ')}. Consider adding a resist or an immunity.</div></div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/* ================================================================== */
/* Compare                                                             */
/* ================================================================== */

function CompareSlot({ label, selected, onSelect }: { label: string; selected: Pokemon | null; onSelect: (p: Pokemon) => void }) {
  const { core } = useData()
  const [text, setText] = useState(selected?.display || '')
  const pool = useMemo(() => core.pokemon.filter((p) => p.isDefault), [core.pokemon])
  useEffect(() => { setText(selected?.display || '') }, [selected?.id])
  return (
    <div className="compare-picker">
      <span className="field-label"><span className="pill" style={{ padding: '1px 7px', fontSize: 10 }}>{label}</span> Choose a Pokémon</span>
      <Typeahead
        pool={pool}
        value={text}
        onChange={(v) => { setText(v) }}
        onPick={(p) => onSelect(p)}
        onSubmit={(match, raw) => { const p = match || findPokemon(pool, raw); if (p) onSelect(p) }}
        allowSuggestions
        placeholder="Search a Pokémon…"
        size="md"
        hintText="Pick a suggestion or press Enter on an exact name."
      />
    </div>
  )
}

function CompareTab() {
  const { core, details, byId } = useData()
  const [sp, setSp] = useSearchParams()
  const aParam = Number(sp.get('a'))
  const bParam = Number(sp.get('b'))
  const [a, setA] = useState<Pokemon | null>(() => byId.get(aParam) || byId.get(25) || null)
  const [b, setB] = useState<Pokemon | null>(() => byId.get(bParam) || byId.get(6) || null)
  const [shiny, setShiny] = useState(false)

  const pick = (which: 'a' | 'b', p: Pokemon) => {
    const next = new URLSearchParams(sp)
    next.set('tab', 'compare'); next.set(which, String(p.id))
    setSp(next, { replace: true })
    if (which === 'a') setA(p); else setB(p)
  }

  if (!a || !b) return <div className="card card-pad empty-state"><h3>Pick two Pokémon to compare</h3></div>

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card card-pad">
        <div className="row between wrap" style={{ gap: 12 }}>
          <div><div className="card-title"><ArrowLeftRight /> Side-by-side comparison</div><p className="card-sub">Compare base stats, abilities, physical data and game availability. Higher value in each row is highlighted.</p></div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setShiny((s) => !s)}><Sparkles /> {shiny ? 'Shiny artwork: ON' : 'Show shiny artwork'}</button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setA(b); setB(a); const next = new URLSearchParams(sp); next.set('a', String(b.id)); next.set('b', String(a.id)); setSp(next, { replace: true }) }}><RefreshCw /> Swap</button>
          </div>
        </div>
        <div className="compare-pickers">
          <CompareSlot label="A" selected={a} onSelect={(p) => pick('a', p)} />
          <CompareSlot label="B" selected={b} onSelect={(p) => pick('b', p)} />
        </div>
      </div>

      <div className="compare-grid">
        {[a, b].map((p, i) => {
          const fl = latestFlavor(details, p.speciesId)
          return (
            <div key={i} className="card card-pad compare-card" style={typeVars(p.types[0])}>
              <div className="row between"><span className="pill pill-accent">Pokémon {i === 0 ? 'A' : 'B'}</span><span className="pill mono">{padDex(p.speciesId)}</span></div>
              <div className="compare-art-wrap"><PokemonImage pokemon={p} shiny={shiny} className="compare-art" loading="eager" alt={p.display} /></div>
              <h2 className="reveal-name" style={{ textAlign: 'center' }}>{p.display}</h2>
              <div className="row wrap" style={{ gap: 6, justifyContent: 'center', marginTop: 6 }}>{p.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
              <div className="muted center" style={{ fontSize: 12.5, marginTop: 6 }}>{p.genus} · Gen {genRoman(p.gen)} · {p.isLegendary ? 'Legendary' : p.isMythical ? 'Mythical' : p.isBaby ? 'Baby' : 'Standard'}</div>
              {fl && <p className="reveal-flavor">“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
              <div className="fact-grid" style={{ marginTop: 12 }}>
                <div className="fact"><span>Height</span><strong>{formatHeight(p.height)}</strong></div>
                <div className="fact"><span>Weight</span><strong>{formatWeight(p.weight)}</strong></div>
                <div className="fact"><span>Abilities</span><strong>{p.abilities.map((x) => x[0]).join(', ')}</strong></div>
                <div className="fact"><span>Games</span><strong>{p.games.length} regional Pokédex appearances</strong></div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="card card-pad">
        <div className="card-title" style={{ marginBottom: 14 }}><TrendingUp /> Stat comparison</div>
        <div className="compare-rows">
          {STAT_META.map((s, i) => {
            const va = a.stats[i], vb = b.stats[i]
            const max = Math.max(va, vb, 1)
            return (
              <div key={s.key} className="compare-row">
                <div className={`compare-val left ${va > vb ? 'win' : va < vb ? 'lose' : ''}`}><strong className="mono">{va}</strong><div className="compare-bar left"><i style={{ width: `${(va / max) * 100}%`, background: s.color }} /></div></div>
                <span className="compare-stat-label">{s.label}</span>
                <div className={`compare-val right ${vb > va ? 'win' : vb < va ? 'lose' : ''}`}><strong className="mono">{vb}</strong><div className="compare-bar right"><i style={{ width: `${(vb / max) * 100}%`, background: s.color }} /></div></div>
              </div>
            )
          })}
          <div className="compare-row total">
            <div className={`compare-val left ${a.bst > b.bst ? 'win' : a.bst < b.bst ? 'lose' : ''}`}><strong className="mono">{a.bst}</strong></div>
            <span className="compare-stat-label">Base stat total</span>
            <div className={`compare-val right ${b.bst > a.bst ? 'win' : b.bst < a.bst ? 'lose' : ''}`}><strong className="mono">{b.bst}</strong></div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ================================================================== */
/* Facts                                                               */
/* ================================================================== */

function FactsTab() {
  const { core, details } = useData()
  const facts = useMemo(() => buildFacts(core, details), [core, details])
  const base = useMemo(() => core.pokemon.filter((p) => p.isDefault), [core.pokemon])
  const allPokemon = core.pokemon

  const boards = useMemo(() => {
    const mk = (label: string, fn: (p: Pokemon) => number, mode: 'high' | 'low' = 'high', pool = base) => ({
      label, mode,
      rows: [...pool].sort((x, y) => (mode === 'high' ? fn(y) - fn(x) : fn(x) - fn(y))).slice(0, 5).map((p) => ({ p, v: fn(p) })),
    })
    return [
      mk('Highest BST (all forms)', (p) => p.bst, 'high', allPokemon),
      mk('Fastest (all forms)', (p) => p.stats[5], 'high', allPokemon),
      mk('Highest HP (all forms)', (p) => p.stats[0], 'high', allPokemon),
      mk('Highest Attack (all forms)', (p) => p.stats[1], 'high', allPokemon),
      mk('Highest Defense (all forms)', (p) => p.stats[2], 'high', allPokemon),
      mk('Highest Sp. Atk (all forms)', (p) => p.stats[3], 'high', allPokemon),
      mk('Highest Sp. Def (all forms)', (p) => p.stats[4], 'high', allPokemon),
      mk('Heaviest (base species)', (p) => p.weight, 'high', base),
    ]
  }, [base, allPokemon])

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card card-pad">
        <div className="card-title" style={{ marginBottom: 8 }}><Lightbulb /> Fun facts, generated live from the data</div>
        <p className="card-sub" style={{ marginBottom: 12 }}>Every fact below is computed from the archive each time you open this page — no hand-written guesses, all maths on the {allPokemon.length.toLocaleString()} forms.</p>
        <div className="facts-grid">
          {facts.map((f, i) => (
            <div key={i} className="fact-card">
              <span className="fact-num">{String(i + 1).padStart(2, '0')}</span>
              <p>{f}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="section-head" style={{ margin: 0 }}><h2 className="section-title"><Trophy /> Superlative leaderboards</h2><span className="muted" style={{ fontSize: 12 }}>All forms included unless noted · top 5 each</span></div>
      <div className="boards-grid">
        {boards.map((b) => (
          <div className="card card-pad" key={b.label}>
            <div className="card-title" style={{ marginBottom: 10, fontSize: 15 }}>{b.label}</div>
            <div className="board-rows">
              {b.rows.map((r, i) => (
                <Link key={r.p.id} to={`/dex/${r.p.id}`} className="board-row">
                  <span className="podium-rank">{i + 1}</span>
                  <PokemonImage pokemon={r.p} style="pixel" className="review-thumb" decorative />
                  <div style={{ flex: 1, minWidth: 0 }}><strong>{r.p.display}</strong><small>{r.p.isDefault ? r.p.genus : `${r.p.display} · form`}</small></div>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>{b.label.includes('Heaviest') ? formatWeight(r.v).split(' · ')[1] : r.v}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="card card-pad">
        <div className="card-title" style={{ marginBottom: 8 }}><BookOpen /> Quick data notes</div>
        <ul className="mini-list">
          <li>Base species counts: {base.length}; alternate forms: {allPokemon.length - base.length}. Four Koraidon/Miraidon ride modes without official sprites or names are excluded.</li>
          <li>Height is stored in decimetres and weight in hectograms in the source data; converted values are rounded for display.</li>
          <li>“Base species” leaderboards use the default form of each species; “all forms” includes Mega Evolutions, regional variants, Gigantamax and other battle forms.</li>
          <li>Data comes from PokéAPI and includes Legends: Z-A, Mega Dimension and Pokémon Champions content where available.</li>
        </ul>
      </div>
    </div>
  )
}

/* ================================================================== */
/* Library                                                             */
/* ================================================================== */

function LibraryTab() {
  const { core, details } = useData()
  const [kind, setKind] = useState<'moves' | 'abilities'>('moves')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(36)

  const moves = useMemo(() => Object.values(details.moves), [details.moves])
  const abilities = useMemo(() => Object.values(details.abilities), [details.abilities])
  const q = query.trim().toLowerCase()
  const filteredMoves = useMemo(() => !q ? moves : moves.filter((m) => m.name.toLowerCase().includes(q) || (m.desc || '').toLowerCase().includes(q) || (m.type || '').includes(q) || m.class.includes(q)), [moves, q])
  const filteredAbilities = useMemo(() => !q ? abilities : abilities.filter((a) => a.name.toLowerCase().includes(q) || (a.desc || '').toLowerCase().includes(q)), [abilities, q])
  const shownMoves = filteredMoves.slice(0, limit)
  const shownAbilities = filteredAbilities.slice(0, limit)

  useEffect(() => { setLimit(36) }, [kind, query])

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card card-pad">
        <div className="row between wrap" style={{ gap: 12 }}>
          <div>
            <div className="card-title"><Disc3 /> Move &amp; Ability Library</div>
            <p className="card-sub">{moves.length} moves and {abilities.length} abilities with types, damage class, power, accuracy, PP and descriptions. Cross-check any learnset you see in the Pokédex.</p>
          </div>
          <Segmented value={kind} onChange={(v) => setKind(v)} options={[{ value: 'moves', label: `Moves (${moves.length})` }, { value: 'abilities', label: `Abilities (${abilities.length})` }]} />
        </div>
        <div className="search-wrap mt-2" style={{ maxWidth: 480 }}>
          <Search />
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={kind === 'moves' ? 'Search moves by name, type, class or effect…' : 'Search abilities by name or effect…'} aria-label="Search library" />
        </div>
      </div>

      {kind === 'moves' ? (
        <>
          <div className="move-grid">
            {shownMoves.map((m) => (
              <div className="move-card" key={m.name + (m.gen || '')}>
                <div className="move-card-head">
                  <strong>{m.name}</strong>
                  <div className="row" style={{ gap: 6 }}>
                    {m.type && <TypeBadge type={m.type} size="sm" />}
                    <span className={`move-class ${m.class}`}>{MOVE_CLASS_LABELS[m.class] || m.class}</span>
                  </div>
                </div>
                <div className="move-stats">
                  {m.power != null && <span><b>Power</b> {m.power}</span>}
                  {m.accuracy != null && <span><b>Acc</b> {m.accuracy}%</span>}
                  {m.pp != null && <span><b>PP</b> {m.pp}</span>}
                  {m.priority ? <span><b>Priority</b> +{m.priority}</span> : null}
                  {m.gen ? <span><b>Gen</b> {genRoman(m.gen)}</span> : null}
                </div>
                {m.desc && <p className="move-desc">{m.desc}</p>}
              </div>
            ))}
          </div>
          {filteredMoves.length > shownMoves.length && (
            <div className="load-more-row"><button className="btn btn-secondary" onClick={() => setLimit((n) => n + 48)}>Show 48 more moves</button><span className="muted">Showing {shownMoves.length} of {filteredMoves.length}</span></div>
          )}
        </>
      ) : (
        <>
          <div className="ability-grid">
            {shownAbilities.map((a) => (
              <div className="move-card" key={a.name}>
                <div className="move-card-head"><strong>{a.name}</strong>{a.gen ? <span className="pill">Gen {genRoman(a.gen)}</span> : null}</div>
                <p className="move-desc">{a.desc || 'No description available.'}</p>
              </div>
            ))}
          </div>
          {filteredAbilities.length > shownAbilities.length && (
            <div className="load-more-row"><button className="btn btn-secondary" onClick={() => setLimit((n) => n + 48)}>Show 48 more abilities</button><span className="muted">Showing {shownAbilities.length} of {filteredAbilities.length}</span></div>
          )}
        </>
      )}
      {((kind === 'moves' && !filteredMoves.length) || (kind === 'abilities' && !filteredAbilities.length)) && <div className="card card-pad empty-state"><div className="empty-icon"><Search /></div><h3>No results for “{query}”</h3></div>}
    </div>
  )
}

void [COLOR_LABELS, GENERATIONS, ClueIcon, Dices, FlaskConical, ListChecks, ChevronLeft, ChevronRight, Users, Heart, labelFor, defensiveProfile, flavorFor, statTotalAtLevel, filterSummary]
