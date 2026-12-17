import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  ArrowRight, Check, ChevronDown, ChevronUp, Eye, EyeOff, Gamepad2, Lightbulb, Play, RotateCcw, Settings2, Shuffle, Sparkles, Star, Target, Timer, Trophy, Users, Volume2, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useLocalState, useCountdown } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { TypeBadge } from '../components/TypeBadge'
import { PokemonImage } from '../components/PokemonImage'
import { Typeahead } from '../components/Typeahead'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { ImageModePicker } from '../components/ImageModePicker'
import { PresetPicker } from '../components/SetupPresets'
import { ClueIcon } from '../components/ClueIcon'
import { genLabel } from './shared'
import { findPokemon, genRoman, latestFlavor, randomOf, type ImageStyle } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS } from '../lib/constants'

type WhosMode = 'color' | 'silhouette' | 'mixed'
type HintId = 'type' | 'generation' | 'letter' | 'genus' | 'stats' | 'cry'

interface WhosConfig {
  playMode: 'solo' | 'pass'
  players: string[]
  mode: WhosMode
  /** true = type-colored silhouettes (dual types blend both type colors), false = pure black */
  silhouetteTint: boolean
  imageStyle: ImageStyle
  rounds: number
  timer: boolean
  timeLimit: number
  hintsEnabled: boolean
  hintCats: HintId[]
  allowSuggestions: boolean
  filter: PoolFilter
}

const HINT_OPTIONS: { id: HintId; label: string; icon: string; desc: string }[] = [
  { id: 'type', label: 'Type', icon: 'Flame', desc: 'Reveals its type(s).' },
  { id: 'generation', label: 'Generation', icon: 'Dna', desc: 'Reveals the generation it debuted in.' },
  { id: 'letter', label: 'First letter', icon: 'CaseSensitive', desc: 'Reveals the first letter of its name.' },
  { id: 'genus', label: 'Genus', icon: 'Tag', desc: 'Reveals its Pokédex category, e.g. “Mouse Pokémon”.' },
  { id: 'stats', label: 'Stat clue', icon: 'TrendingUp', desc: 'Reveals its base stat total and highest stat.' },
  { id: 'cry', label: 'Cry', icon: 'Volume2', desc: 'Plays its cry — no visual.' },
]

interface WhosPresetDef {
  id: string
  title: string
  desc: string
  icon: React.ReactNode
  apply: Partial<WhosConfig>
}

const PRESET_HINTS: HintId[] = ['type', 'generation', 'letter']

const WHOS_PRESETS: WhosPresetDef[] = [
  {
    id: 'classic',
    title: 'Classic',
    desc: 'Solo · Original artwork · 10 rounds · 20s timer · 3 hints',
    icon: <Eye size={17} />,
    apply: { playMode: 'solo', mode: 'color', silhouetteTint: false, imageStyle: 'art', rounds: 10, timer: true, timeLimit: 20, hintsEnabled: true, hintCats: PRESET_HINTS, allowSuggestions: true },
  },
  {
    id: 'silhouette',
    title: 'Silhouette',
    desc: 'Solo · Pure-black silhouettes · 10 rounds · 20s timer',
    icon: <EyeOff size={17} />,
    apply: { playMode: 'solo', mode: 'silhouette', silhouetteTint: false, imageStyle: 'art', rounds: 10, timer: true, timeLimit: 20, hintsEnabled: true, hintCats: PRESET_HINTS, allowSuggestions: true },
  },
  {
    id: 'party',
    title: 'Party pass & play',
    desc: '2–32 players take turns · mixed Original + type-colored silhouettes · 5 rounds each · no timer',
    icon: <Users size={17} />,
    apply: { playMode: 'pass', mode: 'mixed', silhouetteTint: true, imageStyle: 'art', rounds: 5, timer: false, timeLimit: 20, hintsEnabled: true, hintCats: PRESET_HINTS, allowSuggestions: true },
  },
  {
    id: 'relaxed',
    title: 'Relaxed',
    desc: 'Solo · Original artwork · no timer · all 6 hints · 10 rounds',
    icon: <Sparkles size={17} />,
    apply: { playMode: 'solo', mode: 'color', silhouetteTint: false, imageStyle: 'art', rounds: 10, timer: false, timeLimit: 20, hintsEnabled: true, hintCats: HINT_OPTIONS.map((h) => h.id), allowSuggestions: true },
  },
]

function configMatchesPreset(config: WhosConfig, apply: Partial<WhosConfig>): boolean {
  return (Object.keys(apply) as (keyof WhosConfig)[]).every((key) => {
    const a = config[key]
    const b = apply[key]
    if (Array.isArray(a) && Array.isArray(b)) return [...a].sort().join(',') === [...b].sort().join(',')
    return a === b
  })
}

function stageLabel(mode: WhosMode, tint: boolean): string {
  if (mode === 'color') return 'Original artwork'
  if (mode === 'silhouette') return tint ? 'Type-colored silhouettes' : 'Pure-black silhouettes'
  return tint ? 'Mixed rounds · type-colored silhouettes' : 'Mixed rounds · pure-black silhouettes'
}

interface Question {
  pokemon: Pokemon
  qIndex: number
  playerIndex: number
  asSilhouette: boolean
}

interface HistoryItem {
  pokemon: Pokemon
  correct: boolean
  guess: Pokemon | null
  playerIndex: number
  points: number
  timeout?: boolean
}

function hintEntries(p: Pokemon, cats: HintId[]) {
  const out: { id: HintId; label: string; icon: string; text: string }[] = []
  for (const id of cats) {
    if (id === 'type') out.push({ id, label: 'Type', icon: 'Flame', text: p.types.map((t) => t[0].toUpperCase() + t.slice(1)).join(' / ') })
    else if (id === 'generation') out.push({ id, label: 'Generation', icon: 'Dna', text: `Generation ${genRoman(p.gen)} · ${genLabel(p.gen)}` })
    else if (id === 'letter') out.push({ id, label: 'First letter', icon: 'CaseSensitive', text: `${p.display.replace(/[^A-Za-z]/g, '')[0]?.toUpperCase() || '?'} · ${p.display.replace(/[A-Za-z]/g, '•')}` })
    else if (id === 'genus') out.push({ id, label: 'Genus', icon: 'Tag', text: p.genus })
    else if (id === 'stats') {
      const names = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed']
      let hi = 0
      for (let i = 1; i < 6; i++) if (p.stats[i] > p.stats[hi]) hi = i
      out.push({ id, label: 'Stat clue', icon: 'TrendingUp', text: `BST ${p.bst} · best stat ${names[hi]} (${p.stats[hi]})` })
    } else if (id === 'cry') out.push({ id, label: 'Cry', icon: 'Volume2', text: 'Listen closely — press play to hear it again.' })
  }
  return out
}

export default function WhosThatPage() {
  const location = useLocation()
  const { core, details, basePool } = useData()
  const { settings, updateSettings, stats, recordResult } = useApp()
  const queryMode = new URLSearchParams(location.search).get('mode')
  const defaultConfig: WhosConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2'],
    mode: queryMode === 'silhouette' ? 'silhouette' : 'color',
    silhouetteTint: false,
    imageStyle: settings.imageStyle,
    rounds: 10,
    timer: settings.defaultTimer,
    timeLimit: settings.defaultTimerSec,
    hintsEnabled: true,
    hintCats: ['type', 'generation', 'letter'],
    allowSuggestions: settings.typeahead,
    filter: { ...DEFAULT_POOL_FILTER },
  }
  const [config, setConfig] = useLocalState<WhosConfig>('pokearena.whos.config.v3', defaultConfig)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const patch = (p: Partial<WhosConfig>) => setConfig((c) => ({ ...c, ...p }))
  const activePreset = WHOS_PRESETS.find((p) => configMatchesPreset(config, p.apply)) || null
  const applyPreset = (id: string) => {
    const preset = WHOS_PRESETS.find((p) => p.id === id)
    if (!preset) return
    setConfig((c) => ({ ...c, ...preset.apply }))
  }

  // A link that explicitly asks for ?mode=silhouette should apply even when a saved config exists.
  useEffect(() => {
    if (queryMode === 'silhouette') setConfig((c) => ({ ...c, mode: 'silhouette' }))
    else if (queryMode === 'color') setConfig((c) => ({ ...c, mode: 'color' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryMode])

  const pool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const players = config.players.map((n, i) => n.trim() || `Player ${i + 1}`)
  const playerCount = config.playMode === 'pass' ? Math.max(2, players.length) : 1
  const totalQuestions = config.rounds * playerCount

  const [phase, setPhase] = useState<'setup' | 'playing' | 'revealed' | 'finished'>('setup')
  const [question, setQuestion] = useState<Question | null>(null)
  const [scores, setScores] = useState<number[]>([0])
  const [correctCounts, setCorrectCounts] = useState<number[]>([0])
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [reveal, setReveal] = useState<{ correct: boolean; guess: Pokemon | null; points: number; timeout?: boolean } | null>(null)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [hints, setHints] = useState<HintId[]>([])
  const [shake, setShake] = useState(0)
  const usedRef = useRef<Set<number>>(new Set())
  const answeredRef = useRef(false)
  const recordedRef = useRef(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const isPlaying = phase === 'playing'
  const timeLeft = useCountdown(isPlaying && config.timer, config.timeLimit, () => handleTimeout(), `${question?.qIndex ?? -1}`)

  // keep mutable handler refs fresh for the countdown callback
  const timeoutHandlerRef = useRef<() => void>(() => {})
  timeoutHandlerRef.current = () => handleTimeout()

  function pickQuestion(poolNow: Pokemon[], qIndex: number, cfg: WhosConfig, pCount: number): Question | null {
    if (!poolNow.length) return null
    let available = poolNow.filter((p) => !usedRef.current.has(p.id))
    if (!available.length) {
      usedRef.current = new Set()
      available = poolNow
    }
    const pokemon = randomOf(available)
    usedRef.current.add(pokemon.id)
    const asSilhouette = cfg.mode === 'silhouette' || (cfg.mode === 'mixed' && Math.random() < 0.5)
    return { pokemon, qIndex, playerIndex: cfg.playMode === 'pass' ? qIndex % pCount : 0, asSilhouette }
  }

  const startGame = () => {
    const poolNow = basePool(config.filter)
    if (!poolNow.length) return
    stopCry()
    usedRef.current = new Set()
    answeredRef.current = false
    recordedRef.current = false
    const pCount = config.playMode === 'pass' ? Math.max(2, players.length) : 1
    const q = pickQuestion(poolNow, 0, config, pCount)
    setScores(Array(pCount).fill(0))
    setCorrectCounts(Array(pCount).fill(0))
    setStreak(0)
    setBestStreak(0)
    setHistory([])
    setReveal(null)
    setHints([])
    setInput('')
    setError('')
    setQuestion(q)
    setPhase('playing')
    window.setTimeout(() => inputRef.current?.focus(), 80)
  }

  function handleSubmit(match: Pokemon | null, raw: string) {
    if (phase !== 'playing' || !question || answeredRef.current) return
    if (!match) {
      setError(raw.trim() ? `No Pokémon in this pool is spelled “${raw.trim()}” — check the spelling!` : 'Type a Pokémon name first.')
      setShake((s) => s + 1)
      return
    }
    answeredRef.current = true
    setError('')
    const correct = match.id === question.pokemon.id
    const pIndex = question.playerIndex
    let points = 0
    if (correct) {
      points = Math.max(30, 100 + Math.round((config.timer ? timeLeft : 0) * 2.5) + streak * 10 - hints.length * 20)
      setScores((prev) => prev.map((s, i) => (i === pIndex ? s + points : s)))
      setCorrectCounts((prev) => prev.map((s, i) => (i === pIndex ? s + 1 : s)))
      const newStreak = streak + 1
      setStreak(newStreak)
      setBestStreak((b) => Math.max(b, newStreak))
      sfx('correct', settings)
      fireConfetti(settings, 'small')
    } else {
      setStreak(0)
      sfx('wrong', settings)
    }
    setReveal({ correct, guess: match, points })
    setHistory((h) => [...h, { pokemon: question.pokemon, correct, guess: match, playerIndex: pIndex, points }])
    setPhase('revealed')
    window.setTimeout(() => playCry(question.pokemon.id, settings), 280)
  }

  function handleTimeout() {
    if (phase !== 'playing' || !question || answeredRef.current) return
    answeredRef.current = true
    const pIndex = question.playerIndex
    setStreak(0)
    setReveal({ correct: false, guess: null, points: 0, timeout: true })
    setHistory((h) => [...h, { pokemon: question.pokemon, correct: false, guess: null, playerIndex: pIndex, points: 0, timeout: true }])
    setPhase('revealed')
    sfx('wrong', settings)
    window.setTimeout(() => playCry(question.pokemon.id, settings), 250)
  }
  timeoutHandlerRef.current = handleTimeout

  const nextQuestion = () => {
    if (!question) return
    stopCry()
    const nextIndex = question.qIndex + 1
    if (nextIndex >= totalQuestions) {
      setQuestion(null)
      setReveal(null)
      setPhase('finished')
      return
    }
    const poolNow = basePool(config.filter)
    const q = pickQuestion(poolNow, nextIndex, config, playerCount)
    answeredRef.current = false
    setReveal(null)
    setHints([])
    setInput('')
    setError('')
    setQuestion(q)
    setPhase('playing')
    window.setTimeout(() => inputRef.current?.focus(), 80)
  }

  useEffect(() => {
    if (phase !== 'finished' || recordedRef.current) return
    recordedRef.current = true
    const correct = history.filter((h) => h.correct).length
    const total = history.length
    const scoreSum = scores.reduce((a, b) => a + b, 0)
    sfx(correct >= Math.ceil(total / 2) ? 'win' : 'lose', settings)
    if (correct >= Math.ceil(total / 2)) fireConfetti(settings, correct === total ? 'big' : 'small')
    recordResult({
      game: 'whos', correct, total, bestStreak,
      won: correct >= Math.ceil(total / 2),
      score: scoreSum,
      text: `Who’s That Pokémon? · ${correct}/${total} correct · ${scoreSum.toLocaleString()} pts`,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // Keep the shared "preferred image style" in sync when the player changes it here.
  const setImageStyle = (imageStyle: ImageStyle) => {
    patch({ imageStyle })
    if (settings.imageStyle !== imageStyle) updateSettings({ imageStyle })
  }

  /* ----------------------------- Setup ----------------------------- */
  if (phase === 'setup') {
    const enabledHints = config.hintsEnabled ? config.hintCats.length : 0
    const stage = stageLabel(config.mode, config.silhouetteTint)
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><Eye size={13} /> Classic game show</div>
            <h1 className="page-title">Who’s That Pokémon?</h1>
            <p className="page-sub">
              One transparent Pokémon, zero context. Start from a ready-made play style, then tweak the image mode or open the full rules any time.
              Nothing submits while you type — press Enter or click Catch it when you are ready.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><Eye /> Original</span>
            <span className="pill"><EyeOff /> Silhouette</span>
            <span className="pill"><Shuffle /> Mixed rounds</span>
            <span className="pill"><Users /> Pass &amp; play</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Pick a play style</h3><p>Prebuilt modes set every rule at once — the full list is always under “Rules right now” on the right.</p></div></div>
              <PresetPicker
                presets={WHOS_PRESETS}
                activeId={activePreset?.id ?? null}
                onPick={applyPreset}
                ariaLabel="Who’s That Pokémon play styles"
                customNote="Custom rules — you’ve changed something from a preset. Pick a preset card to reset, or keep tweaking below."
              />
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Format, image mode &amp; artwork</h3><p>Always editable — presets never lock these controls, and switching format explains exactly who answers each question.</p></div></div>

              <div className="field-label"><Users size={13} /> Play format</div>
              <Segmented
                full
                value={config.playMode}
                onChange={(v) => patch({ playMode: v })}
                options={[
                  { value: 'solo', label: 'Solo run', icon: <Target size={14} /> },
                  { value: 'pass', label: 'Pass & play', icon: <Users size={14} /> },
                ]}
              />
              <div className="format-explain">
                {config.playMode === 'solo' ? (
                  <><strong>How solo works:</strong> you answer every question. One guess per Pokémon — press Enter or Catch it to lock it in. A fresh Pokémon appears after each reveal.</>
                ) : (
                  <><strong>How pass &amp; play works:</strong> players take turns in order, one question per turn, rotating until everyone has answered {config.rounds} question{config.rounds === 1 ? '' : 's'}. One guess per question, then the reveal, then the next player.</>
                )}
              </div>
              {config.playMode === 'pass' && (
                <div className="mt-2">
                  <PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={32} />
                </div>
              )}

              <div className="setup-divider" />

              <div className="field-label"><Eye size={13} /> Image mode</div>
              <ImageModePicker
                mode={config.mode}
                tint={config.silhouetteTint}
                onModeChange={(mode) => patch({ mode })}
                onTintChange={(silhouetteTint) => patch({ silhouetteTint })}
              />

              <div className="mt-2">
                <div className="field-label"><Sparkles size={13} /> Artwork style</div>
                <Segmented
                  full
                  soft
                  value={config.imageStyle}
                  onChange={(v) => setImageStyle(v)}
                  options={[
                    { value: 'art', label: 'Official art' },
                    { value: 'home', label: 'HOME 3D' },
                    { value: 'pixel', label: 'Pixel' },
                  ]}
                />
                <div className="field-help">All styles are transparent PNG cut-outs from the PokéAPI sprite archive — no backgrounds, ever.</div>
              </div>
            </section>

            <section className="card card-pad config-section">
              <button type="button" className="customize-toggle" onClick={() => setAdvancedOpen((o) => !o)} aria-expanded={advancedOpen}>
                <span className="step-dot">3</span>
                <span className="customize-toggle-text">
                  <strong>Customize rules</strong>
                  <small>{advancedOpen ? 'Hide rounds, timers, hints, suggestions and Pokémon pool' : 'Rounds, timer, hints, suggestions and Pokémon pool — click to open'}</small>
                </span>
                {advancedOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {advancedOpen ? (
                <div className="customize-body">
                  <div className="config-grid-2">
                    <div>
                      <div className="field-label"><Gamepad2 size={13} /> Rounds {config.playMode === 'pass' ? 'per player' : ''}</div>
                      <Segmented
                        full
                        soft
                        value={config.rounds}
                        onChange={(v) => patch({ rounds: v })}
                        options={[{ value: 5, label: '5' }, { value: 10, label: '10' }, { value: 15, label: '15' }, { value: 20, label: '20' }]}
                      />
                      <div className="field-help">{totalQuestions} total question{totalQuestions === 1 ? '' : 's'}{config.playMode === 'pass' ? ` across ${playerCount} players` : ''}.</div>
                    </div>
                    <div>
                      <div className="field-label"><Timer size={13} /> Round timer</div>
                      <ToggleRow
                        checked={config.timer}
                        onChange={(v) => patch({ timer: v })}
                        title={config.timer ? `On · ${config.timeLimit}s per question` : 'Off · relaxed'}
                        desc="When it runs out, the answer is revealed automatically."
                        icon={<Timer size={15} />}
                      />
                      {config.timer && (
                        <div className="inline-range-row">
                          <span className="field-label" style={{ margin: 0 }}>Seconds</span>
                          <input type="range" min={5} max={60} step={5} value={config.timeLimit} onChange={(e) => patch({ timeLimit: Number(e.target.value) })} className="range" />
                          <span className="pill pill-accent mono">{config.timeLimit}s</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-2">
                    <ToggleRow
                      checked={config.allowSuggestions}
                      onChange={(v) => { patch({ allowSuggestions: v }); updateSettings({ typeahead: v }) }}
                      title="Typeahead spelling suggestions"
                      desc="Shows matching names while typing. Suggestions only fill the box — press Enter or Catch it to submit."
                      icon={<Lightbulb size={15} />}
                    />
                  </div>

                  <div className="setup-divider" />

                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Hints</h3><p>Each hint costs 20 potential points. Reveal each enabled hint once per question.</p></div></div>
                  <ToggleRow
                    checked={config.hintsEnabled}
                    onChange={(v) => patch({ hintsEnabled: v })}
                    title="Allow hint button"
                    desc={config.hintsEnabled && config.hintCats.length === 0 ? 'Pick at least one hint type below, or turn hints off.' : 'Choose exactly which hints are available in a round — or remove them all.'}
                    icon={<Lightbulb size={15} />}
                  />
                  {config.hintsEnabled && (
                    <div className="hint-pick-grid mt-1">
                      {HINT_OPTIONS.map((h) => {
                        const on = config.hintCats.includes(h.id)
                        return (
                          <button
                            key={h.id}
                            type="button"
                            className={`hint-pick ${on ? 'active' : ''}`}
                            onClick={() => patch({ hintCats: on ? config.hintCats.filter((x) => x !== h.id) : [...config.hintCats, h.id] })}
                          >
                            <span className="hint-pick-icon"><ClueIcon name={h.icon} /></span>
                            <span style={{ flex: 1, minWidth: 0 }}><strong>{h.label}</strong><small>{h.desc}</small></span>
                            {on && <Check size={15} />}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="setup-divider" />

                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Who’s in the pool?</h3><p>Stack generations, types, games, forms and special groups however you like.</p></div></div>
                  <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={pool.length} />
                </div>
              ) : (
                <div className="field-help" style={{ marginTop: 10 }}>
                  Using {activePreset ? `“${activePreset.title}”` : 'custom rules'}: {totalQuestions} question{totalQuestions === 1 ? '' : 's'}, {config.timer ? `${config.timeLimit}s timer` : 'no timer'}, {enabledHints ? `${enabledHints} hint${enabledHints === 1 ? '' : 's'}` : 'no hints'}, suggestions {config.allowSuggestions ? 'on' : 'off'}. Open this panel to change any of them, or fine-tune the Pokémon pool ({pool.length.toLocaleString()} in scope).
                </div>
              )}
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-mystery">?</div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> {activePreset ? `${activePreset.title} style` : 'Custom style'}</div>
              </div>
              <h3 className="start-title">{activePreset ? activePreset.title : 'Custom rules'}</h3>
              <div className="how-it-plays">
                <strong>Rules right now</strong>
                <p>
                  {config.playMode === 'solo'
                    ? 'You answer every question. One guess per Pokémon; nothing submits until you press Enter or click Catch it.'
                    : `${playerCount} players alternate turns, one question each in rotation. One guess per question; nothing submits until Enter or Catch it. Highest total score wins.`}
                </p>
              </div>
              <div className="summary-list">
                <div><span>Pool</span><strong>{pool.length.toLocaleString()} Pokémon · {filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo run' : `${playerCount} players · pass & play`}</strong></div>
                <div><span>Questions</span><strong>{totalQuestions} ({config.rounds} {config.playMode === 'pass' ? 'each' : 'rounds'})</strong></div>
                <div><span>Stage</span><strong>{stage} · {config.imageStyle === 'art' ? 'Official art' : config.imageStyle === 'home' ? 'HOME 3D' : 'Pixel sprites'}</strong></div>
                <div><span>Timer</span><strong>{config.timer ? `${config.timeLimit}s per question` : 'Off (relaxed)'}</strong></div>
                <div><span>Hints</span><strong>{enabledHints ? `${enabledHints} available` : 'None'}</strong></div>
                <div><span>Suggestions</span><strong>{config.allowSuggestions ? 'On — fill only' : 'Off'}</strong></div>
                <div><span>Submitting</span><strong>Enter or Catch it</strong></div>
              </div>
              {pool.length === 0 ? (
                <div className="alert alert-bad mt-2">No Pokémon match these filters. Loosen a filter to start.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start Who’s That</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Best streak</span><strong>{stats.whosBestStreak}</strong></div>
                <div><Star size={14} /><span>Runs played</span><strong>{stats.whosPlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Starting locks the Pokédex, Study Lab and search in every tab until you finish.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ----------------------------- Game ----------------------------- */
  const playerName = (i: number) => (config.playMode === 'pass' ? players[i] || `Player ${i + 1}` : 'You')
  const activePlayer = question?.playerIndex ?? 0
  const showTintedSil = question?.asSilhouette && config.silhouetteTint
  const enabledHintCats = config.hintsEnabled ? config.hintCats : []
  const nextHint = enabledHintCats.find((h) => !hints.includes(h))
  const allHints = question ? hintEntries(question.pokemon, hints) : []
  const hintPreview = question ? hintEntries(question.pokemon, enabledHintCats) : []
  const total = totalQuestions
  const pct = config.timer ? Math.max(0, Math.min(1, timeLeft / config.timeLimit)) : 1
  const timeRounded = Math.ceil(timeLeft)

  return (
    <GameShell
      gameId={`whos-${config.mode}`}
      title="Who’s That Pokémon?"
      icon={config.mode === 'silhouette' ? <EyeOff /> : <Eye />}
      onExit={() => { stopCry(); setPhase('setup') }}
      meta={phase !== 'finished' && question ? (
        <>
          <span className="pill"><Gamepad2 /> Round {question.qIndex + 1}/{total}</span>
          {config.playMode === 'pass' && (
            <span className="pill" style={{ borderColor: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length] }}>
              <span className="type-dot" style={{ background: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length], boxShadow: 'none' }} /> {playerName(activePlayer)}
            </span>
          )}
          <span className="pill pill-accent"><Star /> {scores[activePlayer] ?? 0} pts</span>
          {streak > 1 && <span className="pill pill-warn"><Zap /> {streak} streak</span>}
        </>
      ) : undefined}
    >
      {phase === 'finished' ? (
        <FinishScreen
          history={history}
          scores={scores}
          correctCounts={correctCounts}
          bestStreak={bestStreak}
          config={config}
          playerName={playerName}
          onAgain={startGame}
          onSetup={() => setPhase('setup')}
        />
      ) : question && (
        <>
          {config.timer && phase === 'playing' && (
            <div className={`timer-strip ${timeRounded <= 5 ? 'urgent' : ''}`} role="timer" aria-label={`${timeRounded} seconds left`}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: timeRounded <= 5 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {timeRounded}s left</span>
                <span className="muted" style={{ fontSize: 11.5 }}>{config.timeLimit}s round</span>
              </div>
              <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: timeRounded <= 5 ? 'var(--bad)' : undefined }} /></div>
            </div>
          )}

          {phase === 'playing' ? (
            <div className="whos-play">
              <div className="whos-stage">
                <div className="whos-art-wrap">
                  <PokemonImage
                    pokemon={question.pokemon}
                    style={config.imageStyle}
                    silhouette={question.asSilhouette}
                    silhouetteColor={showTintedSil}
                    className="whos-art"
                    loading="eager"
                    alt={question.asSilhouette ? 'Mystery Pokémon silhouette' : 'Mystery Pokémon'}
                  />
                </div>
                <div className="center" style={{ marginTop: 4 }}>
                  {question.asSilhouette
                    ? <span className="pill"><EyeOff /> {config.silhouetteTint ? 'Type-colored silhouette' : 'Pure-black silhouette'}</span>
                    : <span className="pill"><Eye /> Original artwork</span>}
                  {config.playMode === 'pass' && <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>{playerName(activePlayer)}’s turn</span>}
                </div>
              </div>

              <div className="whos-guess card card-pad">
                {allHints.length > 0 && (
                  <div className="hint-stack">
                    {allHints.map((h) => (
                      <div className="hint-revealed" key={h.id}>
                        <span className="hint-revealed-icon"><ClueIcon name={h.icon} /></span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <small>{h.label}</small>
                          <strong>{h.text}</strong>
                        </div>
                        {h.id === 'cry' && (
                          <button className="btn btn-secondary btn-sm" onClick={() => playCry(question.pokemon.id, settings)}><Volume2 /> Play</button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div key={shake} className={shake ? 'shake' : ''}>
                  <Typeahead
                    pool={pool}
                    value={input}
                    onChange={(v) => { setInput(v); if (error) setError('') }}
                    onSubmit={(match, raw) => handleSubmit(match, raw)}
                    allowSuggestions={config.allowSuggestions}
                    size="lg"
                    placeholder="Who’s that Pokémon?"
                    disabled={phase !== 'playing'}
                    inputRef={inputRef}
                    hintText={config.allowSuggestions
                      ? 'Suggestions only fill the box. Finish typing, then press Enter or click Catch it — nothing submits on its own.'
                      : 'Suggestions are off. Type the full name, then press Enter or click Catch it.'}
                  />
                </div>
                {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
                <div className="row wrap mt-3" style={{ gap: 10 }}>
                  <button className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 160 }} onClick={() => handleSubmit(findPokemon(pool, input), input)} disabled={phase !== 'playing'}>
                    <Target /> Catch it!
                  </button>
                  {enabledHintCats.length > 0 && (
                    <button className="btn btn-secondary btn-lg" onClick={() => {
                      if (!nextHint) return
                      setHints((h) => [...h, nextHint])
                      sfx('reveal', settings)
                      if (nextHint === 'cry') playCry(question.pokemon.id, settings)
                    }} disabled={!nextHint}>
                      <Lightbulb /> {nextHint ? `Hint (${enabledHintCats.length - hints.length})` : 'No hints left'}
                    </button>
                  )}
                </div>
                {enabledHintCats.length > 0 && (
                  <div className="hint-preview-row">
                    {hintPreview.map((h) => (
                      <span key={h.id} className={`hint-token ${hints.includes(h.id) ? 'used' : ''}`} title={h.label}>
                        <ClueIcon name={h.icon} size={12} /> {h.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : reveal && (
            <div className="reveal-layout">
              <div className="reveal-art-wrap">
                <PokemonImage pokemon={question.pokemon} style={config.imageStyle} className="reveal-art" loading="eager" alt={question.pokemon.display} />
              </div>
              <div className="card card-pad reveal-card">
                <div className={`reveal-banner ${reveal.correct ? 'good' : 'bad'}`}>
                  {reveal.correct ? <Check /> : <X />}
                  <div>
                    <strong>{reveal.correct ? `Correct! +${reveal.points} pts` : reveal.timeout ? 'Time’s up!' : 'Not quite!'}</strong>
                    <small>
                      {config.playMode === 'pass' ? `${playerName(activePlayer)} · ` : ''}
                      {reveal.correct ? `It’s ${question.pokemon.display}.` : reveal.guess ? `You guessed ${reveal.guess.display}. The answer is ${question.pokemon.display}.` : `The answer is ${question.pokemon.display}.`}
                    </small>
                  </div>
                </div>
                <div className="row wrap" style={{ alignItems: 'center' }}>
                  <h2 className="reveal-name">{question.pokemon.display}</h2>
                  {question.pokemon.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}
                </div>
                <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                  {question.pokemon.genus} · Gen {genRoman(question.pokemon.gen)} · {genLabel(question.pokemon.gen)} · {question.pokemon.isLegendary ? 'Legendary' : question.pokemon.isMythical ? 'Mythical' : 'National Dex #' + String(question.pokemon.speciesId).padStart(4, '0')}
                </div>
                {(() => {
                  const fl = latestFlavor(details, question.pokemon.speciesId)
                  return fl ? <p className="reveal-flavor">“{fl.text}”<span>— {fl.version} Pokédex</span></p> : null
                })()}
                <div className="reveal-actions">
                  <button className="btn btn-secondary" onClick={() => playCry(question.pokemon.id, settings)}><Volume2 /> Play cry</button>
                  <button className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 170 }} onClick={nextQuestion}>
                    {question.qIndex + 1 >= total ? <>See results <Trophy /></> : <>Next Pokémon <ArrowRight /></>}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </GameShell>
  )
}

function FinishScreen({
  history, scores, correctCounts, bestStreak, config, playerName, onAgain, onSetup,
}: {
  history: HistoryItem[]
  scores: number[]
  correctCounts: number[]
  bestStreak: number
  config: WhosConfig
  playerName: (i: number) => string
  onAgain: () => void
  onSetup: () => void
}) {
  const total = history.length
  const correct = history.filter((h) => h.correct).length
  const accuracy = total ? Math.round((correct / total) * 100) : 0
  const winner = scores.indexOf(Math.max(...scores))
  const pass = config.playMode === 'pass'
  return (
    <div className="finish-wrap">
      <div className="card card-pad finish-hero">
        <div className="finish-burst"><Trophy /></div>
        <div className="eyebrow">{pass ? `${playerName(winner)} wins!` : accuracy >= 70 ? 'Sharp eyes, Trainer!' : 'Good run — go again?'}</div>
        <h2 className="finish-title">{pass ? `${playerName(winner)} takes the round` : 'Run complete'}</h2>
        <div className="finish-stats">
          <div><span>Correct</span><strong>{correct}<small>/{total}</small></strong></div>
          <div><span>Accuracy</span><strong>{accuracy}<small>%</small></strong></div>
          <div><span>Best streak</span><strong>{bestStreak}</strong></div>
          <div><span>{pass ? 'Top score' : 'Score'}</span><strong>{Math.max(...scores).toLocaleString()}</strong></div>
        </div>
        {pass && (
          <div className="podium">
            {scores.map((s, i) => (
              <div key={i} className={`podium-row ${i === winner ? 'win' : ''}`}>
                <span className="player-color" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
                <strong>{playerName(i)}</strong>
                <span className="muted">{correctCounts[i]}/{config.rounds} correct</span>
                <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{s.toLocaleString()} pts</span>
              </div>
            ))}
          </div>
        )}
        <div className="row wrap" style={{ justifyContent: 'center', marginTop: 20 }}>
          <button className="btn btn-primary btn-lg" onClick={onAgain}><RotateCcw /> Play again</button>
          <button className="btn btn-secondary btn-lg" onClick={onSetup}><Settings2 /> Change setup</button>
        </div>
      </div>

      <div className="card card-pad">
        <div className="card-title" style={{ marginBottom: 12 }}><Eye /> Round review</div>
        <div className="review-grid">
          {history.map((h, i) => (
            <div key={i} className={`review-item ${h.correct ? 'ok' : 'miss'}`}>
              <span className="review-status">{h.correct ? <Check size={14} /> : <X size={14} />}</span>
              <PokemonImage pokemon={h.pokemon} style="pixel" className="review-thumb" />
              <div style={{ minWidth: 0 }}>
                <strong>{h.pokemon.display}</strong>
                <small>{h.correct ? `+${h.points} pts` : h.timeout ? 'Timed out' : `Guessed ${h.guess?.display || '—'}`}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 12 }}>Stage: {stageLabel(config.mode, config.silhouetteTint)} · Artwork: {config.imageStyle === 'art' ? 'Official artwork' : config.imageStyle === 'home' ? 'HOME 3D renders' : 'Pixel sprites'} · all transparent cut-outs, no backgrounds.</div>
      </div>
    </div>
  )
}
