import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Ban, Brain, Check, ChevronDown, ChevronUp, Disc3, Eye, Gamepad2, Lightbulb, ListChecks, Play, RotateCcw, Settings2, Sparkles,
  Target, Timer, Trophy, Users, Volume2, X, Zap,
} from 'lucide-react'
import type { Pokemon, PoolFilter } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { Typeahead } from '../components/Typeahead'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { PoolSelector, DEFAULT_POOL_FILTER, filterSummary } from '../components/PoolSelector'
import { PlayerEditor, sanitizePlayers } from '../components/PlayerEditor'
import { Segmented, ToggleRow } from '../components/Toggle'
import { PresetPicker } from '../components/SetupPresets'
import { ClueIcon } from '../components/ClueIcon'
import {
  CLUE_BY_ID, CLUE_DEFS, DEFAULT_CLUE_IDS, buildClue, selectableClueIds, validClueIdsFor,
  type ClueCategoryId, type ClueContext, type RevealedClue,
} from '../lib/wheelClues'
import { findPokemon, genRoman, latestFlavor, randomOf } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { PLAYER_COLORS } from '../lib/constants'

interface WheelConfig {
  playMode: 'solo' | 'local'
  players: string[]
  targetPoints: number
  catchLimit: number
  timer: boolean
  clueTime: number
  filter: PoolFilter
  enabledClues: ClueCategoryId[]
  allowSuggestions: boolean
  /** ON (default) = only the newest clue is shown during a round; OFF = every previous clue stays visible. */
  memoryMode: boolean
}

interface WheelPresetDef {
  id: string
  title: string
  desc: string
  icon: React.ReactNode
  apply: Partial<WheelConfig>
}

const WHEEL_PRESETS: WheelPresetDef[] = [
  {
    id: 'solo', title: 'Solo clue hunt', icon: <Target size={17} />,
    desc: 'Solo · first to 3 · 1 catch per round · spin clues manually · classic categories',
    apply: { playMode: 'solo', targetPoints: 3, catchLimit: 1, timer: false, clueTime: 45, enabledClues: [...DEFAULT_CLUE_IDS], allowSuggestions: false },
  },
  {
    id: 'party', title: 'Party showdown', icon: <Users size={17} />,
    desc: '2–32 players on one screen · first to 5 · 2 catches per round · manual spins · classic categories',
    apply: { playMode: 'local', targetPoints: 5, catchLimit: 2, timer: false, clueTime: 45, enabledClues: [...DEFAULT_CLUE_IDS], allowSuggestions: false },
  },
  {
    id: 'marathon', title: 'Timed marathon', icon: <Timer size={17} />,
    desc: 'Solo · first to 7 · 2 catches per round · a new clue every 30s · all 27 categories · suggestions on',
    apply: { playMode: 'solo', targetPoints: 7, catchLimit: 2, timer: true, clueTime: 30, enabledClues: CLUE_DEFS.map((c) => c.id), allowSuggestions: true },
  },
]

function wheelMatchesPreset(config: WheelConfig, apply: Partial<WheelConfig>): boolean {
  return (Object.keys(apply) as (keyof WheelConfig)[]).every((key) => {
    const a = config[key]
    const b = apply[key]
    if (Array.isArray(a) && Array.isArray(b)) return [...a].sort().join(',') === [...b].sort().join(',')
    return a === b
  })
}

interface WPlayer { id: string; name: string; color: string; isBot?: boolean }

interface RoundRecord {
  round: number
  winnerId: string | null
  clueCount: number
  secretId: number
  reasons: string[]
}

type Phase = 'setup' | 'ready' | 'spinning' | 'active' | 'roundOver' | 'ban' | 'finished'

export default function WheelGamePage() {
  const { core, details, basePool } = useData()
  const { settings, stats, recordResult } = useApp()
  const ctx = useMemo(() => ({ core, details }), [core, details])

  const defaultConfig: WheelConfig = {
    playMode: 'solo',
    players: ['Player 1', 'Player 2', 'Player 3'],
    targetPoints: 3,
    catchLimit: 1,
    timer: false,
    clueTime: 45,
    filter: { ...DEFAULT_POOL_FILTER },
    enabledClues: [...DEFAULT_CLUE_IDS],
    allowSuggestions: false,
    memoryMode: true,
  }
  const [config, setConfig] = useLocalState<WheelConfig>('pokearena.wheel.config.v3', defaultConfig)
  const patch = (p: Partial<WheelConfig>) => setConfig((c) => ({ ...c, ...p }))
  const pool = useMemo(() => basePool(config.filter), [basePool, config.filter])
  const players: WPlayer[] = useMemo(() => (
    config.playMode === 'solo'
      ? [{ id: 'p0', name: 'You', color: PLAYER_COLORS[0] }]
      : sanitizePlayers(config.players.map((n, i) => n.trim() || `Player ${i + 1}`))
  ), [config.playMode, config.players])

  const [phase, setPhase] = useState<Phase>('setup')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [round, setRound] = useState(1)
  const [secret, setSecret] = useState<Pokemon | null>(null)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [catchesLeft, setCatchesLeft] = useState<Record<string, number>>({})
  const [revealed, setRevealed] = useState<RevealedClue[]>([])
  const [usedCats, setUsedCats] = useState<ClueCategoryId[]>([])
  const [banned, setBanned] = useState<ClueCategoryId[]>([])
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [pendingCat, setPendingCat] = useState<ClueCategoryId | null>(null)
  const [actorId, setActorId] = useState('p0')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [shake, setShake] = useState(0)
  const [roundWinner, setRoundWinner] = useState<string | null>(null)
  const [roundLost, setRoundLost] = useState(false)
  const [roundRecords, setRoundRecords] = useState<RoundRecord[]>([])
  const [finalWinnerId, setFinalWinnerId] = useState<string | null>(null)
  const [lastSpinCat, setLastSpinCat] = useState<ClueCategoryId | null>(null)

  const spinTimerRef = useRef<number | null>(null)
  const usedSecretRef = useRef<Set<string>>(new Set())
  const recordedRef = useRef(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const wheelCats = useMemo(() => config.enabledClues.filter((id) => !banned.includes(id)), [config.enabledClues, banned])
  const activePlayers = players.filter((p) => (catchesLeft[p.id] ?? 0) > 0)
  const actor = players.find((p) => p.id === actorId) || activePlayers[0] || players[0]
  const maxCatches = config.catchLimit >= 99 ? Infinity : config.catchLimit

  const spinNext = () => spinWheel()
  const timeLeft = useCountdown(phase === 'active' && config.timer, config.clueTime, () => { spinNext() }, `${round}-${revealed.length}-${spinning}`)
  const spinNextRef = useRef(spinNext)
  spinNextRef.current = spinNext

  useEffect(() => () => {
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
    stopCry()
  }, [])

  function pickSecret(poolNow: Pokemon[], cfg: WheelConfig, bannedNow: ClueCategoryId[]): Pokemon | null {
    if (!poolNow.length) return null
    const enabled = cfg.enabledClues.filter((id) => !bannedNow.includes(id))
    let candidates = poolNow.filter((p) => !usedSecretRef.current.has(p.name))
    if (!candidates.length) {
      usedSecretRef.current = new Set()
      candidates = poolNow
    }
    // Prefer a secret that has at least one valid clue among the remaining wheel categories
    for (let i = 0; i < 25; i++) {
      const p = randomOf(candidates)
      if (enabled.length === 0 || validClueIdsFor(p, ctx, enabled).length > 0) {
        usedSecretRef.current.add(p.name)
        return p
      }
    }
    const p = randomOf(candidates)
    usedSecretRef.current.add(p.name)
    return p
  }

  function beginRound(roundNumber: number, cfg: WheelConfig, bannedNow: ClueCategoryId[], currentPlayers: WPlayer[]) {
    const poolNow = basePool(cfg.filter)
    const secretPick = pickSecret(poolNow, cfg, bannedNow)
    setRound(roundNumber)
    setSecret(secretPick)
    setRevealed([])
    setUsedCats([])
    setRoundWinner(null)
    setRoundLost(false)
    setPendingCat(null)
    setSpinning(false)
    setFeedback('')
    setError('')
    setInput('')
    setLastSpinCat(null)
    const initCatches: Record<string, number> = {}
    for (const p of currentPlayers) initCatches[p.id] = cfg.catchLimit >= 99 ? 99 : cfg.catchLimit
    setCatchesLeft(initCatches)
    setActorId(currentPlayers[0]?.id || 'p0')
    setPhase('ready')
  }

  const startGame = () => {
    const poolNow = basePool(config.filter)
    if (!poolNow.length || !config.enabledClues.length) return
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
    stopCry()
    usedSecretRef.current = new Set()
    recordedRef.current = false
    const initScores: Record<string, number> = {}
    for (const p of players) initScores[p.id] = 0
    setScores(initScores)
    setBanned([])
    setRoundRecords([])
    setFinalWinnerId(null)
    setRound(1)
    beginRound(1, config, [], players)
  }

  function spinWheel() {
    if ((phase !== 'ready' && phase !== 'active') || !secret || spinning) return
    const selectable = selectableClueIds(config.enabledClues, banned, usedCats, secret, ctx)
    if (!selectable.length) {
      // Out of usable clues for this secret: reveal it with no winner.
      finishRoundLost(secret)
      return
    }
    const cat = randomOf(selectable)
    const segs = wheelCats
    const idx = Math.max(0, segs.indexOf(cat))
    const segAngle = 360 / segs.length
    const targetMod = -((idx + 0.5) * segAngle)
    const currentMod = ((rotation % 360) + 360) % 360
    const delta = 360 * 5 + (((targetMod - currentMod) % 360) + 360) % 360
    setRotation((r) => r + delta)
    setPendingCat(cat)
    setLastSpinCat(cat)
    setSpinning(true)
    setPhase('spinning')
    setError('')
    setFeedback('')
    sfx('spin', settings)
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
    spinTimerRef.current = window.setTimeout(() => {
      const clue = buildClue(cat, secret, ctx)
      setSpinning(false)
      if (!clue) {
        // Extremely unlikely; skip to another spin attempt
        setPendingCat(null)
        setPhase('active')
        return
      }
      setRevealed((prev) => [...prev, clue])
      setUsedCats((prev) => [...prev, cat])
      setPendingCat(null)
      setPhase('active')
      setActorId((cur) => (cur && (catchesLeft[cur] ?? 0) > 0 ? cur : players.find((p) => (catchesLeft[p.id] ?? 0) > 0)?.id || players[0].id))
      sfx('reveal', settings)
      if (clue.cat === 'cry') window.setTimeout(() => playCry(secret.id, settings), 150)
      window.setTimeout(() => inputRef.current?.focus(), 60)
    }, 2150)
  }

  function finishRoundLost(secretNow: Pokemon) {
    setRoundWinner(null)
    setRoundLost(true)
    setSpinning(false)
    setPendingCat(null)
    setPhase('roundOver')
    setRoundRecords((prev) => [...prev, { round, winnerId: null, clueCount: revealed.length, secretId: secretNow.id, reasons: revealed.map((c) => c.label) }])
    sfx('lose', settings)
    window.setTimeout(() => playCry(secretNow.id, settings), 300)
  }

  function handleGuess(match: Pokemon | null, raw: string) {
    if (phase !== 'active' || !secret) return
    if (!match) {
      setError(raw.trim() ? `No Pokémon in this pool is spelled “${raw.trim()}” — check the spelling!` : 'Type a Pokémon name first.')
      setShake((s) => s + 1)
      return
    }
    setError('')
    const p = actor
    if (match.id === secret.id) {
      // Correct catch!
      setScores((prev) => ({ ...prev, [p.id]: (prev[p.id] || 0) + 1 }))
      setRoundWinner(p.id)
      setRoundLost(false)
      setInput('')
      setFeedback('')
      setPhase('roundOver')
      setRoundRecords((prev) => [...prev, { round, winnerId: p.id, clueCount: revealed.length, secretId: secret.id, reasons: revealed.map((c) => c.label) }])
      sfx('correct', settings)
      fireConfetti(settings, 'small')
      window.setTimeout(() => playCry(secret.id, settings), 220)
      return
    }
    // Wrong catch: spend one catch
    const left = (catchesLeft[p.id] ?? 1) - 1
    const nextCatches = { ...catchesLeft, [p.id]: Math.max(0, left) }
    setCatchesLeft(nextCatches)
    const alive = players.filter((pl) => (nextCatches[pl.id] ?? 0) > 0)
    setInput('')
    sfx('wrong', settings)
    if (!alive.length) {
      setFeedback(`${p.name} guessed ${match.display} — wrong, and that was the last catch.`)
      setShake((s) => s + 1)
      finishRoundLost(secret)
      return
    }
    setShake((s) => s + 1)
    setFeedback(
      left > 0
        ? `${p.name}: ${match.display} isn’t it — ${left} ${left === 1 ? 'catch' : 'catches'} left.`
        : `${p.name}: ${match.display} isn’t it — out of catches!`,
    )
    if (nextCatches[p.id] === 0) {
      const nextActor = alive.find((pl) => pl.id !== p.id) || alive[0]
      setActorId(nextActor.id)
      window.setTimeout(() => inputRef.current?.focus(), 60)
    } else {
      window.setTimeout(() => inputRef.current?.focus(), 60)
    }
  }

  const nextAfterRound = () => {
    if (!secret) return
    // Check for champion
    const top = players.reduce((best, p) => ((scores[p.id] || 0) > (scores[best.id] || 0) ? p : best), players[0])
    if ((scores[top.id] || 0) >= config.targetPoints) {
      setFinalWinnerId(top.id)
      setPhase('finished')
      return
    }
    if (config.playMode === 'local' && roundWinner && wheelCats.length > 3 && config.enabledClues.filter((c) => !banned.includes(c)).length > 3) {
      setPhase('ban')
      return
    }
    bannedNextAndStart(banned)
  }

  const chooseBan = (cat: ClueCategoryId) => {
    const nextBanned = [...banned, cat]
    setBanned(nextBanned)
    bannedNextAndStart(nextBanned)
  }

  const bannedNextAndStart = (bannedNow: ClueCategoryId[]) => {
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
    stopCry()
    beginRound(round + 1, config, bannedNow, players)
  }

  useEffect(() => {
    if (phase !== 'finished' || recordedRef.current) return
    recordedRef.current = true
    const topScore = Math.max(0, ...players.map((p) => scores[p.id] || 0))
    const winsBy = players.filter((p) => (scores[p.id] || 0) > 0).length
    const correct = roundRecords.filter((r) => r.winnerId).length
    const total = roundRecords.length
    const winName = finalWinnerId ? (players.find((p) => p.id === finalWinnerId)?.name || 'Player') : 'You'
    sfx('win', settings)
    fireConfetti(settings, 'big')
    recordResult({
      game: 'wheel', won: true, correct, total, score: topScore,
      text: `Wheel of Clues · ${config.playMode === 'solo' ? `${topScore} pts in ${total} rounds` : `${winName} won ${topScore}–${players.filter((p) => p.id !== finalWinnerId).map((p) => scores[p.id] || 0).join('–')}`}`,
    })
    void winsBy
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  /* ============================== Setup ============================== */
  if (phase === 'setup') {
    const toggleClue = (id: ClueCategoryId) => {
      const on = config.enabledClues.includes(id)
      patch({ enabledClues: on ? config.enabledClues.filter((x) => x !== id) : [...config.enabledClues, id] })
    }
    const canStart = pool.length > 0 && config.enabledClues.length > 0
    const activePreset = WHEEL_PRESETS.find((p) => wheelMatchesPreset(config, p.apply)) || null
    const applyPreset = (id: string) => {
      const preset = WHEEL_PRESETS.find((p) => p.id === id)
      if (preset) setConfig((c) => ({ ...c, ...preset.apply }))
    }
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><Disc3 size={13} /> Party game · inspired by the video</div>
            <h1 className="page-title">Secret Pokémon: Wheel of Clues</h1>
            <p className="page-sub">
              One secret Pokémon hides behind the wheel. Each spin reveals another clue — colour, egg group, stat, cry, a Pokédex snippet and more.
              Pick a ready-made play style, or open Customize rules to fine-tune clues, timers and catches. Answers always wait for Enter or Catch it.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><Disc3 /> 27 clue types</span>
            <span className="pill"><Ban /> Winner bans a clue</span>
            <span className="pill"><Users /> Solo or party</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Pick a play style</h3><p>Prebuilt modes set the core rules at once — the full list is always under “Rules right now” on the right.</p></div></div>
              <PresetPicker
                presets={WHEEL_PRESETS}
                activeId={activePreset?.id ?? null}
                onPick={applyPreset}
                ariaLabel="Wheel of Clues play styles"
                customNote="Custom rules — you’ve changed something from a preset. Pick a preset card to reset, or keep tweaking below."
              />
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Format &amp; core rules</h3><p>Who is playing, how many points win, and how many wrong catches each player gets per round.</p></div></div>
              <Segmented
                value={config.playMode}
                onChange={(v) => patch({ playMode: v })}
                options={[
                  { value: 'solo', label: 'Solo clue hunt', icon: <Target size={14} /> },
                  { value: 'local', label: 'Local party (pass & play)', icon: <Users size={14} /> },
                ]}
              />
              <div className="format-explain">
                {config.playMode === 'local'
                  ? <><strong>How the party works:</strong> everyone shares this screen and calls catches out loud. A wrong recognised catch spends one of that player’s catches for the round; when everyone is out, the round is revealed. First to the target score wins, and each round winner bans one clue category.</>
                  : <><strong>How solo works:</strong> you hunt alone. A wrong recognised catch spends one of your catches; run out and the round is revealed. Reach the target score in as few rounds as possible — each round winner bans one clue category.</>}
              </div>
              {config.playMode === 'local' && (
                <div className="mt-2">
                  <PlayerEditor players={config.players} onChange={(p) => patch({ players: p })} min={2} max={32} />
                </div>
              )}
              <div className="mt-2">
                <ToggleRow
                  checked={config.memoryMode}
                  onChange={(v) => patch({ memoryMode: v })}
                  title={config.memoryMode ? 'Memory mode: ON (default)' : 'Memory mode: OFF'}
                  desc={config.memoryMode
                    ? 'Only the newest clue stays on screen during a round — earlier clues are hidden, so you have to remember them. Turn off to show every previous clue.'
                    : 'Every previous clue stays visible in a clear numbered list during the round, so nobody has to remember earlier clues.'}
                  icon={<Brain size={15} />}
                />
              </div>
              <div className="config-grid-2 mt-2">
                <div>
                  <div className="field-label"><Trophy size={13} /> Points to win</div>
                  <Segmented full soft value={config.targetPoints} onChange={(v) => patch({ targetPoints: v })} options={[{ value: 1, label: '1' }, { value: 3, label: '3' }, { value: 5, label: '5' }, { value: 7, label: '7' }]} />
                </div>
                <div>
                  <div className="field-label"><Target size={13} /> Catches per round</div>
                  <Segmented
                    full
                    soft
                    value={config.catchLimit}
                    onChange={(v) => patch({ catchLimit: v })}
                    options={[{ value: 1, label: '1 · sudden death' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 99, label: 'Unlimited' }]}
                  />
                </div>
              </div>
              <div className="field-help">A wrong recognised catch spends one catch. Run out and you’re out for that round (in solo, the round is revealed). Unrecognised spellings never cost a catch.</div>
            </section>

            <section className="card card-pad config-section">
              <button type="button" className="customize-toggle" onClick={() => setAdvancedOpen((o) => !o)} aria-expanded={advancedOpen}>
                <span className="step-dot">3</span>
                <span className="customize-toggle-text">
                  <strong>Customize rules</strong>
                  <small>{advancedOpen ? 'Hide clue categories, timers, suggestions and Pokémon pool' : 'Clue categories, clue timer, spelling suggestions and Pokémon pool — click to open'}</small>
                </span>
                {advancedOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {advancedOpen ? (
                <div className="customize-body">
                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>The wheel’s clue categories</h3><p>Toggle every clue you want in the wheel. Used clues won’t repeat; banned clues leave the wheel.</p></div></div>
                  <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
                    <span className="pill pill-accent"><Check /> {config.enabledClues.length} of {CLUE_DEFS.length} enabled</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => patch({ enabledClues: [...DEFAULT_CLUE_IDS] })}><RotateCcw /> Classic wheel</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => patch({ enabledClues: CLUE_DEFS.map((c) => c.id) })}><Sparkles /> Everything</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => patch({ enabledClues: [] })}>Clear all</button>
                  </div>
                  <div className="clue-pick-grid">
                    {CLUE_DEFS.map((c) => {
                      const on = config.enabledClues.includes(c.id)
                      return (
                        <button key={c.id} type="button" className={`clue-pick ${on ? 'active' : ''}`} style={{ ['--clue-color' as string]: c.color }} onClick={() => toggleClue(c.id)} title={c.desc}>
                          <span className="clue-pick-icon"><ClueIcon name={c.icon} /></span>
                          <span style={{ flex: 1, minWidth: 0 }}><strong>{c.label}</strong><small>{c.desc}</small></span>
                          <span className={`clue-check ${on ? 'on' : ''}`}>{on && <Check size={12} />}</span>
                        </button>
                      )
                    })}
                  </div>
                  {config.enabledClues.length === 0 && <div className="alert alert-bad mt-2">Enable at least one clue category to spin the wheel.</div>}

                  <div className="setup-divider" />

                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Timers &amp; suggestions</h3><p>Relaxed clue-hunting or frantic spins — your call. Answers always wait for Enter or Catch it.</p></div></div>
                  <div className="alert alert-info" style={{ fontSize: 12.5 }}>
                    <Target size={15} />
                    <span><strong>Typed answers never auto-submit.</strong> Press Enter or click Catch it to lock in a guess{config.allowSuggestions ? '; suggestions only fill the box.' : '.'}</span>
                  </div>
                  <div className="mt-1">
                    <ToggleRow
                      checked={config.allowSuggestions}
                      onChange={(v) => patch({ allowSuggestions: v })}
                      title="Typeahead spelling suggestions"
                      desc="Off by default for Wheel of Clues so it stays a true test of knowledge. Suggestions only fill the box — they never submit."
                      icon={<Lightbulb size={15} />}
                    />
                    <ToggleRow
                      checked={config.timer}
                      onChange={(v) => patch({ timer: v })}
                      title="Clue timer"
                      desc="Optional countdown on each revealed clue. When it runs out, the wheel spins the next clue automatically."
                      icon={<Timer size={15} />}
                    />
                    {config.timer && (
                      <div className="inline-range-row">
                        <span className="field-label" style={{ margin: 0 }}>Seconds per clue</span>
                        <input type="range" min={15} max={120} step={5} value={config.clueTime} onChange={(e) => patch({ clueTime: Number(e.target.value) })} className="range" />
                        <span className="pill pill-accent mono">{config.clueTime}s</span>
                      </div>
                    )}
                  </div>

                  <div className="setup-divider" />

                  <div className="config-title" style={{ marginBottom: 10 }}><div><h3 style={{ fontSize: 15 }}>Pokémon pool</h3><p>Restrict the secret Pokémon by generation, type, game, forms or special group.</p></div></div>
                  <PoolSelector filter={config.filter} onChange={(filter) => patch({ filter })} games={core.games} resultCount={pool.length} />
                </div>
              ) : (
                <div className="field-help" style={{ marginTop: 10 }}>
                  Using {activePreset ? `“${activePreset.title}”` : 'custom rules'}: {config.enabledClues.length} clue categories, memory mode {config.memoryMode ? 'on (newest clue only)' : 'off (all clues shown)'}, {config.timer ? `a new clue every ${config.clueTime}s` : 'manual clue spins'}, suggestions {config.allowSuggestions ? 'on' : 'off'}, pool of {pool.length.toLocaleString()} Pokémon. Open this panel to change any of them.
                </div>
              )}
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><Disc3 size={46} /></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> {activePreset ? `${activePreset.title} style` : 'Custom style'}</div>
              </div>
              <h3 className="start-title">{activePreset ? activePreset.title : 'Custom rules'}</h3>
              <div className="how-it-plays">
                <strong>Rules right now</strong>
                <p>
                  {config.playMode === 'solo'
                    ? `Solo clue hunt. You get ${config.catchLimit >= 99 ? 'unlimited catches' : `${config.catchLimit} catch${config.catchLimit === 1 ? '' : 'es'} per round`}; running out reveals the round. First to ${config.targetPoints} point${config.targetPoints === 1 ? '' : 's'} wins, and each round winner bans a clue category. ${config.memoryMode ? 'Memory mode is ON — only the newest clue stays visible.' : 'Memory mode is OFF — every previous clue stays visible in a numbered list.'}`
                    : `Local party of ${players.length} on one screen. ${config.catchLimit >= 99 ? 'Unlimited catches' : `${config.catchLimit} catch${config.catchLimit === 1 ? '' : 'es'} per player per round`}; when everyone is out the round reveals. First to ${config.targetPoints} win${config.targetPoints === 1 ? 's' : ''}, and round winners ban a clue category. ${config.memoryMode ? 'Memory mode is ON — only the newest clue stays visible.' : 'Memory mode is OFF — every previous clue stays visible in a numbered list.'}`}
                </p>
              </div>
              <div className="summary-list">
                <div><span>Pool</span><strong>{pool.length.toLocaleString()} Pokémon · {filterSummary(config.filter, core.games)}</strong></div>
                <div><span>Format</span><strong>{config.playMode === 'solo' ? 'Solo clue hunt' : `${players.length} players · local party`}</strong></div>
                <div><span>Target</span><strong>{config.targetPoints} {config.targetPoints === 1 ? 'point' : 'points'}</strong></div>
                <div><span>Catches</span><strong>{config.catchLimit >= 99 ? 'Unlimited' : config.catchLimit === 1 ? '1 · sudden death' : config.catchLimit} per round</strong></div>
                <div><span>Wheel</span><strong>{config.enabledClues.length} clue categories</strong></div>
                <div><span>Clue display</span><strong>{config.memoryMode ? 'Memory mode — newest clue only' : 'Memory mode off — all clues shown'}</strong></div>
                <div><span>Clue timer</span><strong>{config.timer ? `${config.clueTime}s per clue` : 'Off (spin manually)'}</strong></div>
                <div><span>Suggestions</span><strong>{config.allowSuggestions ? 'On — fill only' : 'Off'}</strong></div>
                <div><span>Submitting</span><strong>Enter or Catch it</strong></div>
              </div>
              <div className="how-to-mini">
                <div><b>1</b> Spin the wheel to reveal a clue about the secret Pokémon.</div>
                <div><b>2</b> Type a catch and press Enter or Catch it. Wrong recognised catches cost one catch.</div>
                <div><b>3</b> Stuck? Spin again for another clue — first to the target score wins.</div>
              </div>
              {!canStart ? (
                <div className="alert alert-bad mt-2">Select at least one Pokémon and one clue category.</div>
              ) : (
                <button className="btn btn-primary btn-lg btn-block mt-2" onClick={startGame}><Play /> Start the wheel</button>
              )}
              <div className="start-stats">
                <div><Trophy size={14} /><span>Wheel wins</span><strong>{stats.wheelWins}</strong></div>
                <div><Disc3 size={14} /><span>Matches</span><strong>{stats.wheelPlayed}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Focus Shield locks all reference pages in every tab once the wheel starts spinning.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  /* ============================== Game ============================== */
  const topScore = Math.max(0, ...players.map((p) => scores[p.id] || 0))

  return (
    <GameShell
      gameId="wheel-of-clues"
      title="Secret Pokémon: Wheel of Clues"
      icon={<Disc3 />}
      onExit={() => {
        if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
        stopCry()
        setPhase('setup')
      }}
      meta={phase !== 'finished' ? (
        <>
          <span className="pill"><Gamepad2 /> Round {round}</span>
          {players.map((p) => (
            <span key={p.id} className={`score-chip ${config.playMode === 'local' && roundWinner === p.id ? 'won' : ''}`} style={{ ['--pc' as string]: p.color }}>
              <span className="score-dot" />{p.name} <b>{scores[p.id] || 0}</b><small>/{config.targetPoints}</small>
            </span>
          ))}
        </>
      ) : undefined}
    >
      {phase === 'finished' ? (
        <WheelFinish
          players={players}
          scores={scores}
          winnerId={finalWinnerId || players[0].id}
          records={roundRecords}
          config={config}
          onAgain={startGame}
          onSetup={() => setPhase('setup')}
        />
      ) : phase === 'ban' ? (
        <div className="wheel-ban card card-pad">
          <div className="eyebrow"><Ban size={13} /> Winner’s ban</div>
          <h2 className="finish-title" style={{ marginBottom: 6 }}>
            {players.find((p) => p.id === roundWinner)?.name || 'Winner'}, remove one clue from the wheel
          </h2>
          <p className="muted" style={{ marginBottom: 16 }}>The wheel gets a little harder for everyone — including you. Categories already revealed this round stay, but the banned one can never be spun again.</p>
          <div className="ban-grid">
            {wheelCats.map((id) => {
              const def = CLUE_BY_ID[id]
              return (
                <button key={id} className="ban-card" style={{ ['--clue-color' as string]: def.color }} onClick={() => chooseBan(id)}>
                  <span className="clue-pick-icon"><ClueIcon name={def.icon} /></span>
                  <span style={{ flex: 1, textAlign: 'left' }}><strong>{def.label}</strong><small>{def.desc}</small></span>
                  <Ban size={15} />
                </button>
              )
            })}
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
            <button className="btn btn-secondary" onClick={() => bannedNextAndStart(banned)}>Keep every clue &amp; continue <ArrowRight /></button>
          </div>
        </div>
      ) : (
        <div className="wheel-layout">
          <section className="wheel-panel">
            <div className="wheel-stage card card-pad">
              <div className="wheel-wrap">
                <div className="wheel-pointer" aria-hidden="true" />
                <ClueWheel segments={wheelCats} rotation={rotation} spinning={phase === 'spinning'} used={usedCats} />
                <div className="wheel-center" aria-hidden="true">
                  <span>{phase === 'spinning' ? '…' : 'SPIN'}</span>
                </div>
              </div>
              <div className="row wrap" style={{ justifyContent: 'center', gap: 8, marginTop: 12 }}>
                {wheelCats.map((id) => {
                  const def = CLUE_BY_ID[id]
                  const used = usedCats.includes(id)
                  const pend = pendingCat === id && phase === 'spinning'
                  return (
                    <span key={id} className={`clue-token ${used ? 'used' : ''} ${pend ? 'pending' : ''}`} style={{ ['--clue-color' as string]: def.color }} title={`${def.label} — ${def.desc}`}>
                      <ClueIcon name={def.icon} size={12} /> {def.label}{used && <Check size={11} />}
                    </span>
                  )
                })}
              </div>
            </div>
            {banned.length > 0 && (
              <div className="banned-list">
                <span className="muted"><Ban size={12} /> Banned from the wheel:</span>
                {banned.map((id) => <span key={id} className="pill"><ClueIcon name={CLUE_BY_ID[id].icon} size={11} /> {CLUE_BY_ID[id].label}</span>)}
              </div>
            )}
          </section>

          <section className="wheel-main">
            {phase === 'roundOver' && secret ? (
              <RoundOver
                secret={secret}
                roundWinner={roundWinner}
                roundLost={roundLost}
                players={players}
                scores={scores}
                revealed={revealed}
                context={ctx}
                config={config}
                isFinal={((scores[roundWinner || ''] || 0) >= config.targetPoints)}
                onNext={nextAfterRound}
              />
            ) : (
              <>
                {phase === 'spinning' && (
                  <div className="card card-pad wheel-awaiting">
                    <div className="wheel-spinner-badge"><Disc3 size={26} /></div>
                    <h2>The wheel is turning…</h2>
                    <p className="muted">{pendingCat ? 'Landing on a fresh clue category.' : 'Give it a spin.'}</p>
                  </div>
                )}

                {phase === 'ready' && (
                  <div className="card card-pad wheel-ready">
                    <span className="pill pill-accent"><Sparkles /> Round {round}</span>
                    <h2 className="wheel-ready-title">The secret Pokémon is locked in.</h2>
                    <p className="text-2" style={{ maxWidth: 500 }}>No clues yet — give the wheel a spin to reveal your first hint. In {config.playMode === 'solo' ? 'solo mode' : `a ${players.length}-player party`}, every catch is final.</p>
                    <button className="btn btn-primary btn-lg" onClick={spinWheel}><Disc3 /> Spin the wheel</button>
                    <div className="row wrap" style={{ justifyContent: 'center', marginTop: 8 }}>
                      {players.map((p) => {
                        const catches = catchesLeft[p.id] ?? maxCatches
                        return (
                          <span key={p.id} className="pill" style={{ borderColor: p.color }}>
                            <span className="type-dot" style={{ background: p.color, boxShadow: 'none' }} /> {p.name} · {catches >= 99 ? '∞' : catches} {catches === 1 ? 'catch' : 'catches'}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}

                {phase === 'active' && (
                  <>
                    {revealed.length > 0 && (
                      <ClueStack
                        clues={revealed}
                        secretCryId={secret?.id}
                        memoryMode={config.memoryMode}
                        onToggleMemory={() => patch({ memoryMode: !config.memoryMode })}
                      />
                    )}

                    <div className="card card-pad wheel-guess-card">
                      {config.playMode === 'local' && (
                        <div className="actor-picker">
                          <span className="field-label" style={{ margin: 0 }}><Users size={13} /> Who’s catching?</span>
                          <div className="chips">
                            {players.map((p) => {
                              const left = catchesLeft[p.id] ?? 0
                              const out = left <= 0
                              return (
                                <button key={p.id} type="button" disabled={out} className={`actor-chip ${actorId === p.id ? 'active' : ''} ${out ? 'out' : ''}`} style={{ ['--pc' as string]: p.color }} onClick={() => { setActorId(p.id); setInput(''); setError(''); setFeedback('') }}>
                                  <span className="score-dot" /> {p.name}
                                  <small>{out ? 'out' : left >= 99 ? '∞' : `${left} ${left === 1 ? 'catch' : 'catches'}`}</small>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}
                      {config.playMode === 'solo' && (
                        <div className="row wrap mb-2" style={{ gap: 8 }}>
                          <span className="pill" style={{ borderColor: actor.color }}><span className="score-dot" style={{ ['--pc' as string]: actor.color }} /> Your catches this round: <strong>{catchesLeft[actor.id] >= 99 ? '∞' : catchesLeft[actor.id] ?? 1}</strong></span>
                          {config.targetPoints - (scores[actor.id] || 0) > 0 && <span className="pill"><Trophy /> {config.targetPoints - (scores[actor.id] || 0)} more to win</span>}
                        </div>
                      )}
                      {!revealed.length && phase === 'active' && (
                        <div className="alert alert-info mb-2">The wheel landed on a clue that couldn’t describe this Pokémon. Spin again to get a usable clue.</div>
                      )}
                      <div key={shake} className={shake ? 'shake' : ''}>
                        <Typeahead
                          pool={pool}
                          value={input}
                          onChange={(v) => { setInput(v); if (error) setError('') }}
                          onSubmit={handleGuess}
                          allowSuggestions={config.allowSuggestions}
                          size="lg"
                          placeholder={config.playMode === 'local' ? `What is ${actor.name} catching?` : 'Type the secret Pokémon…'}
                          inputRef={inputRef}
                          hintText={config.allowSuggestions
                            ? 'Suggestions only fill the box. Finish the name, then press Enter or click Catch it.'
                            : 'No suggestions in this mode — type the full name and press Enter or click Catch it.'}
                        />
                      </div>
                      {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
                      {feedback && !error && <div className="alert alert-warn mt-2"><Target size={15} /> {feedback}</div>}
                      <div className="row wrap mt-3" style={{ gap: 10 }}>
                        <button className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 170 }} onClick={() => handleGuess(findPokemon(pool, input), input)} disabled={phase !== 'active'}>
                          <Target /> Catch it!
                        </button>
                        <button className="btn btn-secondary btn-lg" onClick={spinWheel} disabled={phase !== 'active'}>
                          <Disc3 /> Spin next clue
                        </button>
                      </div>
                      {config.timer && (
                        <div className="clue-timer mt-3">
                          <div className="row between" style={{ marginBottom: 5 }}>
                            <span className="row" style={{ gap: 6, fontSize: 12, fontWeight: 600, color: timeLeft <= 6 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={13} /> {Math.ceil(timeLeft)}s until the next spin</span>
                            <span className="muted" style={{ fontSize: 11 }}>{revealed.length} clue{revealed.length === 1 ? '' : 's'} revealed</span>
                          </div>
                          <div className="timer-track"><i style={{ width: `${Math.max(0, Math.min(100, (timeLeft / config.clueTime) * 100))}%`, background: timeLeft <= 6 ? 'var(--bad)' : undefined }} /></div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </GameShell>
  )
}

/* ------------------------------------------------------------------ */
/* Wheel                                                               */
/* ------------------------------------------------------------------ */

function ClueWheel({ segments, rotation, spinning, used }: { segments: ClueCategoryId[]; rotation: number; spinning: boolean; used: ClueCategoryId[] }) {
  if (!segments.length) return <div className="wheel-empty">No clues on the wheel</div>
  const R = 170
  const C = 200
  const n = Math.max(1, segments.length)
  const seg = 360 / n
  const pol = (angleDeg: number, radius: number) => {
    const rad = (angleDeg * Math.PI) / 180
    return [C + radius * Math.cos(rad), C + radius * Math.sin(rad)]
  }
  const arcs = segments.map((id, i) => {
    const def = CLUE_BY_ID[id]
    const a0 = i * seg - 90
    const a1 = (i + 1) * seg - 90
    const [x0, y0] = pol(a0, R)
    const [x1, y1] = pol(a1, R)
    const large = seg > 180 ? 1 : 0
    const mid = (a0 + a1) / 2
    const [ix, iy] = pol(mid, R * 0.72)
    const dim = used.includes(id)
    return { id, def, path: `M ${C} ${C} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`, ix, iy, dim, i }
  })
  return (
    <svg className="clue-wheel-svg" viewBox="0 0 400 400" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 2.1s cubic-bezier(.16,.84,.18,1)' : 'none' }} role="img" aria-label="Wheel of clue categories">
      <defs>
        <radialGradient id="wheelGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255,255,255,.18)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>
      <circle cx={C} cy={C} r={R + 10} fill="var(--surface-solid)" stroke="var(--border-strong)" strokeWidth="2" />
      {arcs.length === 1 ? (
        <circle cx={C} cy={C} r={R} fill={arcs[0].def.color} opacity={arcs[0].dim ? 0.35 : 0.9} />
      ) : arcs.map((a) => (
        <path key={a.id} d={a.path} fill={a.def.color} opacity={a.dim ? 0.28 : 0.92} stroke="rgba(5,8,16,.72)" strokeWidth="2.5" />
      ))}
      {arcs.length > 1 && arcs.map((a) => (
        <foreignObject key={`ic-${a.id}`} x={a.ix - 15} y={a.iy - 15} width="30" height="30" style={{ pointerEvents: 'none' }}>
          <div style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', color: a.dim ? 'rgba(255,255,255,.35)' : '#07101c', transform: `rotate(${a.i * seg + seg / 2}deg)` }}>
            <ClueIcon name={a.def.icon} size={19} strokeWidth={2.6} />
          </div>
        </foreignObject>
      ))}
      <circle cx={C} cy={C} r={R} fill="url(#wheelGlow)" pointerEvents="none" />
      <circle cx={C} cy={C} r={61} fill="var(--surface-solid)" stroke="var(--border-strong)" strokeWidth="2.5" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Clue stack + round over                                             */
/* ------------------------------------------------------------------ */

function ClueStack({ clues, secretCryId, memoryMode, onToggleMemory }: { clues: RevealedClue[]; secretCryId?: number; memoryMode: boolean; onToggleMemory: () => void }) {
  const { settings } = useApp()
  const latest = clues[clues.length - 1]
  const older = clues.slice(0, -1)
  const def = CLUE_BY_ID[latest.cat]
  return (
    <div className="card card-pad clue-board">
      <div className="clue-hero" style={{ ['--clue-color' as string]: def.color }}>
        <div className="clue-hero-icon"><ClueIcon name={def.icon} size={24} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="clue-hero-label">Clue {clues.length} · {latest.label}</div>
          <div className="clue-hero-value">{latest.value}</div>
          {latest.sub && <div className="clue-hero-sub">{latest.sub}</div>}
        </div>
        {latest.audioId && (
          <button className="btn btn-secondary" onClick={() => playCry(latest.audioId as number, settings, { force: false })}><Volume2 /> Play cry</button>
        )}
      </div>
      <div className={`memory-bar ${memoryMode ? 'on' : 'off'}`}>
        {memoryMode ? <Brain size={15} /> : <ListChecks size={15} />}
        <span>
          {memoryMode
            ? <><strong>Memory mode is ON</strong> — only the newest clue is shown{older.length > 0 ? `; ${older.length} earlier clue${older.length === 1 ? '' : 's'} hidden` : ''}. Turn it off to keep every previous clue on screen.</>
            : <><strong>Memory mode is OFF</strong> — all {clues.length} clue{clues.length === 1 ? '' : 's'} {clues.length === 1 ? 'stays' : 'stay'} visible{older.length > 0 ? '; previous clues are listed below' : ''}.</>}
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleMemory}>
          {memoryMode ? <><ListChecks size={13} /> Show all previous clues</> : <><Brain size={13} /> Turn memory mode on</>}
        </button>
      </div>
      {!memoryMode && older.length > 0 && (
        <div className="clue-history">
          <div className="clue-history-head"><ListChecks size={13} /> All previous clues <span className="pill">{older.length}</span></div>
          {older.map((c, i) => {
            const d = CLUE_BY_ID[c.cat]
            return (
              <div className="clue-history-row" key={`${c.cat}-${i}`}>
                <span className="clue-history-num">Clue {i + 1}</span>
                <span className="clue-history-icon" style={{ ['--clue-color' as string]: d.color }}><ClueIcon name={c.icon} size={14} /></span>
                <span className="clue-history-label">{c.label}</span>
                <strong className="clue-history-value">{c.value}{c.sub ? <small> · {c.sub}</small> : null}</strong>
              </div>
            )
          })}
        </div>
      )}
      <div className="clue-board-foot">
        <span className="muted"><Lightbulb size={13} /> Each spin adds one more clue. {memoryMode ? 'Remember earlier clues — or switch memory mode off to show them all.' : 'All clues stay on the board until someone catches the secret.'}</span>
        {secretCryId && clues.some((c) => c.cat === 'cry') && (
          <button className="btn btn-ghost btn-sm" onClick={() => playCry(secretCryId, settings)}><Volume2 /> Replay cry</button>
        )}
      </div>
    </div>
  )
}

function RoundOver({
  secret, roundWinner, roundLost, players, scores, revealed, context, config, isFinal, onNext,
}: {
  secret: Pokemon
  roundWinner: string | null
  roundLost: boolean
  players: WPlayer[]
  scores: Record<string, number>
  revealed: RevealedClue[]
  context: ClueContext
  config: WheelConfig
  isFinal: boolean
  onNext: () => void
}) {
  const { settings } = useApp()
  const winner = players.find((p) => p.id === roundWinner)
  const fl = latestFlavor(context.details, secret.speciesId)
  return (
    <div className="card card-pad wheel-roundover">
      <div className={`reveal-banner ${roundWinner ? 'good' : 'bad'}`}>
        {roundWinner ? <Check /> : <X />}
        <div>
          <strong>{roundWinner ? `${winner?.name || 'Winner'} caught it!` : 'Nobody caught this one!'}</strong>
          <small>{roundWinner ? `Found with ${revealed.length} clue${revealed.length === 1 ? '' : 's'} on the board.` : 'The secret Pokémon slips away — time for a fresh one.'}</small>
        </div>
      </div>
      <div className="roundover-main">
        <div className="roundover-art"><PokemonImage pokemon={secret} className="reveal-art" loading="eager" alt={secret.display} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>The secret Pokémon was</div>
          <h2 className="reveal-name">{secret.display}</h2>
          <div className="row wrap" style={{ marginTop: 6 }}>{secret.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{secret.genus} · Gen {genRoman(secret.gen)} · {secret.isLegendary ? 'Legendary' : secret.isMythical ? 'Mythical' : secret.isBaby ? 'Baby' : 'Standard'}</div>
          {fl && <p className="reveal-flavor" style={{ marginTop: 10 }}>“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
          <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => playCry(secret.id, settings)}><Volume2 /> Play cry</button>
            <span className="pill"><Eye /> Pokédex locked during play</span>
          </div>
        </div>
      </div>
      <div className="roundover-clues">
        {revealed.map((c, i) => (
          <span key={i} className="clue-token" style={{ ['--clue-color' as string]: CLUE_BY_ID[c.cat].color }}><ClueIcon name={c.icon} size={12} /> {c.label}: <strong>{c.value}</strong></span>
        ))}
      </div>
      <div className="round-scores">
        {players.map((p) => (
          <div key={p.id} className={`round-score-row ${roundWinner === p.id ? 'win' : ''}`}>
            <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
            <strong>{p.name}</strong>
            <span className="muted">{roundWinner === p.id ? '+1 point' : '—'}</span>
            <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{scores[p.id] || 0} / {config.targetPoints}</span>
          </div>
        ))}
      </div>
      <button className="btn btn-primary btn-lg btn-block mt-3" onClick={onNext}>
        {isFinal ? <>Crown the champion <Trophy /></> : (config.playMode === 'local' && winner && config.enabledClues.filter((c) => true).length > 3 ? <>Winner picks a clue to ban <Ban /></> : <>Next secret Pokémon <ArrowRight /></>)}
      </button>
    </div>
  )
}

function WheelFinish({
  players, scores, winnerId, records, config, onAgain, onSetup,
}: {
  players: WPlayer[]
  scores: Record<string, number>
  winnerId: string
  records: RoundRecord[]
  config: WheelConfig
  onAgain: () => void
  onSetup: () => void
}) {
  const winner = players.find((p) => p.id === winnerId) || players[0]
  const sorted = [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
  const totalWon = records.filter((r) => r.winnerId).length
  return (
    <div className="finish-wrap">
      <div className="card card-pad finish-hero">
        <div className="finish-burst"><Trophy /></div>
        <div className="eyebrow">{config.playMode === 'solo' ? 'Clue hunter complete' : 'Champion of the wheel'}</div>
        <h2 className="finish-title">{config.playMode === 'solo' ? `You cracked ${scores[winner.id] || config.targetPoints} secret${(scores[winner.id] || 0) === 1 ? '' : 's'}!` : `${winner.name} wins the wheel!`}</h2>
        <div className="finish-stats">
          <div><span>Rounds</span><strong>{records.length}</strong></div>
          <div><span>Rounds won</span><strong>{totalWon}</strong></div>
          <div><span>Top score</span><strong>{Math.max(0, ...players.map((p) => scores[p.id] || 0))}</strong></div>
          <div><span>Target</span><strong>{config.targetPoints}</strong></div>
        </div>
        {config.playMode === 'local' && (
          <div className="podium">
            {sorted.map((p, i) => (
              <div key={p.id} className={`podium-row ${p.id === winnerId ? 'win' : ''}`}>
                <span className="podium-rank">{i + 1}</span>
                <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
                <strong>{p.name}</strong>
                <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{scores[p.id] || 0} pts</span>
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
        <div className="card-title" style={{ marginBottom: 12 }}><Disc3 /> Round ledger</div>
        <div className="ledger">
          {records.map((r) => {
            const w = r.winnerId ? players.find((p) => p.id === r.winnerId) : null
            return (
              <div key={r.round} className="ledger-row">
                <span className="pill">Round {r.round}</span>
                <span className="review-thumb" style={{ display: 'grid', placeItems: 'center', overflow: 'hidden' }}><SpriteThumb id={r.secretId} /></span>
                <div style={{ flex: 1, minWidth: 0 }}><strong>{w ? `${w.name} scored` : 'Nobody scored'}</strong><small className="muted" style={{ display: 'block' }}>{r.clueCount} clue{r.clueCount === 1 ? '' : 's'} · {r.reasons.join(', ') || 'no clues'}</small></div>
                <span className={`pill ${w ? 'pill-good' : ''}`}>{w ? '+1' : '—'}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function SpriteThumb({ id }: { id: number }) {
  const { byId } = useData()
  const p = byId.get(id)
  if (!p) return <span className="muted">?</span>
  return <PokemonImage pokemon={p} style="pixel" className="review-thumb" />
}
