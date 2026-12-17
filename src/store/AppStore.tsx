import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ImageStyle } from '../lib/pokemon'
import { DEFAULT_AVATAR, normalizeAvatarId } from '../lib/constants'

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export interface Settings {
  theme: string
  accent: string
  accent2: string
  bgEffect: 'aurora' | 'grid' | 'orbs' | 'plain'
  reduceMotion: boolean
  sounds: boolean
  cries: boolean
  volume: number
  confetti: boolean
  answerMode: 'auto' | 'confident'
  typeahead: boolean
  silhouetteColor: boolean
  imageStyle: ImageStyle
  defaultTimer: boolean
  defaultTimerSec: number
}

export const THEMES: { id: string; name: string; accent: string; accent2: string; dark: boolean }[] = [
  { id: 'midnight', name: 'Midnight Arena', accent: '#c8ff3d', accent2: '#49e3ff', dark: true },
  { id: 'aurora', name: 'Aurora', accent: '#5eead4', accent2: '#a78bfa', dark: true },
  { id: 'ember', name: 'Ember League', accent: '#ff8a3d', accent2: '#ff4d6d', dark: true },
  { id: 'royal', name: 'Royal Crown', accent: '#f6c453', accent2: '#a78bfa', dark: true },
  { id: 'synthwave', name: 'Synthwave', accent: '#ff5fd2', accent2: '#4de3ff', dark: true },
  { id: 'ocean', name: 'Deep Ocean', accent: '#38bdf8', accent2: '#34d399', dark: true },
  { id: 'daylight', name: 'Daylight', accent: '#2563eb', accent2: '#f97316', dark: false },
  { id: 'gameboy', name: 'Game Boy', accent: '#9bbc0f', accent2: '#8bac0f', dark: true },
]

export const DEFAULT_SETTINGS: Settings = {
  theme: 'midnight',
  accent: '#c8ff3d',
  accent2: '#49e3ff',
  bgEffect: 'aurora',
  reduceMotion: false,
  sounds: true,
  cries: true,
  volume: 0.7,
  confetti: true,
  answerMode: 'auto',
  typeahead: true,
  silhouetteColor: false,
  imageStyle: 'art',
  defaultTimer: true,
  defaultTimerSec: 20,
}

/* ------------------------------------------------------------------ */
/* Profile + stats                                                     */
/* ------------------------------------------------------------------ */

export interface Profile {
  name: string
  avatar: string
  favoritePokemon: number | null
  playerId: string
}

export interface Stats {
  gamesPlayed: number
  totalCorrect: number
  totalQuestions: number
  onlinePlayed: number
  whosBestStreak: number
  whosPlayed: number
  wheelWins: number
  wheelPlayed: number
  triviaBest: number
  triviaPlayed: number
  triviaPerfect: number
  dexlePlayed: number
  dexleWins: number
  dexleStreak: number
  dexleMaxStreak: number
  dexleBestGuesses: number | null
  higherBestStreak: number
  higherPlayed: number
  typeBestStreak: number
  typePlayed: number
  sprintBest: number
  sprintPlayed: number
  viewedDex: number[]
  favorites: number[]
  unlocked: Record<string, number>
  studyMastered: number[]
  dailyDone: string[]
  dailyStreak: number
  history: { game: string; date: number; text: string; won?: boolean; correct?: number; total?: number }[]
}

const DEFAULT_STATS: Stats = {
  gamesPlayed: 0, totalCorrect: 0, totalQuestions: 0, onlinePlayed: 0,
  whosBestStreak: 0, whosPlayed: 0, wheelWins: 0, wheelPlayed: 0,
  triviaBest: 0, triviaPlayed: 0, triviaPerfect: 0,
  dexlePlayed: 0, dexleWins: 0, dexleStreak: 0, dexleMaxStreak: 0, dexleBestGuesses: null,
  higherBestStreak: 0, higherPlayed: 0, typeBestStreak: 0, typePlayed: 0,
  sprintBest: 0, sprintPlayed: 0,
  viewedDex: [], favorites: [], unlocked: {}, studyMastered: [], dailyDone: [], dailyStreak: 0, history: [],
}

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID().slice(0, 12)
  } catch { /* ignore */ }
  return Math.random().toString(36).slice(2, 12)
}

const DEFAULT_PROFILE: Profile = {
  name: 'Trainer',
  avatar: DEFAULT_AVATAR,
  favoritePokemon: 25,
  playerId: randomId(),
}

/* ------------------------------------------------------------------ */
/* Achievements                                                        */
/* ------------------------------------------------------------------ */

export interface AchievementDef {
  id: string
  title: string
  desc: string
  icon: string
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-game', title: 'Welcome to the Arena', desc: 'Finish your first game or trivia run.', icon: 'Gamepad2', tier: 'bronze' },
  { id: 'whos-5', title: 'Eagle Eyes', desc: 'Get 5 correct in a single Who’s That Pokémon? run.', icon: 'Eye', tier: 'bronze' },
  { id: 'whos-streak-10', title: 'Unshakeable', desc: 'Reach a 10-answer streak in Who’s That Pokémon?', icon: 'Flame', tier: 'silver' },
  { id: 'trivia-perfect', title: 'Professor’s Pet', desc: 'Answer every question in a Trivia Blitz run correctly.', icon: 'GraduationCap', tier: 'silver' },
  { id: 'wheel-win', title: 'Clue Hunter', desc: 'Win a round of Wheel of Clues.', icon: 'Disc3', tier: 'bronze' },
  { id: 'wheel-champion', title: 'King of the Swamp', desc: 'Win a full match of Wheel of Clues.', icon: 'Crown', tier: 'gold' },
  { id: 'dexle-1', title: 'Word Wizard', desc: 'Solve a Dexle puzzle.', icon: 'CaseSensitive', tier: 'bronze' },
  { id: 'dexle-3', title: 'Sharp Mind', desc: 'Solve a Dexle puzzle in 3 guesses or fewer.', icon: 'Brain', tier: 'silver' },
  { id: 'higher-10', title: 'Bigger & Better', desc: 'Reach a 10 streak in Higher or Lower.', icon: 'TrendingUp', tier: 'silver' },
  { id: 'type-ace', title: 'Type Ace', desc: 'Reach a 10 streak in Type Trainer.', icon: 'Swords', tier: 'silver' },
  { id: 'sprint-15', title: 'Speed Typist', desc: 'Name 15 Pokémon in one Poké Sprint run.', icon: 'Zap', tier: 'gold' },
  { id: 'online-crew', title: 'Game Night', desc: 'Play an online game with friends.', icon: 'Globe2', tier: 'silver' },
  { id: 'dex-100', title: 'Dex Explorer', desc: 'Open 100 different Pokémon in the Pokédex.', icon: 'BookOpen', tier: 'bronze' },
  { id: 'collector-10', title: 'Talent Scout', desc: 'Favorite 10 different Pokémon.', icon: 'Heart', tier: 'bronze' },
  { id: 'scholar-50', title: 'Study Buddy', desc: 'Master 50 flashcards.', icon: 'Layers', tier: 'silver' },
  { id: 'type-encyclopedia', title: 'Every Type Covered', desc: 'View Pokémon of all 18 types in the Pokédex.', icon: 'Palette', tier: 'platinum' },
]

export function evaluateAchievements(stats: Stats): string[] {
  const ids: string[] = []
  if (stats.gamesPlayed >= 1) ids.push('first-game')
  if (stats.whosBestStreak >= 5 || stats.triviaBest >= 5) ids.push('whos-5')
  if (stats.whosBestStreak >= 10) ids.push('whos-streak-10')
  if (stats.triviaPerfect >= 1) ids.push('trivia-perfect')
  if (stats.wheelWins >= 1) ids.push('wheel-win')
  if (stats.wheelWins >= 3) ids.push('wheel-champion')
  if (stats.dexleWins >= 1) ids.push('dexle-1')
  if (stats.dexleBestGuesses != null && stats.dexleBestGuesses <= 3) ids.push('dexle-3')
  if (stats.higherBestStreak >= 10) ids.push('higher-10')
  if (stats.typeBestStreak >= 10) ids.push('type-ace')
  if (stats.sprintBest >= 15) ids.push('sprint-15')
  if (stats.onlinePlayed >= 1) ids.push('online-crew')
  if (stats.viewedDex.length >= 100) ids.push('dex-100')
  if (stats.favorites.length >= 10) ids.push('collector-10')
  if (stats.studyMastered.length >= 50) ids.push('scholar-50')
  return ids
}

/* ------------------------------------------------------------------ */
/* Focus Shield lock                                                   */
/* ------------------------------------------------------------------ */

export interface FocusLock {
  owner: string
  gameId: string
  title: string
  startedAt: number
  expiresAt: number
  nonce: string
}

const LOCK_KEY = 'pokearena.focus.v1'
const LOCK_TTL = 5500

function readLockRaw(): FocusLock | null {
  try {
    const raw = localStorage.getItem(LOCK_KEY)
    if (!raw) return null
    const l = JSON.parse(raw) as FocusLock
    if (!l || typeof l.owner !== 'string') return null
    return l
  } catch {
    return null
  }
}

function writeLockRaw(l: FocusLock | null) {
  try {
    if (l) localStorage.setItem(LOCK_KEY, JSON.stringify(l))
    else localStorage.removeItem(LOCK_KEY)
  } catch { /* ignore */ }
}

/* ------------------------------------------------------------------ */
/* Context                                                             */
/* ------------------------------------------------------------------ */

export interface GameResultInput {
  game: 'whos' | 'wheel' | 'trivia' | 'dexle' | 'higher' | 'type' | 'sprint' | 'online' | 'study'
  correct?: number
  total?: number
  won?: boolean
  bestStreak?: number
  score?: number
  guesses?: number
  text?: string
  countGame?: boolean
}

interface AppStoreValue {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  resetSettings: () => void
  profile: Profile
  updateProfile: (patch: Partial<Profile>) => void
  stats: Stats
  recordResult: (input: GameResultInput) => void
  setStats: (updater: (prev: Stats) => Stats) => void
  toggleFavorite: (id: number) => void
  isFavorite: (id: number) => boolean
  markViewed: (id: number) => void
  toggleMastered: (id: number) => void
  newAchievements: AchievementDef[]
  clearNewAchievements: () => void
  xp: number
  level: number
  levelProgress: number
  resetProgress: () => void
  exportData: () => string
  importData: (json: string) => boolean
  tabId: string
  lock: FocusLock | null
  acquireLock: (gameId: string, title: string) => void
  heartbeatLock: () => void
  releaseLock: () => void
  isLockOwner: boolean
}

const AppStoreContext = createContext<AppStoreValue | null>(null)

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !Array.isArray(fallback)) {
      return { ...(fallback as object), ...(parsed as object) } as T
    }
    return parsed as T
  } catch {
    return fallback
  }
}

function saveJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  if (Number.isNaN(n)) return [200, 255, 61]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function applyThemeToDom(settings: Settings) {
  const root = document.documentElement
  root.dataset.theme = settings.theme
  const [r, g, b] = hexToRgb(settings.accent)
  const [r2, g2, b2] = hexToRgb(settings.accent2)
  root.style.setProperty('--accent', settings.accent)
  root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`)
  root.style.setProperty('--accent-2', settings.accent2)
  root.style.setProperty('--accent-2-rgb', `${r2}, ${g2}, ${b2}`)
  root.style.setProperty('--accent-ink', luminance(settings.accent) > 0.42 ? '#08101c' : '#f8fbff')
  root.style.setProperty('--accent-2-ink', luminance(settings.accent2) > 0.42 ? '#08101c' : '#f8fbff')
  root.dataset.bg = settings.bgEffect
  root.dataset.motion = settings.reduceMotion ? 'reduce' : 'full'
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    const merged = loadJson<Settings>('pokearena.settings.v1', DEFAULT_SETTINGS)
    // If the stored theme is unknown, fall back safely
    if (!THEMES.some((t) => t.id === merged.theme)) merged.theme = 'midnight'
    return merged
  })
  const [profile, setProfile] = useState<Profile>(() => {
    const loaded = loadJson<Profile>('pokearena.profile.v1', DEFAULT_PROFILE)
    // Migrate legacy emoji-avatar saves to the icon avatar set.
    return { ...loaded, avatar: normalizeAvatarId(loaded.avatar) }
  })
  const [stats, setStatsState] = useState<Stats>(() => loadJson<Stats>('pokearena.stats.v1', DEFAULT_STATS))
  const [newAchievements, setNewAchievements] = useState<AchievementDef[]>([])
  const [tabId] = useState<string>(() => randomId())
  const [lock, setLock] = useState<FocusLock | null>(() => {
    // Read any live lock synchronously so a freshly opened tab never flashes protected data.
    const raw = readLockRaw()
    if (raw && raw.expiresAt > Date.now() && raw.owner !== tabId) return raw
    return null
  })
  const lockRef = useRef<FocusLock | null>(null)
  lockRef.current = lock
  const bcRef = useRef<BroadcastChannel | null>(null)

  /* persist settings/profile/stats */
  useEffect(() => {
    saveJson('pokearena.settings.v1', settings)
    applyThemeToDom(settings)
  }, [settings])
  useEffect(() => { saveJson('pokearena.profile.v1', profile) }, [profile])
  useEffect(() => { saveJson('pokearena.stats.v1', stats) }, [stats])

  /* Focus lock setup: purge stale locks (including leftovers from a previous page load). */
  useEffect(() => {
    const now = Date.now()
    const raw = readLockRaw()
    if (raw && (raw.expiresAt < now || raw.owner === tabId)) {
      writeLockRaw(null)
      setLock(null)
    } else if (raw) {
      setLock(raw)
    }
    let bc: BroadcastChannel | null = null
    try {
      bc = new BroadcastChannel('pokearena-focus-v1')
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'lock') {
          const l = readLockRaw()
          setLock(l && l.expiresAt > Date.now() ? l : null)
        }
      }
      bcRef.current = bc
    } catch { /* ignore */ }
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCK_KEY) {
        const l = readLockRaw()
        if (!l || l.expiresAt < Date.now()) setLock(null)
        else setLock(l)
      }
    }
    window.addEventListener('storage', onStorage)
    const poll = window.setInterval(() => {
      const l = readLockRaw()
      if (!l) { setLock((prev) => (prev ? null : prev)); return }
      if (l.expiresAt < Date.now()) {
        // Stale lock — clean it up so tabs recover automatically after a crash/closed tab.
        writeLockRaw(null)
        setLock(null)
      }
    }, 700)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.clearInterval(poll)
      bc?.close()
    }
  }, [tabId])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }, [])
  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS })
  }, [])

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    setProfile((prev) => ({ ...prev, ...patch }))
  }, [])

  const setStats = useCallback((updater: (prev: Stats) => Stats) => {
    setStatsState((prev) => updater(prev))
  }, [])

  const celebrateUnlocks = useCallback((next: Stats) => {
    const already = next.unlocked || {}
    const should = evaluateAchievements(next)
    const fresh = should.filter((id) => !already[id])
    if (!fresh.length) return next
    const now = Date.now()
    const unlocked = { ...already }
    for (const id of fresh) unlocked[id] = now
    const defs = fresh.map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter(Boolean) as AchievementDef[]
    if (defs.length) setNewAchievements((prev) => [...prev, ...defs])
    return { ...next, unlocked }
  }, [])

  const recordResult = useCallback((input: GameResultInput) => {
    setStatsState((prev) => {
      const next: Stats = { ...prev, unlocked: { ...prev.unlocked } }
      if (input.countGame !== false) next.gamesPlayed += 1
      if (input.correct != null) next.totalCorrect += input.correct
      if (input.total != null) next.totalQuestions += input.total
      const streak = input.bestStreak ?? 0
      switch (input.game) {
        case 'whos':
          next.whosPlayed += 1
          next.whosBestStreak = Math.max(next.whosBestStreak, streak)
          break
        case 'trivia': {
          next.triviaPlayed += 1
          const c = input.correct ?? 0
          next.triviaBest = Math.max(next.triviaBest, c)
          if (input.total && c === input.total) next.triviaPerfect += 1
          break
        }
        case 'wheel':
          next.wheelPlayed += 1
          if (input.won) next.wheelWins += 1
          break
        case 'dexle': {
          next.dexlePlayed += 1
          if (input.won) {
            next.dexleWins += 1
            next.dexleStreak += 1
            next.dexleMaxStreak = Math.max(next.dexleMaxStreak, next.dexleStreak)
            if (input.guesses != null) next.dexleBestGuesses = next.dexleBestGuesses == null ? input.guesses : Math.min(next.dexleBestGuesses, input.guesses)
          } else {
            next.dexleStreak = 0
          }
          break
        }
        case 'higher':
          next.higherPlayed += 1
          next.higherBestStreak = Math.max(next.higherBestStreak, streak)
          break
        case 'type':
          next.typePlayed += 1
          next.typeBestStreak = Math.max(next.typeBestStreak, streak)
          break
        case 'sprint':
          next.sprintPlayed += 1
          next.sprintBest = Math.max(next.sprintBest, input.score ?? 0)
          break
        case 'online':
          next.onlinePlayed += input.countGame ? 1 : 0
          break
        default:
          break
      }
      if (input.text) {
        next.history = [{ game: input.game, date: Date.now(), text: input.text, won: input.won, correct: input.correct, total: input.total }, ...prev.history].slice(0, 24)
      }
      return celebrateUnlocks(next)
    })
  }, [celebrateUnlocks])

  const toggleFavorite = useCallback((id: number) => {
    setStatsState((prev) => {
      const has = prev.favorites.includes(id)
      const favorites = has ? prev.favorites.filter((x) => x !== id) : [...prev.favorites, id]
      return celebrateUnlocks({ ...prev, favorites })
    })
  }, [celebrateUnlocks])

  const markViewed = useCallback((id: number) => {
    setStatsState((prev) => {
      if (prev.viewedDex.includes(id)) return prev
      const viewedDex = [...prev.viewedDex, id]
      return celebrateUnlocks({ ...prev, viewedDex })
    })
  }, [celebrateUnlocks])

  const toggleMastered = useCallback((id: number) => {
    setStatsState((prev) => {
      const has = prev.studyMastered.includes(id)
      const studyMastered = has ? prev.studyMastered.filter((x) => x !== id) : [...prev.studyMastered, id]
      return celebrateUnlocks({ ...prev, studyMastered })
    })
  }, [celebrateUnlocks])

  const resetProgress = useCallback(() => {
    setStatsState({ ...DEFAULT_STATS })
  }, [])

  const exportData = useCallback(() => {
    return JSON.stringify({ app: 'pokearena', version: 1, exportedAt: new Date().toISOString(), settings, profile, stats }, null, 2)
  }, [settings, profile, stats])

  const importData = useCallback((json: string): boolean => {
    try {
      const data = JSON.parse(json)
      if (!data || typeof data !== 'object') return false
      if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings })
      if (data.profile) setProfile({ ...profile, ...data.profile, avatar: normalizeAvatarId(data.profile.avatar ?? profile.avatar) })
      if (data.stats) setStatsState({ ...DEFAULT_STATS, ...data.stats })
      return true
    } catch {
      return false
    }
  }, [profile])

  /* ---------- Focus lock API ---------- */
  const broadcastLock = useCallback((l: FocusLock | null) => {
    try { bcRef.current?.postMessage({ type: 'lock', nonce: l?.nonce ?? null }) } catch { /* ignore */ }
  }, [])

  const acquireLock = useCallback((gameId: string, title: string) => {
    const now = Date.now()
    const existing = readLockRaw()
    if (existing && existing.owner !== tabId && existing.expiresAt > now) return // never steal another live tab's lock
    const l: FocusLock = { owner: tabId, gameId, title, startedAt: now, expiresAt: now + LOCK_TTL, nonce: randomId() }
    writeLockRaw(l)
    lockRef.current = l
    setLock(l)
    broadcastLock(l)
  }, [tabId, broadcastLock])

  const heartbeatLock = useCallback(() => {
    const cur = lockRef.current
    if (!cur || cur.owner !== tabId) return
    const next = { ...cur, expiresAt: Date.now() + LOCK_TTL }
    lockRef.current = next
    writeLockRaw(next)
  }, [tabId])

  const releaseLock = useCallback(() => {
    const cur = lockRef.current
    if (!cur) return
    if (cur.owner === tabId) {
      writeLockRaw(null)
      lockRef.current = null
      setLock(null)
      broadcastLock(null)
    }
  }, [tabId, broadcastLock])

  const isLockOwner = !!lock && lock.owner === tabId

  const xp = useMemo(() => {
    return stats.gamesPlayed * 12 + stats.totalCorrect * 3 + stats.totalQuestions * 1 + stats.wheelWins * 20 + stats.dexleWins * 15 + stats.viewedDex.length * 2 + stats.studyMastered.length * 2 + stats.favorites.length
  }, [stats])
  const level = Math.floor(Math.sqrt(xp / 45)) + 1
  const curThreshold = Math.pow(level - 1, 2) * 45
  const nextThreshold = Math.pow(level, 2) * 45
  const levelProgress = Math.max(0, Math.min(1, (xp - curThreshold) / Math.max(1, nextThreshold - curThreshold)))

  const value: AppStoreValue = {
    settings, updateSettings, resetSettings,
    profile, updateProfile,
    stats, recordResult, setStats, toggleFavorite, isFavorite: (id) => stats.favorites.includes(id), markViewed, toggleMastered,
    newAchievements, clearNewAchievements: () => setNewAchievements([]),
    xp, level, levelProgress, resetProgress, exportData, importData,
    tabId, lock, acquireLock, heartbeatLock, releaseLock, isLockOwner,
  }

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}

export function useApp(): AppStoreValue {
  const ctx = useContext(AppStoreContext)
  if (!ctx) throw new Error('useApp must be used inside AppStoreProvider')
  return ctx
}
