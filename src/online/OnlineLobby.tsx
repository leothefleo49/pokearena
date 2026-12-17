import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Ban, Brain, Check, ChevronDown, Copy, Crown, Disc3, Eye, EyeOff, Gamepad2, Globe2, Link2, LogOut, MessageCircle,
  Play, Plus, RefreshCw, Send, Settings2, ShieldAlert, Sparkles, Target, Users, Wifi, WifiOff, X, Zap,
} from 'lucide-react'
import type { CoreData } from '../data/types'
import { useData } from '../data/DataContext'
import type { Profile } from '../store/AppStore'
import type { OnlineRoomApi } from './useOnlineRoom'
import { intersectGames, makeId, type EngineData } from './engine'
import type { OnlineGameType, OnlineSettings, OnlineGroup, ScopeMode } from './types'
import { CLUE_DEFS, DEFAULT_CLUE_IDS, type ClueCategoryId } from '../lib/wheelClues'
import { TRIVIA_CATEGORIES, type TriviaCategory, type TriviaLevel } from '../lib/triviaGen'
import { ClueIcon } from '../components/ClueIcon'
import { AvatarGlyph } from '../components/icons'
import { GameKeyButton } from '../components/GameKey'
import { Segmented, Toggle, ToggleRow } from '../components/Toggle'

const GAME_CARDS: { id: OnlineGameType; title: string; desc: string; icon: React.ReactNode; tone: string }[] = [
  { id: 'wheel', title: 'Secret Pokémon: Wheel of Clues', desc: 'Spin for clues, race to catch the secret. First to the target score wins.', icon: <Disc3 />, tone: '#c084fc' },
  { id: 'whos', title: 'Who’s That Pokémon?', desc: 'Race to name the Pokémon from its artwork, silhouette or a mix of both.', icon: <Eye />, tone: '#38bdf8' },
  { id: 'trivia', title: 'Trivia Blitz', desc: 'Everyone answers the same generated questions — fastest correct answers score more.', icon: <Brain />, tone: '#fbbf24' },
]

function gameSummary(s: OnlineSettings): string[] {
  if (s.gameType === 'wheel') {
    return [`Target ${s.wheel.targetPoints} pts`, `${s.wheel.catchLimit >= 99 ? 'unlimited' : s.wheel.catchLimit} catch${s.wheel.catchLimit === 1 ? '' : 'es'}/round`, s.wheel.clueTimer ? `${s.wheel.clueTimer}s clue timer` : 'no clue timer', `${s.wheel.clues.length} clue categories`]
  }
  if (s.gameType === 'whos') {
    return [`${s.whos.rounds} rounds`, s.whos.imageMode === 'mixed' ? 'color + silhouette mix' : s.whos.imageMode, s.whos.timeLimit ? `${s.whos.timeLimit}s timer` : 'no timer', `forms: ${s.formMode === 'base' ? 'base species' : s.formMode === 'battle' ? 'battle forms' : 'every form'}`]
  }
  return [`${s.trivia.count} questions`, s.trivia.difficulty, `${s.trivia.categories.length} categories`, s.trivia.timeLimit ? `${s.trivia.timeLimit}s timer` : 'no timer']
}

export function OnlineLobby({ api, profile }: { api: OnlineRoomApi; profile: Profile }) {
  const { core } = useData()
  const room = api.room!
  const isHost = api.role === 'host'
  const me = room.players.find((p) => p.id === profile.playerId)
  const [chatText, setChatText] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  const inviteLink = `${window.location.origin}/online?room=${room.code}`
  const allCommon = useMemo(() => intersectGames(room.players, room.players.map((p) => p.id)), [room.players])
  const allPlayerIds = room.players.map((p) => p.id)
  const togetherGroup = room.groups.find((g) => g.playerIds.length === room.players.length)
  const groups = room.groups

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

  const canStart = isHost && room.players.length >= 2 && (
    room.settings.gameType !== 'wheel' || room.settings.wheel.clues.length > 0
  ) && (room.settings.gameType !== 'trivia' || room.settings.trivia.categories.length > 0) && (
    room.settings.scopeMode !== 'host' || room.settings.hostGames.length > 0
  )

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
              <p className="card-sub" style={{ marginBottom: 6 }}>Only you can change this. Everyone sees it live.</p>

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
                <div className="field-label"><Sparkles /> Choose the game</div>
                <div className="online-game-options">
                  {GAME_CARDS.map((g) => (
                    <button key={g.id} className={`online-game-option ${room.settings.gameType === g.id ? 'active' : ''}`} style={{ ['--tone' as string]: g.tone }} onClick={() => update({ gameType: g.id })}>
                      <span className="online-game-icon">{g.icon}</span>
                      <span style={{ flex: 1, minWidth: 0 }}><strong>{g.title}</strong><small>{g.desc}</small></span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="setup-block">
                {room.settings.gameType === 'wheel' && (
                  <>
                    <div className="setup-row">
                      <span>Points to win</span>
                      <Segmented value={room.settings.wheel.targetPoints} onChange={(v) => updateWheel({ targetPoints: v })} options={[3, 5, 7].map((v) => ({ value: v, label: String(v) }))} />
                    </div>
                    <div className="setup-row">
                      <span>Catches per round</span>
                      <Segmented value={room.settings.wheel.catchLimit} onChange={(v) => updateWheel({ catchLimit: v })} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 99, label: '∞' }]} />
                    </div>
                    <div className="setup-row">
                      <span>Clue timer</span>
                      <select className="select select-sm" style={{ width: 120 }} value={room.settings.wheel.clueTimer} onChange={(e) => updateWheel({ clueTimer: Number(e.target.value) })} aria-label="Clue timer">
                        {[0, 30, 45, 60, 90].map((v) => <option key={v} value={v}>{v === 0 ? 'Off' : `${v}s per clue`}</option>)}
                      </select>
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
                    <ToggleRow checked={room.settings.wheel.allowSuggestions} onChange={(v) => updateWheel({ allowSuggestions: v })} title="Spelling suggestions" desc="Typeahead suggestions for guesses. Off = harder." />
                    <ToggleRow checked={room.settings.wheel.autoSubmit} onChange={(v) => updateWheel({ autoSubmit: v })} title="Auto-catch exact names" desc="On = correct spellings submit automatically. Off = press Enter / Catch." />
                  </>
                )}
                {room.settings.gameType === 'whos' && (
                  <>
                    <div className="setup-row">
                      <span>Rounds</span>
                      <Segmented value={room.settings.whos.rounds} onChange={(v) => updateWhos({ rounds: v })} options={[3, 5, 7, 10].map((v) => ({ value: v, label: String(v) }))} />
                    </div>
                    <div className="setup-row">
                      <span>Image mode</span>
                      <Segmented value={room.settings.whos.imageMode} onChange={(v) => updateWhos({ imageMode: v })} options={[{ value: 'color', label: 'Color' }, { value: 'silhouette', label: 'Silhouette' }, { value: 'mixed', label: 'Mixed' }]} />
                    </div>
                    <div className="setup-row">
                      <span>Round timer</span>
                      <select className="select select-sm" style={{ width: 120 }} value={room.settings.whos.timeLimit} onChange={(e) => updateWhos({ timeLimit: Number(e.target.value) })} aria-label="Round timer">
                        {[0, 15, 20, 30, 45].map((v) => <option key={v} value={v}>{v === 0 ? 'Off' : `${v}s per round`}</option>)}
                      </select>
                    </div>
                    <ToggleRow checked={room.settings.whos.silhouetteColor} onChange={(v) => updateWhos({ silhouetteColor: v })} title="Colored silhouettes" desc="Off = pure black silhouettes. On = type-colored silhouettes." />
                    <ToggleRow checked={room.settings.whos.allowSuggestions} onChange={(v) => updateWhos({ allowSuggestions: v })} title="Spelling suggestions" desc="Typeahead suggestions while typing guesses." />
                    <ToggleRow checked={room.settings.whos.autoSubmit} onChange={(v) => updateWhos({ autoSubmit: v })} title="Auto-catch exact names" desc="On = correct spellings submit automatically. Off = press Enter / Catch." />
                  </>
                )}
                {room.settings.gameType === 'trivia' && (
                  <>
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
                      <select className="select select-sm" style={{ width: 120 }} value={room.settings.trivia.timeLimit} onChange={(e) => updateTrivia({ timeLimit: Number(e.target.value) })} aria-label="Question timer">
                        {[0, 15, 20, 30, 45].map((v) => <option key={v} value={v}>{v === 0 ? 'Off' : `${v}s per question`}</option>)}
                      </select>
                    </div>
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
                <div className="field-label"><Sparkles /> Form pool</div>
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

              <button className="btn btn-primary btn-lg btn-block" style={{ marginTop: 14 }} onClick={() => api.startGame()} disabled={!canStart}>
                <Play /> {room.settings.splitMode === 'split' && room.players.length >= 4 ? `Start ${groups.length} group session${groups.length === 1 ? '' : 's'}` : `Start game · ${room.players.length} players`}
              </button>
              {room.players.length < 2 && <div className="field-help center" style={{ marginTop: 8 }}>Waiting for at least one more player. Share code <b className="mono">{room.code}</b> or the invite link.</div>}
              <div className="field-help" style={{ marginTop: 8 }}><Zap size={11} style={{ display: 'inline', verticalAlign: -1 }} /> Starting hides all reference pages for every player in the room using Focus Shield.</div>
            </div>
          ) : (
            <div className="card card-pad host-setup">
              <div className="card-title" style={{ marginBottom: 8 }}><Crown /> Waiting for the host</div>
              <p className="card-sub">{room.players.find((p) => p.isHost)?.name || 'The host'} is setting up the next game. This panel updates live as they tweak it.</p>
              <div className="summary-list mt-2">
                <div><span>Game</span><strong>{GAME_CARDS.find((g) => g.id === room.settings.gameType)?.title}</strong></div>
                <div><span>Settings</span><strong>{gameSummary(room.settings).join(' · ')}</strong></div>
                <div><span>Pokémon scope</span><strong>{room.settings.scopeMode === 'common' ? 'Shared games per group' : room.settings.scopeMode === 'gameless' ? 'Gameless — all Pokémon' : `Host picks ${room.settings.hostGames.length} game${room.settings.hostGames.length === 1 ? '' : 's'}`}</strong></div>
                <div><span>Format</span><strong>{room.players.length >= 4 && room.settings.splitMode === 'split' ? `Smart Split · ${groups.length} groups` : 'Everyone together'}</strong></div>
                <div><span>Players</span><strong>{room.players.length} in room</strong></div>
              </div>
              <div className="alert alert-info mt-2"><Sparkles size={15} /> Tip: keep adding games to your library and chat with the room while you wait.</div>
            </div>
          )}

          <div className="card card-pad">
            <div className="card-title" style={{ marginBottom: 8 }}><Target /> Tonight’s line-up</div>
            <div className="summary-list compact">
              <div><span>Points to win</span><strong>Wheel of Clues</strong></div>
              <div><span>Rounds</span><strong>Who’s That Pokémon?</strong></div>
              <div><span>Questions</span><strong>Trivia Blitz</strong></div>
            </div>
            <div className="field-help">After each game the host returns everyone to this lobby for a rematch or a new game. Scores don’t carry over.</div>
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

