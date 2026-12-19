import type { RevealedClue, ClueCategoryId } from '../lib/wheelClues'
import type { Pokemon } from '../data/types'
import type { TriviaCategory, TriviaDifficulty, TriviaLevel, TriviaQuestion } from '../lib/triviaGen'

export type OnlineGameType = 'wheel' | 'whos' | 'trivia'
export type ScopeMode = 'common' | 'gameless' | 'host'
export type SplitMode = 'together' | 'split'
export type OnlineFormMode = 'base' | 'battle' | 'all'

export interface OnlineWheelConfig {
  targetPoints: number
  catchLimit: number
  clueTimer: number // 0 = off
  clues: ClueCategoryId[]
  allowSuggestions: boolean
  /** ON (default) = only the newest clue is shown during a round; OFF = every previous clue stays visible. */
  memoryMode: boolean
}

export interface OnlineWhosConfig {
  rounds: number
  imageMode: 'color' | 'silhouette' | 'mixed'
  /** Tints silhouettes with the Pokémon's type colors (primary, or a blend of both for dual types). */
  silhouetteColor: boolean
  timeLimit: number // 0 = off
  allowSuggestions: boolean
}

export interface OnlineTriviaConfig {
  count: number
  categories: TriviaCategory[]
  difficulty: TriviaLevel
  timeLimit: number // 0 = off
}

export interface OnlineSettings {
  scopeMode: ScopeMode
  hostGames: number[]
  splitMode: SplitMode
  formMode: OnlineFormMode
  gens: number[]
  gameType: OnlineGameType
  wheel: OnlineWheelConfig
  whos: OnlineWhosConfig
  trivia: OnlineTriviaConfig
}

export interface OnlinePlayer {
  id: string
  name: string
  avatar: string
  color: string
  games: number[]
  isHost?: boolean
  online?: boolean
}

export interface ChatMessage {
  id: string
  from: string
  name: string
  color: string
  text: string
  ts: number
  system?: boolean
}

export interface OnlineGroup {
  id: string
  name: string
  playerIds: string[]
  commonGames: number[]
  scopeGames: number[]
  gamelessFallback?: boolean
}

export interface WheelGuessPublic {
  pokemonId: number
  name: string
  correct: boolean
}

/**
 * Online Wheel of Clues public session.
 * Flow per clue: status 'active' (players lock one hidden guess each) → guesses reveal together:
 *   - at least one correct → status 'roundOver' (secret + scores revealed; host clicks Next round)
 *   - nobody correct     → status 'revealed' (secret stays hidden; host clicks Next clue)
 */
export interface WheelPublicSession {
  game: 'wheel'
  groupId: string
  round: number
  status: 'active' | 'revealed' | 'roundOver'
  finished: boolean
  winnerIds: string[]
  targetPoints: number
  catchLimit: number
  /** Per-clue guess timer in seconds; 0 = off (waits for everyone or host reveal). */
  clueTimer: number
  allowSuggestions: boolean
  memoryMode: boolean
  scores: Record<string, number>
  activePlayerIds: string[]
  catchesLeft: Record<string, number>
  clues: RevealedClue[]
  lastClueAt: number
  roundWinnerIds: string[]
  roundLost: boolean
  revealedPokemonId: number | null
  nextAt: number | null
  /** Players who already locked in their one hidden guess for the current clue. */
  lockedIds: string[]
  /** Populated only after the current clue's guesses are revealed together. */
  guesses?: Record<string, WheelGuessPublic>
  revealReason?: 'all_guessed' | 'timeout' | 'host'
}

export interface WhosGuessPublic {
  pokemonId: number
  name: string
  correct: boolean
}

export interface WhosPublicSession {
  game: 'whos'
  groupId: string
  round: number
  totalRounds: number
  status: 'answering' | 'revealed'
  finished: boolean
  winnerIds: string[]
  scores: Record<string, number>
  mode: 'color' | 'silhouette'
  silhouetteColor: boolean
  allowSuggestions: boolean
  imageId: number
  startedAt: number
  timeLimit: number
  /** Players who have locked in an answer this round. Guesses themselves stay hidden until reveal. */
  lockedIds: string[]
  /** All players who guessed correctly this round (revealed together). */
  roundWinnerIds: string[]
  revealedPokemonId: number | null
  /** Public guesses, populated only once the round is revealed. Missing key = no answer. */
  guesses?: Record<string, WhosGuessPublic>
  revealReason?: 'all_answered' | 'timeout' | 'host'
  nextAt: number | null
}

export interface TriviaRevealAnswer {
  choice: number | null
  correct: boolean
  points: number
}

export interface TriviaPublicReveal {
  correctIndex: number
  explanation: string
  subjectId?: number
  answers: Record<string, TriviaRevealAnswer>
}

export interface TriviaPublicQuestion {
  id: string
  category: TriviaCategory
  difficulty: TriviaDifficulty
  prompt: string
  quote?: string
  options: string[]
  image?: { id: number; mode: 'silhouette' | 'art' }
  audio?: { id: number }
}

export interface TriviaPublicSession {
  game: 'trivia'
  groupId: string
  index: number
  total: number
  status: 'question' | 'revealed'
  finished: boolean
  winnerIds: string[]
  scores: Record<string, number>
  question: TriviaPublicQuestion
  startedAt: number
  timeLimit: number
  answeredIds: string[]
  reveal?: TriviaPublicReveal
  nextAt: number | null
}

export type PublicSession = WheelPublicSession | WhosPublicSession | TriviaPublicSession

export interface RoomPublicState {
  code: string
  hostId: string
  phase: 'lobby' | 'playing'
  players: OnlinePlayer[]
  chat: ChatMessage[]
  settings: OnlineSettings
  groups: OnlineGroup[]
  sessions: Record<string, PublicSession>
  version: number
  updatedAt: number
}

/* ---------------- Host-private session wrappers ---------------- */

export interface WheelHostSession {
  public: WheelPublicSession
  secretId: number
  usedClues: ClueCategoryId[]
  bannedClues: ClueCategoryId[]
  enabledClues: ClueCategoryId[]
  pool: Pokemon[]
  /** Hidden guesses collected while the current clue is active. Never published before reveal. */
  answers: Record<string, WheelGuessPublic>
}

export interface WhosHostSession {
  public: WhosPublicSession
  secretId: number
  imageMode: 'color' | 'silhouette' | 'mixed'
  pool: Pokemon[]
  /** Hidden guesses collected while the round is in the answering phase. */
  answers: Record<string, WhosGuessPublic>
}

export interface TriviaHostSession {
  public: TriviaPublicSession
  questions: TriviaQuestion[]
  answers: Record<string, { choice: number; correct: boolean; points: number }>
  subjectIds: (number | undefined)[]
}

export interface WireMessage {
  room: string
  from: string
  type: string
  payload?: Record<string, unknown>
  ts: number
}

export type HostSession = WheelHostSession | WhosHostSession | TriviaHostSession

export interface HostRoomState {
  code: string
  hostId: string
  phase: 'lobby' | 'playing'
  players: OnlinePlayer[]
  presence: Record<string, number>
  chat: ChatMessage[]
  settings: OnlineSettings
  groups: OnlineGroup[]
  sessions: Record<string, HostSession>
  createdAt: number
  updatedAt: number
  version: number
  lastPublishAt: number
}

export type NetRole = 'host' | 'client'
