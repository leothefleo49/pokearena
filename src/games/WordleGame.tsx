import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Delete as BackspaceIcon, CalendarDays, Check, Clipboard, Dices, Eye, Gamepad2, Info, Lightbulb, Play, RotateCcw,
  Settings2, Share2, Sparkles, Target, Timer, Trophy, X, Zap,
} from 'lucide-react'
import type { Pokemon } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp } from '../store/AppStore'
import { useCountdown, useLocalState } from '../hooks/useLocalState'
import { GameShell } from '../components/GameShell'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { Segmented, ToggleRow } from '../components/Toggle'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'
import { genRoman, hashString, latestFlavor, mulberry32, normalizeName, todayKey } from '../lib/pokemon'
import { genLabel } from './shared'

type Mark = 'correct' | 'present' | 'absent'

interface WordEntry {
  key: string
  pokemon: Pokemon
}

interface Guess {
  word: string
  marks: Mark[]
}

interface DexleConfig {
  length: number
  timer: boolean
  timeLimit: number
  hints: boolean
}

interface DailyStore {
  date: string
  targetId: number
  length: number
  guesses: string[]
  status: 'playing' | 'won' | 'lost'
  recorded: boolean
  autoSubmitted?: boolean
}

const DAILY_KEY = 'pokearena.dexle.daily.v2'
const MAX_GUESSES = 6
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
const DIGIT_ROW = '1234567890'

function scoreGuess(guess: string, target: string): Mark[] {
  const n = target.length
  const marks: Mark[] = Array(n).fill('absent')
  const counts: Record<string, number> = {}
  for (let i = 0; i < n; i++) {
    const t = target[i]
    if (guess[i] === t) marks[i] = 'correct'
    else counts[t] = (counts[t] || 0) + 1
  }
  for (let i = 0; i < n; i++) {
    if (marks[i] === 'correct') continue
    const g = guess[i]
    if ((counts[g] || 0) > 0) {
      marks[i] = 'present'
      counts[g] -= 1
    }
  }
  return marks
}

function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

function readDaily(): DailyStore | null {
  try {
    const raw = localStorage.getItem(DAILY_KEY)
    if (!raw) return null
    const d = JSON.parse(raw) as DailyStore
    return d && d.date === todayKey() ? d : null
  } catch {
    return null
  }
}

function writeDaily(d: DailyStore) {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(d)) } catch { /* ignore */ }
}

export default function DexlePage() {
  const { core, details } = useData()
  const { settings, stats, recordResult } = useApp()
  const [config, setConfig] = useLocalState<DexleConfig>('pokearena.dexle.config.v2', {
    length: 5,
    timer: false,
    timeLimit: 300,
    hints: true,
  })
  const patch = (p: Partial<DexleConfig>) => setConfig((c) => ({ ...c, ...p }))

  /* ---------- name dictionaries ---------- */
  const { byLength, lengths } = useMemo(() => {
    const map = new Map<number, WordEntry[]>()
    const lookup = new Map<string, WordEntry[]>()
    for (const p of core.pokemon) {
      if (!p.isDefault) continue
      const key = normalizeName(p.display).toUpperCase()
      if (!key) continue
      const entry = { key, pokemon: p }
      const arr = map.get(key.length) || []
      arr.push(entry)
      map.set(key.length, arr)
      const lk = lookup.get(key) || []
      lk.push(entry)
      lookup.set(key, lk)
    }
    return { byLength: map, lengths: Array.from(map.keys()).sort((a, b) => a - b), lookup }
  }, [core.pokemon])

  const isValidWord = useCallback((word: string) => {
    // any entry with that key (independent of length since key length matches)
    return byLength.get(word.length)?.some((e) => e.key === word) ?? false
  }, [byLength])

  const dailyTargetFor = useCallback((dateKey: string): { target: Pokemon; length: number } => {
    const dn = dayNumber(dateKey)
    const length = 5 + (((dn % 6) + 6) % 6)
    const pool = [...(byLength.get(length) || [])].sort((a, b) => a.pokemon.id - b.pokemon.id)
    const rng = mulberry32(hashString(`dexle-v2-${dateKey}`))
    const idx = Math.floor(rng() * pool.length)
    const target = pool[idx]?.pokemon || core.pokemon.find((p) => p.isDefault) as Pokemon
    return { target, length }
  }, [byLength, core.pokemon])

  /* ---------- game state ---------- */
  const today = todayKey()
  const [mode, setMode] = useState<'daily' | 'free'>('daily')
  const [dailyDate, setDailyDate] = useState(today)
  const [target, setTarget] = useState<Pokemon | null>(null)
  const [guesses, setGuesses] = useState<Guess[]>([])
  const [input, setInput] = useState('')
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [recorded, setRecorded] = useState(false)
  const [freeRun, setFreeRun] = useState(0)
  const [copied, setCopied] = useState(false)
  const [started, setStarted] = useState(false) // free play requires pressing start each run? starts immediately on switch
  const inputRef = useRef('')
  inputRef.current = input
  const targetRef = useRef<Pokemon | null>(null)
  targetRef.current = target

  const makeGuesses = (words: string[], t: Pokemon): Guess[] => words.map((w) => ({ word: w, marks: scoreGuess(w, normalizeName(t.display).toUpperCase()) }))

  const applyDaily = useCallback(() => {
    const date = todayKey()
    setDailyDate(date)
    const stored = readDaily()
    const fresh = dailyTargetFor(date)
    if (stored && byLength.get(stored.length)?.some((e) => e.pokemon.id === stored.targetId)) {
      const t = core.pokemon.find((p) => p.id === stored.targetId) as Pokemon
      setTarget(t)
      setGuesses(makeGuesses(stored.guesses || [], t))
      setPhase(stored.status || 'playing')
      setRecorded(!!stored.recorded)
    } else {
      setTarget(fresh.target)
      setGuesses([])
      setPhase('playing')
      setRecorded(false)
    }
    setInput('')
    setError('')
    setMode('daily')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyTargetFor, byLength, core.pokemon])

  const startFree = useCallback((lengthOverride?: number) => {
    const len = lengthOverride ?? config.length
    const pool = (byLength.get(len) || []).filter((e) => e.pokemon.id !== targetRef.current?.id || mode === 'daily')
    const source = pool.length ? pool : (byLength.get(len) || [])
    if (!source.length) return
    const pick = source[Math.floor(Math.random() * source.length)]
    stopCry()
    setTarget(pick.pokemon)
    setGuesses([])
    setInput('')
    setPhase('playing')
    setError('')
    setRecorded(false)
    setCopied(false)
    setMode('free')
    setFreeRun((n) => n + 1)
    setStarted(true)
  }, [byLength, config.length, mode])

  // Initialise once: restore today's daily or create it.
  useEffect(() => {
    applyDaily()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep target in sync if the dictionary arrives late (it won't, but safe) or date changes.
  useEffect(() => {
    if (!target) applyDaily()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const wordLen = target ? normalizeName(target.display).length : 0
  const targetWord = target ? normalizeName(target.display).toUpperCase() : ''
  const isPlaying = phase === 'playing' && !!target
  const timeLeft = useCountdown(started && isPlaying && config.timer, config.timeLimit, () => handleTimeout(), `${mode}-${freeRun}-${dailyDate}-${config.timeLimit}`)

  useEffect(() => () => { stopCry() }, [])

  // Persist daily progress
  useEffect(() => {
    if (mode !== 'daily' || !target || !dailyDate) return
    const store: DailyStore = {
      date: dailyDate, targetId: target.id, length: wordLen,
      guesses: guesses.map((g) => g.word),
      status: phase === 'won' ? 'won' : phase === 'lost' ? 'lost' : 'playing',
      recorded,
    }
    writeDaily(store)
  }, [mode, target, dailyDate, guesses, phase, recorded, wordLen])

  // Record the result once.
  useEffect(() => {
    if (phase === 'playing' || !target || recorded) return
    if (mode === 'daily' && dailyDate !== todayKey()) return
    setRecorded(true)
    const won = phase === 'won'
    const guessesUsed = guesses.length
    sfx(won ? 'win' : 'lose', settings)
    if (won) fireConfetti(settings, guessesUsed <= 2 ? 'big' : 'small')
    window.setTimeout(() => playCry(target.id, settings), 250)
    recordResult({
      game: 'dexle', won, guesses: won ? guessesUsed : undefined, correct: won ? 1 : 0, total: 1,
      score: guessesUsed, bestStreak: 0,
      text: `Dexle (${wordLen} letters) · ${won ? `solved in ${guessesUsed}/6` : 'not solved'}`,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function finish(won: boolean) {
    setPhase(won ? 'won' : 'lost')
    setInput('')
  }

  function handleTimeout() {
    if (phase !== 'playing') return
    setPhase('lost')
    setError('')
  }

  function submitGuess() {
    if (!target || phase !== 'playing') return
    const word = inputRef.current.toUpperCase()
    if (word.length < wordLen) {
      setError(`Not enough letters — this Pokémon’s name has ${wordLen}.`)
      setShake((s) => s + 1)
      sfx('wrong', settings)
      return
    }
    if (!isValidWord(word)) {
      setError('That’s not a Pokémon name of this length in the Pokédex. Try another spelling!')
      setShake((s) => s + 1)
      sfx('wrong', settings)
      return
    }
    const marks = scoreGuess(word, targetWord)
    const nextGuesses = [...guesses, { word, marks }]
    setGuesses(nextGuesses)
    setInput('')
    setError('')
    if (word === targetWord) {
      finish(true)
    } else if (nextGuesses.length >= MAX_GUESSES) {
      finish(false)
    } else {
      sfx('click', settings)
    }
  }

  function pressKey(key: string) {
    if (!target || phase !== 'playing') return
    const k = key.toUpperCase()
    if (k === 'ENTER') { submitGuess(); return }
    if (k === 'BACKSPACE') { setInput((v) => v.slice(0, -1)); setError(''); return }
    if (!/^[A-Z0-9]$/.test(k)) return
    setInput((v) => (v.length < wordLen ? v + k : v))
    setError('')
  }

  // Physical keyboard support
  useEffect(() => {
    if (!started || mode !== 'free' && mode !== 'daily') return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Enter') { e.preventDefault(); pressKey('ENTER') }
      else if (e.key === 'Backspace') { e.preventDefault(); pressKey('BACKSPACE') }
      else if (/^[a-zA-Z0-9]$/.test(e.key)) pressKey(e.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, target, phase, input, mode])

  /* ---------- board data ---------- */
  const marksByLetter: Record<string, Mark> = {}
  const rank: Record<Mark, number> = { absent: 0, present: 1, correct: 2 }
  for (const g of guesses) {
    for (let i = 0; i < g.word.length; i++) {
      const ch = g.word[i]
      const m = g.marks[i]
      if (!marksByLetter[ch] || rank[m] > rank[marksByLetter[ch]]) marksByLetter[ch] = m
    }
  }
  const rows: { word: string; marks?: Mark[]; current?: boolean }[] = []
  for (let r = 0; r < MAX_GUESSES; r++) {
    if (r < guesses.length) rows.push({ word: guesses[r].word, marks: guesses[r].marks })
    else if (r === guesses.length && phase === 'playing') rows.push({ word: input.padEnd(wordLen, ' '), current: true })
    else rows.push({ word: '' })
  }

  const hintType = config.hints && guesses.length >= 2
  const hintGen = config.hints && guesses.length >= 4
  const hintLetter = config.hints && guesses.length >= 5
  const wrongGuesses = guesses.length
  const pct = config.timer ? Math.max(0, Math.min(1, timeLeft / config.timeLimit)) : 1
  const timeRounded = Math.ceil(timeLeft)
  const dailyNum = dayNumber(dailyDate)

  const markChar = (m: Mark) => (m === 'correct' ? 'G' : m === 'present' ? 'Y' : '-')
  const shareGrid = guesses.map((g) => g.marks.map(markChar).join('')).join('\n')
  const shareLegend = 'G = right spot · Y = wrong spot · - = absent'
  const shareText = mode === 'daily'
    ? `PokéArena Dexle #${dailyNum} (${guesses[0]?.word.length || wordLen} letters) — ${phase === 'won' ? `${guesses.length}/6` : 'X/6'}\n${shareLegend}\n\n${shareGrid}`
    : `PokéArena Dexle — Free Play (${wordLen} letters) — ${phase === 'won' ? `${guesses.length}/6` : 'X/6'}\n${shareLegend}\n\n${shareGrid}`

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setError('Couldn’t access the clipboard — select and copy the grid manually.')
    }
  }

  const dailyAvailable = lengths.includes(5) && lengths.length > 0
  const canStartFree = (byLength.get(config.length)?.length || 0) > 0
  const freeLengths = lengths.filter((l) => l >= 4 && l <= 12)
  const hints = (byLength.get(config.length)?.length || 0)

  if (!started) {
    return (
      <div className="page game-config">
        <div className="page-head">
          <div>
            <div className="eyebrow"><CalendarDays size={13} /> Wordle, but Pokédex</div>
            <h1 className="page-title">Dexle — Pokémon Wordle</h1>
            <p className="page-sub">
              Six guesses to spell a secret Pokémon’s name. Green means the letter is in the right spot, yellow means it belongs somewhere else,
              and grey rules it out. Play the daily puzzle shared by everyone, or free play at any name length.
            </p>
          </div>
          <div className="row wrap">
            <span className="pill"><CalendarDays /> Daily puzzle</span>
            <span className="pill"><Dices /> Free play 4–12 letters</span>
            <span className="pill"><Lightbulb /> Optional hints</span>
          </div>
        </div>

        <div className="config-layout">
          <div className="col" style={{ gap: 18 }}>
            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">1</span><div><h3>Pick a puzzle</h3><p>The daily Dexle is the same for every trainer and changes at midnight.</p></div></div>
              <div className="dexle-mode-cards">
                <button className="dexle-mode-card" onClick={() => { applyDaily(); setStarted(true) }}>
                  <span className="clue-pick-icon" style={{ ['--clue-color' as string]: '#fbbf24' }}><CalendarDays size={22} /></span>
                  <strong>Daily Dexle #{dailyNum}</strong>
                  <small>Today’s {5 + (((dayNumber(today) % 6) + 6) % 6)}-letter Pokémon. One shot per day — no replays.</small>
                  <span className="btn btn-primary btn-sm mt-1">Play today’s puzzle <ArrowRight /></span>
                </button>
                <div className="dexle-mode-card static">
                  <span className="clue-pick-icon" style={{ ['--clue-color' as string]: '#22d3ee' }}><Dices size={22} /></span>
                  <strong>Free Play</strong>
                  <small>Endless puzzles. Choose any name length from 4 to 12 letters and hit New Pokémon whenever you like.</small>
                </div>
              </div>
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">2</span><div><h3>Free Play settings</h3><p>These apply to Free Play only — the daily puzzle always uses six guesses and its scheduled length.</p></div></div>
              <div className="field-label"><Dices size={13} /> Word length</div>
              <div className="chips" style={{ marginBottom: 12 }}>
                {freeLengths.map((len) => (
                  <button key={len} className={`chip gen ${config.length === len ? 'active' : ''}`} onClick={() => patch({ length: len })}>
                    <span className="mono">{len}</span> letters <span className="muted" style={{ fontWeight: 500 }}>· {byLength.get(len)?.length || 0}</span>
                  </button>
                ))}
              </div>
              <ToggleRow
                checked={config.hints}
                onChange={(v) => patch({ hints: v })}
                title="Gradual hints"
                desc="After 2 wrong guesses see its type; after 4 its generation; after 5 the first letter of its name."
                icon={<Lightbulb size={15} />}
              />
              <ToggleRow
                checked={config.timer}
                onChange={(v) => patch({ timer: v })}
                title="Puzzle timer (optional)"
                desc="Counts down from the limit below. Run out of time and the Pokémon escapes."
                icon={<Timer size={15} />}
              />
              {config.timer && (
                <div className="inline-range-row">
                  <span className="field-label" style={{ margin: 0 }}>Time limit</span>
                  <input type="range" min={60} max={600} step={30} value={config.timeLimit} onChange={(e) => patch({ timeLimit: Number(e.target.value) })} className="range" />
                  <span className="pill pill-accent mono">{Math.floor(config.timeLimit / 60)}:{String(config.timeLimit % 60).padStart(2, '0')}</span>
                </div>
              )}
            </section>

            <section className="card card-pad config-section">
              <div className="config-title"><span className="step-dot">3</span><div><h3>How to play</h3></div></div>
              <div className="wordle-explain">
                <div><span className="tile demo correct">A</span><span>Right letter, right spot.</span></div>
                <div><span className="tile demo present">B</span><span>In the name, but in the wrong spot.</span></div>
                <div><span className="tile demo absent">C</span><span>Not in the name at all.</span></div>
              </div>
              <div className="field-help">Every valid guess must be a real Pokémon name of the right length. Nidoran♀ and Nidoran♂ use F and M, and Porygon2 uses the digit 2 — so the number row is on the keyboard too.</div>
            </section>
          </div>

          <aside className="config-aside">
            <div className="card card-pad start-card">
              <div className="start-preview">
                <div className="start-wheel"><span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, letterSpacing: 2 }}>DEXLE</span></div>
                <div className="eyebrow" style={{ margin: 0 }}><Sparkles size={13} /> Six guesses. One name.</div>
              </div>
              <h3 className="start-title">Choose a puzzle</h3>
              <div className="summary-list">
                <div><span>Daily</span><strong>{5 + (((dayNumber(today) % 6) + 6) % 6)} letters · shared</strong></div>
                <div><span>Free Play length</span><strong>{config.length} letters · {hints} Pokémon</strong></div>
                <div><span>Hints</span><strong>{config.hints ? 'On (type → gen → letter)' : 'Off'}</strong></div>
                <div><span>Timer</span><strong>{config.timer ? `${Math.floor(config.timeLimit / 60)}:${String(config.timeLimit % 60).padStart(2, '0')} per puzzle` : 'Off (relaxed)'}</strong></div>
              </div>
              <button className="btn btn-primary btn-lg btn-block mt-2" onClick={() => { applyDaily(); setStarted(true) }} disabled={!dailyAvailable}>
                <CalendarDays /> Play Daily Dexle #{dailyNum}
              </button>
              <button className="btn btn-secondary btn-lg btn-block mt-1" onClick={() => startFree()} disabled={!canStartFree}>
                <Dices /> Start Free Play ({config.length} letters)
              </button>
              <div className="start-stats">
                <div><Trophy size={14} /><span>Dexle wins</span><strong>{stats.dexleWins}</strong></div>
                <div><Zap size={14} /><span>Best streak</span><strong>{stats.dexleMaxStreak}</strong></div>
              </div>
              <p className="start-shield-note"><Zap size={13} /> Starting a puzzle raises Focus Shield and locks every reference page in all tabs.</p>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  if (!target) return null

  const won = phase === 'won'
  const lost = phase === 'lost'
  const fl = latestFlavor(details, target.speciesId)

  return (
    <GameShell
      gameId="dexle"
      title={mode === 'daily' ? `Dexle · Daily #${dailyNum}` : 'Dexle · Free Play'}
      icon={<CalendarDays />}
      onExit={() => { stopCry(); setStarted(false) }}
      meta={
        <>
          <span className="pill"><Gamepad2 /> Guess {Math.min(guesses.length + (phase === 'playing' ? 1 : 0), MAX_GUESSES)}/{MAX_GUESSES}</span>
          <span className="pill pill-accent"><Target /> {wordLen} letters</span>
          {config.timer && phase === 'playing' && <span className={`pill ${timeRounded <= 20 ? 'pill-bad' : ''}`}><Timer /> {Math.floor(timeRounded / 60)}:{String(timeRounded % 60).padStart(2, '0')}</span>}
        </>
      }
    >
      <div className="wordle-layout">
        <div className="wordle-main">
          {config.timer && phase === 'playing' && (
            <div className={`timer-strip ${timeRounded <= 20 ? 'urgent' : ''}`}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: timeRounded <= 20 ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {Math.floor(timeRounded / 60)}:{String(timeRounded % 60).padStart(2, '0')} left</span>
                <span className="muted" style={{ fontSize: 11.5 }}>Optional puzzle timer</span>
              </div>
              <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: timeRounded <= 20 ? 'var(--bad)' : undefined }} /></div>
            </div>
          )}

          <div className="wordle-board-wrap">
            <div className={`wordle-board ${shake ? 'shake' : ''}`} key={shake} style={{ ['--len' as string]: wordLen }} aria-label="Dexle board">
              {rows.map((row, r) => (
                <div key={r} className={`wordle-row ${row.current ? 'current' : ''}`} style={{ gridTemplateColumns: `repeat(${wordLen}, minmax(0, 1fr))` }}>
                  {Array.from({ length: wordLen }).map((_, c) => {
                    const ch = row.word[c] || ''
                    const mark = row.marks?.[c]
                    return (
                      <div
                        key={c}
                        className={`tile ${mark || ''} ${ch && row.current ? 'filled' : ''} ${mark ? 'revealed' : ''}`}
                        style={{ animationDelay: mark ? `${c * 70}ms` : undefined, fontSize: wordLen >= 11 ? 15 : wordLen >= 9 ? 18 : wordLen >= 7 ? 22 : 26 }}
                      >
                        {ch === ' ' ? '' : ch}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {error && <div className="wordle-error"><X size={14} /> {error}</div>}
            {phase === 'playing' && <div className="wordle-enter-hint">Type with your keyboard or tap the keys, then press <kbd className="kbd">Enter</kbd> to lock in the guess.</div>}
          </div>

          <div className="keyboard" aria-label="On-screen keyboard">
            {KEY_ROWS.map((row) => (
              <div className="kb-row" key={row}>
                {row === 'ZXCVBNM' && (
                  <button type="button" className="kb-key wide" onClick={() => pressKey('ENTER')} disabled={phase !== 'playing'} aria-label="Submit guess"><Check size={16} /> Enter</button>
                )}
                {row.split('').map((ch) => (
                  <button key={ch} type="button" className={`kb-key ${marksByLetter[ch] || ''}`} onClick={() => pressKey(ch)} disabled={phase !== 'playing'} aria-label={ch}>{ch}</button>
                ))}
                {row === 'ZXCVBNM' && (
                  <button type="button" className="kb-key wide" onClick={() => pressKey('BACKSPACE')} disabled={phase !== 'playing'} aria-label="Delete letter"><BackspaceIcon size={16} /></button>
                )}
              </div>
            ))}
            <div className="kb-row digits">
              {DIGIT_ROW.split('').map((ch) => (
                <button key={ch} type="button" className={`kb-key small ${marksByLetter[ch] || ''}`} onClick={() => pressKey(ch)} disabled={phase !== 'playing'} aria-label={ch}>{ch}</button>
              ))}
            </div>
          </div>
        </div>

        <aside className="wordle-side">
          {phase === 'playing' ? (
            <div className="card card-pad">
              <div className="card-title" style={{ marginBottom: 10 }}><Lightbulb /> Clues {config.hints ? '' : '(disabled)'}</div>
              {!config.hints && <p className="card-sub">Hints are turned off for this run. You’re on your own, Professor.</p>}
              {config.hints && wrongGuesses < 2 && <p className="card-sub">First hint unlocks after 2 wrong guesses. You’ve made {wrongGuesses}.</p>}
              {config.hints && hintType && (
                <div className="dexle-hint">
                  <span>Type</span>
                  <div className="row wrap" style={{ gap: 6 }}>{target.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
                </div>
              )}
              {config.hints && hintGen && (
                <div className="dexle-hint"><span>Generation</span><strong>Gen {genRoman(target.gen)} · {genLabel(target.gen)}</strong></div>
              )}
              {config.hints && hintLetter && (
                <div className="dexle-hint"><span>First letter</span><strong>{targetWord[0]}</strong></div>
              )}
              {config.hints && (
                <div className="dexle-hint muted">
                  <span>Next unlock</span>
                  <strong>{wrongGuesses < 2 ? `Type hint in ${2 - wrongGuesses} wrong guess${2 - wrongGuesses === 1 ? '' : 'es'}` : wrongGuesses < 4 ? `Generation hint in ${4 - wrongGuesses}` : wrongGuesses < 5 ? 'First-letter hint in 1' : 'All hints revealed'}</strong>
                </div>
              )}
            </div>
          ) : (
            <div className={`card card-pad dexle-result ${won ? 'won' : 'lost'}`}>
              <div className="dexle-result-head">
                <span className="dexle-result-icon">{won ? <Check /> : <X />}</span>
                <div>
                  <strong>{won ? 'Got it!' : 'Out of guesses!'}</strong>
                  <small>{won ? `Solved in ${guesses.length}/6 guesses.` : `The answer was ${target.display}.`}</small>
                </div>
              </div>
              <div className="dexle-reveal">
                <div className="dexle-reveal-art">
                  <PokemonImage pokemon={target} className="reveal-art" loading="eager" alt={target.display} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="reveal-name" style={{ fontSize: 27 }}>{target.display}</h3>
                  <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>{target.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{target.genus} · Gen {genRoman(target.gen)} · {genLabel(target.gen)}</div>
                </div>
              </div>
              {fl && <p className="reveal-flavor">“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
              <div className="dexle-share-actions">
                <button className="btn btn-secondary" onClick={copyShare}><Clipboard /> {copied ? 'Copied!' : 'Copy result grid'}</button>
                <button className="btn btn-secondary" onClick={() => playCry(target.id, settings)}><Sparkles /> Play cry</button>
              </div>
              <div className="dexle-share-preview" aria-label="Result grid preview: green is right spot, yellow is wrong spot, grey is absent">
                {guesses.map((g, i) => (
                  <div key={i} className="share-row">
                    {g.marks.map((m, j) => <span key={j} className={`share-cell ${m}`} title={m === 'correct' ? 'Right spot' : m === 'present' ? 'Wrong spot' : 'Absent'} />)}
                  </div>
                ))}
              </div>
              <div className="field-help center">Copy grid uses <b>G</b> (right spot), <b>Y</b> (wrong spot) and <b>-</b> (absent) — clean text, no emoji.</div>
              <div className="row wrap mt-2" style={{ gap: 10 }}>
                {mode === 'daily' ? (
                  <button className="btn btn-primary btn-block" onClick={() => startFree()}><Dices /> Play Free Play next</button>
                ) : (
                  <button className="btn btn-primary btn-block" onClick={() => startFree()}><RotateCcw /> New Pokémon</button>
                )}
                <button className="btn btn-secondary btn-block" onClick={() => { stopCry(); setStarted(false) }}><Settings2 /> Change setup</button>
              </div>
              {mode === 'daily' && (
                <div className="field-help center" style={{ marginTop: 10 }}>Daily Dexle #{dailyNum} complete. A new puzzle arrives tomorrow.</div>
              )}
            </div>
          )}

          {phase === 'playing' && mode === 'free' && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setPhase('lost'); setInput('') }}><Eye /> Reveal the answer (ends run)</button>
          )}
          {phase === 'playing' && (
            <div className="card card-pad">
              <div className="card-title" style={{ marginBottom: 8 }}><Info /> Quick facts</div>
              <div className="summary-list compact">
                <div><span>Letters</span><strong>{wordLen}</strong></div>
                <div><span>Guesses left</span><strong>{MAX_GUESSES - guesses.length}</strong></div>
                <div><span>Valid names this length</span><strong>{byLength.get(wordLen)?.length || 0}</strong></div>
                <div><span>Mode</span><strong>{mode === 'daily' ? `Daily #${dailyNum}` : 'Free Play'}</strong></div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </GameShell>
  )
}
