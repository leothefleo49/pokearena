import type { CoreData, DetailsData, Pokemon } from '../data/types'
import { buildPool } from '../data/DataContext'
import { DEFAULT_AVATAR, normalizeAvatarId, PLAYER_COLORS } from '../lib/constants'
import { CLUE_BY_ID, DEFAULT_CLUE_IDS, buildClue, selectableClueIds, validClueIdsFor, type ClueCategoryId, type ClueContext } from '../lib/wheelClues'
import { TRIVIA_CATEGORIES, createTriviaContext, generateTriviaQuestions, publicQuestion, type TriviaCategory, type TriviaLevel } from '../lib/triviaGen'
import { findPokemon, randomOf } from '../lib/pokemon'
import type {
  ChatMessage, HostRoomState, HostSession, OnlineGameType, OnlineGroup, OnlinePlayer, OnlineSettings, OnlineFormMode,
  PublicSession, RoomPublicState, TriviaHostSession, TriviaPublicQuestion, TriviaPublicReveal, TriviaPublicSession,
  WheelGuessPublic, WheelHostSession, WheelPublicSession, WhosGuessPublic, WhosHostSession, WhosPublicSession, WireMessage,
} from './types'

export interface EngineData { core: CoreData; details: DetailsData }

let seq = 0
function uid(prefix = 'm'): string {
  seq = (seq + 1) % 1e6
  return `${prefix}${Math.random().toString(36).slice(2, 8)}${seq.toString(36)}`
}

function shuffleArr<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.round(n)))
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export function defaultOnlineSettings(): OnlineSettings {
  return {
    scopeMode: 'common',
    hostGames: [],
    splitMode: 'together',
    formMode: 'base',
    gens: [],
    gameType: 'wheel',
    wheel: {
      targetPoints: 3,
      catchLimit: 1,
      clueTimer: 0,
      clues: [...DEFAULT_CLUE_IDS],
      allowSuggestions: false,
      memoryMode: true,
    },
    whos: {
      rounds: 5,
      imageMode: 'mixed',
      silhouetteColor: false,
      timeLimit: 60,
      allowSuggestions: true,
    },
    trivia: {
      count: 8,
      categories: TRIVIA_CATEGORIES.map((c) => c.id),
      difficulty: 'challenger',
      timeLimit: 20,
    },
  }
}

export function sanitizeSettings(input: OnlineSettings, data: EngineData): OnlineSettings {
  const d = defaultOnlineSettings()
  const gameIds = new Set(data.core.games.map((g) => g.id))
  const scopeMode = input.scopeMode === 'gameless' || input.scopeMode === 'host' ? input.scopeMode : 'common'
  const splitMode = input.splitMode === 'split' ? 'split' : 'together'
  const formMode: OnlineFormMode = input.formMode === 'battle' || input.formMode === 'all' ? input.formMode : 'base'
  const gens = Array.from(new Set((Array.isArray(input.gens) ? input.gens : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 9))).sort((a, b) => a - b)
  const gameType: OnlineGameType = input.gameType === 'whos' || input.gameType === 'trivia' ? input.gameType : 'wheel'
  const hostGames = Array.from(new Set((input.hostGames || []).filter((n) => gameIds.has(n)))).sort((a, b) => a - b)
  const w = { ...d.wheel, ...(input.wheel || {}) }
  const wh = { ...d.whos, ...(input.whos || {}) }
  const tr = { ...d.trivia, ...(input.trivia || {}) }
  const clues = Array.from(new Set((Array.isArray(w.clues) ? w.clues : d.wheel.clues).filter((c) => !!CLUE_BY_ID[c]))) as ClueCategoryId[]
  const cats = Array.from(new Set((Array.isArray(tr.categories) ? tr.categories : d.trivia.categories).filter((c) => TRIVIA_CATEGORIES.some((x) => x.id === c)))) as TriviaCategory[]
  const catchLimit = [1, 2, 3, 99].includes(Number(w.catchLimit)) ? Number(w.catchLimit) : 1
  const levels: TriviaLevel[] = ['casual', 'challenger', 'master']
  const difficulty: TriviaLevel = levels.includes(tr.difficulty) ? tr.difficulty : 'challenger'
  return {
    scopeMode, splitMode, formMode, gens, gameType, hostGames,
    wheel: {
      targetPoints: clampInt(w.targetPoints, 1, 10, 3),
      catchLimit,
      clueTimer: clampInt(w.clueTimer, 0, 3600, 0),
      clues: clues.length ? clues : [...DEFAULT_CLUE_IDS],
      allowSuggestions: !!w.allowSuggestions,
      memoryMode: w.memoryMode !== false,
    },
    whos: {
      rounds: clampInt(wh.rounds, 3, 20, 5),
      imageMode: wh.imageMode === 'color' || wh.imageMode === 'silhouette' ? wh.imageMode : 'mixed',
      silhouetteColor: !!wh.silhouetteColor,
      timeLimit: clampInt(wh.timeLimit, 0, 3600, 60),
      allowSuggestions: !!wh.allowSuggestions,
    },
    trivia: {
      count: clampInt(tr.count, 3, 20, 8),
      categories: cats.length ? cats : TRIVIA_CATEGORIES.map((c) => c.id),
      difficulty,
      timeLimit: clampInt(tr.timeLimit, 0, 3600, 20),
    },
  }
}

/* ------------------------------------------------------------------ */
/* Groups                                                              */
/* ------------------------------------------------------------------ */

export function intersectGames(players: OnlinePlayer[], ids: string[]): number[] {
  const list = ids.map((id) => players.find((p) => p.id === id)).filter(Boolean) as OnlinePlayer[]
  if (!list.length) return []
  const first = new Set(list[0].games)
  for (let i = 1; i < list.length; i++) {
    const set = new Set(list[i].games)
    for (const g of Array.from(first)) if (!set.has(g)) first.delete(g)
  }
  return Array.from(first).sort((a, b) => a - b)
}

function smartSplit(players: OnlinePlayer[]): string[][] {
  const n = players.length
  if (n < 4) return [players.map((p) => p.id)]
  const cap = Math.ceil(n / 2)
  let best: { score: number; groups: string[][] } | null = null
  for (let trial = 0; trial < 320; trial++) {
    let order = shuffleArr(players)
    if (trial % 2 === 0) order = [...order].sort((a, b) => a.games.length - b.games.length)
    const groups: { ids: string[]; inter: Set<number> }[] = []
    for (const p of order) {
      const pGames = new Set(p.games)
      const candidates: { idx: number; inter: Set<number> }[] = []
      groups.forEach((g, idx) => {
        if (g.ids.length >= cap) return
        const inter = new Set<number>()
        for (const gid of g.inter) if (pGames.has(gid)) inter.add(gid)
        if (inter.size > 0) candidates.push({ idx, inter })
      })
      if (candidates.length) {
        candidates.sort((a, b) => groups[a.idx].ids.length - groups[b.idx].ids.length || b.inter.size - a.inter.size)
        const minSize = groups[candidates[0].idx].ids.length
        const bestCands = candidates.filter((c) => groups[c.idx].ids.length === minSize)
        const pick = bestCands[Math.floor(Math.random() * bestCands.length)]
        groups[pick.idx].ids.push(p.id)
        groups[pick.idx].inter = pick.inter
      } else {
        groups.push({ ids: [p.id], inter: new Set(p.games) })
      }
    }
    const multi = groups.filter((g) => g.ids.length >= 2)
    const covered = multi.reduce((s, g) => s + g.ids.length, 0)
    const sharedSum = multi.reduce((s, g) => s + g.inter.size, 0)
    const bal = multi.reduce((s, g) => s + Math.pow(g.ids.length - n / 2, 2), 0)
    const score = multi.length * 100000 + covered * 5000 + sharedSum * 20 - bal
    if (!best || score > best.score) best = { score, groups: groups.map((g) => g.ids) }
  }
  return best ? best.groups : [players.map((p) => p.id)]
}

function buildGroup(players: OnlinePlayer[], ids: string[], settings: OnlineSettings, idx: number, name?: string): OnlineGroup {
  const commonGames = intersectGames(players, ids)
  const scopeGames = settings.scopeMode === 'host' ? settings.hostGames : settings.scopeMode === 'gameless' ? [] : commonGames
  const gamelessFallback = settings.scopeMode === 'common' && commonGames.length === 0
  return { id: `g${idx + 1}`, name: name || `Group ${String.fromCharCode(65 + idx)}`, playerIds: ids, commonGames, scopeGames, gamelessFallback }
}

export function computeGroups(players: OnlinePlayer[], settings: OnlineSettings): OnlineGroup[] {
  if (!players.length) return []
  if (settings.splitMode === 'split' && players.length >= 4) {
    let rawGroups = smartSplit(players)
    if (!rawGroups.some((g) => g.length >= 2)) {
      // No pair shares a game: splitting into solo rooms isn't useful — play together in gameless style.
      rawGroups = [players.map((p) => p.id)]
    } else {
      // Merge leftover singletons into one gameless crew if there are 2+ of them.
      const multi = rawGroups.filter((g) => g.length >= 2)
      const singles = rawGroups.filter((g) => g.length === 1).flat()
      const merged = singles.length >= 2 ? [...multi, singles] : rawGroups
      rawGroups = merged
    }
    const idOrder = new Map(players.map((p, i) => [p.id, i]))
    rawGroups.sort((a, b) => b.length - a.length || (idOrder.get(a[0]) ?? 0) - (idOrder.get(b[0]) ?? 0))
    return rawGroups.map((ids, i) => buildGroup(players, ids, settings, i))
  }
  return [buildGroup(players, players.map((p) => p.id), settings, 0, 'Everyone')]
}

/* ------------------------------------------------------------------ */
/* Room creation + public snapshots                                    */
/* ------------------------------------------------------------------ */

function systemChat(text: string, now: number): ChatMessage {
  return { id: uid('c'), from: 'system', name: 'Room', color: 'var(--muted)', text, ts: now, system: true }
}

export function createHostRoom(code: string, hostId: string, profile: { name: string; avatar: string }, now: number): HostRoomState {
  const settings = defaultOnlineSettings()
  const host: OnlinePlayer = {
    id: hostId,
    name: (profile.name || 'Trainer').slice(0, 18),
    avatar: normalizeAvatarId(profile.avatar),
    color: PLAYER_COLORS[0],
    games: [],
    isHost: true,
  }
  const room: HostRoomState = {
    code, hostId, phase: 'lobby',
    players: [host], presence: { [hostId]: now },
    chat: [systemChat('Room created. Share the code or invite link with your friends!', now)],
    settings, groups: [], sessions: {},
    createdAt: now, updatedAt: now, version: 1, lastPublishAt: 0,
  }
  room.groups = computeGroups(room.players, room.settings)
  return room
}

export function toPublicState(room: HostRoomState, now: number): RoomPublicState {
  const groups = room.phase === 'lobby' ? computeGroups(room.players, room.settings) : room.groups
  const players: OnlinePlayer[] = room.players.map((p) => ({
    ...p,
    isHost: p.id === room.hostId,
    online: p.id === room.hostId || now - (room.presence[p.id] ?? 0) < 30000,
  }))
  const sessions: Record<string, PublicSession> = {}
  for (const [gid, s] of Object.entries(room.sessions)) sessions[gid] = s.public
  return {
    code: room.code, hostId: room.hostId, phase: room.phase, players, chat: room.chat,
    settings: room.settings, groups, sessions, version: room.version, updatedAt: room.updatedAt,
  }
}

export function findGroupForPlayer(room: { groups: OnlineGroup[] }, playerId: string): OnlineGroup | null {
  return room.groups.find((g) => g.playerIds.includes(playerId)) || null
}

function touch(room: HostRoomState, now: number, recompute = false): HostRoomState {
  return {
    ...room,
    groups: recompute && room.phase === 'lobby' ? computeGroups(room.players, room.settings) : room.groups,
    version: room.version + 1,
    updatedAt: now,
  }
}

function pushChat(room: HostRoomState, msg: Omit<ChatMessage, 'id'> & { id?: string }): ChatMessage[] {
  const c: ChatMessage = { ...msg, id: msg.id || uid('c') }
  return [...room.chat, c].slice(-60)
}

/* ------------------------------------------------------------------ */
/* Pools                                                               */
/* ------------------------------------------------------------------ */

export function buildOnlinePool(core: CoreData, settings: Pick<OnlineSettings, 'formMode' | 'gens'>, group: Pick<OnlineGroup, 'scopeGames'>): Pokemon[] {
  const games = group.scopeGames.length ? group.scopeGames : []
  const gens = settings.gens || []
  let pool = buildPool(core, { formMode: settings.formMode, games, gens })
  if (!pool.length && settings.formMode !== 'base') pool = buildPool(core, { formMode: 'base', games, gens })
  if (!pool.length && gens.length) pool = buildPool(core, { formMode: settings.formMode, games })
  if (!pool.length) pool = buildPool(core, { formMode: 'base', games })
  if (!pool.length) pool = buildPool(core, { formMode: 'base' })
  return pool
}

/* ------------------------------------------------------------------ */
/* Wheel of Clues — online                                             */
/* ------------------------------------------------------------------ */

function zeroScores(ids: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of ids) out[id] = 0
  return out
}

function topIds(scores: Record<string, number>, ids: string[]): string[] {
  const max = Math.max(0, ...ids.map((id) => scores[id] || 0))
  if (max <= 0) return []
  return ids.filter((id) => (scores[id] || 0) === max)
}

function nextSecret(pool: Pokemon[], avoidId?: number): Pokemon {
  if (pool.length <= 1) return pool[0]
  for (let i = 0; i < 20; i++) {
    const p = randomOf(pool)
    if (p.id !== avoidId) return p
  }
  return randomOf(pool)
}

/** Pick a secret Pokémon that has at least one usable clue on the current wheel. */
function pickWheelSecret(pool: Pokemon[], enabled: ClueCategoryId[], banned: ClueCategoryId[], avoidId: number | undefined, ctx: ClueContext): Pokemon {
  const active = enabled.filter((c) => !banned.includes(c))
  const base = pool.length > 1 && avoidId != null ? pool.filter((p) => p.id !== avoidId) : pool
  const source = base.length ? base : pool
  if (!active.length) return nextSecret(source, avoidId)
  const valid = source.filter((p) => validClueIdsFor(p, ctx, active).length > 0)
  return randomOf(valid.length ? valid : source)
}

function wheelStartRound(
  pool: Pokemon[], group: OnlineGroup, settings: OnlineSettings, data: EngineData, now: number,
  prev?: WheelHostSession,
): WheelHostSession {
  const cfg = settings.wheel
  const ids = group.playerIds
  const ctx: ClueContext = { core: data.core, details: data.details }
  const secret = pickWheelSecret(pool, cfg.clues, prev?.bannedClues || [], prev?.secretId, ctx)
  // Online Wheel of Clues has no elimination: every player gets one hidden guess per clue.
  const catchesLeft: Record<string, number> = {}
  for (const id of ids) catchesLeft[id] = 99
  const pub: WheelPublicSession = {
    game: 'wheel', groupId: group.id,
    round: prev ? prev.public.round + 1 : 1,
    status: 'active', finished: false, winnerIds: [],
    targetPoints: cfg.targetPoints, catchLimit: cfg.catchLimit, clueTimer: cfg.clueTimer,
    allowSuggestions: cfg.allowSuggestions, memoryMode: cfg.memoryMode !== false,
    scores: prev ? { ...prev.public.scores } : zeroScores(ids),
    activePlayerIds: [...ids], catchesLeft,
    clues: [], lastClueAt: now,
    roundWinnerIds: [], roundLost: false, revealedPokemonId: null, nextAt: null,
    lockedIds: [], guesses: undefined, revealReason: undefined,
  }
  const hs: WheelHostSession = {
    public: pub, secretId: secret.id, usedClues: [], bannedClues: prev?.bannedClues || [],
    enabledClues: cfg.clues, pool, answers: {},
  }
  return wheelAddClue(hs, group, data, now)
}

/** Add the next clue for the same secret and open a fresh one-guess-per-player phase. */
function wheelAddClue(hs: WheelHostSession, group: OnlineGroup, data: EngineData, now: number): WheelHostSession {
  const pub = hs.public
  if (pub.finished || pub.status === 'roundOver') return hs
  const ctx: ClueContext = { core: data.core, details: data.details }
  const secret = data.core.pokemon.find((p) => p.id === hs.secretId)
  if (!secret) return hs
  let usedClues = hs.usedClues
  let selectable = selectableClueIds(hs.enabledClues, hs.bannedClues, usedClues, secret, ctx)
  if (!selectable.length) {
    // The wheel never runs out and never gives up the answer: recycle categories and keep spinning.
    usedClues = []
    selectable = selectableClueIds(hs.enabledClues, hs.bannedClues, usedClues, secret, ctx)
  }
  if (!selectable.length) return hs
  // Avoid showing the exact same category twice in a row when recycling.
  const lastCat = pub.clues.length ? pub.clues[pub.clues.length - 1].cat : null
  const fresh = selectable.filter((c) => c !== lastCat)
  const cat = randomOf(fresh.length ? fresh : selectable)
  const clue = buildClue(cat, secret, ctx)
  if (!clue) return hs
  return {
    ...hs,
    usedClues: [...usedClues, cat],
    answers: {},
    public: {
      ...pub, status: 'active', clues: [...pub.clues, clue], lastClueAt: now,
      lockedIds: [], guesses: undefined, revealReason: undefined,
      revealedPokemonId: null, roundWinnerIds: [], roundLost: false, finished: false, winnerIds: [], nextAt: null,
    },
  }
}

/** Reveal every locked guess for this clue together, then score correct guesses. */
function wheelRevealGuesses(hs: WheelHostSession, group: OnlineGroup, reason: 'all_guessed' | 'timeout' | 'host', now: number): WheelHostSession {
  const pub = hs.public
  if (pub.status !== 'active') return hs
  const guesses: Record<string, WheelGuessPublic> = {}
  const roundWinnerIds: string[] = []
  const scores = { ...pub.scores }
  for (const pid of group.playerIds) {
    const answer = hs.answers[pid]
    if (!answer) continue
    guesses[pid] = answer
    if (answer.correct) {
      roundWinnerIds.push(pid)
      scores[pid] = (scores[pid] || 0) + 1
    }
  }
  if (roundWinnerIds.length > 0) {
    const reached = group.playerIds.filter((id) => (scores[id] || 0) >= pub.targetPoints)
    const finished = reached.length > 0
    return {
      ...hs, answers: {},
      public: {
        ...pub, scores, status: 'roundOver', roundWinnerIds, guesses, revealedPokemonId: hs.secretId,
        revealReason: reason, finished, winnerIds: finished ? reached : [], roundLost: false, nextAt: null,
      },
    }
  }
  // Nobody was right: both guesses become public together, but the secret stays hidden.
  return {
    ...hs, answers: {},
    public: {
      ...pub, status: 'revealed', roundWinnerIds: [], guesses, revealedPokemonId: null,
      revealReason: reason, finished: false, winnerIds: [], roundLost: false, nextAt: null,
    },
  }
}

function wheelApplyGuess(hs: WheelHostSession, group: OnlineGroup, playerId: string, text: string, now: number): WheelHostSession {
  const pub = hs.public
  if (pub.status !== 'active' || pub.finished) return hs
  if (!group.playerIds.includes(playerId) || pub.lockedIds.includes(playerId)) return hs
  const match = findPokemon(hs.pool, text)
  if (!match) return hs
  const answer: WheelGuessPublic = { pokemonId: match.id, name: match.display, correct: match.id === hs.secretId }
  const answers = { ...hs.answers, [playerId]: answer }
  const lockedIds = [...pub.lockedIds, playerId]
  const updated: WheelHostSession = { ...hs, answers, public: { ...pub, lockedIds } }
  // Guesses stay hidden until every player has locked in — then reveal all together.
  if (group.playerIds.every((id) => lockedIds.includes(id))) {
    return wheelRevealGuesses(updated, group, 'all_guessed', now)
  }
  return updated
}

function wheelTick(hs: WheelHostSession, group: OnlineGroup, data: EngineData, now: number, _offline: Set<string>): WheelHostSession {
  const pub = hs.public
  // Reveals and round results wait for the host's Next clue / Next round button — nothing auto-advances.
  if (pub.status !== 'active') return hs
  if (pub.clueTimer > 0 && now - pub.lastClueAt >= pub.clueTimer * 1000) {
    // Per-clue guess timer ran out: reveal whoever locked in; missing players count as no guess.
    return wheelRevealGuesses(hs, group, 'timeout', now)
  }
  return hs
}

// Rebuild settings-like object from a running wheel session (for starting the next round).
function settingsFromWheel(hs: WheelHostSession): OnlineSettings {
  const d = defaultOnlineSettings()
  const p = hs.public
  return {
    ...d,
    wheel: {
      targetPoints: p.targetPoints, catchLimit: p.catchLimit, clueTimer: p.clueTimer, clues: hs.enabledClues,
      allowSuggestions: p.allowSuggestions, memoryMode: p.memoryMode !== false,
    },
  }
}

function wheelNextRound(hs: WheelHostSession, group: OnlineGroup, data: EngineData, now: number): WheelHostSession {
  return wheelStartRound(hs.pool, group, settingsFromWheel(hs), data, now, hs)
}

/* ------------------------------------------------------------------ */
/* Who's That Pokémon — online                                         */
/* ------------------------------------------------------------------ */

function pickWhosMode(mode: 'color' | 'silhouette' | 'mixed'): 'color' | 'silhouette' {
  if (mode === 'mixed') return Math.random() < 0.5 ? 'color' : 'silhouette'
  return mode
}

function whosStartRound(pool: Pokemon[], group: OnlineGroup, settings: OnlineSettings, now: number, prev?: WhosHostSession): WhosHostSession {
  const cfg = settings.whos
  const ids = group.playerIds
  const secret = nextSecret(pool, prev?.secretId)
  const pub: WhosPublicSession = {
    game: 'whos', groupId: group.id, round: prev ? prev.public.round + 1 : 1,
    totalRounds: prev ? prev.public.totalRounds : cfg.rounds,
    status: 'answering', finished: false, winnerIds: [],
    scores: prev ? { ...prev.public.scores } : zeroScores(ids),
    mode: pickWhosMode(prev ? prev.imageMode : cfg.imageMode),
    silhouetteColor: prev ? prev.public.silhouetteColor : cfg.silhouetteColor,
    allowSuggestions: prev ? prev.public.allowSuggestions : cfg.allowSuggestions,
    imageId: secret.id, startedAt: now, timeLimit: prev ? prev.public.timeLimit : cfg.timeLimit,
    lockedIds: [], roundWinnerIds: [], revealedPokemonId: null, guesses: undefined, revealReason: undefined, nextAt: null,
  }
  return { public: pub, secretId: secret.id, imageMode: prev ? prev.imageMode : cfg.imageMode, pool, answers: {} }
}

/** Reveal every locked guess at once, award a point to each correct player, then wait for the next round. */
function whosReveal(hs: WhosHostSession, group: OnlineGroup, reason: 'all_answered' | 'timeout' | 'host', now: number): WhosHostSession {
  const pub = hs.public
  const scores = { ...pub.scores }
  const guesses: Record<string, WhosGuessPublic> = {}
  const roundWinnerIds: string[] = []
  for (const [pid, answer] of Object.entries(hs.answers)) {
    if (!group.playerIds.includes(pid)) continue
    guesses[pid] = answer
    if (answer.correct) {
      roundWinnerIds.push(pid)
      scores[pid] = (scores[pid] || 0) + 1
    }
  }
  const isLast = pub.round >= pub.totalRounds
  return {
    ...hs, answers: {},
    public: {
      ...pub, scores, status: 'revealed', roundWinnerIds, guesses, revealedPokemonId: hs.secretId,
      revealReason: reason, finished: isLast, winnerIds: isLast ? topIds(scores, group.playerIds) : [],
      nextAt: null,
    },
  }
}

function whosApplyGuess(hs: WhosHostSession, group: OnlineGroup, playerId: string, text: string, _now: number): WhosHostSession {
  const pub = hs.public
  if (pub.status !== 'answering' || pub.finished) return hs
  if (!group.playerIds.includes(playerId) || pub.lockedIds.includes(playerId)) return hs
  const match = findPokemon(hs.pool, text)
  if (!match) return hs
  const answer: WhosGuessPublic = { pokemonId: match.id, name: match.display, correct: match.id === hs.secretId }
  const answers = { ...hs.answers, [playerId]: answer }
  const lockedIds = [...pub.lockedIds, playerId]
  const updated: WhosHostSession = { ...hs, answers, public: { ...pub, lockedIds } }
  // Do not reveal yet — everyone gets to answer. Reveal together when all players are in.
  if (group.playerIds.every((id) => lockedIds.includes(id))) {
    return whosReveal(updated, group, 'all_answered', _now)
  }
  return updated
}

function whosTick(hs: WhosHostSession, group: OnlineGroup, now: number, offline: Set<string>): WhosHostSession {
  const pub = hs.public
  // Revealed rounds wait for the host's Next round button; nothing auto-advances.
  if (pub.status === 'revealed') return hs
  if (pub.timeLimit > 0 && now - pub.startedAt >= pub.timeLimit * 1000) {
    return whosReveal(hs, group, 'timeout', now)
  }
  const eligible = group.playerIds.filter((id) => !offline.has(id))
  if (eligible.length === 0 || eligible.every((id) => pub.lockedIds.includes(id))) {
    return whosReveal(hs, group, 'all_answered', now)
  }
  return hs
}

function settingsFromWhos(hs: WhosHostSession): OnlineSettings {
  const d = defaultOnlineSettings(); const p = hs.public
  return {
    ...d,
    whos: {
      rounds: p.totalRounds, imageMode: hs.imageMode, silhouetteColor: p.silhouetteColor,
      timeLimit: p.timeLimit, allowSuggestions: p.allowSuggestions,
    },
  }
}

/* ------------------------------------------------------------------ */
/* Trivia Blitz — online                                               */
/* ------------------------------------------------------------------ */

function buildTriviaQuestions(pool: Pokemon[], settings: OnlineSettings, data: EngineData) {
  const cfg = settings.trivia
  let qs = generateTriviaQuestions(createTriviaContext(data.core, data.details, pool), cfg.count, cfg.categories, cfg.difficulty)
  if (!qs.length) {
    qs = generateTriviaQuestions(createTriviaContext(data.core, data.details, pool), cfg.count, TRIVIA_CATEGORIES.map((c) => c.id), 'challenger')
  }
  if (!qs.length) {
    const fallbackPool = buildPool(data.core, { formMode: 'base' })
    qs = generateTriviaQuestions(createTriviaContext(data.core, data.details, fallbackPool), cfg.count, TRIVIA_CATEGORIES.map((c) => c.id), 'challenger')
  }
  return qs
}

function triviaCreate(pool: Pokemon[], group: OnlineGroup, settings: OnlineSettings, data: EngineData, now: number): TriviaHostSession | null {
  const cfg = settings.trivia
  const qs = buildTriviaQuestions(pool, settings, data)
  if (!qs.length) return null
  const ids = group.playerIds
  const q = qs[0]
  const pub: TriviaPublicSession = {
    game: 'trivia', groupId: group.id, index: 0, total: qs.length, status: 'question', finished: false, winnerIds: [],
    scores: zeroScores(ids), question: publicQuestion(q) as TriviaPublicQuestion,
    startedAt: now, timeLimit: cfg.timeLimit, answeredIds: [], nextAt: null,
  }
  return { public: pub, questions: qs, answers: {}, subjectIds: qs.map((x) => x.subjectId) }
}

function triviaFinalizeReveal(hs: TriviaHostSession, group: OnlineGroup, now: number): TriviaHostSession {
  const pub = hs.public
  const q = hs.questions[pub.index]
  if (!q) return hs
  const scores = { ...pub.scores }
  const revealAnswers: TriviaPublicReveal['answers'] = {}
  for (const pid of group.playerIds) {
    const a = hs.answers[pid]
    if (a) {
      revealAnswers[pid] = { choice: a.choice, correct: a.correct, points: a.points }
      scores[pid] = (scores[pid] || 0) + a.points
    } else {
      revealAnswers[pid] = { choice: null, correct: false, points: 0 }
    }
  }
  const reveal: TriviaPublicReveal = {
    correctIndex: q.correctIndex, explanation: q.explanation, subjectId: q.subjectId, answers: revealAnswers,
  }
  const isLast = pub.index >= pub.total - 1
  return {
    ...hs, answers: {},
    public: {
      ...pub, scores, status: 'revealed', reveal, answeredIds: [...group.playerIds],
      finished: isLast, winnerIds: isLast ? topIds(scores, group.playerIds) : [],
      nextAt: null,
    },
  }
}

function triviaNextQuestion(hs: TriviaHostSession, now: number): TriviaHostSession {
  const pub = hs.public
  const nextIndex = pub.index + 1
  const q = hs.questions[nextIndex]
  if (!q) return hs
  return {
    ...hs, answers: {},
    public: {
      ...pub, index: nextIndex, status: 'question', question: publicQuestion(q) as TriviaPublicQuestion,
      startedAt: now, answeredIds: [], reveal: undefined, nextAt: null, finished: false, winnerIds: [],
    },
  }
}

function triviaApplyAnswer(hs: TriviaHostSession, group: OnlineGroup, playerId: string, payload: Record<string, unknown>, now: number): TriviaHostSession {
  const pub = hs.public
  if (pub.status !== 'question' || pub.finished) return hs
  if (!group.playerIds.includes(playerId) || pub.answeredIds.includes(playerId)) return hs
  const q = hs.questions[pub.index]
  if (!q) return hs
  const choice = Number(payload.choice)
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return hs
  const correct = choice === q.correctIndex
  let points = 0
  if (correct) {
    const elapsed = Math.max(0, now - pub.startedAt)
    const speed = pub.timeLimit > 0 ? Math.max(0, Math.min(1, 1 - elapsed / (pub.timeLimit * 1000))) : 0
    points = 100 + Math.round(speed * 50)
  }
  const answers = { ...hs.answers, [playerId]: { choice, correct, points } }
  const answeredIds = [...pub.answeredIds, playerId]
  const updated: TriviaHostSession = { ...hs, answers, public: { ...pub, answeredIds } }
  if (group.playerIds.every((id) => answeredIds.includes(id))) return triviaFinalizeReveal(updated, group, now)
  return updated
}

function triviaTick(hs: TriviaHostSession, group: OnlineGroup, now: number, offline: Set<string>): TriviaHostSession {
  const pub = hs.public
  // Revealed questions wait for the host's Next question button; nothing auto-advances.
  if (pub.status === 'revealed') return hs
  if (pub.timeLimit > 0 && now - pub.startedAt >= pub.timeLimit * 1000) return triviaFinalizeReveal(hs, group, now)
  const eligible = group.playerIds.filter((id) => !offline.has(id))
  if (eligible.length === 0) return triviaFinalizeReveal(hs, group, now)
  if (eligible.every((id) => pub.answeredIds.includes(id))) return triviaFinalizeReveal(hs, group, now)
  return hs
}

/* ------------------------------------------------------------------ */
/* Host session dispatch                                               */
/* ------------------------------------------------------------------ */

function createSessionForGroup(group: OnlineGroup, settings: OnlineSettings, data: EngineData, now: number): HostSession | null {
  const pool = buildOnlinePool(data.core, settings, group)
  if (!pool.length) return null
  if (settings.gameType === 'wheel') return wheelStartRound(pool, group, settings, data, now)
  if (settings.gameType === 'whos') return whosStartRound(pool, group, settings, now)
  return triviaCreate(pool, group, settings, data, now)
}

function isWheelSession(s: HostSession): s is WheelHostSession { return s.public.game === 'wheel' }
function isWhosSession(s: HostSession): s is WhosHostSession { return s.public.game === 'whos' }
function isTriviaSession(s: HostSession): s is TriviaHostSession { return s.public.game === 'trivia' }

function tickSession(s: HostSession, group: OnlineGroup, data: EngineData, now: number, offline: Set<string>): HostSession {
  if (s.public.finished) return s
  if (isWheelSession(s)) return wheelTick(s, group, data, now, offline)
  if (isWhosSession(s)) return whosTick(s, group, now, offline)
  if (isTriviaSession(s)) return triviaTick(s, group, now, offline)
  return s
}

function advanceSession(s: HostSession, group: OnlineGroup, data: EngineData, now: number): HostSession {
  if (isWheelSession(s)) {
    if (s.public.finished) return s
    // Host button: active → reveal guesses early; revealed (all wrong) → next clue for same secret; roundOver → new secret.
    if (s.public.status === 'active') return wheelRevealGuesses(s, group, 'host', now)
    if (s.public.status === 'revealed') return wheelAddClue(s, group, data, now)
    if (s.public.status === 'roundOver') return wheelNextRound(s, group, data, now)
    return s
  }
  if (isWhosSession(s)) {
    // Host can reveal early during the answering phase, then advance after a reveal.
    if (s.public.status === 'answering' && !s.public.finished) return whosReveal(s, group, 'host', now)
    if (s.public.status === 'revealed' && !s.public.finished) return whosStartRound(s.pool, group, settingsFromWhos(s), now, s)
    return s
  }
  if (isTriviaSession(s)) {
    if (s.public.status === 'revealed' && !s.public.finished) return triviaNextQuestion(s, now)
  }
  return s
}

/* ------------------------------------------------------------------ */
/* Incoming client messages                                            */
/* ------------------------------------------------------------------ */

export function hostHandleMessage(room: HostRoomState, msg: WireMessage, data: EngineData, now: number): HostRoomState {
  const from = String(msg.from || '')
  if (!from) return room
  const payload = (msg.payload || {}) as Record<string, unknown>
  const known = room.players.find((p) => p.id === from)
  let presence = room.presence
  if (known || (msg.type === 'join' && room.phase === 'lobby') || msg.type === 'join') {
    presence = { ...room.presence, [from]: now }
  }

  // Pure ping: refresh presence without bumping the version (host hook may republish state).
  if (msg.type === 'ping') {
    if (!known) return room.phase === 'lobby' ? room : room
    if (presence[from] === now) return room
    return { ...room, presence }
  }

  if (msg.type === 'join') {
    const gameIds = new Set(data.core.games.map((g) => g.id))
    const incomingGames = Array.isArray(payload.games) ? (payload.games as unknown[]).map(Number).filter((n) => gameIds.has(n)) : []
    const name = String(payload.name || known?.name || 'Trainer').trim().slice(0, 18) || 'Trainer'
    const avatar = normalizeAvatarId(payload.avatar || known?.avatar || DEFAULT_AVATAR)
    let players = room.players
    let chat = room.chat
    if (known) {
      const updatedKnown: OnlinePlayer = { ...known, name, avatar, games: room.phase === 'lobby' && incomingGames.length ? sortedUnique(incomingGames) : known.games }
      players = players.map((p) => (p.id === from ? updatedKnown : p))
    } else {
      // New joiner — during a live game they wait in the lobby list until the host returns to the lobby.
      const colorsUsed = new Set(players.map((p) => p.color))
      const freeColor = PLAYER_COLORS.find((c) => !colorsUsed.has(c)) || PLAYER_COLORS[players.length % PLAYER_COLORS.length]
      const np: OnlinePlayer = { id: from, name, avatar, color: freeColor, games: sortedUnique(incomingGames), isHost: false }
      players = [...players, np]
      chat = pushChat(room, { ...systemChat(`${name} joined the room.`, now) })
    }
    const changed = !known || players.some((p) => { const o = room.players.find((x) => x.id === p.id); return !o || o.name !== p.name || o.avatar !== p.avatar || o.games.join(',') !== p.games.join(',') })
    const shouldTouch = changed || room.phase === 'playing'
    const next: HostRoomState = { ...room, players, chat, presence, groups: room.phase === 'lobby' ? computeGroups(players, room.settings) : room.groups }
    return shouldTouch ? { ...next, version: room.version + 1, updatedAt: now } : next
  }

  if (!known) return room
  const player = known

  if (msg.type === 'games') {
    if (room.phase !== 'lobby') return { ...room, presence }
    const gameIds = new Set(data.core.games.map((g) => g.id))
    const incoming = Array.isArray(payload.games) ? (payload.games as unknown[]).map(Number).filter((n) => gameIds.has(n)) : []
    const games = sortedUnique(incoming)
    if (games.join(',') === player.games.join(',')) return { ...room, presence }
    const players = room.players.map((p) => (p.id === player.id ? { ...p, games } : p))
    return touch({ ...room, players, presence }, now, true)
  }

  if (msg.type === 'chat') {
    const text = String(payload.text || '').replace(/\s+/g, ' ').trim().slice(0, 280)
    if (!text) return { ...room, presence }
    return touch({ ...room, presence, chat: pushChat(room, { from: player.id, name: player.name, color: player.color, text, ts: now }) }, now)
  }

  if (msg.type === 'leave') {
    if (room.phase === 'lobby') {
      const players = room.players.filter((p) => p.id !== player.id)
      const pres = { ...presence }; delete pres[player.id]
      return touch({ ...room, players, presence: pres, chat: pushChat(room, { ...systemChat(`${player.name} left the room.`, now) }) }, now, true)
    }
    return { ...room, presence: { ...presence, [player.id]: 0 }, updatedAt: now, version: room.version + 1 }
  }

  if (msg.type === 'action') {
    if (room.phase !== 'playing') return { ...room, presence }
    const group = findGroupForPlayer(room, player.id)
    if (!group) return { ...room, presence }
    const session = room.sessions[group.id]
    if (!session) return { ...room, presence }
    let updated: HostSession = session
    const kind = String(payload.kind || '')
    if (isWheelSession(session) && kind === 'wheel_guess') {
      updated = wheelApplyGuess(session, group, player.id, String(payload.text || ''), now)
    } else if (isWheelSession(session) && kind === 'wheel_memory') {
      // Host-only live switch between memory mode and full clue history.
      if (player.id === room.hostId) {
        const memoryMode = payload.enabled !== undefined ? !!payload.enabled : !session.public.memoryMode
        if (memoryMode !== session.public.memoryMode) {
          updated = { ...session, public: { ...session.public, memoryMode } }
        }
      }
    } else if (isWhosSession(session) && kind === 'whos_guess') {
      updated = whosApplyGuess(session, group, player.id, String(payload.text || ''), now)
    } else if (isTriviaSession(session) && kind === 'trivia_answer') {
      updated = triviaApplyAnswer(session, group, player.id, payload, now)
    }
    if (updated === session) return { ...room, presence }
    // Keep the lobby setting in sync when the host flips memory mode during a Wheel round.
    const settings = isWheelSession(updated) && kind === 'wheel_memory' && player.id === room.hostId
      ? { ...room.settings, wheel: { ...room.settings.wheel, memoryMode: updated.public.memoryMode } }
      : room.settings
    return { ...room, presence, settings, sessions: { ...room.sessions, [group.id]: updated }, version: room.version + 1, updatedAt: now }
  }

  return { ...room, presence }
}

function sortedUnique(nums: number[]): number[] {
  return Array.from(new Set(nums)).sort((a, b) => a - b)
}

/* ------------------------------------------------------------------ */
/* Host-only controls                                                  */
/* ------------------------------------------------------------------ */

export function hostSetSettings(room: HostRoomState, settings: OnlineSettings, data: EngineData, now: number): HostRoomState {
  if (room.phase !== 'lobby') return room
  const clean = sanitizeSettings(settings, data)
  return touch({ ...room, settings: clean }, now, true)
}

export function hostStartGame(room: HostRoomState, data: EngineData, now: number): HostRoomState {
  if (room.phase !== 'lobby') return room
  const settings = sanitizeSettings(room.settings, data)
  // Wheel of Clues can be played solo online; Who's That? and Trivia need at least two players.
  const minPlayers = settings.gameType === 'wheel' ? 1 : 2
  if (room.players.length < minPlayers) return room
  const groups = computeGroups(room.players, settings)
  const sessions: Record<string, HostSession> = {}
  for (const g of groups) {
    const s = createSessionForGroup(g, settings, data, now)
    if (s) sessions[g.id] = s
  }
  if (!Object.keys(sessions).length) return room
  return {
    ...room, phase: 'playing', settings, groups, sessions,
    version: room.version + 1, updatedAt: now, lastPublishAt: 0,
  }
}

export function hostReturnToLobby(room: HostRoomState, now: number): HostRoomState {
  const groups = computeGroups(room.players, room.settings)
  return touch({
    ...room, phase: 'lobby', sessions: {}, groups,
    chat: pushChat(room, { ...systemChat('Back in the lobby — ready for another game.', now) }),
  }, now, false)
}

export function hostAdvance(room: HostRoomState, groupId: string, data: EngineData, now: number): HostRoomState {
  if (room.phase !== 'playing') return room
  const group = room.groups.find((g) => g.id === groupId)
  const session = room.sessions[groupId]
  if (!group || !session) return room
  const updated = advanceSession(session, group, data, now)
  if (updated === session) return room
  return { ...room, sessions: { ...room.sessions, [groupId]: updated }, version: room.version + 1, updatedAt: now }
}

export function hostTick(room: HostRoomState, data: EngineData, now: number): HostRoomState {
  if (room.phase === 'lobby') {
    // Lobby members are never auto-kicked: people often switch browser tabs while waiting.
    // They can leave explicitly, or the host can still see who is currently online/away.
    return room
  }
  const offline = new Set<string>()
  for (const p of room.players) {
    if (p.id === room.hostId) continue
    if (now - (room.presence[p.id] ?? 0) > 30000) offline.add(p.id)
  }
  let changed = false
  const sessions = { ...room.sessions }
  for (const [gid, session] of Object.entries(room.sessions)) {
    const group = room.groups.find((g) => g.id === gid)
    if (!group) continue
    const updated = tickSession(session, group, data, now, offline)
    if (updated !== session) {
      sessions[gid] = updated
      changed = true
    }
  }
  if (!changed) return room
  return { ...room, sessions, version: room.version + 1, updatedAt: now }
}

/** Legacy host helper: advances a Wheel group exactly like hostAdvance (reveal → next clue → next round). */
export function hostSpinClue(room: HostRoomState, groupId: string, data: EngineData, now: number): HostRoomState {
  if (room.phase !== 'playing') return room
  const group = room.groups.find((g) => g.id === groupId)
  const session = room.sessions[groupId]
  if (!group || !session || !isWheelSession(session) || session.public.finished) return room
  const updated = advanceSession(session, group, data, now)
  if (updated === session) return room
  return { ...room, sessions: { ...room.sessions, [groupId]: updated }, version: room.version + 1, updatedAt: now }
}

export function markPublished(room: HostRoomState, now: number): HostRoomState {
  return { ...room, lastPublishAt: now }
}

export { uid as makeId, type ClueCategoryId }
