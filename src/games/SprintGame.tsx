import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Check, Clock, Gamepad2, Keyboard, Play, RotateCcw, Settings2, Sparkles, Star, Target, Timer, Trophy,
  Users, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { Typeahead } from '../components/Typeahead'
import { PokemonImage } from '../components/PokemonImage'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { findPokemon, type ImageStyle } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS } from '../lib/constants'

interface SprintConfig {
  playMode: 'solo' | 'pass'
  players: string[]
  duration: number
  filter: PoolFilter
  allowSuggestions: boolean
  autoSubmit: boolean
}

export default function SprintGamePage() {
  const { core, basePool } = useData()
  const { settings, stats, recordResult } = useApp()
  const defaultConfig: SprintConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2'],
    duration: 60,
    filter: { ...DEFAULT_POOL_FILTER },
    allowSuggestions: true,
    autoSubmit: settings.answerMode === 'auto',
  }
  const [config, setConfig] = useLocalState<SprintConfig>('pokearena.sprint.config.v2', defaultConfig)
  const patch = (p: Partial<SprintConfig>) => setConfig((c) => ({ ...c, ...p }))
  const pool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const players = config.playMode === 'pass' ? config.players.map((n, i) => n.trim() || `Player ${i + 1}`) : ['You']
  const playerCount = players.length

  const [phase, setPhase] = useState<'setup' | 'ready' | 'playing' | 'finished'>('setup')
  const [turnIndex, setTurnIndex] = useState(0)
  const [namedLists, setNamedLists] = useState<Pokemon[][]>([[]])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [runId, setRunId] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const endingRef = useRef(false)
  const recordedRef = useRef(false)

  const currentList = namedLists[turnIndex] || []
  const isPlaying = phase === 'playing'
  const timeLeft = useCountdown(isPlaying, config.duration, () => endTurn(), `${runId}-${turnIndex}`)

  useEffect(() => () => { stopCry() }, [])

  function startGame() {
    if (!pool.length) return
    stopCry()
    setNamedLists(players.map(() => []))
    setTurnIndex(0)
    setInput('')
    setError('')
    endingRef.current = false
    recordedRef.current = false
    setRunId((r) => r + 1)
    if (playerCount > 1) {
      setPhase('ready')
    } else {
      setPhase('playing')
      window.setTimeout(() => inputRef.current?.focus(), 100)
    }
  }

  function beginTurn() {
    endingRef.current = false
    setInput('')
    setError('')
    setPhase('playing')
    window.setTimeout(() => inputRef.current?.focus(), 100)
  }

  function endTurn() {
    if (phase !== 'playing' || endingRef.current) return
    endingRef.current = true
    stopCry()
    sfx('reveal', settings)
    setInput('')
    setError('')
    if (config.playMode === 'pass' && turnIndex + 1 < players.length) {
      setTurnIndex((i) => i + 1)
      setPhase('ready')
    } else {
      setPhase('finished')
    }
  }

  function handleSubmit(match: Pokemon | null, raw: string) {
    if (phase !== 'playing') return
    if (!match) {
      setError(raw.trim() ? `“${raw.trim()}” isn’t a Pokémon in this pool — check the spelling or narrow your scope.` : 'Type a Pokémon name first.')
      setShake((s) => s + 1)
      return
    }
    if (currentList.some((p) => p.id === match.id)) {
      setError(`You already named ${match.display}! Try another.`)
      setInput('')
      setShake((s) => s + 1)
      return
    }
    const updated = [...currentList, match]
    setNamedLists((prev) => prev.map((list, i) => (i === turnIndex ? updated : list)))
    setInput('')
    setError('')
    sfx('correct', settings)
    if (updated.length >= pool.length) {
      window.setTimeout(() => endTurn(), 120)
    } else {
      window.setTimeout(() => inputRef.current?.focus(), 20)
    }
  }

  useEffect(() => {
    if (phase !== 'finished' || recordedRef.current) return
    recordedRef.current = true
    const counts = namedLists.map((l) => l.length)
    const top = Math.max(0, ...counts)
    const total = counts.reduce((a, b) => a + b, 0)
    const accuracy = pool.length ? top / pool.length : 0
    sfx('win', settings)
    fireConfetti(settings, top >= 10 ? 'big' : 'small')
    recordResult({
      game: 'sprint', score: top, correct: top, total: Math.max(1, pool.length), won: top > 0, bestStreak: 0,
      text: `Poké Sprint (${config.duration}s) · ${top} Pokémon named${playerCount > 1 ? ` · ${players[counts.indexOf(top)]} won` : ''}`,
    })
    void total
    void accuracy
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const pct = Math.max(0, Math.min(1, timeLeft / config.duration))
  const timeRounded = Math.ceil(timeLeft)

  /* ============================== Setup ============================== */
  if (phase === 'setup') {
    const total = config.duration
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><Keyboard size={13} /> Typing speed challenge</div>
            <h1 className="page-title">Poké Sprint</h1>
            <p className="page-sub">
              How many Pokémon can you name before the clock hits zero? Pick a scope — every Pokémon, just the starters, one type, one game, one generation —
              then type as many different names as you can. Spelling suggestions help you keep your flow.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><Timer /> 30–120 second runs</span>
            <span className="pill"><Users /> Solo or party relay</span>
            <span className="pill"><Sparkles /> Smart spelling suggestions</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Format &amp; time</h3><p>One solo sprint, or each player takes a timed turn and the highest count wins.</p></div></div>
              <Segmented
                value={config.playMode}
                onChange={(v) => patch({ playMode: v })}
                options={[{ value: 'solo', label: 'Solo sprint', icon: <Target size={14} /> }, { value: 'pass', label: 'Party relay (pass & play)', icon: <Users size={14} /> }]}
              />
              {config.playMode === 'pass' && (
                <div className="mt-2">
                  <PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={8} />
                  <div className="field-help">Players take turns one at a time. Everyone gets the same scope and the same amount of time. Highest unique count wins.</div>
                </div>
              )}
              <div className="mt-2">
                <div className="field-label"><Timer size={13} /> Time per {config.playMode === 'pass' ? 'player' : 'sprint'}</div>
                <Segmented
                  value={config.duration}
                  onChange={(v) => patch({ duration: v })}
                  options={[{ value: 30, label: '30s' }, { value: 45, label: '45s' }, { value: 60, label: '60s' }, { value: 90, label: '90s' }, { value: 120, label: '120s' }]}
                />
                <div className="field-help">This game is always timed — it’s a sprint! Pick a longer duration for a marathon.</div>
              </div>
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Typing assistance</h3><p>Keep suggestions on to fly through tricky spellings, or turn them off for a hard-mode sprint.</p></div></div>
              <ToggleRow
                checked={config.allowSuggestions}
                onChange={(v) => patch({ allowSuggestions: v })}
                title="Typeahead spelling suggestions"
                desc="Shows up to 8 matching names while typing. Click one to submit it instantly (or fill it in confident mode)."
                icon={<Sparkles size={15} />}
              />
              <ToggleRow
                checked={config.autoSubmit}
                onChange={(v) => patch({ autoSubmit: v })}
                title="Auto-catch exact spellings"
                desc="ON: a correctly spelled name submits itself after a tiny pause. OFF: press Enter or click Catch for every name."
                icon={<Zap size={15} />}
              />
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">3</span><div><h3>Sprint scope</h3><p>Only Pokémon in this pool count. Narrow it down for themed challenges like “Kanto only” or “Water types only”.</p></div></div>
              <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={pool.length} />
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><Keyboard size={46} /></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> Fingers ready?</div>
              </div>
              <h3 className="start-title">Poké Sprint</h3>
              <div className="summary-list">
                <div><span>Pool</span><strong>{pool.length.toLocaleString()} possible answers</strong></div>
                <div><span>Scope</span><strong>{filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo sprint' : `${playerCount} players · party relay`}</strong></div>
                <div><span>Time</span><strong>{config.duration}s {config.playMode === 'pass' ? 'per player' : 'total'}</strong></div>
                <div><span>Suggestions</span><strong>{config.allowSuggestions ? 'On' : 'Off'}</strong></div>
                <div><span>Submission</span><strong>{config.autoSubmit ? 'Auto-catch exact names' : 'Enter / Catch to submit'}</strong></div>
              </div>
              {!pool.length ? (
                <div className="alert alert-bad mt-2">No Pokémon match this scope — loosen a filter to sprint.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start Sprint</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Best sprint</span><strong>{stats.sprintBest}</strong></div>
                <div><Star size={14} /><span>Sprints played</span><strong>{stats.sprintPlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Focus Shield locks the Pokédex and search in every tab while the clock runs.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ============================== Ready (pass turn) ============================== */
  if (phase === 'ready') {
    const nextName = players[turnIndex]
    return (
      <GameShell
        gameId="poke-sprint"
        title="Poké Sprint"
        icon={<Keyboard />}
        onExit={() => { stopCry(); setPhase('setup') }}
        meta={<span className="pill"><Users /> {nextName}’s turn</span>}
      >
        <div className="sprint-ready card card-pad">
          <div className="sprint-ready-avatar" style={{ ['--pc' as string]: PLAYER_COLORS[turnIndex % PLAYER_COLORS.length] }}>{nextName.trim().charAt(0).toUpperCase() || '?'}</div>
          <div className="eyebrow">Pass the device</div>
          <h2 className="finish-title">{nextName}, you’re up!</h2>
          <p className="text-2" style={{ maxWidth: 480 }}>
            You have <strong>{config.duration} seconds</strong> to name as many Pokémon as you can from <strong>{pool.length.toLocaleString()} possible answers</strong>.
            No repeats — every unique correct name earns one point.

          </p>
          <div className="chips" style={{ justifyContent: 'center', margin: '8px 0 16px' }}>
            {players.map((p, i) => (
              <span key={i} className={`pill ${i === turnIndex ? 'pill-accent' : ''}`} style={{ borderColor: i === turnIndex ? undefined : PLAYER_COLORS[i % PLAYER_COLORS.length] }}>
                {p} · {(namedLists[i] || []).length}
              </span>
            ))}
          </div>
          <button className="btn btn-primary btn-lg" onClick={beginTurn}><Play /> Start my {config.duration}s</button>
        </div>
      </GameShell>
    )
  }

  /* ============================== Playing ============================== */
  if (phase === 'playing') {
    const currentName = players[turnIndex] || 'You'
    return (
      <GameShell
        gameId="poke-sprint"
        title="Poké Sprint"
        icon={<Keyboard />}
        onExit={() => { stopCry(); setPhase('setup') }}
        meta={
          <>
            {playerCount > 1 && (
              <span className="pill" style={{ borderColor: PLAYER_COLORS[turnIndex % PLAYER_COLORS.length] }}>
                <span className="type-dot" style={{ background: PLAYER_COLORS[turnIndex % PLAYER_COLORS.length], boxShadow: 'none' }} /> {currentName}
              </span>
            )}
            <span className="pill pill-accent"><Star /> {currentList.length} named</span>
            <span className="pill"><Target /> {pool.length.toLocaleString()} in scope</span>
          </>
        }
      >
        <div className={`sprint-timer ${timeRounded <= 10 ? 'urgent' : ''}`}>
          <div className="sprint-time-num">{Math.floor(timeRounded / 60)}:{String(timeRounded % 60).padStart(2, '0')}</div>
          <div className="sprint-timer-track"><i style={{ width: `${pct * 100}%` }} /></div>
          <div className="sprint-timer-meta">
            <span><Clock size={13} /> {config.duration}s sprint{playerCount > 1 ? ` · ${currentName}` : ''}</span>
            <span>{filterSummary(config.filter, core.games)}</span>
          </div>
        </div>

        <div className="card card-pad sprint-input-card">
          <div key={shake} className={shake ? 'shake' : ''}>
            <Typeahead
              pool={pool}
              value={input}
              onChange={(v) => { setInput(v); if (error) setError('') }}
              onSubmit={handleSubmit}
              allowSuggestions={config.allowSuggestions}
              autoSubmit={config.autoSubmit}
              size="lg"
              placeholder="Type a Pokémon name and keep going…"
              inputRef={inputRef}
              autoFocus
              hintText={config.allowSuggestions
                ? (config.autoSubmit ? 'Suggestions are on — pause on a correct name to auto-catch it, or click a suggestion to submit instantly.' : 'Pick a suggestion to fill it in, then press Enter or hit Catch. Every new name is +1.')
                : (config.autoSubmit ? 'Suggestions are off. Spell each name correctly and it submits itself after a beat.' : 'Suggestions are off. Type a full name then press Enter or hit Catch.')}
            />
          </div>
          {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
          <div className="row wrap mt-3" style={{ gap: 10 }}>
            <button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={() => handleSubmit(findPokemon(pool, input), input)}>
              <Check /> Catch it!
            </button>
            <button className="btn btn-secondary btn-lg" onClick={() => endTurn()} title="End this turn early">
              End turn <ArrowRight />
            </button>
          </div>
        </div>

        <div className="sprint-named">
          <div className="row between mb-2">
            <div className="card-title"><Sparkles /> Named so far <span className="pill pill-accent">{currentList.length}</span></div>
            <span className="muted" style={{ fontSize: 12 }}>{Math.max(0, pool.length - currentList.length).toLocaleString()} still available</span>
          </div>
          {currentList.length === 0 ? (
            <div className="sprint-empty">Your catches will appear here. Naming one is worth 1 point — duplicates don’t count.</div>
          ) : (
            <div className="sprint-grid">
              {[...currentList].reverse().map((p) => (
                <div className="sprint-chip" key={p.id}>
                  <PokemonImage pokemon={p} style={'pixel' as ImageStyle} className="sprint-chip-art" />
                  <span>{p.display}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </GameShell>
    )
  }

  /* ============================== Finished ============================== */
  const counts = namedLists.map((l) => l.length)
  const top = Math.max(0, ...counts)
  const winners = players.filter((_, i) => counts[i] === top)
  return (
    <GameShell
      gameId="poke-sprint"
      title="Poké Sprint"
      icon={<Keyboard />}
      onExit={() => { stopCry(); setPhase('setup') }}
    >
      <div className="finish-wrap">
        <div className="card card-pad finish-hero">
          <div className="finish-burst"><Keyboard /></div>
          <div className="eyebrow">{playerCount > 1 ? `${winners.join(' & ')} ${winners.length > 1 ? 'tie' : 'wins'}!` : 'Time!'}</div>
          <h2 className="finish-title">{top} Pokémon in {config.duration} seconds</h2>
          <div className="finish-stats">
            <div><span>Named</span><strong>{top}</strong></div>
            <div><span>Per minute</span><strong>{Math.round((top / config.duration) * 60)}</strong></div>
            <div><span>Pool covered</span><strong>{pool.length ? Math.round((top / pool.length) * 100) : 0}<small>%</small></strong></div>
            <div><span>{playerCount > 1 ? 'Players' : 'Best ever'}</span><strong>{playerCount > 1 ? playerCount : Math.max(stats.sprintBest, top)}</strong></div>
          </div>
          {playerCount > 1 && (
            <div className="podium">
              {players.map((p, i) => (
                <div key={i} className={`podium-row ${counts[i] === top ? 'win' : ''}`}>
                  <span className="player-color" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
                  <strong>{p}</strong>
                  <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{counts[i]} named</span>
                </div>
              ))}
            </div>
          )}
          <div className="row wrap" style={{ justifyContent: 'center', marginTop: 20 }}>
            <button className="btn btn-primary btn-lg" onClick={startGame}><RotateCcw /> Sprint again</button>
            <button className="btn btn-secondary btn-lg" onClick={() => setPhase('setup')}><Settings2 /> Change setup</button>
          </div>
        </div>

        {namedLists.map((list, i) => (
          <div className="card card-pad" key={i}>
            <div className="card-title" style={{ marginBottom: 12 }}>
              <Trophy /> {playerCount > 1 ? `${players[i]}’s ${list.length} catches` : `Your ${list.length} catches`}
            </div>
            {list.length === 0 ? <p className="muted">No Pokémon named in this run.</p> : (
              <div className="sprint-grid">
                {[...list].reverse().map((p) => (
                  <div className="sprint-chip" key={p.id}>
                    <PokemonImage pokemon={p} style="pixel" className="sprint-chip-art" />
                    <span>{p.display}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </GameShell>
  )
}
