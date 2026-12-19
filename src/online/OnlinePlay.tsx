import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Ban, BookOpen, Brain, Check, CircleHelp, Clock, Crown, Disc3, Eye, EyeOff, Gamepad2, Globe2, Info, Layers,
  Lightbulb, ListChecks, Loader2, LogOut, Play, RotateCcw, ShieldAlert, Sparkles, Target, Timer, Trophy, Users, Volume2, Wifi, WifiOff, X, Zap,
} from 'lucide-react'
import type { CoreData, DetailsData, Pokemon } from '../data/types'
import { useData } from '../data/DataContext'
import { useApp, type Profile } from '../store/AppStore'
import type { OnlineRoomApi } from './useOnlineRoom'
import { buildOnlinePool } from './engine'
import type {
  OnlineGroup, OnlinePlayer, OnlineSettings, RoomPublicState, TriviaPublicSession, WheelGuessPublic, WheelPublicSession, WhosPublicSession,
} from './types'
import { GameShell } from '../components/GameShell'
import { Typeahead } from '../components/Typeahead'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { ClueIcon } from '../components/ClueIcon'
import { AvatarGlyph } from '../components/icons'
import { formatClock, formatDuration } from '../components/DurationField'
import { CLUE_BY_ID, type RevealedClue } from '../lib/wheelClues'
import { TRIVIA_CAT_BY_ID } from '../lib/triviaGen'
import { PLAYER_COLORS } from '../lib/constants'
import { findPokemon, genRoman, latestFlavor } from '../lib/pokemon'
import { fireConfetti, playCry, sfx, stopCry } from '../lib/audio'

const CAT_COLORS: Record<string, string> = {
  types: '#ff8a3d', battle: '#f87171', stats: '#60a5fa', evolution: '#a78bfa', lore: '#34d399',
  games: '#fbbf24', moves: '#22d3ee', cries: '#f472b6', silhouettes: '#c084fc',
}

function playerName(players: OnlinePlayer[], id: string | null | undefined): string {
  if (!id) return 'Someone'
  return players.find((p) => p.id === id)?.name || 'Player'
}

function initialOf(name: string): string {
  return (name || '?').trim().charAt(0).toUpperCase() || '?'
}

/* ------------------------------------------------------------------ */
/* Main                                                               */
/* ------------------------------------------------------------------ */

export function OnlinePlay({ api, profile }: { api: OnlineRoomApi; profile: Profile }) {
  const { core, details } = useData()
  const { settings, recordResult } = useApp()
  const room = api.room!
  const isHost = api.role === 'host'
  const myId = profile.playerId
  const group = room.groups.find((g) => g.playerIds.includes(myId)) || null
  const session = group ? room.sessions[group.id] : undefined
  const [now, setNow] = useState(Date.now())
  const offsetRef = useRef(0)
  const recordedRef = useRef(false)

  useEffect(() => {
    const iv = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(iv)
  }, [])

  // Approximate the host's clock so countdowns line up even when device clocks differ.
  useEffect(() => {
    if (!isHost && room.updatedAt) offsetRef.current = room.updatedAt - Date.now()
  }, [room.updatedAt, isHost])

  const tNow = now + offsetRef.current

  // Record one online-play credit per game session when it finishes.
  useEffect(() => {
    if (!session || !session.finished || recordedRef.current) return
    recordedRef.current = true
    const myScore = session.scores[myId] || 0
    const label = session.game === 'wheel' ? 'Wheel of Clues' : session.game === 'whos' ? 'Who’s That Pokémon?' : 'Trivia Blitz'
    try {
      sfx((session.winnerIds || []).includes(myId) ? 'win' : 'lose', settings)
      if ((session.winnerIds || []).includes(myId)) fireConfetti(settings, 'big')
    } catch { /* ignore */ }
    recordResult({ game: 'online', text: `Online ${label} · Room ${room.code} · ${myScore} pts`, countGame: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.finished])

  useEffect(() => () => { stopCry() }, [])

  const groupName = group?.name || ''
  const gameTitle = session?.game === 'wheel' ? 'Wheel of Clues' : session?.game === 'whos' ? 'Who’s That Pokémon?' : 'Trivia Blitz'

  if (!group || !session) {
    return (
      <GameShell
        gameId={`online-${room.code}`}
        title={`Online · Room ${room.code}`}
        icon={<Globe2 />}
        onExit={() => (isHost ? api.returnToLobby() : api.leaveRoom())}
        exitLabel={isHost ? 'Back to lobby' : 'Leave room'}
        meta={<span className="pill"><Users /> {room.players.length} in room</span>}
      >
        <div className="card card-pad finish-hero" style={{ maxWidth: 620, margin: '30px auto' }}>
          <div className="finish-burst"><Clock /></div>
          <div className="eyebrow">Game in progress</div>
          <h2 className="finish-title">You’re in the waiting room</h2>
          <p className="text-2" style={{ maxWidth: 460 }}>
            The room is mid-game right now, so you weren’t placed in a group yet. Hang tight — when the host returns everyone to the lobby, you’ll be included in the next game.
          </p>
          <div className="row wrap" style={{ justifyContent: 'center', marginTop: 16 }}>
            <button className="btn btn-secondary" onClick={() => (isHost ? api.returnToLobby() : api.leaveRoom())}><LogOut /> {isHost ? 'Back to lobby' : 'Leave room'}</button>
          </div>
        </div>
      </GameShell>
    )
  }

  const roundMeta = session.game === 'wheel'
    ? <span className="pill"><Disc3 /> Secret {session.round} · Clue {session.clues.length}</span>
    : session.game === 'whos'
      ? <span className="pill"><Eye /> Round {session.round}/{session.totalRounds}</span>
      : <span className="pill"><BookOpen /> Question {session.index + 1}/{session.total}</span>

  return (
    <GameShell
      gameId={`online-${room.code}`}
      title={`Online · ${gameTitle}`}
      icon={session.game === 'wheel' ? <Disc3 /> : session.game === 'whos' ? <Eye /> : <BookOpen />}
      onExit={() => { stopCry(); if (isHost) api.returnToLobby(); else api.leaveRoom() }}
      exitLabel={isHost ? 'Back to lobby' : 'Leave room'}
      meta={
        <>
          <span className="pill"><Globe2 /> Room <b className="mono">{room.code}</b></span>
          {room.groups.length > 1 && <span className="pill pill-accent"><Users /> {group.name}</span>}
          {!session.finished && roundMeta}
          <span className={`pill ${api.status === 'connected' ? 'pill-good' : 'pill-warn'}`}>
            {api.status === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />} {api.status === 'connected' ? api.broker : api.status}
          </span>
        </>
      }
    >
      {api.hostLost && (
        <div className="alert alert-bad">
          <ShieldAlert size={17} />
          <div style={{ flex: 1 }}><strong>Connection to the host was lost.</strong> The room may have been closed. You can stay in case it returns, or leave and rejoin with the room code.</div>
          <button className="btn btn-secondary btn-sm" onClick={() => api.leaveRoom()}>Leave room</button>
        </div>
      )}

      {isHost && room.groups.length > 1 && (
        <HostGroupStrip room={room} onAdvance={(gid) => api.advanceGroup(gid)} />
      )}

      {session.game === 'wheel' && (
        <WheelOnline
          session={session} group={group} players={room.players} meId={myId} isHost={isHost} now={tNow}
          core={core} details={details} roomSettings={room.settings} roomCode={room.code}
          onSubmit={(payload) => api.submitAction(payload)} onAdvance={() => api.advanceGroup(group.id)}
          onLobby={() => api.returnToLobby()} onLeave={() => api.leaveRoom()}
        />
      )}
      {session.game === 'whos' && (
        <WhosOnline
          session={session} group={group} players={room.players} meId={myId} isHost={isHost} now={tNow}
          core={core} details={details} roomSettings={room.settings} roomCode={room.code}
          onSubmit={(payload) => api.submitAction(payload)} onAdvance={() => api.advanceGroup(group.id)}
          onLobby={() => api.returnToLobby()} onLeave={() => api.leaveRoom()}
        />
      )}
      {session.game === 'trivia' && (
        <TriviaOnline
          session={session} group={group} players={room.players} meId={myId} isHost={isHost} now={tNow}
          core={core} details={details} roomSettings={room.settings} roomCode={room.code}
          onSubmit={(payload) => api.submitAction(payload)} onAdvance={() => api.advanceGroup(group.id)}
          onLobby={() => api.returnToLobby()} onLeave={() => api.leaveRoom()}
        />
      )}
    </GameShell>
  )
}

function HostGroupStrip({ room, onAdvance }: { room: RoomPublicState; onAdvance: (gid: string) => void }) {
  return (
    <div className="host-group-strip">
      <div className="row wrap" style={{ gap: 8, flex: 1 }}>
        <span className="pill pill-accent"><Crown size={12} /> Host controls</span>
        {room.groups.map((g) => {
          const s = room.sessions[g.id]
          const waiting = !!s && !s.finished && ((s.game === 'wheel' && (s.status === 'revealed' || s.status === 'roundOver')) || (s.game !== 'wheel' && s.status === 'revealed'))
          const label = !s ? 'No session' : s.finished ? 'Finished' : waiting ? 'Waiting to advance' : s.game === 'wheel' ? `Secret ${s.round} · clue ${s.clues.length}` : s.game === 'whos' ? `Round ${s.round}/${s.totalRounds}` : `Question ${s.index + 1}/${s.total}`
          return (
            <span key={g.id} className="pill">
              <strong>{g.name}</strong> · {g.playerIds.length}p · {label}
              {waiting && <button className="btn btn-primary btn-sm" style={{ marginLeft: 6, padding: '3px 8px' }} onClick={() => onAdvance(g.id)}>Next <ArrowRight size={12} /></button>}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function ScoreStrip({ group, players, scores, meId, max, suffix }: { group: OnlineGroup; players: OnlinePlayer[]; scores: Record<string, number>; meId: string; max?: number; suffix?: string }) {
  const members = group.playerIds.map((id) => players.find((p) => p.id === id)).filter(Boolean) as OnlinePlayer[]
  return (
    <div className="online-score-strip">
      {members.map((p) => (
        <div key={p.id} className={`online-score-chip ${p.id === meId ? 'me' : ''}`} style={{ ['--pc' as string]: p.color }}>
          <span className="online-score-avatar"><AvatarGlyph id={p.avatar} size={16} /></span>
          <div style={{ minWidth: 0 }}>
            <span className="online-score-name">{p.name}{p.id === meId ? ' (you)' : ''}{!p.online ? ' · away' : ''}</span>
            <span className="online-score-val mono">{scores[p.id] || 0}{max != null && <small>/{max}</small>}{suffix ? ` ${suffix}` : ''}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function TimeBar({ remainingMs, totalMs, label, hint }: { remainingMs: number; totalMs: number; label: string; hint?: string }) {
  if (totalMs <= 0) return null
  const remaining = Math.max(0, remainingMs)
  const secs = Math.ceil(remaining / 1000)
  const pct = Math.max(0, Math.min(1, remaining / totalMs))
  const urgent = secs <= 5
  return (
    <div className={`timer-strip ${urgent ? 'urgent' : ''}`} role="timer">
      <div className="row between" style={{ marginBottom: 6, gap: 10 }}>
        <span className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, color: urgent ? 'var(--bad)' : 'var(--text-2)' }}><Timer size={14} /> {label} {formatClock(remainingMs / 1000)}</span>
        <span className="muted" style={{ fontSize: 11.5 }}>{hint}</span>
      </div>
      <div className="timer-track"><i style={{ width: `${pct * 100}%`, background: urgent ? 'var(--bad)' : undefined }} /></div>
    </div>
  )
}

function ClueBoardOnline({
  clues, memoryMode, onToggleMemory, onPlayCry,
}: {
  clues: RevealedClue[]
  memoryMode: boolean
  /** Provided to the host only — lets them flip memory mode live during the round. */
  onToggleMemory?: () => void
  onPlayCry: (id: number) => void
}) {
  const { settings } = useApp()
  const latest = clues[clues.length - 1]
  if (!latest) return null
  const def = CLUE_BY_ID[latest.cat]
  const older = clues.slice(0, -1)
  const memory = memoryMode !== false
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
          <button className="btn btn-secondary" onClick={() => { playCry(latest.audioId as number, settings); onPlayCry(latest.audioId as number) }}><Volume2 /> Play cry</button>
        )}
      </div>
      <div className={`memory-bar ${memory ? 'on' : 'off'}`}>
        {memory ? <Brain size={15} /> : <ListChecks size={15} />}
        <span>
          {memory
            ? <><strong>Memory mode is ON</strong> — only the newest clue is shown{older.length > 0 ? `; ${older.length} earlier clue${older.length === 1 ? '' : 's'} hidden` : ''}. {onToggleMemory ? 'Turn it off to keep every previous clue on screen.' : 'The host can turn it off to show every previous clue.'}</>
            : <><strong>Memory mode is OFF</strong> — all {clues.length} clue{clues.length === 1 ? '' : 's'} {clues.length === 1 ? 'stays' : 'stay'} visible{older.length > 0 ? '; previous clues are listed below' : ''}.</>}
        </span>
        {onToggleMemory && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleMemory}>
            {memory ? <><ListChecks size={13} /> Show all previous clues</> : <><Brain size={13} /> Turn memory mode on</>}
          </button>
        )}
      </div>
      {!memory && older.length > 0 && (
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
        <span className="muted"><Lightbulb size={13} /> Every spin adds one more clue. When the wheel is exhausted it recycles categories — only a correct guess reveals the secret.</span>
      </div>
    </div>
  )
}

function OnlineResult({
  sessionKind, winnerIds, group, players, scores, meId, isHost, onLobby, onLeave, children, note,
}: {
  sessionKind: 'wheel' | 'whos' | 'trivia'
  winnerIds: string[]
  group: OnlineGroup
  players: OnlinePlayer[]
  scores: Record<string, number>
  meId: string
  isHost: boolean
  onLobby: () => void
  onLeave: () => void
  children?: React.ReactNode
  note?: string
}) {
  const members = group.playerIds.map((id) => players.find((p) => p.id === id)).filter(Boolean) as OnlinePlayer[]
  const sorted = [...members].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
  const winners = winnerIds.map((id) => members.find((p) => p.id === id)).filter(Boolean) as OnlinePlayer[]
  const iWon = winnerIds.includes(meId)
  const title = winners.length === 0 ? 'No winner this time' : winners.length === 1 ? `${winners[0].name} wins!` : `${winners.map((w) => w.name).join(' & ')} tie!`
  return (
    <div className="finish-wrap">
      <div className="card card-pad finish-hero">
        <div className="finish-burst"><Trophy /></div>
        <div className="eyebrow">{group.name} · {sessionKind === 'trivia' ? 'Final scores' : 'Final result'}</div>
        <h2 className="finish-title">{iWon ? `Victory is yours, ${winners[0]?.name || 'champion'}!` : title}</h2>
        {note && <p className="muted" style={{ maxWidth: 520 }}>{note}</p>}
        <div className="podium" style={{ marginTop: 16 }}>
          {sorted.map((p, i) => (
            <div key={p.id} className={`podium-row ${winnerIds.includes(p.id) ? 'win' : ''}`}>
              <span className="podium-rank">{i + 1}</span>
              <span className="lobby-avatar" style={{ width: 28, height: 28, borderColor: p.color, borderRadius: 9 }}><AvatarGlyph id={p.avatar} size={15} /></span>
              <strong>{p.name}{p.id === meId ? ' (you)' : ''}</strong>
              <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{scores[p.id] || 0} pts</span>
            </div>
          ))}
        </div>
        <div className="row wrap" style={{ justifyContent: 'center', marginTop: 18 }}>
          {isHost ? (
            <button className="btn btn-primary btn-lg" onClick={onLobby}><RotateCcw /> Back to lobby</button>
          ) : (
            <>
              <span className="pill pill-accent"><Sparkles /> Waiting for the host to return to the lobby…</span>
              <button className="btn btn-secondary btn-lg" onClick={onLeave}><LogOut /> Leave room</button>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Wheel of Clues — online                                             */
/* ------------------------------------------------------------------ */

/** Everyone's guesses for the current clue — only rendered after the guesses are revealed together. */
function WheelGuessRows({
  guesses, group, players, meId, clueNumber,
}: {
  guesses?: Record<string, WheelGuessPublic>
  group: OnlineGroup
  players: OnlinePlayer[]
  meId: string
  clueNumber: number
}) {
  const gmap = guesses || {}
  return (
    <div className="whos-guess-reveal">
      <div className="field-label" style={{ marginBottom: 6 }}><Eye size={13} /> Guesses for clue {clueNumber} — revealed together</div>
      <div className="whos-guess-list">
        {group.playerIds.map((pid) => {
          const p = players.find((x) => x.id === pid)
          if (!p) return null
          const g = gmap[pid]
          return (
            <div key={pid} className={`whos-guess-item ${g?.correct ? 'correct' : 'wrong'}`}>
              <span className="whos-guess-who">
                <span className="lobby-avatar" style={{ width: 26, height: 26, borderColor: p.color, borderRadius: 8 }}><AvatarGlyph id={p.avatar} size={14} /></span>
                <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
              </span>
              <span className="whos-guess-answer">
                {g ? (
                  <><PokemonImage id={g.pokemonId} style="pixel" className="review-thumb" decorative /><strong>{g.name}</strong></>
                ) : (
                  <span className="muted">No guess locked in</span>
                )}
              </span>
              <span className={`pill ${g?.correct ? 'pill-good' : g ? 'pill-bad' : ''}`}>
                {g?.correct ? <><Check size={11} /> +1 point</> : g ? <><X size={11} /> Not quite</> : <><Clock size={11} /> No guess</>}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function WheelOnline({
  session, group, players, meId, isHost, now, core, details, roomSettings, roomCode, onSubmit, onAdvance, onLobby, onLeave,
}: {
  session: WheelPublicSession
  group: OnlineGroup
  players: OnlinePlayer[]
  meId: string
  isHost: boolean
  now: number
  core: CoreData
  details: DetailsData
  roomSettings: OnlineSettings
  roomCode: string
  onSubmit: (payload: Record<string, unknown>) => void
  onAdvance: () => void
  onLobby: () => void
  onLeave: () => void
}) {
  const { settings } = useApp()
  const pool = useMemo(() => buildOnlinePool(core, { formMode: roomSettings.formMode, gens: roomSettings.gens }, group), [core, roomSettings.formMode, roomSettings.gens, group])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [submittedName, setSubmittedName] = useState('')
  const [shake, setShake] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const latest = session.clues[session.clues.length - 1]
  const locked = session.lockedIds.includes(meId)
  const clueKey = `${session.round}-${session.clues.length}`
  const stateSig = `${clueKey}-${session.status}-${session.lockedIds.join(',')}-${session.lastClueAt}`

  // New clue or new secret: clear local input / submitted label.
  useEffect(() => {
    setInput('')
    setError('')
    setPending(false)
    setSubmittedName('')
  }, [clueKey])

  // Status / lock changes: clear pending and focus the input when it's the player's turn to guess.
  useEffect(() => {
    setPending(false)
    setError('')
    if (session.status === 'active' && !session.lockedIds.includes(meId)) {
      window.setTimeout(() => inputRef.current?.focus(), 80)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateSig])

  // Try to play a freshly revealed cry clue.
  useEffect(() => {
    if (latest?.audioId && session.status === 'active') {
      const t = window.setTimeout(() => playCry(latest.audioId as number, settings), 280)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.audioId, session.clues.length, session.round])

  function submit(match: Pokemon | null, raw: string) {
    if (session.status !== 'active' || locked || pending) return
    if (!match) {
      setError(raw.trim() ? `“${raw.trim()}” isn’t a Pokémon in this game’s pool — check the spelling.` : 'Type a Pokémon name first.')
      setShake((s) => s + 1)
      return
    }
    setError('')
    setPending(true)
    setInput('')
    setSubmittedName(match.display)
    onSubmit({ kind: 'wheel_guess', text: match.display })
  }

  if (session.finished) {
    const secret = session.revealedPokemonId != null ? core.pokemon.find((p) => p.id === session.revealedPokemonId) : null
    const fl = secret ? latestFlavor(details, secret.speciesId) : null
    return (
      <OnlineResult sessionKind="wheel" winnerIds={session.winnerIds} group={group} players={players} scores={session.scores} meId={meId} isHost={isHost} onLobby={onLobby} onLeave={onLeave} note={`First to ${session.targetPoints} points takes the room.`}>
        {secret && (
          <div className="card card-pad clue-board">
            <div className="card-title" style={{ marginBottom: 2 }}><Sparkles /> Final secret Pokémon</div>
            <div className="roundover-main" style={{ marginTop: 0 }}>
              <div className="roundover-art"><PokemonImage pokemon={secret} className="reveal-art" loading="eager" alt={secret.display} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 className="reveal-name">{secret.display}</h3>
                <div className="row wrap" style={{ marginTop: 6 }}>{secret.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{secret.genus} · Gen {genRoman(secret.gen)}</div>
                {fl && <p className="reveal-flavor" style={{ marginTop: 8 }}>“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
              </div>
            </div>
            <WheelGuessRows guesses={session.guesses} group={group} players={players} meId={meId} clueNumber={session.clues.length} />
          </div>
        )}
      </OnlineResult>
    )
  }

  if (session.status === 'roundOver') {
    const secret = session.revealedPokemonId != null ? core.pokemon.find((p) => p.id === session.revealedPokemonId) : null
    const fl = secret ? latestFlavor(details, secret.speciesId) : null
    const winnerNames = session.roundWinnerIds.map((id) => playerName(players, id))
    const winnerLine = winnerNames.length === 1
      ? `${winnerNames[0]} caught it!`
      : winnerNames.length > 1
        ? `${winnerNames.slice(0, -1).join(', ')} & ${winnerNames[winnerNames.length - 1]} all caught it!`
        : 'Someone caught it!'
    const reasonText = session.revealReason === 'timeout' ? 'the guess timer ran out' : session.revealReason === 'host' ? 'the host revealed early' : 'everyone locked in'
    return (
      <div className="online-game">
        <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} max={session.targetPoints} />
        <div className="card card-pad wheel-roundover clue-board">
          <div className="reveal-banner good">
            <Check />
            <div>
              <strong>{winnerLine}</strong>
              <small>Secret round {session.round} · found on clue {session.clues.length} · {reasonText}</small>
            </div>
          </div>
          {secret && (
            <div className="roundover-main">
              <div className="roundover-art"><PokemonImage pokemon={secret} className="reveal-art" loading="eager" alt={secret.display} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>The secret Pokémon was</div>
                <h2 className="reveal-name">{secret.display}</h2>
                <div className="row wrap" style={{ marginTop: 6 }}>{secret.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{secret.genus} · Gen {genRoman(secret.gen)}</div>
                {fl && <p className="reveal-flavor" style={{ marginTop: 10 }}>“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
                <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => playCry(secret.id, settings)}><Volume2 /> Play cry</button>
                </div>
              </div>
            </div>
          )}
          <WheelGuessRows guesses={session.guesses} group={group} players={players} meId={meId} clueNumber={session.clues.length} />
          <div className="roundover-clues">
            {session.clues.map((c, i) => (
              <span key={i} className="clue-token" style={{ ['--clue-color' as string]: CLUE_BY_ID[c.cat].color }}><ClueIcon name={c.icon} size={12} /> Clue {i + 1}: {c.label} — <strong>{c.value}</strong></span>
            ))}
          </div>
          <div className="round-scores">
            {group.playerIds.map((pid) => {
              const p = players.find((x) => x.id === pid)
              if (!p) return null
              const won = session.roundWinnerIds.includes(pid)
              return (
                <div key={pid} className={`round-score-row ${won ? 'win' : ''}`}>
                  <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
                  <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
                  <span className="muted">{won ? '+1 point' : '—'}</span>
                  <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{session.scores[pid] || 0} / {session.targetPoints}</span>
                </div>
              )
            })}
          </div>
          <div className="online-wait-row">
            <span className="pill"><Clock size={12} /> {isHost ? 'Take your time — start a fresh secret when ready.' : 'Waiting for the host to start the next round…'}</span>
            {isHost ? (
              <button className="btn btn-primary btn-lg" onClick={onAdvance}>Next round <ArrowRight /></button>
            ) : <span className="muted" style={{ fontSize: 12.5 }}>Nothing auto-advances — the reveal stays until the host clicks Next round.</span>}
          </div>
        </div>
      </div>
    )
  }

  if (session.status === 'revealed') {
    const reasonText = session.revealReason === 'timeout' ? 'the guess timer ran out' : session.revealReason === 'host' ? 'the host revealed early' : 'everyone locked in'
    return (
      <div className="online-game">
        <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} max={session.targetPoints} />
        <div className="wheel-layout">
          <section className="wheel-panel">
            <div className="card card-pad online-wheel-side">
              <div className="online-wheel-illu"><Disc3 size={54} /></div>
              <div className="eyebrow" style={{ justifyContent: 'center', display: 'flex' }}>Secret still hidden · Clue {session.clues.length}</div>
              <div className="online-catch-list">
                {group.playerIds.map((pid) => {
                  const p = players.find((x) => x.id === pid)
                  if (!p) return null
                  const guessed = !!session.guesses?.[pid]
                  return (
                    <div key={pid} className="online-catch-row">
                      <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
                      <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
                      <span className={`pill ${guessed ? '' : 'pill-warn'}`} style={{ marginLeft: 'auto', fontSize: 10.5 }}>{guessed ? <><Check size={11} /> Guessed</> : <><Clock size={11} /> No guess</>}</span>
                    </div>
                  )
                })}
              </div>
              <div className="field-help">Nobody named the secret on this clue — it stays hidden. Both guesses reveal together, then the host spins another clue for the same Pokémon.</div>
            </div>
          </section>
          <section className="wheel-main">
            {session.clues.length > 0 && (
              <ClueBoardOnline
                clues={session.clues}
                memoryMode={session.memoryMode !== false}
                onToggleMemory={isHost ? () => onSubmit({ kind: 'wheel_memory', enabled: session.memoryMode === false }) : undefined}
                onPlayCry={() => { /* audio already handled in board */ }}
              />
            )}
            <div className="card card-pad clue-board wheel-miss-card">
              <div className="reveal-banner bad">
                <X />
                <div>
                  <strong>Nobody caught it on clue {session.clues.length}!</strong>
                  <small>Guesses revealed together because {reasonText} — the secret is still hidden.</small>
                </div>
              </div>
              <WheelGuessRows guesses={session.guesses} group={group} players={players} meId={meId} clueNumber={session.clues.length} />
              <div className="online-wait-row">
                <span className="pill"><Clock size={12} /> {isHost ? 'Spin another clue for the same secret when ready.' : 'Waiting for the host to spin the next clue…'}</span>
                {isHost ? (
                  <button className="btn btn-primary btn-lg" onClick={onAdvance}><Disc3 /> Next clue <ArrowRight /></button>
                ) : <span className="muted" style={{ fontSize: 12.5 }}>Nothing auto-advances — the host spins the next clue for the same Pokémon.</span>}
              </div>
            </div>
          </section>
        </div>
      </div>
    )
  }

  // status === 'active': current clue is live; each player locks one hidden guess.
  const clueTimerMs = session.clueTimer > 0 ? session.clueTimer * 1000 : 0
  const clueRemaining = clueTimerMs > 0 ? session.lastClueAt + clueTimerMs - now : 0
  const allLocked = group.playerIds.every((id) => session.lockedIds.includes(id))

  return (
    <div className="online-game">
      <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} max={session.targetPoints} />
      {clueTimerMs > 0 && <TimeBar remainingMs={clueRemaining} totalMs={clueTimerMs} label="Time to lock in a guess" hint={`${formatDuration(session.clueTimer)} per clue`} />}

      <div className="wheel-layout">
        <section className="wheel-panel">
          <div className="card card-pad online-wheel-side">
            <div className="online-wheel-illu"><Disc3 size={54} /></div>
            <div className="eyebrow" style={{ justifyContent: 'center', display: 'flex' }}>Secret round {session.round} · Clue {session.clues.length}</div>
            <div className="online-catch-list">
              {group.playerIds.map((pid) => {
                const p = players.find((x) => x.id === pid)
                if (!p) return null
                const done = session.lockedIds.includes(pid)
                return (
                  <div key={pid} className="online-catch-row">
                    <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
                    <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
                    <span className={`pill ${done ? 'pill-good' : ''}`} style={{ marginLeft: 'auto', fontSize: 10.5 }}>
                      {done ? <><Check size={11} /> Locked in</> : <><Clock size={11} /> Guessing…</>}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="field-help">One clue per round and one hidden guess per player. Nobody sees anyone else’s guess until every player has locked in (or the guess timer runs out) — then all guesses reveal together. Wrong guesses never eliminate anyone or reveal the secret.</div>
          </div>
        </section>

        <section className="wheel-main">
          {session.clues.length > 0 ? (
            <ClueBoardOnline
              clues={session.clues}
              memoryMode={session.memoryMode !== false}
              onToggleMemory={isHost ? () => onSubmit({ kind: 'wheel_memory', enabled: session.memoryMode === false }) : undefined}
              onPlayCry={() => { /* audio already handled in board */ }}
            />
          ) : (
            <div className="card card-pad wheel-awaiting">
              <div className="wheel-spinner-badge"><Disc3 size={26} /></div>
              <h2>The wheel is warming up…</h2>
              <p className="muted">Clues will appear here as soon as the host opens the round.</p>
            </div>
          )}

          {locked || pending ? (
            <div className="card card-pad wheel-guess-card online-locked-card">
              <div className="online-locked">
                <div className="trivia-explain-icon">{pending && !locked ? <Loader2 className="spin-icon" /> : <Check />}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{pending && !locked ? 'Locking in your guess…' : 'Guess locked in!'}</strong>
                  <p>
                    {pending && !locked
                      ? 'Sending your one hidden guess for this clue to the host.'
                      : <>{submittedName ? <>You guessed <b>{submittedName}</b>. </> : <>Your guess is locked in. </>}It stays hidden until everyone has guessed — then all guesses reveal together.</>}
                  </p>
                  <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
                    {group.playerIds.map((pid) => {
                      const p = players.find((x) => x.id === pid)
                      if (!p) return null
                      const done = session.lockedIds.includes(pid)
                      return <span key={pid} className={`pill ${done ? 'pill-good' : ''}`}>{done ? <Check size={11} /> : <Clock size={11} />} {p.name}{pid === meId ? ' (you)' : ''}</span>
                    })}
                  </div>
                  {isHost && !allLocked && (
                    <div className="online-wait-row" style={{ marginTop: 12 }}>
                      <span className="muted" style={{ fontSize: 12 }}>Host: wait for everyone, or reveal the guesses that are in now.</span>
                      <button className="btn btn-secondary" onClick={onAdvance}>Reveal guesses now <ArrowRight /></button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className={`card card-pad wheel-guess-card ${pending ? 'is-pending' : ''}`}>
              <div className="row wrap mb-2" style={{ gap: 8 }}>
                <span className="pill"><Target size={12} /> One hidden guess this clue</span>
                <span className="pill"><EyeOff size={12} /> Hidden until everyone’s in</span>
                <span className="pill pill-accent"><Trophy size={12} /> {Math.max(0, session.targetPoints - (session.scores[meId] || 0))} to win</span>
                {pending && <span className="pill pill-warn"><Loader2 size={12} className="spin-icon" /> Sending guess…</span>}
              </div>
              <div key={shake} className={shake ? 'shake' : ''}>
                <Typeahead
                  pool={pool}
                  value={input}
                  onChange={(v) => { setInput(v); if (error) setError('') }}
                  onSubmit={submit}
                  allowSuggestions={session.allowSuggestions}
                  size="lg"
                  placeholder="Who is the secret Pokémon?"
                  disabled={pending}
                  inputRef={inputRef}
                  hintText={session.allowSuggestions ? 'Suggestions only fill the box. Press Enter or click Lock in guess — one guess per clue, hidden until everyone has guessed.' : 'No suggestions in this room. Type the name, then press Enter or click Lock in guess — one guess per clue.'}
                />
              </div>
              {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
              <div className="row wrap mt-3" style={{ gap: 10 }}>
                <button className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 160 }} disabled={pending} onClick={() => submit(findPokemon(pool, input), input)}>
                  {pending ? <><Loader2 className="spin-icon" /> Locking in…</> : <><Target /> Lock in guess</>}
                </button>
              </div>
              {isHost && (
                <div className="online-wait-row" style={{ marginTop: 12 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Host can wait for everyone or reveal the guesses that are in now.</span>
                  <button className="btn btn-secondary" onClick={onAdvance}>Reveal guesses now <ArrowRight /></button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Who's That Pokémon — online                                         */
/* ------------------------------------------------------------------ */

function WhosOnline({
  session, group, players, meId, isHost, now, core, details, roomSettings, roomCode, onSubmit, onAdvance, onLobby, onLeave,
}: {
  session: WhosPublicSession
  group: OnlineGroup
  players: OnlinePlayer[]
  meId: string
  isHost: boolean
  now: number
  core: CoreData
  details: DetailsData
  roomSettings: OnlineSettings
  roomCode: string
  onSubmit: (payload: Record<string, unknown>) => void
  onAdvance: () => void
  onLobby: () => void
  onLeave: () => void
}) {
  const { settings } = useApp()
  const pool = useMemo(() => buildOnlinePool(core, { formMode: roomSettings.formMode, gens: roomSettings.gens }, group), [core, roomSettings.formMode, roomSettings.gens, group])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [submittedName, setSubmittedName] = useState('')
  const [shake, setShake] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const locked = session.lockedIds.includes(meId)
  const sig = `${session.round}-${session.status}-${session.lockedIds.join(',')}`
  const answer = session.revealedPokemonId != null ? core.pokemon.find((p) => p.id === session.revealedPokemonId) : null

  useEffect(() => {
    setPending(false)
    setError('')
    setInput('')
    if (session.status === 'answering' && !locked) window.setTimeout(() => inputRef.current?.focus(), 80)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  useEffect(() => {
    setSubmittedName('')
  }, [session.round])

  // Play cry on reveal (once per reveal).
  useEffect(() => {
    if (session.status === 'revealed' && session.revealedPokemonId != null) {
      const t = window.setTimeout(() => playCry(session.revealedPokemonId as number, settings), 260)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status, session.round])

  function submit(match: Pokemon | null, raw: string) {
    if (!match) {
      setError(raw.trim() ? `“${raw.trim()}” isn’t a Pokémon in this pool — check the spelling.` : 'Type a Pokémon name first.')
      setShake((s) => s + 1)
      return
    }
    setError('')
    setPending(true)
    setInput('')
    setSubmittedName(match.display)
    onSubmit({ kind: 'whos_guess', text: match.display })
  }

  if (session.finished) {
    const fl = answer ? latestFlavor(details, answer.speciesId) : null
    return (
      <OnlineResult sessionKind="whos" winnerIds={session.winnerIds} group={group} players={players} scores={session.scores} meId={meId} isHost={isHost} onLobby={onLobby} onLeave={onLeave} note={`${session.totalRounds} rounds of Who’s That Pokémon? — highest score wins.`}>
        {answer && (
          <div className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><Sparkles /> Last answer</div>
            <div className="roundover-main">
              <div className="roundover-art"><PokemonImage pokemon={answer} className="reveal-art" loading="eager" alt={answer.display} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 className="reveal-name">{answer.display}</h3>
                <div className="row wrap" style={{ marginTop: 6 }}>{answer.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}</div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{answer.genus} · Gen {genRoman(answer.gen)}</div>
                {fl && <p className="reveal-flavor" style={{ marginTop: 8 }}>“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
              </div>
            </div>
            <WhosGuessRows session={session} group={group} players={players} meId={meId} compact />
          </div>
        )}
      </OnlineResult>
    )
  }

  if (session.status === 'revealed' && answer) {
    const fl = latestFlavor(details, answer.speciesId)
    const winnerNames = session.roundWinnerIds.map((id) => playerName(players, id))
    const reasonText = session.revealReason === 'timeout' ? 'time ran out' : session.revealReason === 'host' ? 'host revealed early' : 'all guesses are in'
    const roundStage = session.mode === 'silhouette' ? (session.silhouetteColor ? 'type-colored silhouette' : 'pure-black silhouette') : 'original artwork'
    return (
      <div className="online-game">
        <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} suffix="correct" />
        <div className="reveal-layout">
          <div className="reveal-art-wrap"><PokemonImage pokemon={answer} className="reveal-art" loading="eager" alt={answer.display} /></div>
          <div className="card card-pad reveal-card">
            <div className={`reveal-banner ${winnerNames.length ? 'good' : 'bad'}`}>
              {winnerNames.length ? <Check /> : <X />}
              <div>
                <strong>
                  {winnerNames.length
                    ? `${winnerNames.join(' & ')} ${winnerNames.length > 1 ? 'both got it!' : 'got it!'}`
                    : session.revealReason === 'timeout' ? 'Time’s up — nobody got it!' : 'Nobody got it!'}
                </strong>
                <small>Round {session.round} of {session.totalRounds} · {roundStage} · {reasonText}</small>
              </div>
            </div>
            <div className="row wrap" style={{ alignItems: 'center' }}>
              <h2 className="reveal-name">{answer.display}</h2>
              {answer.types.map((t) => <TypeBadge key={t} type={t} size="lg" />)}
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{answer.genus} · Gen {genRoman(answer.gen)} · {answer.isLegendary ? 'Legendary' : answer.isMythical ? 'Mythical' : 'National Dex #' + String(answer.speciesId).padStart(4, '0')}</div>
            {fl && <p className="reveal-flavor">“{fl.text}”<span>— {fl.version} Pokédex</span></p>}
            <WhosGuessRows session={session} group={group} players={players} meId={meId} />
            <div className="online-wait-row">
              <span className="pill"><Clock size={12} /> {isHost ? 'Take your time — start the next round when ready.' : 'Waiting for the host to start the next round…'}</span>
              {isHost ? (
                <button className="btn btn-primary btn-lg" onClick={onAdvance}>Next round <ArrowRight /></button>
              ) : <span className="muted" style={{ fontSize: 12.5 }}>Nothing auto-advances — this reveal stays until the host clicks Next round.</span>}
            </div>
            <div className="round-scores">
              {group.playerIds.map((pid) => {
                const p = players.find((x) => x.id === pid)
                if (!p) return null
                const g = session.guesses?.[pid]
                return (
                  <div key={pid} className={`round-score-row ${session.roundWinnerIds.includes(pid) ? 'win' : ''}`}>
                    <span className="score-dot" style={{ ['--pc' as string]: p.color }} />
                    <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
                    <span className="muted">{session.roundWinnerIds.includes(pid) ? '+1 point' : g ? 'missed' : 'no answer'}</span>
                    <span className="mono" style={{ marginLeft: 'auto', fontWeight: 700 }}>{session.scores[pid] || 0}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const timeMs = session.timeLimit > 0 ? session.timeLimit * 1000 : 0
  const remaining = timeMs > 0 ? session.startedAt + timeMs - now : 0
  const sil = session.mode === 'silhouette'
  return (
    <div className="online-game">
      <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} suffix="correct" />
      {timeMs > 0 && <TimeBar remainingMs={remaining} totalMs={timeMs} label="Time to answer" hint={`${formatDuration(session.timeLimit)} round`} />}
      <div className="whos-play">
        <div className="whos-stage">
          <div className="whos-art-wrap">
            <PokemonImage
              id={session.imageId}
              silhouette={sil}
              silhouetteColor={sil && session.silhouetteColor}
              className="whos-art"
              loading="eager"
              alt={sil ? 'Mystery Pokémon silhouette' : 'Mystery Pokémon'}
            />
          </div>
          <div className="center" style={{ marginTop: 4 }}>
            {sil
              ? <span className="pill"><EyeOff /> {session.silhouetteColor ? 'Type-colored silhouette' : 'Pure-black silhouette'}</span>
              : <span className="pill"><Eye /> Original artwork</span>}
          </div>
        </div>
        <div className="whos-guess card card-pad">
          {locked || pending ? (
            <div className="online-locked">
              <div className="trivia-explain-icon"><Loader2 className={pending && !locked ? 'spin-icon' : ''} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{pending && !locked ? 'Locking in your guess…' : 'Guess locked in!'}</strong>
                <p>
                  {pending && !locked
                    ? 'Sending your guess to the host.'
                    : <>You guessed <b>{submittedName || 'your Pokémon'}</b>. Guesses stay hidden until everyone is done — then every guess and the answer reveal together.</>}
                </p>
                <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
                  {group.playerIds.map((pid) => {
                    const p = players.find((x) => x.id === pid)
                    if (!p) return null
                    const done = session.lockedIds.includes(pid)
                    return <span key={pid} className={`pill ${done ? 'pill-good' : ''}`}>{done ? <Check size={11} /> : <Clock size={11} />} {p.name}{pid === meId ? ' (you)' : ''}</span>
                  })}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="row wrap mb-2" style={{ gap: 8 }}>
                <span className="pill pill-accent"><Eye /> Name that Pokémon</span>
                <span className="pill"><Users /> {session.lockedIds.length}/{group.playerIds.length} answers in</span>
                <span className="pill"><Clock size={11} /> Reveal together when all are done</span>
              </div>
              <div key={shake} className={shake ? 'shake' : ''}>
                <Typeahead
                  pool={pool}
                  value={input}
                  onChange={(v) => { setInput(v); if (error) setError('') }}
                  onSubmit={submit}
                  allowSuggestions={session.allowSuggestions}
                  size="lg"
                  placeholder="Who’s that Pokémon?"
                  disabled={pending}
                  inputRef={inputRef}
                  hintText={session.allowSuggestions ? 'Suggestions only fill the box. Press Enter or click Lock in guess when ready — everyone gets one guess and all guesses reveal together.' : 'No suggestions in this room. Press Enter or click Lock in guess when ready — everyone gets one guess and all guesses reveal together.'}
                />
              </div>
              {error && <div className="alert alert-bad mt-2"><X size={15} /> {error}</div>}
              <button className="btn btn-primary btn-lg btn-block mt-3" disabled={pending} onClick={() => submit(findPokemon(pool, input), input)}>
                {pending ? <><Loader2 className="spin-icon" /> Sending…</> : <><Target /> Lock in guess</>}
              </button>
            </>
          )}
          {isHost && session.status === 'answering' && (
            <div className="online-wait-row">
              <span className="muted" style={{ fontSize: 12 }}>Host: guesses reveal automatically when everyone has answered (or time runs out). You can reveal early here.</span>
              <button className="btn btn-secondary" onClick={onAdvance}>Reveal guesses now <ArrowRight /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Revealed guesses for every player — only rendered after the round is revealed. */
function WhosGuessRows({ session, group, players, meId, compact = false }: { session: WhosPublicSession; group: OnlineGroup; players: OnlinePlayer[]; meId: string; compact?: boolean }) {
  const guesses = session.guesses || {}
  return (
    <div className={`whos-guess-reveal ${compact ? 'compact' : ''}`}>
      {!compact && <div className="field-label" style={{ marginBottom: 6 }}><Eye size={13} /> Everyone’s guesses</div>}
      <div className="whos-guess-list">
        {group.playerIds.map((pid) => {
          const p = players.find((x) => x.id === pid)
          if (!p) return null
          const g = guesses[pid]
          return (
            <div key={pid} className={`whos-guess-item ${g?.correct ? 'correct' : 'wrong'}`}>
              <span className="whos-guess-who">
                <span className="lobby-avatar" style={{ width: 26, height: 26, borderColor: p.color, borderRadius: 8 }}><AvatarGlyph id={p.avatar} size={14} /></span>
                <strong>{p.name}{pid === meId ? ' (you)' : ''}</strong>
              </span>
              <span className="whos-guess-answer">
                {g ? (
                  <><PokemonImage id={g.pokemonId} style="pixel" className="review-thumb" decorative /><strong>{g.name}</strong></>
                ) : (
                  <span className="muted">No guess submitted</span>
                )}
              </span>
              <span className={`pill ${g?.correct ? 'pill-good' : g ? 'pill-bad' : ''}`}>
                {g?.correct ? <><Check size={11} /> +1 point</> : g ? <><X size={11} /> Not quite</> : <><Clock size={11} /> No answer</>}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Trivia Blitz — online                                               */
/* ------------------------------------------------------------------ */

function TriviaOnline({
  session, group, players, meId, isHost, now, core, details, roomSettings, roomCode, onSubmit, onAdvance, onLobby, onLeave,
}: {
  session: TriviaPublicSession
  group: OnlineGroup
  players: OnlinePlayer[]
  meId: string
  isHost: boolean
  now: number
  core: CoreData
  details: DetailsData
  roomSettings: OnlineSettings
  roomCode: string
  onSubmit: (payload: Record<string, unknown>) => void
  onAdvance: () => void
  onLobby: () => void
  onLeave: () => void
}) {
  const { settings } = useApp()
  const q = session.question
  const [myChoice, setMyChoice] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const [shake, setShake] = useState(0)
  const question = q
  const cat = TRIVIA_CAT_BY_ID[question.category]
  const revealed = session.status === 'revealed'
  const reveal = session.reveal
  const myReveal = reveal?.answers[meId]
  const myAnswerSent = session.answeredIds.includes(meId)
  const canAnswer = !revealed && !myAnswerSent && !pending
  const timeMs = session.timeLimit > 0 ? session.timeLimit * 1000 : 0
  const remaining = timeMs > 0 ? session.startedAt + timeMs - now : 0

  useEffect(() => {
    setMyChoice(null)
    setPending(false)
  }, [question.id, session.index])

  // Auto-play cry questions when possible.
  useEffect(() => {
    if (!revealed && question.audio) {
      const t = window.setTimeout(() => playCry(question.audio!.id, settings), 280)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, question.audio?.id])

  // Play cry on silhouette reveals.
  useEffect(() => {
    if (revealed && question.category === 'silhouettes' && reveal?.subjectId != null) {
      const t = window.setTimeout(() => playCry(reveal.subjectId as number, settings), 280)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, question.id])

  function answer(i: number) {
    if (!canAnswer) return
    setMyChoice(i)
    setPending(true)
    onSubmit({ kind: 'trivia_answer', choice: i })
  }

  if (session.finished && revealed && reveal) {
    return (
      <OnlineResult sessionKind="trivia" winnerIds={session.winnerIds} group={group} players={players} scores={session.scores} meId={meId} isHost={isHost} onLobby={onLobby} onLeave={onLeave} note={`${session.total} questions of Trivia Blitz — fastest correct answers earn bonus points.`}>
        <div className="card card-pad">
          <div className="card-title" style={{ marginBottom: 10 }}><BookOpen /> Last question</div>
          <h3 style={{ fontSize: 18, marginBottom: 8 }}>{question.prompt}</h3>
          {question.quote && <blockquote className="trivia-quote">“{question.quote}”</blockquote>}
          <div className="trivia-options revealed">
            {question.options.map((opt, i) => (
              <div key={i} className={`trivia-option ${i === reveal.correctIndex ? 'correct' : myReveal?.choice === i ? 'wrong' : 'dim'}`} style={{ cursor: 'default' }}>
                <span className="option-letter">{['A', 'B', 'C', 'D'][i]}</span>
                <span className="option-text">{opt}</span>
                {i === reveal.correctIndex && <Check size={18} />}
              </div>
            ))}
          </div>
          <div className="trivia-explain good"><div className="trivia-explain-icon"><BookOpen /></div><div><p>{reveal.explanation}</p></div></div>
        </div>
      </OnlineResult>
    )
  }

  return (
    <div className="online-game">
      <ScoreStrip group={group} players={players} scores={session.scores} meId={meId} suffix="pts" />
      {!revealed && timeMs > 0 && <TimeBar remainingMs={remaining} totalMs={timeMs} label="Time to answer" hint={`${formatDuration(session.timeLimit)} per question`} />}

      <div className="trivia-card card card-pad">
        <div className="trivia-topline">
          <span className="trivia-cat" style={{ ['--clue-color' as string]: CAT_COLORS[question.category] }}><ClueIcon name={cat?.icon || 'Sparkles'} size={14} /> {cat?.label || question.category}</span>
          <span className={`pill ${question.difficulty === 'hard' ? 'pill-bad' : question.difficulty === 'medium' ? 'pill-warn' : 'pill-good'}`}>{question.difficulty}</span>
          <span className="pill"><Users /> {session.answeredIds.length}/{group.playerIds.length} answered</span>
          {!revealed && myAnswerSent && <span className="pill pill-accent"><Check size={12} /> Answer locked in</span>}
        </div>

        <h2 className="trivia-prompt">{question.prompt}</h2>
        {question.quote && <blockquote className="trivia-quote">“{question.quote}”</blockquote>}

        {question.image && (
          <div className="trivia-media">
            <div className="trivia-silhouette">
              <PokemonImage
                id={question.image.id}
                types={question.image.mode === 'silhouette' && !revealed ? ['ghost'] : undefined}
                silhouette={question.image.mode === 'silhouette' && !revealed}
                silhouetteColor={false}
                className="trivia-sil-art"
                loading="eager"
                alt={!revealed ? 'Mystery Pokémon silhouette' : 'Revealed Pokémon'}
              />
            </div>
            {revealed && (
              <div className="trivia-reveal-thumb"><PokemonImage id={question.image.id} style="pixel" className="review-thumb-lg" alt="" /></div>
            )}
          </div>
        )}

        {question.audio && (
          <div className="trivia-audio">
            <button className="btn btn-primary btn-lg" onClick={() => playCry(question.audio!.id, settings)}><Volume2 /> Play the cry</button>
            <span className="muted" style={{ fontSize: 13 }}>Listen closely, then choose the Pokémon it belongs to.</span>
          </div>
        )}

        <div className="trivia-options revealed" key={shake}>
          {question.options.map((opt, i) => {
            const isCorrect = revealed && reveal?.correctIndex === i
            const isMine = revealed ? myReveal?.choice === i : (myChoice === i)
            let cls = ''
            if (revealed) cls = isCorrect ? 'correct' : isMine ? 'wrong' : 'dim'
            else if (isMine) cls = 'chosen'
            return (
              <button key={i} type="button" className={`trivia-option ${cls}`} disabled={!canAnswer} onClick={() => answer(i)}>
                <span className="option-letter">{['A', 'B', 'C', 'D'][i]}</span>
                <span className="option-text">{opt}</span>
                {revealed && isCorrect && <Check size={18} />}
                {revealed && isMine && !isCorrect && <X size={18} />}
                {!revealed && isMine && <Loader2 size={16} className="spin-icon" />}
              </button>
            )
          })}
        </div>

        {!revealed && myAnswerSent && !reveal && (
          <div className="alert alert-info mt-2"><Clock size={15} /> Locked in{myChoice != null ? ` with ${['A', 'B', 'C', 'D'][myChoice]}` : ''}. Waiting for everyone else to answer — the host reveals the answer as soon as all answers are in or time runs out.</div>
        )}

        {revealed && reveal && (
          <>
            <div className={`trivia-explain ${myReveal?.correct ? 'good' : 'bad'}`}>
              <div className="trivia-explain-icon">{myReveal?.correct ? <Check /> : <BookOpen />}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>
                  {myReveal?.correct ? `Correct! +${myReveal.points} pts` : myReveal?.choice == null ? `You didn’t answer — the answer is ${question.options[reveal.correctIndex]}.` : `Not quite — the answer is ${question.options[reveal.correctIndex]}.`}
                </strong>
                <p>{reveal.explanation}</p>
                <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                  {group.playerIds.map((pid) => {
                    const p = players.find((x) => x.id === pid)
                    const a = reveal.answers[pid]
                    if (!p) return null
                    return (
                      <span key={pid} className={`pill ${a?.correct ? 'pill-good' : ''}`}>
                        {a?.correct ? <Check size={11} /> : a?.choice == null ? <Clock size={11} /> : <X size={11} />}
                        {p.name}{pid === meId ? ' (you)' : ''}{a?.correct ? ` +${a.points}` : a?.choice == null ? ' no answer' : ` chose ${['A', 'B', 'C', 'D'][a.choice]}`}
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="online-wait-row">
              <span className="pill"><Clock size={12} /> {isHost ? 'Take your time — start the next question when ready.' : 'Waiting for the host to start the next question…'}</span>
              {isHost ? (
                <button className="btn btn-primary btn-lg" onClick={onAdvance}>Next question <ArrowRight /></button>
              ) : <span className="muted" style={{ fontSize: 12.5 }}>Nothing auto-advances — this reveal stays until the host clicks Next question.</span>}
            </div>
          </>
        )}
      </div>

      <div className="trivia-progress-row">
        <div className="progress" style={{ flex: 1 }}><i style={{ width: `${((session.index + (revealed ? 1 : 0)) / session.total) * 100}%` }} /></div>
        <span className="muted mono" style={{ fontSize: 12 }}>{session.index + 1} / {session.total}</span>
      </div>
    </div>
  )
}

