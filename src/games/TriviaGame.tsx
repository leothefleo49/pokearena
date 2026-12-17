import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, BarChart3, BookOpen, Brain, Check, ChevronDown, ChevronUp, Gamepad2, Layers, Play, RotateCcw,
  Settings2, Sparkles, Star, Target, Timer, Trophy, Users, Volume2, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { PresetPicker } from '../components/SetupPresets'
import { PokemonImage } from '../components/PokemonImage'
import { ClueIcon } from '../components/ClueIcon'
import {
  TRIVIA_CATEGORIES, TRIVIA_CAT_BY_ID, TRIVIA_LEVELS, createTriviaContext, generateTriviaQuestions,
  type TriviaCategory, type TriviaLevel, type TriviaQuestion,
} from '../lib/triviaGen'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS } from '../lib/constants'

interface TriviaConfig {
  playMode: 'solo' | 'pass'
  players: string[]
  count: number
  timer: boolean
  timeLimit: number
  categories: TriviaCategory[]
  difficulty: TriviaLevel
  filter: PoolFilter
}

interface TriviaPresetDef {
  id: string
  title: string
  desc: string
  icon: React.ReactNode
  apply: Partial<TriviaConfig>
}

const ALL_TRIVIA_CATS: TriviaCategory[] = TRIVIA_CATEGORIES.map((c) => c.id)

const TRIVIA_PRESETS: TriviaPresetDef[] = [
  {
    id: 'challenger', title: 'Challenger', icon: <Trophy size={17} />,
    desc: 'Solo · 10 questions · mixed difficulty · all 9 categories · 20s timer',
    apply: { playMode: 'solo', count: 10, difficulty: 'challenger', timer: true, timeLimit: 20, categories: [...ALL_TRIVIA_CATS] },
  },
  {
    id: 'casual', title: 'Casual', icon: <Sparkles size={17} />,
    desc: 'Solo · 10 questions · casual difficulty · all 9 categories · 30s timer',
    apply: { playMode: 'solo', count: 10, difficulty: 'casual', timer: true, timeLimit: 30, categories: [...ALL_TRIVIA_CATS] },
  },
  {
    id: 'master', title: 'Master', icon: <Brain size={17} />,
    desc: 'Solo · 10 questions · master difficulty · all 9 categories · 20s timer',
    apply: { playMode: 'solo', count: 10, difficulty: 'master', timer: true, timeLimit: 20, categories: [...ALL_TRIVIA_CATS] },
  },
  {
    id: 'relaxed', title: 'Relaxed', icon: <Timer size={17} />,
    desc: 'Solo · 10 questions · casual difficulty · all 9 categories · no timer',
    apply: { playMode: 'solo', count: 10, difficulty: 'casual', timer: false, timeLimit: 20, categories: [...ALL_TRIVIA_CATS] },
  },
  {
    id: 'party', title: 'Party pass & play', icon: <Users size={17} />,
    desc: '2–32 players take turns · 5 questions each · mixed difficulty · 20s timer',
    apply: { playMode: 'pass', count: 5, difficulty: 'challenger', timer: true, timeLimit: 20, categories: [...ALL_TRIVIA_CATS] },
  },
]

function triviaMatchesPreset(config: TriviaConfig, apply: Partial<TriviaConfig>): boolean {
  return (Object.keys(apply) as (keyof TriviaConfig)[]).every((key) => {
    const a = config[key]
    const b = apply[key]
    if (Array.isArray(a) && Array.isArray(b)) return [...a].sort().join(',') === [...b].sort().join(',')
    return a === b
  })
}

const CAT_COLORS: Record<string, string> = {
  types: '#ff8a3d', battle: '#f87171', stats: '#60a5fa', evolution: '#a78bfa', lore: '#34d399',
  games: '#fbbf24', moves: '#22d3ee', cries: '#f472b6', silhouettes: '#c084fc',
}

interface TriviaAnswer {
  q: TriviaQuestion
  selected: number | null
  correct: boolean
  playerIndex: number
  points: number
  timedOut?: boolean
}

export default function TriviaGamePage() {
  const { core, details, basePool } = useData()
  const { settings, stats, recordResult } = useApp()
  const defaultConfig: TriviaConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2'],
    count: 10,
    timer: settings.defaultTimer,
    timeLimit: settings.defaultTimerSec,
    categories: TRIVIA_CATEGORIES.filter((c) => c.defaultOn).map((c) => c.id),
    difficulty: 'challenger',
    filter: { ...DEFAULT_POOL_FILTER },
  }
  const [config, setConfig] = useLocalState<TriviaConfig>('pokearena.trivia.config.v3', defaultConfig)
  const patch = (p: Partial<TriviaConfig>) => setConfig((c) => ({ ...c, ...p }))
  const pool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const players = config.playMode === 'pass' ? config.players.map((n, i) => n.trim() || `Player ${i + 1}`) : ['You']
  const playerCount = players.length

  const [phase, setPhase] = useState<'setup' | 'playing' | 'revealed' | 'finished'>('setup')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [questions, setQuestions] = useState<TriviaQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [scores, setScores] = useState<number[]>([0])
  const [answers, setAnswers] = useState<TriviaAnswer[]>([])
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [shake, setShake] = useState(0)
  const [genError, setGenError] = useState('')
  const answeredRef = useRef(false)
  const recordedRef = useRef(false)

  const question = questions[index]
  const activePlayer = playerCount > 1 ? index % playerCount : 0
  const isPlaying = phase === 'playing'

  const timeLeft = useCountdown(isPlaying && config.timer, config.timeLimit, () => handleTimeout(), index)

  useEffect(() => () => { stopCry() }, [])

  // Auto-play the cry on audio questions when possible.
  useEffect(() => {
    if (phase !== 'playing' || !question?.audio) return
    const t = window.setTimeout(() => { if (question.audio) playCry(question.audio.id, settings) }, 240)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index])

  function startGame() {
    stopCry()
    const pCount = config.playMode === 'pass' ? Math.max(2, config.players.length) : 1
    const total = config.count * pCount
    const ctx = createTriviaContext(core, details, pool)
    const qs = generateTriviaQuestions(ctx, total, config.categories, config.difficulty)
    if (!qs.length) {
      setGenError('Couldn’t build questions from those categories and that pool. Enable more categories or widen the pool.')
      return
    }
    setGenError('')
    answeredRef.current = false
    recordedRef.current = false
    setQuestions(qs)
    setIndex(0)
    setSelected(null)
    setScores(Array(pCount).fill(0))
    setAnswers([])
    setStreak(0)
    setBestStreak(0)
    setPhase('playing')
  }

  function handleAnswer(choice: number) {
    if (phase !== 'playing' || !question || answeredRef.current) return
    answeredRef.current = true
    const correct = choice === question.correctIndex
    let points = 0
    if (correct) {
      points = 100 + Math.round((config.timer ? timeLeft : 0) * 4) + streak * 10
      setScores((prev) => prev.map((s, i) => (i === activePlayer ? s + points : s)))
      const ns = streak + 1
      setStreak(ns)
      setBestStreak((b) => Math.max(b, ns))
      sfx('correct', settings)
      fireConfetti(settings, 'small')
    } else {
      setStreak(0)
      sfx('wrong', settings)
      setShake((s) => s + 1)
    }
    setSelected(choice)
    setAnswers((prev) => [...prev, { q: question, selected: choice, correct, playerIndex: activePlayer, points }])
    setPhase('revealed')
  }

  function handleTimeout() {
    if (phase !== 'playing' || !question || answeredRef.current) return
    answeredRef.current = true
    setStreak(0)
    setSelected(null)
    setAnswers((prev) => [...prev, { q: question, selected: null, correct: false, playerIndex: activePlayer, points: 0, timedOut: true }])
    setPhase('revealed')
    sfx('wrong', settings)
  }

  function nextQuestion() {
    stopCry()
    if (index + 1 >= questions.length) {
      setPhase('finished')
      return
    }
    answeredRef.current = false
    setSelected(null)
    setIndex((i) => i + 1)
    setPhase('playing')
  }

  useEffect(() => {
    if (phase !== 'finished' || recordedRef.current) return
    recordedRef.current = true
    const correct = answers.filter((a) => a.correct).length
    const total = answers.length
    const top = Math.max(0, ...scores)
    const accuracy = total ? correct / total : 0
    sfx(accuracy >= 0.6 ? 'win' : 'lose', settings)
    if (accuracy >= 0.6) fireConfetti(settings, accuracy === 1 ? 'big' : 'small')
    recordResult({
      game: 'trivia', correct, total, bestStreak, won: accuracy >= 0.6, score: top,
      text: `Trivia Blitz · ${correct}/${total} correct · ${top.toLocaleString()} pts`,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  /* ============================== Setup ============================== */
  if (phase === 'setup') {
    const totalQ = config.count * (config.playMode === 'pass' ? Math.max(2, config.players.length) : 1)
    const toggleCat = (id: TriviaCategory) => {
      const on = config.categories.includes(id)
      patch({ categories: on ? config.categories.filter((c) => c !== id) : [...config.categories, id] })
    }
    const canStart = pool.length > 0 && config.categories.length > 0
    const activePreset = TRIVIA_PRESETS.find((p) => triviaMatchesPreset(config, p.apply)) || null
    const applyPreset = (id: string) => {
      const preset = TRIVIA_PRESETS.find((p) => p.id === id)
      if (preset) setConfig((c) => ({ ...c, ...preset.apply }))
    }
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><Brain size={13} /> Auto-generated from the Pokédex</div>
            <h1 className="page-title">Trivia Blitz</h1>
            <p className="page-sub">
              Endless multiple-choice questions generated live from 1,025 species, 16,800+ Pokédex entries, 23 games, 900+ moves and 540 evolution chains.
              Pick a ready-made quiz style, then tweak format, difficulty, categories, scope or timer — prove you’re the Professor’s favourite.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><Sparkles /> 9 categories</span>
            <span className="pill"><Layers /> 3 difficulty tiers</span>
            <span className="pill"><Timer /> Optional timer</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Pick a quiz style</h3><p>Prebuilt modes set players, length, difficulty, categories and pace at once — the full list is always under “Rules right now” on the right.</p></div></div>
              <PresetPicker
                presets={TRIVIA_PRESETS}
                activeId={activePreset?.id ?? null}
                onPick={applyPreset}
                ariaLabel="Trivia Blitz play styles"
                customNote="Custom rules — you’ve changed something from a preset. Pick a preset card to reset, or keep tweaking below."
              />
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Format, length &amp; pace</h3><p>Play solo or trade the device after every question.</p></div></div>
              <Segmented
                full
                value={config.playMode}
                onChange={(v) => patch({ playMode: v })}
                options={[{ value: 'solo', label: 'Solo quiz', icon: <Target size={14} /> }, { value: 'pass', label: 'Pass & play', icon: <Users size={14} /> }]}
              />
              <div className="format-explain">
                {config.playMode === 'pass'
                  ? <><strong>How pass &amp; play works:</strong> players take turns in order, one question per turn, rotating until everyone has answered {config.count} question{config.count === 1 ? '' : 's'}. The answer reveals after each pick, then the device passes to the next player. Highest score wins.</>
                  : <><strong>How solo works:</strong> you answer every question. Pick one of four choices; faster correct answers earn bonus points when the timer is on.</>}
              </div>
              {config.playMode === 'pass' && (
                <div className="mt-2">
                  <PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={32} />
                </div>
              )}
              <div className="config-grid-2 mt-2">
                <div>
                  <div className="field-label"><Gamepad2 size={13} /> Questions {config.playMode === 'pass' ? 'per player' : ''}</div>
                  <Segmented full soft value={config.count} onChange={(v) => patch({ count: v })} options={[{ value: 5, label: '5' }, { value: 10, label: '10' }, { value: 15, label: '15' }, { value: 20, label: '20' }]} />
                  <div className="field-help">{totalQ} question{totalQ === 1 ? '' : 's'} in total.</div>
                </div>
                <div>
                  <div className="field-label"><Timer size={13} /> Question timer</div>
                  <ToggleRow checked={config.timer} onChange={(v) => patch({ timer: v })} title={config.timer ? `On · ${config.timeLimit}s` : 'Off · relaxed'} desc="Faster answers earn bonus points." icon={<Timer size={15} />} />
                  {config.timer && (
                    <div className="inline-range-row">
                      <input type="range" min={5} max={60} step={5} value={config.timeLimit} onChange={(e) => patch({ timeLimit: Number(e.target.value) })} className="range" aria-label="Seconds per question" />
                      <span className="pill pill-accent mono">{config.timeLimit}s</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="setup-divider" />

              <div className="field-label"><Layers size={13} /> Difficulty</div>
              <div className="difficulty-cards">
                {TRIVIA_LEVELS.map((lv) => (
                  <button key={lv.id} className={`difficulty-card ${config.difficulty === lv.id ? 'active' : ''}`} onClick={() => patch({ difficulty: lv.id })}>
                    <strong>{lv.label}</strong>
                    <small>{lv.desc}</small>
                    <span className="diff-dots">
                      {[0, 1, 2].map((i) => <i key={i} className={i <= ['casual', 'challenger', 'master'].indexOf(lv.id) ? 'on' : ''} />)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="card card-pad config-section">
              <button type="button" className="customize-toggle" onClick={() => setAdvancedOpen((o) => !o)} aria-expanded={advancedOpen}>
                <span className="step-dot">3</span>
                <span className="customize-toggle-text">
                  <strong>Customize rules</strong>
                  <small>{advancedOpen ? 'Hide question categories and Pokémon pool' : 'Question categories and Pokémon pool — click to open'}</small>
                </span>
                {advancedOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {advancedOpen ? (
                <div className="customize-body">
                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Question categories</h3><p>Keep every category on, or remove the ones you’d rather skip.</p></div></div>
                  <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
                    <span className="pill pill-accent"><Check /> {config.categories.length} of {TRIVIA_CATEGORIES.length} enabled</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => patch({ categories: TRIVIA_CATEGORIES.map((c) => c.id) })}><Sparkles /> Select all</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => patch({ categories: [] })}>Clear all</button>
                  </div>
                  <div className="clue-pick-grid">
                    {TRIVIA_CATEGORIES.map((c) => {
                      const on = config.categories.includes(c.id)
                      return (
                        <button key={c.id} type="button" className={`clue-pick ${on ? 'active' : ''}`} style={{ ['--clue-color' as string]: CAT_COLORS[c.id] }} onClick={() => toggleCat(c.id)}>
                          <span className="clue-pick-icon"><ClueIcon name={c.icon} /></span>
                          <span style={{ flex: 1, minWidth: 0 }}><strong>{c.label}</strong><small>{c.desc}</small></span>
                          <span className={`clue-check ${on ? 'on' : ''}`}>{on && <Check size={12} />}</span>
                        </button>
                      )
                    })}
                  </div>
                  {config.categories.length === 0 && <div className="alert alert-bad mt-2">Pick at least one category to generate questions.</div>}

                  <div className="setup-divider" />

                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Question pool</h3><p>Questions feature Pokémon from this pool. Filter by gen, type, game, forms or special group.</p></div></div>
                  <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={pool.length} />
                </div>
              ) : (
                <div className="field-help" style={{ marginTop: 10 }}>
                  Using {activePreset ? `“${activePreset.title}”` : 'custom rules'}: {config.categories.length} of {TRIVIA_CATEGORIES.length} categories, Pokémon pool of {pool.length.toLocaleString()} ({filterSummary(config.filter, core.games)}). Open this panel to change either.
                </div>
              )}
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><Brain size={46} /></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> {activePreset ? `${activePreset.title} style` : 'Custom style'}</div>
              </div>
              <h3 className="start-title">{activePreset ? activePreset.title : 'Custom rules'}</h3>
              <div className="how-it-plays">
                <strong>Rules right now</strong>
                <p>
                  {config.playMode === 'solo'
                    ? `You answer every question: ${config.count} multiple-choice questions at ${TRIVIA_LEVELS.find((l) => l.id === config.difficulty)?.label} difficulty${config.timer ? `, ${config.timeLimit}s each` : ', no timer'}. Faster correct answers score more.`
                    : `${playerCount} players rotate one question per turn until each has answered ${config.count} (${totalQ} total). ${config.timer ? `${config.timeLimit}s per question. ` : 'No timer. '}Faster correct answers score more. Highest total wins.`}
                </p>
              </div>
              <div className="summary-list">
                <div><span>Pool</span><strong>{pool.length.toLocaleString()} Pokémon · {filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo quiz' : `${playerCount} players · pass & play`}</strong></div>
                <div><span>Questions</span><strong>{totalQ} ({config.count} {config.playMode === 'pass' ? 'each' : 'total'})</strong></div>
                <div><span>Categories</span><strong>{config.categories.length ? config.categories.map((c) => TRIVIA_CAT_BY_ID[c].label).join(', ') : 'None'}</strong></div>
                <div><span>Difficulty</span><strong>{TRIVIA_LEVELS.find((l) => l.id === config.difficulty)?.label}</strong></div>
                <div><span>Timer</span><strong>{config.timer ? `${config.timeLimit}s per question` : 'Off (relaxed)'}</strong></div>
              </div>
              {genError && <div className="alert alert-bad mt-2"><X size={15} /> {genError}</div>}
              {!canStart ? (
                <div className="alert alert-bad mt-2">Choose at least one category and one Pokémon in the pool.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start Trivia Blitz</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Best score</span><strong>{stats.triviaBest}</strong></div>
                <div><Star size={14} /><span>Quizzes played</span><strong>{stats.triviaPlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Focus Shield locks the Pokédex, Study Lab and search in every tab while you play.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ============================== Game ============================== */
  const total = questions.length
  const catInfo = question ? TRIVIA_CAT_BY_ID[question.category] : null
  const activeName = players[activePlayer] || 'You'
  const pct = config.timer ? Math.max(0, Math.min(1, timeLeft / config.timeLimit)) : 1
  const timeRounded = Math.ceil(timeLeft)

  return (
    <GameShell
      gameId="trivia-blitz"
      title="Trivia Blitz"
      icon={<Brain />}
      onExit={() => { stopCry(); setPhase('setup') }}
      meta={phase !== 'finished' && question ? (
        <>
          <span className="pill"><Gamepad2 /> Question {index + 1}/{total}</span>
          {config.playMode === 'pass' && (
            <span className="pill" style={{ borderColor: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length] }}>
              <span className="type-dot" style={{ background: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length], boxShadow: 'none' }} /> {activeName}
            </span>
          )}
          <span className="pill pill-accent"><Star /> {scores[activePlayer] ?? 0} pts</span>
          {streak > 1 && <span className="pill pill-warn"><Zap /> {streak} streak</span>}
        </>
      ) : undefined}
    >
      {phase === 'finished' ? (
        <TriviaFinish
          answers={answers}
          scores={scores}
          players={players}
          bestStreak={bestStreak}
          playMode={config.playMode}
          onAgain={startGame}
          onSetup={() => setPhase('setup')}
        />
      ) : question && catInfo && (
        <>
          {config.timer && phase === 'playing' && (
            <div className={`timer-strip ${timeRounded <= 5 ? 'urgent' : ''}`} role="timer" aria-label={`${timeRounded} seconds left`}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: timeRounded <= 5 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {timeRounded}s left</span>
                <span className="muted" style={{ fontSize: 11.5 }}>{config.timeLimit}s per question</span>
              </div>
              <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: timeRounded <= 5 ? 'var(--bad)' : undefined }} /></div>
            </div>
          )}

          <div className="trivia-card card card-pad">
            <div className="trivia-topline">
              <span className="trivia-cat" style={{ ['--clue-color' as string]: CAT_COLORS[question.category] }}>
                <ClueIcon name={catInfo.icon} size={14} /> {catInfo.label}
              </span>
              <span className={`pill ${question.difficulty === 'hard' ? 'pill-bad' : question.difficulty === 'medium' ? 'pill-warn' : 'pill-good'}`}>{question.difficulty}</span>
              {config.playMode === 'pass' && <span className="pill"><Users /> {activeName}’s turn</span>}
            </div>

            <h2 className="trivia-prompt">{question.prompt}</h2>

            {question.quote && (
              <blockquote className="trivia-quote">“{question.quote}”</blockquote>
            )}

            {question.image && (
              <div className="trivia-media">
                <div className="trivia-silhouette">
                  <PokemonImage
                    id={question.image.id}
                    types={question.image.mode === 'silhouette' ? ['ghost'] : undefined}
                    silhouette={question.image.mode === 'silhouette' && phase === 'playing'}
                    silhouetteColor={false}
                    className="trivia-sil-art"
                    loading="eager"
                    alt={phase === 'playing' ? 'Mystery Pokémon silhouette' : 'Revealed Pokémon'}
                  />
                </div>
                {phase === 'revealed' && (
                  <div className="trivia-reveal-thumb">
                    <PokemonImage id={question.image.id} style="pixel" className="review-thumb-lg" alt="" />
                  </div>
                )}
              </div>
            )}

            {question.audio && (
              <div className="trivia-audio">
                <button className="btn btn-primary btn-lg" onClick={() => playCry(question.audio!.id, settings)}>
                  <Volume2 /> Play the cry
                </button>
                <span className="muted" style={{ fontSize: 13 }}>Listen closely, then pick the Pokémon it belongs to.</span>
              </div>
            )}

            <div className={`trivia-options ${phase === 'revealed' ? 'revealed' : ''}`} key={shake}>
              {question.options.map((opt, i) => {
                const isCorrect = i === question.correctIndex
                const isSelected = i === selected
                let cls = ''
                if (phase === 'revealed') {
                  if (isCorrect) cls = 'correct'
                  else if (isSelected) cls = 'wrong'
                  else cls = 'dim'
                }
                return (
                  <button
                    key={i}
                    type="button"
                    className={`trivia-option ${cls}`}
                    disabled={phase !== 'playing'}
                    onClick={() => handleAnswer(i)}
                  >
                    <span className="option-letter">{['A', 'B', 'C', 'D'][i]}</span>
                    <span className="option-text">{opt}</span>
                    {phase === 'revealed' && isCorrect && <Check size={18} />}
                    {phase === 'revealed' && isSelected && !isCorrect && <X size={18} />}
                  </button>
                )
              })}
            </div>

            {phase === 'revealed' && (
              <div className={`trivia-explain ${selected === question.correctIndex ? 'good' : 'bad'}`}>
                <div className="trivia-explain-icon">{selected === question.correctIndex ? <Check /> : <BookOpen />}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>
                    {selected === null ? `Time’s up! The answer is ${question.options[question.correctIndex]}.` : selected === question.correctIndex ? `Correct! +${answers[answers.length - 1]?.points ?? 0} pts` : `Not quite — the answer is ${question.options[question.correctIndex]}.`}
                  </strong>
                  <p>{question.explanation}</p>
                  {question.category === 'silhouettes' && question.subjectId != null && (
                    <div className="row mt-2">
                      <button className="btn btn-secondary btn-sm" onClick={() => playCry(question.subjectId as number, settings)}><Volume2 /> Play cry</button>
                    </div>
                  )}
                </div>
                <button className="btn btn-primary btn-lg" onClick={nextQuestion} style={{ alignSelf: 'center' }}>
                  {index + 1 >= total ? <>See results <Trophy /></> : <>Next <ArrowRight /></>}
                </button>
              </div>
            )}
          </div>

          <div className="trivia-progress-row">
            <div className="progress" style={{ flex: 1 }}><i style={{ width: `${((index + (phase === 'revealed' ? 1 : 0)) / total) * 100}%` }} /></div>
            <span className="muted mono" style={{ fontSize: 12 }}>{index + 1} / {total}</span>
          </div>
        </>
      )}
    </GameShell>
  )
}

function TriviaFinish({
  answers, scores, players, bestStreak, playMode, onAgain, onSetup,
}: {
  answers: TriviaAnswer[]
  scores: number[]
  players: string[]
  bestStreak: number
  playMode: 'solo' | 'pass'
  onAgain: () => void
  onSetup: () => void
}) {
  const total = answers.length
  const correct = answers.filter((a) => a.correct).length
  const accuracy = total ? Math.round((correct / total) * 100) : 0
  const winner = scores.indexOf(Math.max(...scores))
  const pass = playMode === 'pass'
  const cats = new Map<string, { ok: number; all: number }>()
  for (const a of answers) {
    const cur = cats.get(a.q.category) || { ok: 0, all: 0 }
    cur.all += 1
    if (a.correct) cur.ok += 1
    cats.set(a.q.category, cur)
  }
  return (
    <div className="finish-wrap">
      <div className="card card-pad finish-hero">
        <div className="finish-burst"><Trophy /></div>
        <div className="eyebrow">{pass ? `${players[winner]} wins!` : accuracy === 100 ? 'Perfect run!' : accuracy >= 70 ? 'Professor approved' : 'Good effort, Trainer'}</div>
        <h2 className="finish-title">{pass ? `${players[winner]} takes the quiz` : accuracy === 100 ? 'Flawless victory' : 'Quiz complete'}</h2>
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
                <strong>{players[i]}</strong>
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
        <div className="card-title" style={{ marginBottom: 12 }}><BarChart3 /> Category breakdown</div>
        <div className="cat-breakdown">
          {Array.from(cats.entries()).map(([cat, v]) => (
            <div key={cat} className="cat-break-row">
              <span className="row" style={{ gap: 6 }}><ClueIcon name={TRIVIA_CAT_BY_ID[cat]?.icon || 'Sparkles'} size={14} /> {TRIVIA_CAT_BY_ID[cat]?.label || cat}</span>
              <div className="progress" style={{ flex: 1 }}><i style={{ width: `${(v.ok / v.all) * 100}%` }} /></div>
              <span className="mono" style={{ fontSize: 12, minWidth: 36, textAlign: 'right' }}>{v.ok}/{v.all}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card card-pad">
        <div className="card-title" style={{ marginBottom: 12 }}><BookOpen /> Answer review</div>
        <div className="trivia-review">
          {answers.map((a, i) => (
            <div key={i} className={`trivia-review-row ${a.correct ? 'ok' : 'miss'}`}>
              <span className="review-status">{a.correct ? <Check size={14} /> : <X size={14} />}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{a.q.prompt}</strong>
                <small>
                  Correct: {a.q.options[a.q.correctIndex]}
                  {!a.correct && <> · {a.timedOut ? 'timed out' : a.selected != null ? `you chose ${a.q.options[a.selected]}` : 'no answer'}</>}
                </small>
                <p>{a.q.explanation}</p>
              </div>
              {a.q.image && a.q.category === 'silhouettes' && <PokemonImage id={a.q.image.id} style="pixel" className="review-thumb" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
