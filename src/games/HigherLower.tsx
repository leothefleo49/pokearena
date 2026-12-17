import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUp, BarChart3, Check, Crown, Dices, Gamepad2, Play, RotateCcw, Ruler, Scale, Settings2, Sparkles,
  Star, Target, Timer, TrendingUp, Trophy, Users, Weight, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { formatHeight, formatWeight, genRoman, heightFt, randomOf, weightLbs } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS, STAT_META } from '../lib/constants'

type StatId = 'random' | 'bst' | 'hp' | 'attack' | 'defense' | 'special-attack' | 'special-defense' | 'speed' | 'height' | 'weight' | 'baseExp'

const STAT_CHOICES: { id: StatId; label: string; short: string; icon: string; desc: string }[] = [
  { id: 'random', label: 'Random mix', short: 'Random', icon: 'Dices', desc: 'A different stat every round.' },
  { id: 'bst', label: 'Base Stat Total', short: 'BST', icon: 'BarChart3', desc: 'The sum of all six base stats.' },
  { id: 'hp', label: 'HP', short: 'HP', icon: 'HeartPulse', desc: 'Base Hit Points.' },
  { id: 'attack', label: 'Attack', short: 'Attack', icon: 'Sword', desc: 'Base physical Attack.' },
  { id: 'defense', label: 'Defense', short: 'Defense', icon: 'Shield', desc: 'Base physical Defense.' },
  { id: 'special-attack', label: 'Sp. Attack', short: 'Sp. Atk', icon: 'Brain', desc: 'Base Special Attack.' },
  { id: 'special-defense', label: 'Sp. Defense', short: 'Sp. Def', icon: 'ShieldCheck', desc: 'Base Special Defense.' },
  { id: 'speed', label: 'Speed', short: 'Speed', icon: 'Wind', desc: 'Base Speed.' },
  { id: 'height', label: 'Height', short: 'Height', icon: 'Ruler', desc: 'Official Pokédex height.' },
  { id: 'weight', label: 'Weight', short: 'Weight', icon: 'Scale', desc: 'Official Pokédex weight.' },
  { id: 'baseExp', label: 'Base Experience', short: 'Base EXP', icon: 'Sparkles', desc: 'Base experience yield.' },
]

interface HLConfig {
  playMode: 'solo' | 'pass'
  players: string[]
  stat: StatId
  rounds: number
  timer: boolean
  timeLimit: number
  filter: PoolFilter
}

type RealStatId = Exclude<StatId, 'random'>

interface HLRound {
  left: Pokemon
  right: Pokemon
  stat: RealStatId
  playerIndex: number
}

interface HLHistory {
  round: number
  left: Pokemon
  right: Pokemon
  stat: RealStatId
  correct: boolean
  selected: 'left' | 'right' | null
  playerIndex: number
  points: number
  timedOut?: boolean
}

function resolveStat(stat: StatId): Exclude<StatId, 'random'> {
  if (stat !== 'random') return stat
  const pool: Exclude<StatId, 'random'>[] = ['bst', 'hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed', 'height', 'weight', 'baseExp']
  return randomOf(pool)
}

function statValue(p: Pokemon, stat: Exclude<StatId, 'random'>): number {
  switch (stat) {
    case 'bst': return p.bst
    case 'hp': return p.stats[0]
    case 'attack': return p.stats[1]
    case 'defense': return p.stats[2]
    case 'special-attack': return p.stats[3]
    case 'special-defense': return p.stats[4]
    case 'speed': return p.stats[5]
    case 'height': return p.height
    case 'weight': return p.weight
    case 'baseExp': return p.baseExp
  }
}

function statDisplay(p: Pokemon, stat: Exclude<StatId, 'random'>): string {
  switch (stat) {
    case 'height': return `${heightFt(p.height)} · ${(p.height / 10).toFixed(1)} m`
    case 'weight': return `${weightLbs(p.weight)} · ${(p.weight / 10).toFixed(1)} kg`
    case 'baseExp': return `${p.baseExp}`
    default: return String(statValue(p, stat))
  }
}

function statInfo(stat: Exclude<StatId, 'random'>) {
  if (stat === 'bst') return { label: 'Base Stat Total', short: 'BST', icon: 'BarChart3' }
  if (stat === 'height') return { label: 'Height', short: 'Height', icon: 'Ruler' }
  if (stat === 'weight') return { label: 'Weight', short: 'Weight', icon: 'Scale' }
  if (stat === 'baseExp') return { label: 'Base Experience', short: 'Base EXP', icon: 'Sparkles' }
  const m = STAT_META.find((s) => s.key === stat)
  return { label: `Base ${m?.label || stat}`, short: m?.label || stat, icon: stat === 'speed' ? 'Wind' : 'BarChart3' }
}

function questionPrompt(stat: Exclude<StatId, 'random'>): string {
  if (stat === 'height') return 'Which Pokémon is taller?'
  if (stat === 'weight') return 'Which Pokémon is heavier?'
  if (stat === 'bst') return 'Which Pokémon has the higher Base Stat Total?'
  if (stat === 'baseExp') return 'Which Pokémon yields more Base Experience?'
  return `Which Pokémon has the higher base ${statInfo(stat).short}?`
}

export default function HigherLowerPage() {
  const { core, basePool } = useData()
  const { settings, stats, recordResult } = useApp()
  const defaultConfig: HLConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2'],
    stat: 'random',
    rounds: 10,
    timer: settings.defaultTimer,
    timeLimit: 15,
    filter: { ...DEFAULT_POOL_FILTER },
  }
  const [config, setConfig] = useLocalState<HLConfig>('pokearena.higherlower.config.v2', defaultConfig)
  const patch = (p: Partial<HLConfig>) => setConfig((c) => ({ ...c, ...p }))
  const pool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const players = config.playMode === 'pass' ? config.players.map((n, i) => n.trim() || `Player ${i + 1}`) : ['You']
  const playerCount = players.length
  const totalRounds = config.rounds * playerCount

  const [phase, setPhase] = useState<'setup' | 'playing' | 'revealed' | 'finished'>('setup')
  const [roundIndex, setRoundIndex] = useState(0)
  const [round, setRound] = useState<HLRound | null>(null)
  const [selected, setSelected] = useState<'left' | 'right' | null>(null)
  const [correct, setCorrect] = useState(false)
  const [points, setPoints] = useState(0)
  const [scores, setScores] = useState<number[]>([0])
  const [correctCounts, setCorrectCounts] = useState<number[]>([0])
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [history, setHistory] = useState<HLHistory[]>([])
  const [shake, setShake] = useState(0)
  const answeredRef = useRef(false)
  const recordedRef = useRef(false)

  const isPlaying = phase === 'playing'
  const timeLeft = useCountdown(isPlaying && config.timer, config.timeLimit, () => handleTimeout(), roundIndex)

  useEffect(() => () => { stopCry() }, [])

  function makeRound(poolNow: Pokemon[], index: number, cfg: HLConfig, pCount: number): HLRound | null {
    if (poolNow.length < 2) return null
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = randomOf(poolNow)
      let b = randomOf(poolNow)
      if (a.id === b.id) continue
      const st = resolveStat(cfg.stat)
      if (statValue(a, st) === statValue(b, st)) continue
      return { left: a, right: b, stat: st, playerIndex: pCount > 1 ? index % pCount : 0 }
    }
    return null
  }

  function startGame() {
    const poolNow = basePool(config.filter)
    if (poolNow.length < 2) return
    stopCry()
    const pCount = config.playMode === 'pass' ? Math.max(2, config.players.length) : 1
    const r = makeRound(poolNow, 0, config, pCount)
    if (!r) return
    recordedRef.current = false
    answeredRef.current = false
    setRoundIndex(0)
    setRound(r)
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

  function choose(side: 'left' | 'right') {
    if (phase !== 'playing' || !round || answeredRef.current) return
    answeredRef.current = true
    const chosenVal = statValue(side === 'left' ? round.left : round.right, round.stat)
    const otherVal = statValue(side === 'left' ? round.right : round.left, round.stat)
    const ok = chosenVal > otherVal
    const pIndex = round.playerIndex
    let pts = 0
    if (ok) {
      pts = 100 + Math.round((config.timer ? timeLeft : 0) * 5) + streak * 10
      setScores((prev) => prev.map((s, i) => (i === pIndex ? s + pts : s)))
      setCorrectCounts((prev) => prev.map((s, i) => (i === pIndex ? s + 1 : s)))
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
    setCorrect(ok)
    setPoints(pts)
    setSelected(side)
    setHistory((prev) => [...prev, { round: roundIndex + 1, left: round.left, right: round.right, stat: round.stat, correct: ok, selected: side, playerIndex: pIndex, points: pts }])
    setPhase('revealed')
  }

  function handleTimeout() {
    if (phase !== 'playing' || !round || answeredRef.current) return
    answeredRef.current = true
    setStreak(0)
    setSelected(null)
    setCorrect(false)
    setPoints(0)
    setShake((s) => s + 1)
    setHistory((prev) => [...prev, { round: roundIndex + 1, left: round.left, right: round.right, stat: round.stat, correct: false, selected: null, playerIndex: round.playerIndex, points: 0, timedOut: true }])
    setPhase('revealed')
    sfx('wrong', settings)
  }

  function nextRound() {
    if (!round) return
    const nextIndex = roundIndex + 1
    if (nextIndex >= totalRounds) {
      setPhase('finished')
      return
    }
    const poolNow = basePool(config.filter)
    const r = makeRound(poolNow, nextIndex, config, playerCount)
    if (!r) { setPhase('finished'); return }
    answeredRef.current = false
    setRoundIndex(nextIndex)
    setRound(r)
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
    recordResult({
      game: 'higher', correct: c, total, bestStreak, won: accuracy >= 0.6, score: top,
      text: `Higher or Lower · ${c}/${total} correct · best streak ${bestStreak}`,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  /* ============================== Setup ============================== */
  if (phase === 'setup') {
    const canStart = pool.length >= 2
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><TrendingUp size={13} /> Stat comparison party game</div>
            <h1 className="page-title">Higher or Lower: Stat Showdown</h1>
            <p className="page-sub">
              Two Pokémon walk onto the stage. Only one has the bigger number. Pick the higher Attack, Speed, Height, Weight, Base Stat Total — or let the
              stat randomise every round. A perfect warm-up for learning stat spreads without even realising it.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><BarChart3 /> 10 stats + random</span>
            <span className="pill"><Users /> Solo or pass &amp; play</span>
            <span className="pill"><Timer /> Optional timer</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Players &amp; rounds</h3><p>Quick-fire solo or rotating turns with friends on one screen.</p></div></div>
              <Segmented
                value={config.playMode}
                onChange={(v) => patch({ playMode: v })}
                options={[{ value: 'solo', label: 'Solo run', icon: <Target size={14} /> }, { value: 'pass', label: 'Pass & play', icon: <Users size={14} /> }]}
              />
              {config.playMode === 'pass' && (
                <div className="mt-2"><PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={32} /></div>
              )}
              <div className="config-grid-2 mt-2">
                <div>
                  <div className="field-label"><Gamepad2 size={13} /> Rounds {config.playMode === 'pass' ? 'per player' : ''}</div>
                  <Segmented full soft value={config.rounds} onChange={(v) => patch({ rounds: v })} options={[{ value: 5, label: '5' }, { value: 10, label: '10' }, { value: 15, label: '15' }, { value: 20, label: '20' }]} />
                  <div className="field-help">{totalRounds} head-to-head comparisons.</div>
                </div>
                <div>
                  <div className="field-label"><Timer size={13} /> Round timer</div>
                  <ToggleRow checked={config.timer} onChange={(v) => patch({ timer: v })} title={config.timer ? `On · ${config.timeLimit}s` : 'Off · relaxed'} desc="Faster correct picks earn bonus points." icon={<Timer size={15} />} />
                  {config.timer && (
                    <div className="inline-range-row">
                      <input type="range" min={5} max={45} step={5} value={config.timeLimit} onChange={(e) => patch({ timeLimit: Number(e.target.value) })} className="range" aria-label="Seconds per round" />
                      <span className="pill pill-accent mono">{config.timeLimit}s</span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Stat to compare</h3><p>Pick one stat for the whole run, or keep everyone guessing with Random Mix.</p></div></div>
              <div className="stat-pick-grid">
                {STAT_CHOICES.map((s) => (
                  <button key={s.id} className={`stat-pick ${config.stat === s.id ? 'active' : ''}`} onClick={() => patch({ stat: s.id })} title={s.desc}>
                    <strong>{s.label}</strong>
                    <small>{s.desc}</small>
                  </button>
                ))}
              </div>
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">3</span><div><h3>Pokémon pool</h3><p>Both contenders are drawn from this pool. Ties are skipped automatically.</p></div></div>
              <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={pool.length} />
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><TrendingUp size={46} /></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> Left or right?</div>
              </div>
              <h3 className="start-title">Stat Showdown</h3>
              <div className="summary-list">
                <div><span>Pool</span><strong>{pool.length.toLocaleString()} Pokémon</strong></div>
                <div><span>Scope</span><strong>{filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo run' : `${playerCount} players · pass & play`}</strong></div>
                <div><span>Rounds</span><strong>{totalRounds} ({config.rounds} {config.playMode === 'pass' ? 'each' : 'total'})</strong></div>
                <div><span>Stat</span><strong>{STAT_CHOICES.find((s) => s.id === config.stat)?.label}</strong></div>
                <div><span>Timer</span><strong>{config.timer ? `${config.timeLimit}s per round` : 'Off (relaxed)'}</strong></div>
              </div>
              {!canStart ? (
                <div className="alert alert-bad mt-2">You need at least 2 Pokémon in the pool to compare.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start Stat Showdown</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Best streak</span><strong>{stats.higherBestStreak}</strong></div>
                <div><Star size={14} /><span>Runs played</span><strong>{stats.higherPlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Focus Shield locks every reference page across tabs while you play.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ============================== Game ============================== */
  const info = round ? statInfo(round.stat) : null
  const activePlayer = round?.playerIndex ?? 0
  const total = totalRounds
  const pct = config.timer ? Math.max(0, Math.min(1, timeLeft / config.timeLimit)) : 1
  const timeRounded = Math.ceil(timeLeft)

  return (
    <GameShell
      gameId="higher-or-lower"
      title="Higher or Lower: Stat Showdown"
      icon={<TrendingUp />}
      onExit={() => { stopCry(); setPhase('setup') }}
      meta={phase !== 'finished' && round ? (
        <>
          <span className="pill"><Gamepad2 /> Round {roundIndex + 1}/{total}</span>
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
        <HLFinish
          history={history}
          scores={scores}
          correctCounts={correctCounts}
          players={players}
          playMode={config.playMode}
          rounds={config.rounds}
          bestStreak={bestStreak}
          onAgain={startGame}
          onSetup={() => setPhase('setup')}
        />
      ) : round && info && (
        <>
          {config.timer && phase === 'playing' && (
            <div className={`timer-strip ${timeRounded <= 5 ? 'urgent' : ''}`} role="timer">
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: timeRounded <= 5 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {timeRounded}s left</span>
                <span className="muted" style={{ fontSize: 11.5 }}>{config.timeLimit}s per comparison</span>
              </div>
              <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: timeRounded <= 5 ? 'var(--bad)' : undefined }} /></div>
            </div>
          )}

          <div className="hl-prompt-row">
            <span className="hl-stat-chip"><ClueIconMini name={info.icon} /> {info.label}</span>
            <h2 className="hl-prompt">{phase === 'playing' ? questionPrompt(round.stat) : correct ? 'Correct!' : selected === null ? 'Time’s up!' : 'Not quite!'}</h2>
            {config.playMode === 'pass' && <span className="pill"><Users /> {players[activePlayer]}’s pick</span>}
          </div>

          <div className={`hl-stage ${phase === 'revealed' ? 'revealed' : ''}`} key={shake}>
            {(['left', 'right'] as const).map((side) => {
              const p = side === 'left' ? round.left : round.right
              const val = statValue(p, round.stat)
              const other = side === 'left' ? round.right : round.left
              const isWinner = val > statValue(other, round.stat)
              const isPicked = selected === side
              const cls = phase === 'revealed' ? (isWinner ? 'winner' : 'loser') : ''
              return (
                <button key={side} type="button" className={`hl-card ${cls} ${isPicked ? 'picked' : ''}`} disabled={phase !== 'playing'} onClick={() => choose(side)} aria-label={`${p.display}: ${phase === 'revealed' ? statDisplay(p, round.stat) : 'hidden value'}`}>
                  <div className="hl-card-top">
                    <span className="pill">{side === 'left' ? 'A' : 'B'}</span>
                    {phase === 'revealed' && isWinner && <span className="hl-crown"><Crown size={18} /></span>}
                    {phase === 'revealed' && !isWinner && <span className="hl-lose-mark"><X size={17} /></span>}
                  </div>
                  <div className="hl-art-wrap">
                    <PokemonImage pokemon={p} className="hl-art" loading="eager" alt={p.display} />
                  </div>
                  <div className="hl-name">{p.display}</div>
                  <div className="row" style={{ justifyContent: 'center', gap: 5 }}>{p.types.map((t) => <TypeBadge key={t} type={t} size="sm" />)}</div>
                  <div className={`hl-value ${phase === 'revealed' ? 'shown' : ''}`}>
                    {phase === 'revealed' ? (
                      <><strong>{statDisplay(p, round.stat)}</strong><small>{info.label}</small></>
                    ) : (
                      <><span className="hl-q">?</span><small>{info.short}</small></>
                    )}
                  </div>
                  {phase === 'playing' && <span className="hl-pick-hint">Pick {p.display}</span>}
                </button>
              )
            })}
          </div>

          {phase === 'revealed' && (
            <div className={`hl-reveal-bar card card-pad ${correct ? 'good' : 'bad'}`}>
              <div className={`reveal-banner ${correct ? 'good' : 'bad'}`} style={{ margin: 0, flex: 1 }}>
                {correct ? <Check /> : <X />}
                <div>
                  <strong>{correct ? `Nice! +${points} pts` : selected === null ? 'Out of time!' : 'So close!'}</strong>
                  <small>
                    {round.left.display}: {statDisplay(round.left, round.stat)} · {round.right.display}: {statDisplay(round.right, round.stat)}.
                    {' '}The higher {info.short} wins.
                  </small>
                </div>
              </div>
              <button className="btn btn-primary btn-lg" onClick={nextRound}>
                {roundIndex + 1 >= total ? <>See results <Trophy /></> : <>Next matchup <ArrowRight /></>}
              </button>
            </div>
          )}
        </>
      )}
    </GameShell>
  )
}

function ClueIconMini({ name }: { name: string }) {
  if (name === 'Ruler') return <Ruler size={15} />
  if (name === 'Scale') return <Scale size={15} />
  if (name === 'Dices') return <Dices size={15} />
  if (name === 'Wind') return <Zap size={15} />
  return <BarChart3 size={15} />
}

function HLFinish({
  history, scores, correctCounts, players, playMode, rounds, bestStreak, onAgain, onSetup,
}: {
  history: HLHistory[]
  scores: number[]
  correctCounts: number[]
  players: string[]
  playMode: 'solo' | 'pass'
  rounds: number
  bestStreak: number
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
        <div className="finish-burst"><Trophy /></div>
        <div className="eyebrow">{pass ? `${players[winner]} wins!` : accuracy >= 70 ? 'Stat sheet superstar' : 'Run complete'}</div>
        <h2 className="finish-title">{pass ? `${players[winner]} knows their stats` : accuracy === 100 ? 'Perfect read!' : 'Showdown complete'}</h2>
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
        <div className="card-title" style={{ marginBottom: 12 }}><TrendingUp /> Matchup review</div>
        <div className="hl-review-grid">
          {history.map((h, i) => (
            <div key={i} className={`hl-review-item ${h.correct ? 'ok' : 'miss'}`}>
              <div className="row between">
                <span className="pill">#{h.round} · {statInfo(h.stat).short}</span>
                <span className={`pill ${h.correct ? 'pill-good' : 'pill-bad'}`}>{h.correct ? `+${h.points}` : h.timedOut ? 'Timeout' : 'Missed'}</span>
              </div>
              <div className="hl-review-versus">
                <div><PokemonImage pokemon={h.left} style="pixel" className="review-thumb" /><span>{h.left.display}</span><strong>{statDisplay(h.left, h.stat)}</strong></div>
                <span className="muted">vs</span>
                <div><PokemonImage pokemon={h.right} style="pixel" className="review-thumb" /><span>{h.right.display}</span><strong>{statDisplay(h.right, h.stat)}</strong></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
