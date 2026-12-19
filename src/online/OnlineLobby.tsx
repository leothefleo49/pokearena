import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Brain, Check, Copy, Crown, Disc3, Eye, EyeOff, Gamepad2, Globe2, Link2, ListChecks, LogOut, MessageCircle,
  Play, Send, Settings2, ShieldAlert, SlidersHorizontal, Sparkles, Target, Timer, Trophy, Users, Wand2, Wifi, WifiOff, Zap,
} from 'lucide-react'
import type { CoreData } from '../data/types'
import { useData } from '../data/DataContext'
import type { Profile } from '../store/AppStore'
import type { OnlineRoomApi } from './useOnlineRoom'
import { intersectGames } from './engine'
import type { OnlineGameType, OnlineSettings, OnlineGroup, ScopeMode } from './types'
import { CLUE_DEFS, DEFAULT_CLUE_IDS } from '../lib/wheelClues'
import { TRIVIA_CATEGORIES, type TriviaCategory, type TriviaLevel } from '../lib/triviaGen'
import { ClueIcon } from '../components/ClueIcon'
import { AvatarGlyph } from '../components/icons'
import { GameKeyButton } from '../components/GameKey'
import { Segmented, ToggleRow } from '../components/Toggle'
import { DurationField, formatDuration } from '../components/DurationField'
import { ImageModePicker } from '../components/ImageModePicker'
import { PresetPicker } from '../components/SetupPresets'

const GAME_CARDS: { id: OnlineGameType; title: string; shortTitle: string; shortDesc: string; desc: string; icon: React.ReactNode; tone: string }[] = [
  { id: 'wheel', title: 'Secret Pokémon: Wheel of Clues', shortTitle: 'Wheel of Clues', shortDesc: 'One clue, one hidden guess each.', desc: 'One clue per round and one hidden guess per player — all guesses reveal together once everyone has locked in.', icon: <Disc3 />, tone: '#c084fc' },
  { id: 'whos', title: 'Who’s That Pokémon?', shortTitle: 'Who’s That?', shortDesc: 'Everyone guesses at once, reveals together.', desc: 'Everyone locks in one hidden guess at once — guesses and the answer reveal together when all are done.', icon: <Eye />, tone: '#38bdf8' },
  { id: 'trivia', title: 'Trivia Blitz', shortTitle: 'Trivia Blitz', shortDesc: 'Same questions, fastest correct wins.', desc: 'Everyone answers the same generated questions — fastest correct answers score more.', icon: <Brain />, tone: '#fbbf24' },
]

const TRIVIA_DIFF_LABEL: Record<string, string> = { casual: 'Casual', challenger: 'Mixed', master: 'Master' }

function whosStageText(w: OnlineSettings['whos']): string {
  if (w.imageMode === 'color') return 'Original artwork (full-color)'
  if (w.imageMode === 'silhouette') return w.silhouetteColor ? 'Type-colored silhouettes' : 'Pure-black silhouettes'
  return w.silhouetteColor ? 'Mixed rounds — Original or type-colored silhouettes' : 'Mixed rounds — Original or pure-black silhouettes'
}

interface GameRulesInfo { name: string; stage?: string; facts: string[]; bullets: string[] }

function gameRulesInfo(s: OnlineSettings): GameRulesInfo {
  if (s.gameType === 'wheel') {
    const w = s.wheel
    return {
      name: 'Secret Pokémon: Wheel of Clues',
      facts: [
        `First to ${w.targetPoints} point${w.targetPoints === 1 ? '' : 's'}`,
        '1 clue per round · 1 hidden guess each',
        w.clueTimer ? `${formatDuration(w.clueTimer)} guess timer per clue` : 'No guess timer',
        `${w.clues.length} of ${CLUE_DEFS.length} clue categories`,
        w.memoryMode ? 'Memory mode ON — newest clue only' : 'Memory mode OFF — all clues shown',
        w.allowSuggestions ? 'Spelling suggestions on' : 'Spelling suggestions off',
      ],
      bullets: [
        'Each round shows one new clue. Every player gets one hidden guess for that clue — no re-guessing the same clue.',
        'Nobody sees anyone else’s guess until every player has locked in (or the guess timer runs out). Then all guesses for that clue reveal together.',
        'If nobody is right, nobody is eliminated and the secret stays hidden: the host clicks Next clue for another clue about the same Pokémon.',
        'A correct guess scores +1 and reveals the secret. When someone reaches the target score the game ends; otherwise the host clicks Next round for a fresh secret.',
        w.memoryMode
          ? 'Memory mode is ON: only the newest clue stays on screen during a clue, so remember earlier clues. The host can turn it off live to show every previous clue.'
          : 'Memory mode is OFF: every previous clue stays visible in a clear numbered “All previous clues” list during the clue.',
        'Reveal screens never auto-advance — they wait for the host to click Next clue or Next round.',
      ],
    }
  }
  if (s.gameType === 'whos') {
    const w = s.whos
    return {
      name: 'Who’s That Pokémon?',
      stage: whosStageText(w),
      facts: [
        `${w.rounds} rounds`,
        whosStageText(w),
        w.timeLimit ? `${formatDuration(w.timeLimit)} round timer` : 'No round timer',
        w.allowSuggestions ? 'Spelling suggestions on' : 'Spelling suggestions off',
      ],
      bullets: [
        'Everyone answers at the same time with one hidden guess per round.',
        w.timeLimit ? 'The round reveals as soon as every player has locked in, or when the timer runs out.' : 'The round reveals as soon as every player has locked in a guess.',
        'All guesses and the answer reveal together; each correct guesser scores +1 point.',
        'Highest total after the final round wins. The host clicks Next round after each reveal.',
      ],
    }
  }
  const t = s.trivia
  return {
    name: 'Trivia Blitz',
    facts: [
      `${t.count} questions`,
      `${TRIVIA_DIFF_LABEL[t.difficulty] || t.difficulty} difficulty`,
      `${t.categories.length} of ${TRIVIA_CATEGORIES.length} categories`,
      t.timeLimit ? `${formatDuration(t.timeLimit)} per question` : 'No question timer',
    ],
    bullets: [
      'Everyone answers the same multiple-choice question at the same time.',
      t.timeLimit ? 'A question reveals once every player has answered or its timer runs out.' : 'A question reveals once every player has answered.',
      'Correct answers score points — faster answers score more.',
      'The host clicks Next question after each reveal; the highest total wins.',
    ],
  }
}

interface OnlinePresetDef {
  id: string
  title: string
  desc: string
  icon: React.ReactNode
  wheel?: Partial<OnlineSettings['wheel']>
  whos?: Partial<OnlineSettings['whos']>
  trivia?: Partial<OnlineSettings['trivia']>
}

const ALL_TRIVIA_CATEGORIES: TriviaCategory[] = TRIVIA_CATEGORIES.map((c) => c.id)

const WHEEL_PRESETS: OnlinePresetDef[] = [
  {
    id: 'classic', title: 'Classic', icon: <Trophy size={15} />,
    desc: 'First to 3 · 1 clue per round · 1 hidden guess each, revealed together · classic categories',
    wheel: { targetPoints: 3, clueTimer: 0, clues: [...DEFAULT_CLUE_IDS], allowSuggestions: false },
  },
  {
    id: 'timed', title: 'Timed guesses', icon: <Timer size={15} />,
    desc: 'First to 5 · 30-second guess timer per clue · 1 hidden guess each · classic categories',
    wheel: { targetPoints: 5, clueTimer: 30, clues: [...DEFAULT_CLUE_IDS], allowSuggestions: false },
  },
  {
    id: 'marathon', title: 'Marathon', icon: <Sparkles size={15} />,
    desc: 'First to 7 · 30-second guess timer per clue · 1 hidden guess each · all 27 categories · suggestions on',
    wheel: { targetPoints: 7, clueTimer: 30, clues: CLUE_DEFS.map((c) => c.id), allowSuggestions: true },
  },
]

const WHOS_PRESETS: OnlinePresetDef[] = [
  {
    id: 'classic', title: 'Classic', icon: <Eye size={15} />,
    desc: '5 rounds · mixed rounds (Original or pure-black silhouettes) · 60s timer · suggestions on',
    whos: { rounds: 5, imageMode: 'mixed', silhouetteColor: false, timeLimit: 60, allowSuggestions: true },
  },
  {
    id: 'original', title: 'Original only', icon: <Sparkles size={15} />,
    desc: '5 rounds · full-color original artwork every round · 60s timer · suggestions on',
    whos: { rounds: 5, imageMode: 'color', silhouetteColor: false, timeLimit: 60, allowSuggestions: true },
  },
  {
    id: 'blitz', title: 'Silhouette blitz', icon: <EyeOff size={15} />,
    desc: '7 rounds · type-colored silhouettes · 30s timer · suggestions on',
    whos: { rounds: 7, imageMode: 'silhouette', silhouetteColor: true, timeLimit: 30, allowSuggestions: true },
  },
  {
    id: 'chill', title: 'Chill', icon: <Users size={15} />,
    desc: '5 rounds · mixed rounds with type-colored silhouettes · no timer · suggestions on',
    whos: { rounds: 5, imageMode: 'mixed', silhouetteColor: true, timeLimit: 0, allowSuggestions: true },
  },
]

const TRIVIA_PRESETS: OnlinePresetDef[] = [
  {
    id: 'casual', title: 'Casual', icon: <Sparkles size={15} />,
    desc: '8 questions · casual difficulty · every category · 30s per question',
    trivia: { count: 8, difficulty: 'casual', categories: [...ALL_TRIVIA_CATEGORIES], timeLimit: 30 },
  },
  {
    id: 'challenger', title: 'Challenger', icon: <Trophy size={15} />,
    desc: '8 questions · mixed difficulty · every category · 20s per question',
    trivia: { count: 8, difficulty: 'challenger', categories: [...ALL_TRIVIA_CATEGORIES], timeLimit: 20 },
  },
  {
    id: 'master', title: 'Master', icon: <Brain size={15} />,
    desc: '10 questions · master difficulty · every category · 20s per question',
    trivia: { count: 10, difficulty: 'master', categories: [...ALL_TRIVIA_CATEGORIES], timeLimit: 20 },
  },
  {
    id: 'relaxed', title: 'Relaxed', icon: <Timer size={15} />,
    desc: '8 questions · casual difficulty · every category · no timer',
    trivia: { count: 8, difficulty: 'casual', categories: [...ALL_TRIVIA_CATEGORIES], timeLimit: 0 },
  },
]

function presetsForGame(type: OnlineGameType): OnlinePresetDef[] {
  return type === 'wheel' ? WHEEL_PRESETS : type === 'whos' ? WHOS_PRESETS : TRIVIA_PRESETS
}

function sameRuleValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    const sa = a.map(String).slice().sort()
    const sb = b.map(String).slice().sort()
    return sa.every((v, i) => v === sb[i])
  }
  return a === b
}

function activeOnlinePreset(settings: OnlineSettings): OnlinePresetDef | null {
  const cur = (settings.gameType === 'wheel' ? settings.wheel : settings.gameType === 'whos' ? settings.whos : settings.trivia) as unknown as Record<string, unknown>
  for (const preset of presetsForGame(settings.gameType)) {
    const apply = (settings.gameType === 'wheel' ? preset.wheel : settings.gameType === 'whos' ? preset.whos : preset.trivia) as unknown as Record<string, unknown> | undefined
    if (apply && Object.entries(apply).every(([k, v]) => sameRuleValue(cur[k], v))) return preset
  }
  return null
}

function RuleSummary({ settings }: { settings: OnlineSettings }) {
  const info = gameRulesInfo(settings)
  return (
    <div className="rules-summary">
      <div className="rules-facts">
        {info.facts.map((f) => <span key={f} className="pill">{f}</span>)}
      </div>
      <ul className="rules-bullets">
        {info.bullets.map((b) => <li key={b}><Check size={13} /> <span>{b}</span></li>)}
      </ul>
    </div>
  )
}

export function OnlineLobby({ api, profile }: { api: OnlineRoomApi; profile: Profile }) {
  const { core } = useData()
  const room = api.room!
  const isHost = api.role === 'host'
  const [chatText, setChatText] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [setupMode, setSetupMode] = useState<'quick' | 'custom'>('quick')
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  const inviteLink = `${window.location.origin}/online?room=${room.code}`
  const allCommon = useMemo(() => intersectGames(room.players, room.players.map((p) => p.id)), [room.players])
  const groups = room.groups
  const activePreset = activeOnlinePreset(room.settings)
  const presetList = presetsForGame(room.settings.gameType)
  const rulesInfo = gameRulesInfo(room.settings)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [room.chat.length])

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(null), 2000)
    return () => window.clearTimeout(t)
  }, [copied])

  const copy = async (what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(what === 'code' ? room.code : inviteLink)
      setCopied(what)
    } catch { /* ignore */ }
  }

  const update = (patch: Partial<OnlineSettings>) => api.updateSettings({ ...room.settings, ...patch })
  const updateWheel = (patch: Partial<OnlineSettings['wheel']>) => update({ wheel: { ...room.settings.wheel, ...patch } })
  const updateWhos = (patch: Partial<OnlineSettings['whos']>) => update({ whos: { ...room.settings.whos, ...patch } })
  const updateTrivia = (patch: Partial<OnlineSettings['trivia']>) => update({ trivia: { ...room.settings.trivia, ...patch } })
  const applyPreset = (id: string) => {
    const preset = presetList.find((p) => p.id === id)
    if (!preset) return
    if (preset.wheel) updateWheel(preset.wheel)
    else if (preset.whos) updateWhos(preset.whos)
    else if (preset.trivia) updateTrivia(preset.trivia)
  }

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatText.trim()) return
    api.sendChat(chatText)
    setChatText('')
  }

  const toggleHostGame = (id: number) => {
    const has = room.settings.hostGames.includes(id)
    update({ hostGames: has ? room.settings.hostGames.filter((g) => g !== id) : [...room.settings.hostGames, id].sort((a, b) => a - b) })
  }

  const soloWheel = room.settings.gameType === 'wheel' && room.players.length === 1
  const startBlockers: string[] = []
  if (room.players.length < 2 && !soloWheel) startBlockers.push('Waiting for at least one more player — share the room code or invite link.')
  if (room.settings.gameType === 'wheel' && room.settings.wheel.clues.length === 0) startBlockers.push('Enable at least one clue category (Custom rules).')
  if (room.settings.gameType === 'trivia' && room.settings.trivia.categories.length === 0) startBlockers.push('Pick at least one trivia category (Custom rules).')
  if (room.settings.scopeMode === 'host' && room.settings.hostGames.length === 0) startBlockers.push('Pick at least one host-picked game or switch scope to Gameless (Custom rules).')
  const canStart = isHost && startBlockers.length === 0

  return (
    <div className="page online-page">
      <div className="online-top">
        <div>
          <div className="eyebrow"><span className="pill pill-live" style={{ padding: '2px 8px' }}><i /> ROOM LIVE</span></div>
          <h1 className="page-title">Room <span className="mono accent-text">{room.code}</span></h1>
          <p className="page-sub">{isHost ? 'You’re the host. Invite friends, compare your game libraries and start when everyone’s ready.' : 'You’re in! Add the games you own, chat with the room and wait for the host to start.'}</p>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => copy('code')}><Copy /> {copied === 'code' ? 'Code copied!' : `Copy code`}</button>
          <button className="btn btn-secondary" onClick={() => copy('link')}><Link2 /> {copied === 'link' ? 'Link copied!' : 'Copy invite link'}</button>
          <span className={`pill ${api.status === 'connected' ? 'pill-good' : 'pill-warn'}`}>
            {api.status === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />} {api.status === 'connected' ? `Live · ${api.broker} relay` : api.status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
          </span>
          <button className="btn btn-danger" onClick={() => api.leaveRoom()}><LogOut /> Leave room</button>
        </div>
      </div>

      {api.hostLost && (
        <div className="alert alert-bad mb-3" style={{ alignItems: 'center' }}>
          <ShieldAlert size={18} />
          <div style={{ flex: 1 }}><strong>Connection to the host was lost.</strong> They may have closed the room. You can leave and rejoin with code {room.code} if the room is still open.</div>
          <button className="btn btn-secondary btn-sm" onClick={() => api.leaveRoom()}>Back to online lobby</button>
        </div>
      )}

      <div className="online-layout">
        <div className="col" style={{ gap: 18 }}>
          {/* Players & libraries */}
          <section className="card card-pad">
            <div className="row between wrap mb-2" style={{ gap: 10 }}>
              <div className="card-title"><Users /> Players &amp; game libraries <span className="pill">{room.players.length} in room</span></div>
              <span className="muted" style={{ fontSize: 12 }}>Everyone ticks the games they own · host compares automatically</span>
            </div>
            <div className="lobby-players">
              {room.players.map((p) => {
                const you = p.id === profile.playerId
                return (
                  <div key={p.id} className={`lobby-player ${you ? 'you' : ''}`}>
                    <div className="lobby-player-head">
                      <div className="lobby-avatar" style={{ borderColor: p.color }}><AvatarGlyph id={p.avatar} size={21} /></div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="row wrap" style={{ gap: 6 }}>
                          <strong>{p.name}</strong>
                          {p.isHost && <span className="pill pill-accent"><Crown size={11} /> Host</span>}
                          {you && <span className="pill">You</span>}
                          <span className={`online-dot ${p.online ? 'on' : ''}`} title={p.online ? 'Online' : 'Reconnecting…'} />
                        </div>
                        <small className="muted">{p.online ? 'Online' : 'Away / reconnecting'} · {p.games.length} game{p.games.length === 1 ? '' : 's'} listed</small>
                      </div>
                    </div>
                    {!you && (
                      <div className="player-games-row">
                        {p.games.length === 0 ? <span className="muted" style={{ fontSize: 12 }}>No games listed yet.</span> : p.games.map((gid) => {
                          const g = core.games.find((x) => x.id === gid)
                          if (!g) return null
                          return <span key={gid} className="mini-game-chip" style={{ ['--game-color' as string]: g.color }} title={g.name}>{g.abbr}</span>
                        })}
                      </div>
                    )}
                    {you && (
                      <div className="your-library">
                        <div className="row between wrap" style={{ gap: 8, marginBottom: 8 }}>
                          <span className="field-label" style={{ margin: 0 }}><Gamepad2 size={13} /> Your library — tick every game you own or can play</span>
                          <div className="row wrap" style={{ gap: 6 }}>
                            <GameKeyButton games={core.games} />
                            <button className="btn btn-ghost btn-sm" onClick={() => api.setMyGames(core.games.map((g) => g.id))}>All</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => api.setMyGames([])}>None</button>
                          </div>
                        </div>
                        <div className="chips">
                          {core.games.map((g) => {
                            const on = p.games.includes(g.id)
                            return (
                              <button key={g.id} className={`chip chip-game ${on ? 'active' : ''}`} style={{ ['--game-color' as string]: g.color }} onClick={() => {
                                const next = on ? p.games.filter((x) => x !== g.id) : [...p.games, g.id]
                                api.setMyGames(next)
                              }} title={`${g.abbr} — ${g.name} · ${g.year}`} aria-label={`${g.abbr} — ${g.name}`}>
                                {on && <Check size={12} />} {g.abbr}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            {room.players.length < 2 && (
              <div className="alert alert-info lobby-waiting-callout">
                <Users size={17} />
                <div style={{ flex: 1 }}>
                  <strong>{room.settings.gameType === 'wheel' ? 'Waiting for a friend — or play Wheel of Clues solo right now.' : 'Waiting for a friend to join.'}</strong>
                  <div style={{ marginTop: 2 }}>
                    Share the room code <b className="mono">{room.code}</b> or send the invite link — they open <b>Play Online</b>, enter the code and press <b>Join room</b>.
                    {room.settings.gameType === 'wheel' && ' You can also press Start in the host panel to play solo immediately.'}
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => copy('link')}><Link2 size={14} /> {copied === 'link' ? 'Link copied!' : 'Copy invite link'}</button>
              </div>
            )}
          </section>

          {/* Compatibility */}
          <section className="card card-pad">
            <div className="row between wrap mb-2" style={{ gap: 10 }}>
              <div className="card-title"><Sparkles /> Compatibility check</div>
              {room.settings.scopeMode !== 'common' && (
                <span className="pill pill-accent"><Settings2 size={12} /> Host override: {room.settings.scopeMode === 'gameless' ? 'Gameless mode' : 'Host-picked games'}</span>
              )}
            </div>
            <div className="compat-block">
              <div className="field-label" style={{ marginBottom: 8 }}><Globe2 size={13} /> What everyone has in common</div>
              {allCommon.length > 0 ? (
                <div className="common-games-row">
                  {allCommon.map((gid) => {
                    const g = core.games.find((x) => x.id === gid)
                    if (!g) return null
                    return (
                      <div key={gid} className="common-game-card" style={{ ['--game-color' as string]: g.color }}>
                        <span className="game-avail-abbr">{g.abbr}</span>
                        <div><strong>{g.short}</strong><small>{g.region} · Gen {g.gen}</small></div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="alert alert-warn" style={{ alignItems: 'flex-start' }}>
                  <ShieldAlert size={17} style={{ flex: '0 0 17px', marginTop: 1 }} />
                  <div style={{ flex: 1 }}>
                    <strong>No games in common across all {room.players.length} players.</strong>
                    <div style={{ marginTop: 3 }}>No stress — we recommend <b>Gameless mode</b>: everyone plays using any Pokémon regardless of which games they own.</div>
                    {isHost && room.settings.scopeMode !== 'gameless' && (
                      <button className="btn btn-primary btn-sm mt-2" onClick={() => update({ scopeMode: 'gameless' })}><Sparkles /> Switch to Gameless mode</button>
                    )}
                    {room.players.length >= 4 && isHost && room.settings.splitMode !== 'split' && (
                      <button className="btn btn-secondary btn-sm mt-2" style={{ marginLeft: 8 }} onClick={() => update({ splitMode: 'split' })}><Users /> Or Smart Split into groups</button>
                    )}
                  </div>
                </div>
              )}

              {room.players.length >= 4 && (
                <div className="split-box">
                  <div className="row between wrap" style={{ gap: 10 }}>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>Smart Split {room.settings.splitMode === 'split' ? 'is ON' : 'available'}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>{room.players.length} players — split into balanced groups that share games and play separate simultaneous sessions.</div>
                    </div>
                    {isHost ? (
                      <Segmented value={room.settings.splitMode} onChange={(v) => update({ splitMode: v })} options={[{ value: 'together', label: 'Play together' }, { value: 'split', label: 'Smart Split' }]} />
                    ) : (
                      <span className={`pill ${room.settings.splitMode === 'split' ? 'pill-accent' : ''}`}>{room.settings.splitMode === 'split' ? 'Smart Split ON' : 'Playing together'}</span>
                    )}
                  </div>
                  {room.settings.splitMode === 'split' && (
                    <div className="split-groups">
                      {groups.map((g) => <GroupCard key={g.id} group={g} core={core} players={room.players} />)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Chat */}
          <section className="card card-pad chat-card">
            <div className="card-title" style={{ marginBottom: 10 }}><MessageCircle /> Room chat</div>
            <div className="chat-list">
              {room.chat.map((m) => (
                <div key={m.id} className={`chat-msg ${m.system ? 'system' : ''} ${m.from === profile.playerId ? 'mine' : ''}`}>
                  {m.system ? (
                    <span>{m.text}</span>
                  ) : (
                    <>
                      <span className="chat-name" style={{ color: m.color }}>{m.name}</span>
                      <span className="chat-text">{m.text}</span>
                    </>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form className="chat-form" onSubmit={sendChat}>
              <input className="input" value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Say hi, suggest a game, share a strategy…" maxLength={280} aria-label="Chat message" />
              <button className="btn btn-primary" type="submit" disabled={!chatText.trim()}><Send /> Send</button>
            </form>
          </section>
        </div>

        {/* Aside */}
        <aside className="online-aside">
          {isHost ? (
            <div className="card card-pad host-setup">
              <div className="card-title" style={{ marginBottom: 4 }}><Settings2 /> Host game setup</div>
              <p className="card-sub" style={{ marginBottom: 6 }}>Only you can change this. Everyone sees the same rules live in their “Game plan” panel.</p>

              <div className="setup-block">
                <div className="field-label"><Sparkles size={13} /> Choose the game</div>
                <div className="online-game-options">
                  {GAME_CARDS.map((g) => (
                    <button key={g.id} title={g.desc} className={`online-game-option compact ${room.settings.gameType === g.id ? 'active' : ''}`} style={{ ['--tone' as string]: g.tone }} onClick={() => update({ gameType: g.id })}>
                      <span className="online-game-icon">{g.icon}</span>
                      <span style={{ flex: 1, minWidth: 0 }}><strong>{g.shortTitle}</strong><small>{g.shortDesc}</small></span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="setup-block">
                <div className="field-label"><Wand2 size={13} /> Setup mode</div>
                <Segmented
                  full
                  value={setupMode}
                  onChange={(v) => setSetupMode(v)}
                  options={[
                    { value: 'quick', label: 'Quick presets', icon: <Sparkles size={13} /> },
                    { value: 'custom', label: 'Custom rules', icon: <SlidersHorizontal size={13} /> },
                  ]}
                />
                <div className="field-help">
                  {setupMode === 'quick'
                    ? 'Pick a ready-made mode — every rule applies at once. Image mode stays directly editable below. Open Custom rules for every knob.'
                    : 'Every setting is unlocked below. Switch back to Quick presets for one-click play styles.'}
                </div>
              </div>

              {setupMode === 'quick' ? (
                <>
                  <div className="setup-block">
                    <div className="field-label"><Zap size={13} /> {GAME_CARDS.find((g) => g.id === room.settings.gameType)?.title} presets</div>
                    <PresetPicker
                      compact
                      presets={presetList.map((p) => ({ id: p.id, title: p.title, desc: p.desc, icon: p.icon }))}
                      activeId={activePreset?.id ?? null}
                      onPick={applyPreset}
                      ariaLabel="Online quick presets"
                      customNote="Custom — you’ve tweaked something from a preset. Pick a preset card to reset, or open Custom rules for everything."
                    />
                  </div>
                  {room.settings.gameType === 'whos' && (
                    <div className="setup-block">
                      <div className="field-label"><Eye size={13} /> Image mode <span className="pill" style={{ marginLeft: 'auto', fontWeight: 600 }}>Always editable</span></div>
                      <ImageModePicker
                        compact
                        mode={room.settings.whos.imageMode}
                        tint={room.settings.whos.silhouetteColor}
                        onModeChange={(imageMode) => updateWhos({ imageMode })}
                        onTintChange={(silhouetteColor) => updateWhos({ silhouetteColor })}
                      />
                      <div className="field-help">Tweak the stage at any time — everyone’s rules update live and the setup simply shows as Custom until you pick a preset again.</div>
                    </div>
                  )}
                  {room.settings.gameType === 'wheel' && (
                    <div className="setup-block">
                      <div className="field-label"><Brain size={13} /> Memory mode <span className="pill" style={{ marginLeft: 'auto', fontWeight: 600 }}>Always editable</span></div>
                      <ToggleRow
                        checked={room.settings.wheel.memoryMode !== false}
                        onChange={(v) => updateWheel({ memoryMode: v })}
                        title={room.settings.wheel.memoryMode !== false ? 'Memory mode is ON (default)' : 'Memory mode is OFF'}
                        desc={room.settings.wheel.memoryMode !== false
                          ? 'Only the newest clue stays on screen during a round — earlier clues are hidden, so remember them. Turn off to show every previous clue.'
                          : 'Every previous clue stays visible in a clear numbered list during the round, so nobody has to remember earlier clues.'}
                        icon={<Brain size={15} />}
                      />
                      <div className="field-help">Memory mode works in solo, local party and online Wheel rooms. Presets keep your choice, and the host can flip it live from the clue board during a round.</div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="setup-block">
                    {room.settings.gameType === 'wheel' && (
                      <>
                        <div className="field-label"><Disc3 size={13} /> Wheel of Clues rules</div>
                        <div className="setup-row">
                          <span>Points to win</span>
                          <Segmented value={room.settings.wheel.targetPoints} onChange={(v) => updateWheel({ targetPoints: v })} options={[3, 5, 7].map((v) => ({ value: v, label: String(v) }))} />
                        </div>
                        <div className="setup-row">
                          <span>Guess timer</span>
                          <DurationField value={room.settings.wheel.clueTimer} onChange={(v) => updateWheel({ clueTimer: v })} label="Guess timer" />
                        </div>
                        <div className="field-help">Time each player gets to lock in their one hidden guess for this clue. When it runs out, guesses reveal together (missing players count as no guess). Any number, seconds or minutes up to 60 min; 0 = no timer.</div>
                        <ToggleRow
                          checked={room.settings.wheel.memoryMode !== false}
                          onChange={(v) => updateWheel({ memoryMode: v })}
                          title={room.settings.wheel.memoryMode !== false ? 'Memory mode: ON (default)' : 'Memory mode: OFF'}
                          desc={room.settings.wheel.memoryMode !== false
                            ? 'Only the newest clue stays on screen during a clue — earlier clues are hidden, so remember them. Turn off to show every previous clue.'
                            : 'Every previous clue stays visible in a clear numbered list during the clue, so nobody has to remember earlier clues.'}
                          icon={<Brain size={15} />}
                        />
                        <div className="alert alert-info" style={{ fontSize: 12 }}>
                          <Disc3 size={15} />
                          <span><strong>One clue per round, one hidden guess each.</strong> Nobody sees anyone else’s guess until every player has locked in (or the timer runs out) — then all guesses reveal together. A wrong guess never eliminates anyone and the secret stays hidden: the host clicks <b>Next clue</b> for another clue about the same Pokémon. Only a correct guess ends the secret (or click <b>Next round</b> for a fresh secret).</span>
                        </div>
                        <div className="setup-block-inner">
                          <div className="row between" style={{ marginBottom: 6 }}>
                            <span className="field-label" style={{ margin: 0 }}>Wheel categories · {room.settings.wheel.clues.length}/{CLUE_DEFS.length}</span>
                            <div className="row" style={{ gap: 4 }}>
                              <button className="btn btn-ghost btn-sm" onClick={() => updateWheel({ clues: [...DEFAULT_CLUE_IDS] })}>Classic</button>
                              <button className="btn btn-ghost btn-sm" onClick={() => updateWheel({ clues: CLUE_DEFS.map((c) => c.id) })}>All</button>
                            </div>
                          </div>
                          <div className="mini-clue-grid">
                            {CLUE_DEFS.map((c) => {
                              const on = room.settings.wheel.clues.includes(c.id)
                              return (
                                <button key={c.id} title={c.desc} className={`mini-clue ${on ? 'active' : ''}`} style={{ ['--clue-color' as string]: c.color }} onClick={() => updateWheel({ clues: on ? room.settings.wheel.clues.filter((x) => x !== c.id) : [...room.settings.wheel.clues, c.id] })}>
                                  <ClueIcon name={c.icon} size={12} /> {c.label}
                                </button>
                              )
                            })}
                          </div>
                          {room.settings.wheel.clues.length === 0 && <div className="field-help" style={{ color: 'var(--warn)' }}>Enable at least one clue category.</div>}
                        </div>
                        <ToggleRow checked={room.settings.wheel.allowSuggestions} onChange={(v) => updateWheel({ allowSuggestions: v })} title="Spelling suggestions" desc="Suggestions only fill the guess box — Enter or Lock in guess always submits. Off = harder." />
                      </>
                    )}
                    {room.settings.gameType === 'whos' && (
                      <>
                        <div className="field-label"><Eye size={13} /> Who’s That Pokémon? rules</div>
                        <div className="setup-row">
                          <span>Rounds</span>
                          <Segmented value={room.settings.whos.rounds} onChange={(v) => updateWhos({ rounds: v })} options={[3, 5, 7, 10].map((v) => ({ value: v, label: String(v) }))} />
                        </div>
                        <div className="field-label" style={{ marginTop: 2 }}>Image mode</div>
                        <ImageModePicker
                          compact
                          mode={room.settings.whos.imageMode}
                          tint={room.settings.whos.silhouetteColor}
                          onModeChange={(imageMode) => updateWhos({ imageMode })}
                          onTintChange={(silhouetteColor) => updateWhos({ silhouetteColor })}
                        />
                        <div className="setup-row">
                          <span>Round timer</span>
                          <DurationField value={room.settings.whos.timeLimit} onChange={(v) => updateWhos({ timeLimit: v })} label="Round timer" />
                        </div>
                        <div className="field-help">Custom timer: any number, seconds or minutes up to 60 min. 0 = no timer (the round reveals when everyone locks in).</div>
                        <ToggleRow checked={room.settings.whos.allowSuggestions} onChange={(v) => updateWhos({ allowSuggestions: v })} title="Spelling suggestions" desc="Suggestions only fill the guess box — Lock in guess or Enter always submits." />
                      </>
                    )}
                    {room.settings.gameType === 'trivia' && (
                      <>
                        <div className="field-label"><Brain size={13} /> Trivia Blitz rules</div>
                        <div className="setup-row">
                          <span>Questions</span>
                          <Segmented value={room.settings.trivia.count} onChange={(v) => updateTrivia({ count: v })} options={[5, 8, 10, 12].map((v) => ({ value: v, label: String(v) }))} />
                        </div>
                        <div className="setup-row">
                          <span>Difficulty</span>
                          <Segmented value={room.settings.trivia.difficulty} onChange={(v) => updateTrivia({ difficulty: v as TriviaLevel })} options={[{ value: 'casual', label: 'Casual' }, { value: 'challenger', label: 'Mixed' }, { value: 'master', label: 'Master' }]} />
                        </div>
                        <div className="setup-row">
                          <span>Question timer</span>
                          <DurationField value={room.settings.trivia.timeLimit} onChange={(v) => updateTrivia({ timeLimit: v })} label="Question timer" />
                        </div>
                        <div className="field-help">Type any number of seconds or minutes (0 = no timer).</div>
                        <div className="field-label" style={{ marginTop: 6 }}>Categories · {room.settings.trivia.categories.length}/{TRIVIA_CATEGORIES.length}</div>
                        <div className="chips">
                          {TRIVIA_CATEGORIES.map((c) => {
                            const on = room.settings.trivia.categories.includes(c.id)
                            return (
                              <button key={c.id} className={`chip ${on ? 'active' : ''}`} onClick={() => updateTrivia({ categories: on ? room.settings.trivia.categories.filter((x) => x !== c.id) : [...room.settings.trivia.categories, c.id] as TriviaCategory[] })}>
                                {on && <Check size={12} />} {c.label}
                              </button>
                            )
                          })}
                        </div>
                        {room.settings.trivia.categories.length === 0 && <div className="field-help" style={{ color: 'var(--warn)' }}>Pick at least one category.</div>}
                      </>
                    )}
                  </div>

                  <div className="setup-block">
                    <div className="field-label"><Globe2 size={13} /> Which Pokémon can be used?</div>
                    <div className="scope-options">
                      {([
                        ['common', 'Common games', 'Each group uses the games its players share. If none are shared, that group automatically plays Gameless.'],
                        ['gameless', 'Gameless mode', 'Ignore game libraries. Every session draws from all Pokémon in the chosen form pool.'],
                        ['host', 'Host picks games', 'You choose the games everyone is restricted to, regardless of their libraries.'],
                      ] as [ScopeMode, string, string][]).map(([val, title, desc]) => (
                        <button key={val} className={`scope-option ${room.settings.scopeMode === val ? 'active' : ''}`} onClick={() => update({ scopeMode: val })}>
                          <span className="radio-dot" />
                          <span><strong>{title}</strong><small>{desc}</small></span>
                        </button>
                      ))}
                    </div>
                    {room.settings.scopeMode === 'host' && (
                      <div className="mt-1">
                        <div className="row between wrap" style={{ gap: 8, marginBottom: 7 }}>
                          <span className="muted" style={{ fontSize: 11.5 }}>Pick the games everyone can use</span>
                          <GameKeyButton games={core.games} />
                        </div>
                        <div className="chips">
                          {core.games.map((g) => {
                            const on = room.settings.hostGames.includes(g.id)
                            return (
                              <button key={g.id} className={`chip chip-game ${on ? 'active' : ''}`} style={{ ['--game-color' as string]: g.color }} onClick={() => toggleHostGame(g.id)} title={`${g.abbr} — ${g.name}`} aria-label={`${g.abbr} — ${g.name}`}>{g.abbr}</button>
                            )
                          })}
                        </div>
                        {room.settings.hostGames.length === 0 && <div className="field-help" style={{ color: 'var(--warn)' }}>Pick at least one game, or switch scope to Gameless.</div>}
                      </div>
                    )}
                    {room.settings.splitMode === 'split' && room.players.length >= 4 && (
                      <div className="field-help">Smart Split is on: each group uses its own shared games for “Common games”.</div>
                    )}
                  </div>

                  <div className="setup-block">
                    <div className="field-label"><Sparkles size={13} /> Form pool &amp; generations</div>
                    <Segmented full soft value={room.settings.formMode} onChange={(v) => update({ formMode: v })} options={[{ value: 'base', label: 'Base species' }, { value: 'battle', label: '+ Battle forms' }, { value: 'all', label: 'Every form' }]} />
                    <div className="field-label" style={{ marginTop: 6 }}>Generations {room.settings.gens.length === 0 && <span className="muted" style={{ fontWeight: 500 }}>· all</span>}</div>
                    <div className="chips">
                      <button className={`chip gen ${room.settings.gens.length === 0 ? 'active' : ''}`} style={{ padding: '5px 8px' }} onClick={() => update({ gens: [] })}>All</button>
                      {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'].map((roman, i) => {
                        const g = i + 1
                        const on = room.settings.gens.includes(g)
                        return (
                          <button key={g} title={`Generation ${roman}`} className={`chip gen ${on ? 'active' : ''}`} style={{ padding: '5px 9px' }} onClick={() => update({ gens: on ? room.settings.gens.filter((x) => x !== g) : [...room.settings.gens, g].sort((a, b) => a - b) })}>{roman}</button>
                        )
                      })}
                    </div>
                    <div className="field-help">Restrict every session to chosen generations. The pool falls back to widen automatically if a combo is empty.</div>
                  </div>
                </>
              )}

              <div className="setup-block">
                <div className="field-label"><ListChecks size={13} /> Rules for everyone <span className="pill" style={{ marginLeft: 'auto', fontWeight: 600 }}>{activePreset ? `${activePreset.title} preset` : 'Custom rules'}</span></div>
                <RuleSummary settings={room.settings} />
                <div className="field-help">
                  Scope: {room.settings.scopeMode === 'common' ? 'shared games per group' : room.settings.scopeMode === 'gameless' ? 'Gameless — all Pokémon' : `host picks ${room.settings.hostGames.length} game${room.settings.hostGames.length === 1 ? '' : 's'}`} · {room.settings.formMode === 'base' ? 'Base species' : room.settings.formMode === 'battle' ? 'Base + battle forms' : 'Every form'} · {room.settings.gens.length === 0 ? 'all generations' : `Gens ${room.settings.gens.join(', ')}`}{room.settings.splitMode === 'split' && room.players.length >= 4 ? ` · Smart Split (${groups.length} groups)` : ''}
                </div>
              </div>

              <div className="host-start-dock">
                {startBlockers.length > 0 && (
                  <div className="alert alert-warn" style={{ alignItems: 'flex-start', fontSize: 12.5 }}>
                    <ShieldAlert size={16} style={{ flex: '0 0 16px', marginTop: 1 }} />
                    <div>
                      <strong>Can’t start yet:</strong>
                      <ul className="start-blockers">{startBlockers.map((b) => <li key={b}>{b}</li>)}</ul>
                      {setupMode === 'quick' && startBlockers.some((b) => b.includes('Custom rules')) && (
                        <button className="btn btn-secondary btn-sm" style={{ marginTop: 6 }} onClick={() => setSetupMode('custom')}>Open Custom rules</button>
                      )}
                    </div>
                  </div>
                )}

                <button className="btn btn-primary btn-lg btn-block" onClick={() => api.startGame()} disabled={!canStart}>
                  <Play /> {soloWheel
                    ? 'Start Wheel of Clues solo'
                    : room.settings.splitMode === 'split' && room.players.length >= 4
                      ? `Start ${groups.length} group session${groups.length === 1 ? '' : 's'}`
                      : `Start game · ${room.players.length} players`}
                </button>
                {soloWheel && (
                  <div className="field-help center"><Users size={12} style={{ display: 'inline', verticalAlign: -1 }} /> Playing alone is fine — Wheel of Clues works solo. Invite friends anytime; they’ll join the next lobby.</div>
                )}
                <div className="field-help center"><Zap size={11} style={{ display: 'inline', verticalAlign: -1 }} /> Starting hides all reference pages for every player using Focus Shield.</div>
              </div>
            </div>
          ) : (
            <div className="card card-pad host-setup game-plan-card">
              <div className="card-title" style={{ marginBottom: 4 }}><Crown /> Game plan <span className="pill" style={{ marginLeft: 'auto' }}>{activePreset ? activePreset.title : 'Custom rules'}</span></div>
              <p className="card-sub">{(room.players.find((p) => p.isHost)?.name || 'The host')} is setting up. Every rule below is live — it updates the moment the host changes anything.</p>
              <div className="alert alert-info mt-2" style={{ alignItems: 'center' }}>
                <Sparkles size={15} />
                <span>Your job: tick the games you own on the left, chat, and wait for the host to press Start. Starting pulls everyone into the live game and turns on Focus Shield.</span>
              </div>
              <div className="summary-list mt-2">
                <div><span>Game</span><strong>{rulesInfo.name}</strong></div>
                <div><span>Play style</span><strong>{activePreset ? `${activePreset.title} preset` : 'Custom rules'}</strong></div>
                <div><span>Settings</span><strong>{rulesInfo.facts.join(' · ')}</strong></div>
                <div><span>Pokémon scope</span><strong>{room.settings.scopeMode === 'common' ? 'Shared games per group' : room.settings.scopeMode === 'gameless' ? 'Gameless — all Pokémon' : `Host picks ${room.settings.hostGames.length} game${room.settings.hostGames.length === 1 ? '' : 's'}`}</strong></div>
                <div><span>Pokémon pool</span><strong>{room.settings.formMode === 'base' ? 'Base species' : room.settings.formMode === 'battle' ? 'Base + battle forms' : 'Every form'} · {room.settings.gens.length === 0 ? 'all generations' : `Gen ${room.settings.gens.join(', ')}`}</strong></div>
                <div><span>Format</span><strong>{room.players.length >= 4 && room.settings.splitMode === 'split' ? `Smart Split · ${groups.length} groups` : 'Everyone together'}</strong></div>
                <div><span>Players</span><strong>{room.players.length} in room</strong></div>
              </div>
              <div className="rules-card mt-2">
                <strong><ListChecks size={14} /> What happens in the game</strong>
                <RuleSummary settings={room.settings} />
              </div>
            </div>
          )}

          <div className="card card-pad">
            <div className="card-title" style={{ marginBottom: 8 }}><Target /> Tonight’s line-up</div>
            <div className="summary-list compact">
              <div><span>Wheel of Clues</span><strong>One clue per round, one hidden guess each — guesses reveal together once everyone is locked in.</strong></div>
              <div><span>Who’s That Pokémon?</span><strong>Everyone locks one hidden guess at once; all guesses reveal together.</strong></div>
              <div><span>Trivia Blitz</span><strong>Same questions for everyone; fastest correct answers score more.</strong></div>
            </div>
            <div className="field-help" style={{ marginTop: 8 }}>After each game the host returns everyone to this lobby for a rematch or a new game. Scores don’t carry over.</div>
          </div>

        </aside>
      </div>
    </div>
  )
}

function GroupCard({ group, core, players }: { group: OnlineGroup; core: CoreData; players: { id: string; name: string; avatar: string; color: string }[] }) {
  const members = group.playerIds.map((id) => players.find((p) => p.id === id)).filter(Boolean)
  return (
    <div className="split-group-card">
      <div className="row between">
        <strong>{group.name}</strong>
        <span className="pill">{members.length} players</span>
      </div>
      <div className="row wrap" style={{ gap: 5, margin: '8px 0' }}>
        {members.map((m) => m && <span key={m.id} className="pill" style={{ borderColor: m.color }}><AvatarGlyph id={m.avatar} size={13} /> {m.name}</span>)}
      </div>
      <div className="row wrap" style={{ gap: 5 }}>
        {group.gamelessFallback ? (
          <span className="pill pill-warn"><Sparkles size={11} /> No shared games — Gameless fallback</span>
        ) : group.scopeGames.length > 0 ? group.scopeGames.map((gid) => {
          const g = core.games.find((x) => x.id === gid)
          return g ? <span key={gid} className="mini-game-chip" style={{ ['--game-color' as string]: g.color }} title={g.name}>{g.abbr}</span> : null
        }) : <span className="pill">All Pokémon</span>}
      </div>
    </div>
  )
}

