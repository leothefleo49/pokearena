import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, AudioLines, BarChart3, BookOpen, Check, ChevronLeft, ChevronRight, Clock, Disc3, Dna, Download,
  ExternalLink, Eye, EyeOff, Gamepad2, Globe2, Heart, History, Image as ImageIcon, Info, MapPin, MoveRight, Ruler, Scale,
  Search, Sparkles, Star, Swords, Volume2, Weight, X,
} from 'lucide-react'
import type { EvoNode, Pokemon } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge, typeVars } from '../components/TypeBadge'
import { Toggle } from '../components/Toggle'
import {
  COLOR_LABELS, EGG_GROUP_LABELS, GROWTH_LABELS, HABITAT_LABELS, LANG_LABELS, MOVE_CLASS_LABELS, SHAPE_LABELS, STAT_META,
  labelFor, pretty,
} from '../lib/constants'
import {
  cryUrl, describeVia, flavorFor, formatHeight, formatWeight, genLabel, genRoman, genderSplit, imageSources, latestFlavor,
  padDex, statTotalAtLevel, typeColor,
} from '../lib/pokemon'
import { playCry, stopCry } from '../lib/audio'
import { PageFooter } from '../components/Layout'
import { ScrollTabs } from '../components/ScrollTabs'

type TabId = 'overview' | 'stats' | 'evolution' | 'moves' | 'games' | 'gallery'

const TABS: { id: TabId; label: string; icon: typeof Info }[] = [
  { id: 'overview', label: 'Overview', icon: Info },
  { id: 'stats', label: 'Stats & Abilities', icon: BarChart3 },
  { id: 'evolution', label: 'Evolution', icon: Dna },
  { id: 'moves', label: 'Moves', icon: Disc3 },
  { id: 'games', label: 'Games & History', icon: Gamepad2 },
  { id: 'gallery', label: 'Gallery & Cries', icon: ImageIcon },
]

const MOVE_METHODS = [
  { key: 0, id: 'level', label: 'Level up' },
  { key: 1, id: 'machine', label: 'TM / HM' },
  { key: 2, id: 'egg', label: 'Egg' },
  { key: 3, id: 'tutor', label: 'Tutor' },
  { key: 4, id: 'other', label: 'Other' },
] as const

function pad4(n: number) { return '#' + String(n).padStart(4, '0') }
function titleCase(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s }

export default function PokemonDetailPage() {
  const { id } = useParams()
  const pid = Number(id)
  const navigate = useNavigate()
  const { core, details, byId, defaultOfSpecies } = useData()
  const { stats, toggleFavorite, markViewed, settings, profile, updateProfile } = useApp()
  const p = useMemo(() => byId.get(pid) ?? null, [byId, pid])
  const [tab, setTab] = useState<TabId>('overview')
  const [flavorLabel, setFlavorLabel] = useState<string | null>(null)
  const [moveMethod, setMoveMethod] = useState<number>(0)
  const [moveSearch, setMoveSearch] = useState('')
  const [moveLimit, setMoveLimit] = useState(36)

  useEffect(() => {
    setTab('overview'); setFlavorLabel(null); setMoveMethod(0); setMoveSearch(''); setMoveLimit(36)
    if (p) markViewed(p.id)
    window.scrollTo({ top: 0 })
    return () => { stopCry() }
  }, [pid, p, markViewed])

  useEffect(() => {
    if (!p) return
    const prev = document.title
    document.title = `${p.display} · PokéArena Pokédex`
    return () => { document.title = prev }
  }, [p])

  if (!p) {
    return (
      <div className="page">
        <div className="card card-pad empty-state">
          <div className="empty-icon"><Search /></div>
          <h2>That Pokémon wasn’t found</h2>
          <p className="muted">The entry #{id} doesn’t exist in this Pokédex.</p>
          <Link to="/dex" className="btn btn-primary"><ArrowLeft /> Back to the Pokédex</Link>
        </div>
      </div>
    )
  }

  const sp = details.species[String(p.speciesId)]
  const entries = sp?.flavor || []
  const flavor = flavorLabel ? flavorFor(p.speciesId, details, flavorLabel) : latestFlavor(details, p.speciesId)
  const flavorIndex = flavor ? Math.max(0, entries.findIndex(([v, t]) => v === flavor.version && t === flavor.text)) : 0
  const forms = (core.formsBySpecies[String(p.speciesId)] || [p.id]).map((fid) => byId.get(fid)).filter(Boolean) as Pokemon[]
  const fav = stats.favorites.includes(p.id)
  const realIndex = core.pokemon.findIndex((x) => x.id === p.id)
  const prev = realIndex > 0 ? core.pokemon[realIndex - 1] : null
  const next = realIndex >= 0 && realIndex < core.pokemon.length - 1 ? core.pokemon[realIndex + 1] : null
  const c1 = typeColor(p.types[0])
  const c2 = typeColor(p.types[1] || p.types[0])
  const defaultP = defaultOfSpecies.get(p.speciesId)
  const past = details.past[String(p.id)] || (defaultP ? details.past[String(defaultP.id)] : undefined)
  const crySupported = p.cry === 1
  const speciesMoves = core.speciesMoves[String(p.speciesId)] || [[], [], [], [], []]
  const tags: string[] = []
  if (p.isLegendary) tags.push('Legendary')
  if (p.isMythical) tags.push('Mythical')
  if (p.isBaby) tags.push('Baby')
  if (core.meta.starters.includes(p.speciesId)) tags.push('Starter family')
  if (core.meta.pseudoLegendaries.includes(p.speciesId)) tags.push('Pseudo-legendary')
  if (!p.isDefault) tags.push(p.formKind === 2 ? 'Cosmetic form' : 'Battle / regional form')
  const femaleRate = genderSplit(p.genderRate)

  return (
    <div className="page detail-page" style={{ ['--hero-a' as string]: c1, ['--hero-b' as string]: c2 }}>
      <div className="detail-nav">
        <Link to="/dex" className="btn btn-ghost btn-sm"><ArrowLeft /> Pokédex</Link>
        <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
          {prev && <Link to={`/dex/${prev.id}`} className="btn btn-secondary btn-sm"><ChevronLeft /> {prev.display}</Link>}
          {next && <Link to={`/dex/${next.id}`} className="btn btn-secondary btn-sm">{next.display} <ChevronRight /></Link>}
        </div>
      </div>

      <section className="detail-hero card">
        <div className="detail-hero-bg" aria-hidden="true" />
        <div className="detail-art-col">
          <PokemonImage pokemon={p} className="detail-art" loading="eager" alt={p.display} />
          <div className="detail-art-shadow" aria-hidden="true" />
        </div>
        <div className="detail-info-col">
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="pill mono" style={{ fontSize: 12 }}>{padDex(p.speciesId)}</span>
            <span className="pill">Gen {genRoman(p.gen)} · {genLabel(p.gen)}</span>
            {tags.map((t) => <span key={t} className="pill pill-accent">{t}</span>)}
          </div>
          <h1 className="detail-name">{p.display}</h1>
          <div className="detail-genus">{p.genus || 'Pokémon'} {!p.isDefault && defaultP ? <span className="muted">· form of {defaultP.display}</span> : null}</div>
          <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
            {p.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}
          </div>
          {flavor && <p className="detail-quote">“{flavor.text}”<span>— {flavor.version} Pokédex</span></p>}
          <div className="row wrap" style={{ gap: 9, marginTop: 16 }}>
            <button className={`btn ${fav ? 'btn-danger' : 'btn-secondary'}`} onClick={() => toggleFavorite(p.id)}>
              <Heart fill={fav ? 'currentColor' : 'none'} /> {fav ? 'Favorited' : 'Favorite'}
            </button>
            {crySupported && <button className="btn btn-secondary" onClick={() => playCry(p.id, settings)}><Volume2 /> Play cry</button>}
            <button className={`btn ${profile.favoritePokemon === p.id ? 'btn-primary' : 'btn-secondary'}`} onClick={() => updateProfile({ favoritePokemon: p.id })} title="Feature this Pokémon on your trainer card">
              <Star fill={profile.favoritePokemon === p.id ? 'currentColor' : 'none'} /> {profile.favoritePokemon === p.id ? 'Card favorite' : 'Set as card favorite'}
            </button>
            <Link to={`/study?tab=compare&a=${p.id}`} className="btn btn-secondary"><Swords /> Compare</Link>
          </div>
          <div className="detail-mini-stats">
            <div><span><Ruler size={13} /> Height</span><strong>{formatHeight(p.height)}</strong></div>
            <div><span><Weight size={13} /> Weight</span><strong>{formatWeight(p.weight)}</strong></div>
            <div><span><BarChart3 size={13} /> Base total</span><strong>{p.bst}</strong></div>
            <div><span><Sparkles size={13} /> Base EXP</span><strong>{p.baseExp}</strong></div>
          </div>
        </div>
      </section>

      {forms.length > 1 && (
        <div className="detail-forms">
          <span className="field-label" style={{ margin: 0 }}><Sparkles size={13} /> Forms of {defaultP?.display || p.display} ({forms.length})</span>
          <div className="form-strip">
            {forms.map((f) => (
              <Link key={f.id} to={`/dex/${f.id}`} className={`form-chip ${f.id === p.id ? 'active' : ''}`} title={f.display}>
                <PokemonImage pokemon={f} style="pixel" className="form-chip-art" alt="" />
                <span>{f.display}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <ScrollTabs className="detail-tabs" ariaLabel="Pokémon entry sections">
        {TABS.map((t) => {
          const Icon = t.icon
          return (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              <Icon /> {t.label}
              {t.id === 'moves' && <span className="count">{speciesMoves.reduce((a, b) => a + b.length, 0)}</span>}
            </button>
          )
        })}
      </ScrollTabs>

      <div className="detail-tab-body">
        {tab === 'overview' && (
          <div className="detail-grid-2">
            <div className="col" style={{ gap: 18 }}>
              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><BookOpen /> Pokédex entries <span className="pill">{entries.length} versions</span></div>
                {entries.length > 0 ? (
                  <>
                    <div className="flavor-box">
                      <p>“{flavor?.text}”</p>
                      <div className="row between" style={{ marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
                        <span className="pill pill-accent">Pokémon {flavor?.version}</span>
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => {
                            const prevIdx = (flavorIndex - 1 + entries.length) % entries.length
                            setFlavorLabel(entries[prevIdx][0])
                          }} aria-label="Previous Pokédex entry"><ChevronLeft /></button>
                          <select className="select select-sm" value={flavor?.version || ''} onChange={(e) => setFlavorLabel(e.target.value)} aria-label="Choose Pokédex entry version" style={{ maxWidth: 190 }}>
                            {entries.map(([v, t], i) => <option key={`${v}-${i}`} value={v}>Pokémon {v}</option>)}
                          </select>
                          <button className="btn btn-secondary btn-sm" onClick={() => {
                            const nextIdx = (flavorIndex + 1) % entries.length
                            setFlavorLabel(entries[nextIdx][0])
                          }} aria-label="Next Pokédex entry"><ChevronRight /></button>
                        </div>
                      </div>
                    </div>
                    <div className="field-help">Entries change between games and generations — use the arrows or dropdown to read every English Pokédex entry for {p.display} over the years.</div>
                  </>
                ) : <p className="muted">No English Pokédex entries recorded for this form.</p>}
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><BarChart3 /> Training &amp; biology</div>
                <div className="fact-grid">
                  <Fact label="Habitat" value={labelFor(HABITAT_LABELS, p.habitat)} />
                  <Fact label="Official color" value={labelFor(COLOR_LABELS, p.color)} />
                  <Fact label="Body shape" value={labelFor(SHAPE_LABELS, p.shape)} />
                  <Fact label="Growth rate" value={labelFor(GROWTH_LABELS, p.growthRate)} />
                  <Fact label="Egg groups" value={p.eggGroups.map((e) => labelFor(EGG_GROUP_LABELS, e)).join(', ') || '—'} />
                  <Fact label="Gender" value={p.genderRate < 0 ? 'Genderless' : `${femaleRate?.male}% ♂ · ${femaleRate?.female}% ♀`} />
                  <Fact label="Capture rate" value={`${p.captureRate} / 255`} />
                  <Fact label="Base happiness" value={`${p.baseHappiness}`} />
                  <Fact label="Hatch cycles" value={`${p.hatchCounter} (${(p.hatchCounter * 257).toLocaleString()} steps)`} />
                  <Fact label="Base experience" value={`${p.baseExp} EXP`} />
                  <Fact label="Introduced" value={`Generation ${genRoman(p.gen)} · ${genLabel(p.gen)}`} />
                  <Fact label="Forms switchable" value={sp?.formsSwitchable ? 'Yes, in-battle / outside battle' : 'No'} />
                </div>
                {femaleRate && (
                  <div className="gender-bar" aria-label="Gender ratio">
                    <span className="male" style={{ width: `${femaleRate.male}%` }}>{femaleRate.male > 12 ? `♂ ${femaleRate.male}%` : ''}</span>
                    <span className="female" style={{ width: `${femaleRate.female}%` }}>{femaleRate.female > 12 ? `♀ ${femaleRate.female}%` : ''}</span>
                  </div>
                )}
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Globe2 /> Names around the world</div>
                <div className="names-grid">
                  {(sp?.names || []).map(([lang, name]) => (
                    <div key={lang} className="name-cell"><span>{LANG_LABELS[lang] || lang}</span><strong>{name}</strong></div>
                  ))}
                </div>
              </section>
            </div>

            <div className="col" style={{ gap: 18 }}>
              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Sparkles /> Abilities</div>
                <div className="ability-list">
                  {p.abilities.map(([name, hidden, slug]) => (
                    <div key={slug} className="ability-row">
                      <div className="row" style={{ gap: 7 }}>
                        <strong>{name}</strong>
                        {hidden ? <span className="pill pill-accent" style={{ fontSize: 10 }}>Hidden</span> : <span className="pill" style={{ fontSize: 10 }}>Standard</span>}
                      </div>
                      <p>{details.abilities[slug]?.desc || 'No description available.'}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Gamepad2 /> Game availability <span className="pill">{p.games.length} games</span></div>
                <div className="game-avail-grid">
                  {core.games.filter((g) => p.games.includes(g.id)).map((g) => (
                    <div key={g.id} className="game-avail" style={{ ['--game-color' as string]: g.color }}>
                      <span className="game-avail-abbr">{g.abbr}</span>
                      <div><strong>{g.short}</strong><small>Gen {genRoman(g.gen)} · {g.year} · {g.region}</small></div>
                    </div>
                  ))}
                </div>
                <div className="field-help">Based on regional Pokédex appearances (DLC included). Some games allow transfer-only Pokémon that aren’t in the regional dex.</div>
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Dna /> Evolution at a glance</div>
                {p.evolvesFrom != null && defaultOfSpecies.get(p.evolvesFrom) ? (
                  <div className="evo-glance">
                    <Link to={`/dex/${defaultOfSpecies.get(p.evolvesFrom)?.id}`} className="evo-glance-item">
                      <PokemonImage pokemon={defaultOfSpecies.get(p.evolvesFrom) as Pokemon} style="pixel" className="review-thumb" />
                      <div><small>Evolves from</small><strong>{defaultOfSpecies.get(p.evolvesFrom)?.display}</strong></div>
                    </Link>
                  </div>
                ) : null}
                <Link to={`/dex/${p.id}`} className="evo-glance-item current" onClick={(e) => { e.preventDefault(); setTab('evolution') }} style={{ cursor: 'pointer' }}>
                  <PokemonImage pokemon={p} style="pixel" className="review-thumb" />
                  <div><small>This Pokémon</small><strong>{p.display}</strong></div>
                  <MoveRight size={15} style={{ marginLeft: 'auto', color: 'var(--muted)' }} />
                </Link>
                <button className="btn btn-secondary btn-sm mt-2" onClick={() => setTab('evolution')}>Open full evolution tree <ArrowRight /></button>
              </section>
            </div>
          </div>
        )}

        {tab === 'stats' && (
          <div className="detail-grid-2">
            <section className="card card-pad">
              <div className="row between mb-3">
                <div className="card-title"><BarChart3 /> Base stats</div>
                <span className="pill pill-accent">Total {p.bst}</span>
              </div>
              <div className="stat-bars">
                {STAT_META.map((s, i) => {
                  const val = p.stats[i]
                  const pct = Math.max(4, Math.min(100, (val / s.max) * 100))
                  return (
                    <div className="stat-big-row" key={s.key}>
                      <span className="stat-big-label">{s.label}</span>
                      <span className="stat-big-val mono">{val}</span>
                      <div className="stat-big-bar"><i style={{ width: `${pct}%`, background: s.color }} /></div>
                    </div>
                  )
                })}
              </div>
              <div className="stat-total-row">
                <span>Base stat total</span>
                <div className="progress" style={{ flex: 1 }}><i style={{ width: `${Math.min(100, (p.bst / 720) * 100)}%` }} /></div>
                <strong className="mono">{p.bst}</strong>
              </div>
              <div className="field-help">Bar scale uses the highest base stat ever recorded for that stat (HP 255, Attack 190, Defense 230, Sp. Atk 194, Sp. Def 230, Speed 200).</div>
            </section>

            <div className="col" style={{ gap: 18 }}>
              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Swords /> Competitive ranges at level 50</div>
                <div className="range-table">
                  <div className="range-head"><span>Stat</span><span>Minimum</span><span>Neutral 31 IV</span><span>Maximum</span></div>
                  {STAT_META.map((s, i) => {
                    const base = p.stats[i]
                    const isHp = i === 0
                    const min = isHp ? statTotalAtLevel(base, true, 50, 0, 0) : statTotalAtLevel(base, false, 50, 0, 0, 0.9)
                    const neu = isHp ? statTotalAtLevel(base, true, 50, 31, 0) : statTotalAtLevel(base, false, 50, 31, 0)
                    const max = isHp ? statTotalAtLevel(base, true, 50, 31, 252) : statTotalAtLevel(base, false, 50, 31, 252, 1.1)
                    return (
                      <div className="range-row" key={s.key}>
                        <span>{s.label}</span><span className="mono muted">{min}</span><span className="mono">{neu}</span><span className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{max}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="field-help">Minimum: 0 IV / 0 EV with a hindering nature (HP has none). Neutral: 31 IV / 0 EV. Maximum: 31 IV / 252 EV with a beneficial nature. Calculated at level 50.</div>
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 10 }}><Info /> Ability details</div>
                <div className="ability-list">
                  {p.abilities.map(([name, hidden, slug]) => (
                    <div key={slug} className="ability-row">
                      <div className="row" style={{ gap: 7 }}><strong>{name}</strong>{hidden ? <span className="pill pill-accent" style={{ fontSize: 10 }}>Hidden</span> : null}</div>
                      <p>{details.abilities[slug]?.desc || 'No description available.'}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="card card-pad" style={{ gridColumn: '1 / -1' }}>
              <div className="card-title" style={{ marginBottom: 12 }}><History /> Changes across generations</div>
              {!past || (!past.types?.length && !past.stats?.length && !past.abilities?.length) ? (
                <p className="muted">This Pokémon’s types, base stats and abilities have never changed between generations. (Or at least, no historical differences are recorded for it.)</p>
              ) : (
                <div className="past-grid">
                  {past.types?.map(([g, ts]) => (
                    <div className="past-card" key={`t-${g}`}>
                      <span className="pill">Up to Gen {genRoman(g)}</span>
                      <small>Former type{g > 1 ? 's' : ''}</small>
                      <div className="row wrap" style={{ gap: 5 }}>{ts.map((t) => <TypeBadge key={t} type={t} size="sm" />)}</div>
                    </div>
                  ))}
                  {past.stats?.map(([g, sm]) => (
                    <div className="past-card" key={`s-${g}`}>
                      <span className="pill">Gen {genRoman(g)}</span>
                      <small>Former base stat{Object.keys(sm).length > 1 ? 's' : ''}</small>
                      <strong>{Object.entries(sm).map(([k, v]) => `${k} ${v}`).join(' · ')}</strong>
                    </div>
                  ))}
                  {past.abilities?.map(([g, ab], idx) => (
                    <div className="past-card" key={`a-${g}-${idx}`}>
                      <span className="pill">Gen {genRoman(g)}</span>
                      <small>Former Abilit{ab.length > 1 ? 'ies' : 'y'}</small>
                      <strong>{ab.map((a) => `${a[0]}${a[1] ? ' (hidden)' : ''}`).join(' · ')}</strong>
                    </div>
                  ))}
                </div>
              )}
              {past?.stats?.some(([g]) => g === 1) && (
                <div className="field-help">In Generation I there was a single Special stat instead of separate Special Attack and Special Defense. Values above show the old Special stat where recorded.</div>
              )}
            </section>
          </div>
        )}

        {tab === 'evolution' && (
          <section className="card card-pad">
            <div className="row between mb-3">
              <div className="card-title"><Dna /> Evolution family</div>
              <span className="pill">Current: {defaultP?.display || p.display}</span>
            </div>
            {(() => {
              const chain = p.evoChain != null ? details.evolutionChains[String(p.evoChain)] : undefined
              if (!chain) return <p className="muted">No evolution data is recorded for this Pokémon.</p>
              const hasAny = chain.e.length > 0
              if (!hasAny) return (
                <div className="evo-single">
                  <EvoNodeCard pokemon={defaultOfSpecies.get(chain.s)} current={chain.s === p.speciesId} />
                  <p className="muted mt-2">This Pokémon does not evolve into or from any other species.</p>
                </div>
              )
              return (
                <div className="evo-tree-wrap">
                  <EvoTree node={chain} currentSpecies={p.speciesId} bySpecies={defaultOfSpecies} isRoot />
                </div>
              )
            })()}
            <div className="field-help">Evolution conditions are shown for the first recorded evolution method. Trade evolutions, stones, friendship, time of day and location requirements are all included. Click any Pokémon to open its Pokédex entry.</div>
          </section>
        )}

        {tab === 'moves' && (
          <section className="card card-pad">
            <div className="row between wrap mb-2" style={{ gap: 12 }}>
              <div className="card-title"><Disc3 /> Moves {!p.isDefault && <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>(species learnset)</span>}</div>
              <div className="search-wrap" style={{ maxWidth: 280, flex: 1, minWidth: 200 }}>
                <Search />
                <input className="input input-sm" placeholder="Search moves…" value={moveSearch} onChange={(e) => { setMoveSearch(e.target.value); setMoveLimit(36) }} aria-label="Search moves" />
              </div>
            </div>
            <ScrollTabs style={{ marginBottom: 14 }} ariaLabel="Move learn methods">
              {MOVE_METHODS.map((m) => (
                <button key={m.id} role="tab" aria-selected={moveMethod === m.key} className={`tab ${moveMethod === m.key ? 'active' : ''}`} onClick={() => { setMoveMethod(m.key); setMoveLimit(36) }}>
                  {m.label} <span className="count">{speciesMoves[m.key]?.length || 0}</span>
                </button>
              ))}
            </ScrollTabs>
            <MoveList moveIds={speciesMoves[moveMethod] || []} search={moveSearch} limit={moveLimit} onMore={() => setMoveLimit((n) => n + 48)} details={details} moveNames={core.moveNames} />
            <div className="field-help">Learnset is the union across all games recorded by PokéAPI. Method buckets: level-up, machine (TM/TR/HM), egg, tutor and other (events, formes, etc.).</div>
          </section>
        )}

        {tab === 'games' && (
          <div className="detail-grid-2">
            <div className="col" style={{ gap: 18 }}>
              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><Gamepad2 /> Pokédex appearances by game</div>
                <div className="game-avail-grid">
                  {core.games.filter((g) => p.games.includes(g.id)).map((g) => (
                    <div key={g.id} className="game-avail" style={{ ['--game-color' as string]: g.color }}>
                      <span className="game-avail-abbr">{g.abbr}</span>
                      <div><strong>{g.short}</strong><small>{g.name} · {g.year}</small></div>
                    </div>
                  ))}
                </div>
                <div className="field-help">Availability is derived from each game’s regional Pokédex (including DLC and expansion dexes). Transfer-only species may be usable without a regional dex entry.</div>
              </section>

              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><MapPin /> Regional Pokédex numbers</div>
                <div className="dexnum-grid">
                  {Object.entries(sp?.dexNumbers || {}).map(([dex, num]) => (
                    <div key={dex} className="dexnum-cell">
                      <span>{details.pokedexes[dex]?.name || pretty(dex)}</span>
                      <strong className="mono">#{String(num).padStart(3, '0')}</strong>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="col" style={{ gap: 18 }}>
              <section className="card card-pad">
                <div className="card-title" style={{ marginBottom: 12 }}><History /> Version-by-version Pokédex entries</div>
                <div className="flavor-archive">
                  {entries.map(([version, text], i) => (
                    <div key={`${version}-${i}`} className="flavor-archive-row">
                      <span className="pill pill-accent">Pokémon {version}</span>
                      <p>{text}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === 'gallery' && (
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad">
              <div className="card-title" style={{ marginBottom: 12 }}><ImageIcon /> Sprites &amp; artwork</div>
              <div className="gallery-grid">
                {([
                  { label: 'Official artwork', style: 'art' as const, shiny: false },
                  { label: 'Official artwork · Shiny', style: 'art' as const, shiny: true },
                  { label: 'HOME 3D render', style: 'home' as const, shiny: false },
                  { label: 'HOME 3D render · Shiny', style: 'home' as const, shiny: true },
                  { label: 'Pixel sprite', style: 'pixel' as const, shiny: false },
                  { label: 'Pixel sprite · Shiny', style: 'pixel' as const, shiny: true },
                ]).map((tile) => (
                  <div className="gallery-tile" key={tile.label}>
                    <div className="gallery-img-wrap">
                      <PokemonImage pokemon={p} style={tile.style} shiny={tile.shiny} className="gallery-img" alt={`${p.display} — ${tile.label}`} />
                    </div>
                    <div className="gallery-cap">
                      <span>{tile.label}</span>
                      <a className="btn btn-ghost btn-icon btn-sm" href={imageSources(p.id, tile.style, tile.shiny)[0]} target="_blank" rel="noreferrer" aria-label={`Open ${tile.label} original`} title="Open original PNG"><ExternalLink /></a>
                    </div>
                  </div>
                ))}
                <div className="gallery-tile">
                  <div className="gallery-img-wrap silhouette-light">
                    <PokemonImage pokemon={p} silhouette silhouetteColor={false} className="gallery-img" alt={`${p.display} black silhouette`} />
                  </div>
                  <div className="gallery-cap"><span>Pure-black silhouette (no background)</span></div>
                </div>
                <div className="gallery-tile">
                  <div className="gallery-img-wrap silhouette-light">
                    <PokemonImage pokemon={p} silhouette silhouetteColor className="gallery-img" alt={`${p.display} type-colored silhouette`} />
                  </div>
                  <div className="gallery-cap"><span>Type-colored silhouette{p.types.length > 1 ? ' · both type colors blended' : ''}</span></div>
                </div>
              </div>
              <div className="field-help">Every image is a transparent PNG or CSS alpha-mask — no scenes or boxes are baked into any Pokémon asset. If a shiny render is unavailable, the site falls back gracefully.</div>
            </section>

            <section className="card card-pad">
              <div className="card-title" style={{ marginBottom: 12 }}><AudioLines /> Cries</div>
              <div className="row wrap" style={{ gap: 10 }}>
                <button className="btn btn-primary" onClick={() => playCry(p.id, settings, { force: true })}><Volume2 /> Play latest cry</button>
                {p.cryLegacy === 1 && <button className="btn btn-secondary" onClick={() => playCry(p.id, settings, { legacy: true, force: true })}><AudioLines /> Play legacy cry</button>}
                <span className="muted" style={{ fontSize: 12.5 }}>{p.cryLegacy === 1 ? 'Legacy cries come from the Game Boy / Game Boy Advance era sound bank.' : 'No legacy cry exists for this Pokémon — it debuted after the legacy cry bank.'}</span>
              </div>
              <div className="field-help">Audio is streamed from the PokeAPI cries archive. Turn cries on or off and adjust volume in Settings.</div>
            </section>
          </div>
        )}
      </div>

      <PageFooter />
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="fact"><span>{label}</span><strong>{value}</strong></div>
}

function EvoNodeCard({ pokemon, current }: { pokemon?: Pokemon; current?: boolean }) {
  if (!pokemon) return null
  return (
    <Link to={`/dex/${pokemon.id}`} className={`evo-node ${current ? 'current' : ''}`} style={typeVars(pokemon.types[0])}>
      <PokemonImage pokemon={pokemon} style="pixel" className="evo-node-art" />
      <div style={{ minWidth: 0 }}>
        <strong>{pokemon.display}</strong>
        <small>{padDex(pokemon.speciesId)} · {pokemon.types.join(' / ')}</small>
      </div>
    </Link>
  )
}

function EvoTree({ node, currentSpecies, bySpecies, isRoot = false }: { node: EvoNode; currentSpecies: number; bySpecies: Map<number, Pokemon>; isRoot?: boolean }) {
  const p = bySpecies.get(node.s)
  return (
    <div className="evo-branch">
      <div className="evo-node-wrap">
        {node.v && <div className="evo-via"><span>{describeVia(node.v)}</span><ArrowRight size={12} /></div>}
        <EvoNodeCard pokemon={p} current={node.s === currentSpecies} />
      </div>
      {node.e.length > 0 && (
        <div className="evo-children">
          {node.e.map((child) => <EvoTree key={child.s} node={child} currentSpecies={currentSpecies} bySpecies={bySpecies} />)}
        </div>
      )}
      {isRoot && node.e.length === 0 && null}
    </div>
  )
}

function MoveList({ moveIds, search, limit, onMore, details, moveNames }: {
  moveIds: number[]
  search: string
  limit: number
  onMore: () => void
  details: ReturnType<typeof useData>['details']
  moveNames: Record<string, string>
}) {
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = moveIds.map((id) => {
      const m = details.moves[String(id)]
      return { id, name: m?.name || moveNames[String(id)] || `Move #${id}`, detail: m }
    })
    if (!q) return rows
    return rows.filter((r) => r.name.toLowerCase().includes(q) || (r.detail?.desc || '').toLowerCase().includes(q) || (r.detail?.type || '').includes(q))
  }, [moveIds, search, details.moves, moveNames])

  if (!moveIds.length) return <p className="muted" style={{ padding: '16px 0' }}>No moves recorded in this learn-method group.</p>
  if (!filtered.length) return <p className="muted" style={{ padding: '16px 0' }}>No moves match “{search}”.</p>
  const shown = filtered.slice(0, limit)
  return (
    <>
      <div className="move-grid">
        {shown.map(({ id, name, detail }) => (
          <div className="move-card" key={id}>
            <div className="move-card-head">
              <strong>{name}</strong>
              <div className="row" style={{ gap: 6 }}>
                {detail?.type && <TypeBadge type={detail.type} size="sm" />}
                {detail?.class && <span className={`move-class ${detail.class}`}>{MOVE_CLASS_LABELS[detail.class] || detail.class}</span>}
              </div>
            </div>
            <div className="move-stats">
              {detail?.power != null && <span><b>Power</b> {detail.power}</span>}
              {detail?.accuracy != null && <span><b>Acc</b> {detail.accuracy}%</span>}
              {detail?.pp != null && <span><b>PP</b> {detail.pp}</span>}
              {detail?.priority ? <span><b>Priority</b> +{detail.priority}</span> : null}
              {detail?.gen ? <span><b>Gen</b> {genRoman(detail.gen)}</span> : null}
            </div>
            {detail?.desc && <p className="move-desc">{detail.desc}</p>}
          </div>
        ))}
      </div>
      {filtered.length > shown.length && (
        <div className="load-more-row">
          <button className="btn btn-secondary" onClick={onMore}>Show {Math.min(48, filtered.length - shown.length)} more moves</button>
          <span className="muted">Showing {shown.length} of {filtered.length}</span>
        </div>
      )}
    </>
  )
}

