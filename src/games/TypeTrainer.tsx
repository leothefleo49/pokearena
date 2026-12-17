import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, BookOpen, Check, Gamepad2, Layers, Play, RotateCcw, Settings2, Shield, Sparkles, Star, Swords, Target,
  Timer, Trophy, Users, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge, typeVars } from '../components/TypeBadge'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { RULES_META, attackerEffectiveness, availableTypes, effectiveness, formatMult, getTypeChart, type RulesGen } from '../lib/typeChart'
import { genRoman, randomOf } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS } from '../lib/constants'
import { TypeIcon } from '../components/icons'

type TTKind = 'multiplier' | 'weakness' | 'mixed'

interface TTConfig {
  playMode: 'solo' | 'pass'
  players: string[]
  rules: RulesGen
  kind: TTKind
  rounds: number
  timer: boolean
  timeLimit: number
  filter: PoolFilter
}

interface TTQuestion {
  pokemon: Pokemon
  kind: 'multiplier' | 'weakness'
  attack?: string
  mult?: number
  options: string[]
  optionTypes?: string[]
  correctIndex: number
  breakdown: string
  playerIndex: number
}

interface TTHistory {
  pokemon: Pokemon
  kind: 'multiplier' | 'weakness'
  attack?: string
  correctAnswer: string
  selectedAnswer: string | null
  correct: boolean
  playerIndex: number
  points: number
  timedOut?: boolean
}

const MULT_CHOICES = ['0×', '¼×', '½×', '1×', '2×', '4×']

function typeLabel(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function makeQuestion(effPool: Pokemon[], index: number, cfg: TTConfig, chart: Record<string, Record<string, number>>, avail: string[], used: Set<number>): TTQuestion | null {
  if (!effPool.length) return null
  let candidates = effPool.filter((p) => !used.has(p.id))
  if (!candidates.length) { used.clear(); candidates = effPool }
  for (let attempt = 0; attempt < 50; attempt++) {
    const p = randomOf(candidates)
    const kind: 'multiplier' | 'weakness' = cfg.kind === 'mixed' ? (Math.random() < 0.5 ? 'multiplier' : 'weakness') : cfg.kind
    if (kind === 'weakness') {
      const rows = attackerEffectiveness(chart, p.types)
      const good = rows.filter((r) => r.mult > 1)
      const bad = rows.filter((r) => r.mult <= 1)
      if (!good.length || bad.length < 3) continue
      const correct = randomOf(good)
      const distractors = shuffleArr(bad).slice(0, 3)
      if (distractors.length < 3) continue
      const types = [correct.attack, ...distractors.map((d) => d.attack)]
      const shuffled = shuffleArr(types)
      used.add(p.id)
      return {
        pokemon: p, kind, options: shuffled.map(typeLabel), optionTypes: shuffled, correctIndex: shuffled.indexOf(correct.attack),
        breakdown: `Against ${p.types.map(typeLabel).join(' / ')}, ${typeLabel(correct.attack)}-type moves deal ${formatMult(correct.mult)} damage. The other options are not super effective.`,
        playerIndex: index,
      }
    }
    const attack = randomOf(avail)
    const mult = effectiveness(chart, attack, p.types)
    const correct = formatMult(mult)
    const distractors = shuffleArr(MULT_CHOICES.filter((m) => m !== correct)).slice(0, 3)
    const options = shuffleArr([correct, ...distractors])
    const parts = p.types.map((d) => `${typeLabel(attack)} vs ${typeLabel(d)} = ${formatMult(effectiveness(chart, attack, [d]))}`)
    used.add(p.id)
    return {
      pokemon: p, kind: 'multiplier', attack, mult, options, correctIndex: options.indexOf(correct),
      breakdown: `${parts.join(' × ')} → ${correct} total damage.`,
      playerIndex: index,
    }
  }
  return null
}

function shuffleArr<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function TypeTrainerPage() {
  const { core, basePool } = useData()
  const { settings, stats, recordResult } = useApp()
  const defaultConfig: TTConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2'],
    rules: 'modern',
    kind: 'mixed',
    rounds: 10,
    timer: settings.defaultTimer,
    timeLimit: 15,
    filter: { ...DEFAULT_POOL_FILTER },
  }
  const [config, setConfig] = useLocalConfig(defaultConfig)
  const patch = (p: Partial<TTConfig>) => setConfig((c) => ({ ...c, ...p }))
  const rawPool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const avail = useMemo(() => availableTypes(config.rules), [config.rules])
  const availSet = useMemo(() => new Set(avail), [avail])
  const effPool = useMemo(() => rawPool.filter((p) => p.types.every((t) => availSet.has(t))), [rawPool, availSet])
  const chart = useMemo(() => getTypeChart(core.typeChart, config.rules), [core.typeChart, config.rules])
  const players = config.playMode === 'pass' ? config.players.map((n, i) => n.trim() || `Player ${i + 1}`) : ['You']
  const playerCount = players.length
  const totalRounds = config.rounds * playerCount
  const ruleMeta = RULES_META.find((r) => r.id === config.rules)!

  const [phase, setPhase] = useState<'setup' | 'playing' | 'revealed' | 'finished'>('setup')
  const [roundIndex, setRoundIndex] = useState(0)
  const [question, setQuestion] = useState<TTQuestion | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [correct, setCorrect] = useState(false)
  const [points, setPoints] = useState(0)
  const [scores, setScores] = useState<number[]>([0])
  const [correctCounts, setCorrectCounts] = useState<number[]>([0])
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [history, setHistory] = useState<TTHistory[]>([])
  const [shake, setShake] = useState(0)
  const usedRef = useRef<Set<number>>(new Set())
  const answeredRef = useRef(false)
  const recordedRef = useRef(false)

  const isPlaying = phase === 'playing'
  const timeLeft = useCountdown(isPlaying && config.timer, config.timeLimit, () => handleTimeout(), roundIndex)

  useEffect(() => () => { stopCry() }, [])

  function assignPlayer(q: TTQuestion | null, index: number, pCount: number): TTQuestion | null {
    return q ? { ...q, playerIndex: pCount > 1 ? index % pCount : 0 } : q
  }

  function startGame() {
    if (!effPool.length) return
    stopCry()
    usedRef.current = new Set()
    const pCount = config.playMode === 'pass' ? Math.max(2, config.players.length) : 1
    const q = assignPlayer(makeQuestion(effPool, 0, config, chart, avail, usedRef.current), 0, pCount)
    if (!q) return
    recordedRef.current = false
    answeredRef.current = false
    setRoundIndex(0)
    setQuestion(q)
    setSelected(null)
    setCorrect(false)
    setPoints(0)
    setScores(Array(pCount).fill(0))
    setCorrectCounts(Array(pCount).fill(0))
    setStreak(0)
    setBestStreak(0)
    setHistory([])
    setPhase('playing')
  }

  function choose(i: number) {
    if (phase !== 'playing' || !question || answeredRef.current) return
    answeredRef.current = true
    const ok = i === question.correctIndex
    const pIndex = question.playerIndex
    let pts = 0
    if (ok) {
      pts = 100 + Math.round((config.timer ? timeLeft : 0) * 4) + streak * 10
      setScores((prev) => prev.map((s, idx) => (idx === pIndex ? s + pts : s)))
      setCorrectCounts((prev) => prev.map((s, idx) => (idx === pIndex ? s + 1 : s)))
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
    setSelected(i)
    setCorrect(ok)
    setPoints(pts)
    setHistory((prev) => [...prev, {
      pokemon: question.pokemon, kind: question.kind, attack: question.attack,
      correctAnswer: question.options[question.correctIndex], selectedAnswer: question.options[i],
      correct: ok, playerIndex: pIndex, points: pts,
    }])
    setPhase('revealed')
  }

  function handleTimeout() {
    if (phase !== 'playing' || !question || answeredRef.current) return
    answeredRef.current = true
    setStreak(0)
    setSelected(null)
    setCorrect(false)
    setPoints(0)
    setShake((s) => s + 1)
    setHistory((prev) => [...prev, {
      pokemon: question.pokemon, kind: question.kind, attack: question.attack,
      correctAnswer: question.options[question.correctIndex], selectedAnswer: null,
      correct: false, playerIndex: question.playerIndex, points: 0, timedOut: true,
    }])
    setPhase('revealed')
    sfx('wrong', settings)
  }

  function nextRound() {
    const nextIndex = roundIndex + 1
    if (nextIndex >= totalRounds) { setPhase('finished'); return }
    const q = assignPlayer(makeQuestion(effPool, nextIndex, config, chart, avail, usedRef.current), nextIndex, playerCount)
    if (!q) { setPhase('finished'); return }
    answeredRef.current = false
    setRoundIndex(nextIndex)
    setQuestion(q)
    setSelected(null)
    setCorrect(false)
    setPoints(0)
    setPhase('playing')
  }

  useEffect(() => {
    if (phase !== 'finished' || recordedRef.current) return
    recordedRef.current = true
    const c = history.filter((h) => h.correct).length
    const total = history.length
    const top = Math.max(0, ...scores)
    const accuracy = total ? c / total : 0
    sfx(accuracy >= 0.6 ? 'win' : 'lose', settings)
    if (accuracy >= 0.6) fireConfetti(settings, accuracy === 1 ? 'big' : 'small')
    recordResult({ game: 'type', correct: c, total, bestStreak, won: accuracy >= 0.6, score: top, text: `Type Trainer (${ruleMeta.label}) · ${c}/${total} correct · best streak ${bestStreak}` })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  /* ============================== Setup ============================== */
  if (phase === 'setup') {
    const canStart = effPool.length > 0
    const excluded = rawPool.length - effPool.length
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><Swords size={13} /> Type chart trainer</div>
            <h1 className="page-title">Type Trainer: Matchup Master</h1>
            <p className="page-sub">
              Multiply the matchups. Read attack multipliers against dual-type defenders, hunt for weaknesses, and switch between the modern chart and the
              glorious old rules — including Gen I’s infamous Ghost-versus-Psychic bug. Fast, educational and deceptively tricky.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><Layers /> 3 eras of the type chart</span>
            <span className="pill"><Swords /> Multipliers &amp; weaknesses</span>
            <span className="pill"><Timer /> Optional timer</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Which era of rules?</h3><p>The type chart really did change. Pick the ruleset you want to drill.</p></div></div>
              <div className="rules-cards">
                {RULES_META.map((r) => (
                  <button key={r.id} className={`rule-card ${config.rules === r.id ? 'active' : ''}`} onClick={() => patch({ rules: r.id })}>
                    <div className="row between"><strong>{r.label}</strong><span className="pill">{r.years}</span></div>
                    <small>{r.desc}</small>
                    <span className="rule-types">{availableTypes(r.id).map((t) => <span key={t} className="type-dot" style={typeVars(t)} title={t} />)}</span>
                  </button>
                ))}
              </div>
              {excluded > 0 && (
                <div className="field-help mt-1">{excluded} Pokémon from your pool are excluded under {ruleMeta.label} rules because they have a type that didn’t exist yet{config.rules === 'gen2' ? ' (Fairy)' : ' (Dark, Steel or Fairy)'}.</div>
              )}
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Challenge style, players &amp; pace</h3><p>Mix both styles or focus on one; play solo or pass the device.</p></div></div>
              <div className="config-grid-2">
                <div>
                  <div className="field-label"><Swords size={13} /> Question style</div>
                  <Segmented
                    full
                    value={config.kind}
                    onChange={(v) => patch({ kind: v })}
                    options={[{ value: 'mixed', label: 'Mixed' }, { value: 'multiplier', label: 'Multipliers' }, { value: 'weakness', label: 'Weaknesses' }]}
                  />
                </div>
                <div>
                  <div className="field-label"><Users size={13} /> Format</div>
                  <Segmented
                    full
                    soft
                    value={config.playMode}
                    onChange={(v) => patch({ playMode: v })}
                    options={[{ value: 'solo', label: 'Solo' }, { value: 'pass', label: 'Pass & play' }]}
                  />
                </div>
              </div>
              {config.playMode === 'pass' && (
                <div className="mt-2"><PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={32} /></div>
              )}
              <div className="config-grid-2 mt-2">
                <div>
                  <div className="field-label"><Gamepad2 size={13} /> Rounds {config.playMode === 'pass' ? 'per player' : ''}</div>
                  <Segmented full soft value={config.rounds} onChange={(v) => patch({ rounds: v })} options={[{ value: 5, label: '5' }, { value: 10, label: '10' }, { value: 15, label: '15' }, { value: 20, label: '20' }]} />
                  <div className="field-help">{totalRounds} questions in total.</div>
                </div>
                <div>
                  <div className="field-label"><Timer size={13} /> Question timer</div>
                  <ToggleRow checked={config.timer} onChange={(v) => patch({ timer: v })} title={config.timer ? `On · ${config.timeLimit}s` : 'Off · relaxed'} desc="Faster correct answers earn bonus points." icon={<Timer size={15} />} />
                  {config.timer && (
                    <div className="inline-range-row">
                      <input type="range" min={5} max={45} step={5} value={config.timeLimit} onChange={(e) => patch({ timeLimit: Number(e.target.value) })} className="range" aria-label="Seconds per question" />
                      <span className="pill pill-accent mono">{config.timeLimit}s</span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">3</span><div><h3>Defender pool</h3><p>These Pokémon defend against your type questions. Filter by gen, type, game or special group.</p></div></div>
              <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={rawPool.length} />
              <div className="field-help mt-1">{effPool.length.toLocaleString()} eligible defender{effPool.length === 1 ? '' : 's'} under {ruleMeta.label} rules.</div>
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><Swords size={46} /></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> Multiply the matchups</div>
              </div>
              <h3 className="start-title">Type Trainer</h3>
              <div className="summary-list">
                <div><span>Rules</span><strong>{ruleMeta.label} · {avail.length} types</strong></div>
                <div><span>Style</span><strong>{config.kind === 'mixed' ? 'Mixed multipliers & weaknesses' : config.kind === 'multiplier' ? 'Damage multipliers' : 'Find the weakness'}</strong></div>
                <div><span>Eligible pool</span><strong>{effPool.length.toLocaleString()} Pokémon</strong></div>
                <div><span>Scope</span><strong>{filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo' : `${playerCount} players · pass & play`}</strong></div>
                <div><span>Questions</span><strong>{totalRounds} ({config.rounds} {config.playMode === 'pass' ? 'each' : 'total'})</strong></div>
                <div><span>Timer</span><strong>{config.timer ? `${config.timeLimit}s per question` : 'Off (relaxed)'}</strong></div>
              </div>
              {!canStart ? (
                <div className="alert alert-bad mt-2">No Pokémon in this pool use only {ruleMeta.label}-era types. Widen the pool or pick a newer ruleset.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start Type Trainer</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Best streak</span><strong>{stats.typeBestStreak}</strong></div>
                <div><Star size={14} /><span>Runs played</span><strong>{stats.typePlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Focus Shield locks the Study Lab type chart and all other reference pages in every tab while you play.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ============================== Game ============================== */
  const activePlayer = question?.playerIndex ?? 0
  const total = totalRounds
  const pct = config.timer ? Math.max(0, Math.min(1, timeLeft / config.timeLimit)) : 1
  const timeRounded = Math.ceil(timeLeft)
  const isMult = question?.kind === 'multiplier'

  return (
    <GameShell
      gameId="type-trainer"
      title={`Type Trainer · ${ruleMeta.label}`}
      icon={<Swords />}
      onExit={() => { stopCry(); setPhase('setup') }}
      meta={phase !== 'finished' && question ? (
        <>
          <span className="pill"><Gamepad2 /> Question {roundIndex + 1}/{total}</span>
          {config.playMode === 'pass' && (
            <span className="pill" style={{ borderColor: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length] }}>
              <span className="type-dot" style={{ background: PLAYER_COLORS[activePlayer % PLAYER_COLORS.length], boxShadow: 'none' }} /> {players[activePlayer]}
            </span>
          )}
          <span className="pill pill-accent"><Star /> {scores[activePlayer] ?? 0} pts</span>
          {streak > 1 && <span className="pill pill-warn"><Zap /> {streak} streak</span>}
        </>
      ) : undefined}
    >
      {phase === 'finished' ? (
        <TTFinish history={history} scores={scores} correctCounts={correctCounts} players={players} playMode={config.playMode} rounds={config.rounds} bestStreak={bestStreak} ruleLabel={ruleMeta.label} onAgain={startGame} onSetup={() => setPhase('setup')} />
      ) : question && (
        <>
          {config.timer && phase === 'playing' && (
            <div className={`timer-strip ${timeRounded <= 5 ? 'urgent' : ''}`} role="timer">
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: timeRounded <= 5 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {timeRounded}s left</span>
                <span className="muted" style={{ fontSize: 11.5 }}>{config.timeLimit}s per question</span>
              </div>
              <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: timeRounded <= 5 ? 'var(--bad)' : undefined }} /></div>
            </div>
          )}

          <div className="tt-layout">
            <div className="card card-pad tt-battlefield">
              <div className="trivia-topline">
                <span className="pill pill-accent"><Swords /> {isMult ? 'Damage multiplier' : 'Find a weakness'}</span>
                <span className="pill">{ruleMeta.label} rules</span>
                {config.playMode === 'pass' && <span className="pill"><Users /> {players[activePlayer]}’s turn</span>}
              </div>

              <div className="tt-defender">
                <div className="tt-defender-art">
                  <PokemonImage pokemon={question.pokemon} className="reveal-art" loading="eager" alt={question.pokemon.display} />
                </div>
                <div className="tt-defender-info">
                  <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Defending Pokémon</div>
                  <h2 className="reveal-name">{question.pokemon.display}</h2>
                  <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                    {question.pokemon.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}
                  </div>
                  {isMult && question.attack && (
                    <div className="tt-attack-row">
                      <span className="tt-arrow-line" />
                      <span className="tt-attack-label">Attacking with</span>
                      <TypeBadge type={question.attack} size="lg" />
                    </div>
                  )}
                </div>
              </div>

              <h3 className="tt-question">
                {isMult && question.attack
                  ? `What is the total effectiveness of a ${typeLabel(question.attack)}-type move against ${question.pokemon.display}?`
                  : `Which of these types is super effective against ${question.pokemon.display}?`}
              </h3>

              <div className="tt-options" key={shake}>
                {question.options.map((opt, i) => {
                  const isCorrect = i === question.correctIndex
                  const isSel = i === selected
                  let cls = ''
                  if (phase === 'revealed') cls = isCorrect ? 'correct' : isSel ? 'wrong' : 'dim'
                  return (
                    <button key={i} type="button" className={`tt-option ${cls}`} disabled={phase !== 'playing'} onClick={() => choose(i)}>
                      {question.optionTypes ? (
                        question.optionTypes[i] && (
                          <span className="tt-opt-type" style={typeVars(question.optionTypes[i])}>
                            <TypeIcon type={question.optionTypes[i]} size={18} />
                            {typeLabel(question.optionTypes[i])}
                          </span>
                        )
                      ) : (
                        <span className="tt-opt-mult">{opt}</span>
                      )}
                      {phase === 'revealed' && isCorrect && <Check size={18} />}
                      {phase === 'revealed' && isSel && !isCorrect && <X size={18} />}
                    </button>
                  )
                })}
              </div>

              {phase === 'revealed' && (
                <div className={`trivia-explain ${correct ? 'good' : 'bad'}`}>
                  <div className="trivia-explain-icon">{correct ? <Check /> : <BookOpen />}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{correct ? `Correct! +${points} pts` : selected === null ? `Time’s up — the answer is ${question.options[question.correctIndex]}.` : `Not quite — the answer is ${question.options[question.correctIndex]}.`}</strong>
                    <p>{question.breakdown}</p>
                  </div>
                  <button className="btn btn-primary btn-lg" onClick={nextRound} style={{ alignSelf: 'center' }}>
                    {roundIndex + 1 >= total ? <>See results <Trophy /></> : <>Next <ArrowRight /></>}
                  </button>
                </div>
              )}
            </div>

            <aside className="tt-side">
              <div className="card card-pad">
                <div className="card-title" style={{ marginBottom: 10 }}><BookOpen /> {ruleMeta.label} cheat sheet</div>
                <p className="card-sub" style={{ marginBottom: 10 }}>{ruleMeta.desc}</p>
                <div className="tt-chart-mini">
                  {avail.map((t) => (
                    <span key={t} className="type-dot" style={typeVars(t)} title={typeLabel(t)} />
                  ))}
                </div>
                {config.rules === 'gen1' && (
                  <ul className="mini-list">
                    <li><b>Ghost → Psychic</b> deals 0× (famous Gen I bug).</li>
                    <li><b>Bug → Poison</b> and <b>Poison → Bug</b> are both 2×.</li>
                    <li><b>Ice → Fire</b> is neutral (1×), not resisted.</li>
                    <li>No Dark, Steel or Fairy types exist yet.</li>
                  </ul>
                )}
                {config.rules === 'gen2' && (
                  <ul className="mini-list">
                    <li>Fairy doesn’t exist yet.</li>
                    <li><b>Steel resists Ghost and Dark</b> (½×) — changed in Gen VI.</li>
                    <li>Bug → Poison is now ½×; Poison → Bug is 1×; Ghost → Psychic is 2×.</li>
                  </ul>
                )}
                {config.rules === 'modern' && (
                  <ul className="mini-list">
                    <li>Fairy is included — it’s immune to Dragon and resists Dark, Fighting and Bug.</li>
                    <li>Steel no longer resists Ghost or Dark.</li>
                    <li>Dual types multiply: 2× × 2× = <b>4×</b>; 2× × ½× = 1×; any 0× makes the whole hit 0×.</li>
                  </ul>
                )}
              </div>
              <div className="card card-pad">
                <div className="card-title" style={{ marginBottom: 8 }}><Sparkles /> Scoreboard</div>
                <div className="round-scores">
                  {players.map((name, i) => (
                    <div key={i} className={`round-score-row ${activePlayer === i ? 'win' : ''}`}>
                      <span className="score-dot" style={{ ['--pc' as string]: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
                      <strong>{name}</strong>
                      <span className="muted">{correctCounts[i] || 0} correct</span>
                      <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{scores[i] || 0} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </GameShell>
  )
}

function TTFinish({
  history, scores, correctCounts, players, playMode, rounds, bestStreak, ruleLabel, onAgain, onSetup,
}: {
  history: TTHistory[]
  scores: number[]
  correctCounts: number[]
  players: string[]
  playMode: 'solo' | 'pass'
  rounds: number
  bestStreak: number
  ruleLabel: string
  onAgain: () => void
  onSetup: () => void
}) {
  const pass = playMode === 'pass'
  const total = history.length
  const correct = history.filter((h) => h.correct).length
  const accuracy = total ? Math.round((correct / total) * 100) : 0
  const winner = scores.indexOf(Math.max(...scores))
  return (
    <div className="finish-wrap">
      <div className="card card-pad finish-hero">
        <div className="finish-burst"><Swords /></div>
        <div className="eyebrow">{pass ? `${players[winner]} wins!` : accuracy >= 70 ? 'Matchup master' : 'Run complete'} · {ruleLabel}</div>
        <h2 className="finish-title">{pass ? `${players[winner]} reads the chart` : accuracy === 100 ? 'Flawless type logic!' : 'Training complete'}</h2>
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
                <span className="muted">{correctCounts[i]}/{rounds} correct</span>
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
        <div className="card-title" style={{ marginBottom: 12 }}><BookOpen /> Matchup review</div>
        <div className="trivia-review">
          {history.map((h, i) => (
            <div key={i} className={`trivia-review-row ${h.correct ? 'ok' : 'miss'}`}>
              <span className="review-status">{h.correct ? <Check size={14} /> : <X size={14} />}</span>
              <PokemonImage pokemon={h.pokemon} style="pixel" className="review-thumb" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{h.kind === 'multiplier' ? `${typeLabel(h.attack || '')}-type vs ${h.pokemon.display}` : `Super effective against ${h.pokemon.display}`}</strong>
                <small>Correct: {h.correctAnswer}{!h.correct && <> · {h.timedOut ? 'timed out' : `you picked ${h.selectedAnswer}`}</>}</small>
              </div>
              {h.correct && <span className="pill pill-good">+{h.points}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function useLocalConfig(defaultConfig: TTConfig) {
  return useLocalState<TTConfig>('pokearena.typetrainer.config.v2', defaultConfig)
}
