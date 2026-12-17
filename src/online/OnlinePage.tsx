import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight, Check, Crown, Disc3, Eye, Gamepad2, Globe2, Link2, ListChecks, Loader2, LogIn, Plus, Radio, RefreshCw,
  Settings2, ShieldAlert, Sparkles, Users, Wifi, Zap,
} from 'lucide-react'
import { useApp } from '../store/AppStore'
import { useOnline } from './OnlineProvider'
import { OnlineLobby } from './OnlineLobby'
import { OnlinePlay } from './OnlinePlay'
import { AVATARS, normalizeAvatarId } from '../lib/constants'
import { AvatarGlyph } from '../components/icons'

export default function OnlinePage() {
  const { profile, updateProfile } = useApp()
  const api = useOnline()
  const [sp] = useSearchParams()
  const inviteCode = (sp.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  const [displayName, setDisplayName] = useState(profile.name || 'Trainer')
  const [avatar, setAvatar] = useState(() => normalizeAvatarId(profile.avatar))
  const [joinCode, setJoinCode] = useState(inviteCode)
  const [starting, setStarting] = useState<'create' | 'join' | null>(null)

  useEffect(() => {
    if (inviteCode) setJoinCode(inviteCode)
  }, [inviteCode])

  useEffect(() => {
    if (!api.role) setStarting(null)
  }, [api.role])

  const cleanName = () => displayName.trim().slice(0, 18) || 'Trainer'

  const handleCreate = () => {
    const name = cleanName()
    updateProfile({ name, avatar })
    setStarting('create')
    api.createRoom({ name, avatar })
  }

  const handleJoin = (e?: React.FormEvent) => {
    e?.preventDefault()
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) return
    const name = cleanName()
    updateProfile({ name, avatar })
    setStarting('join')
    api.joinRoom(code, { name, avatar })
  }

  /* In-room views */
  if (api.role && api.room) {
    if (api.room.phase === 'playing') return <OnlinePlay api={api} profile={profile} />
    return <OnlineLobby api={api} profile={profile} />
  }

  /* Connecting / joining interstitial */
  if (api.role && !api.room) {
    const isHost = api.role === 'host'
    return (
      <div className="page online-page">
        <div className="online-connecting card card-pad">
          <div className="finish-burst">{isHost ? <Radio /> : <Globe2 />}</div>
          <div className="eyebrow">{isHost ? 'Opening your room' : 'Joining room'}</div>
          <h1 className="page-title" style={{ fontSize: 32 }}>{isHost ? 'Setting up the lobby…' : <span className="mono">Room {api.code}</span>}</h1>
          {!api.hostLost ? (
            <>
              <p className="text-2" style={{ maxWidth: 460 }}>
                {isHost ? 'Connecting to the live relay and publishing your room. This usually takes a second or two.' : `Connecting to the live relay as ${cleanName()} and knocking on the host’s door. Hold tight…`}
              </p>
              <div className="row" style={{ justifyContent: 'center', margin: '8px 0' }}><Loader2 className="spin-icon" size={22} /></div>
              <span className={`pill ${api.status === 'connected' ? 'pill-accent' : ''}`}><Wifi size={12} /> {api.status === 'connected' ? 'Relay connected — waiting for the host to answer' : `Relay status: ${api.status}`}</span>
            </>
          ) : (
            <>
              {isHost ? (
                <>
                  <p className="text-2">The live relay is taking longer than expected. You can retry opening the room.</p>
                  <div className="row wrap" style={{ justifyContent: 'center', marginTop: 12 }}>
                    <button className="btn btn-primary" onClick={handleCreate}><RefreshCw /> Retry</button>
                    <button className="btn btn-secondary" onClick={() => api.leaveRoom()}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="alert alert-bad" style={{ textAlign: 'left' }}>
                    <ShieldAlert size={17} />
                    <div><strong>No host answered for room {api.code}.</strong><div style={{ marginTop: 3 }}>Double-check the 6-character code with your friend, make sure they still have the lobby open, then try again.</div></div>
                  </div>
                  <div className="row wrap" style={{ justifyContent: 'center', marginTop: 12 }}>
                    <button className="btn btn-primary" onClick={() => { setStarting('join'); api.joinRoom(api.code, { name: cleanName(), avatar }) }}><RefreshCw /> Try again</button>
                    <button className="btn btn-secondary" onClick={() => api.leaveRoom()}>Enter a different code</button>
                  </div>
                </>
              )}
            </>
          )}
          {!api.hostLost && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => api.leaveRoom()}>Cancel</button>}
        </div>
      </div>
    )
  }

  /* Landing */
  const joinReady = joinCode.length === 6
  return (
    <div className="page online-page">
      <div className="online-hero">
        <div>
          <div className="eyebrow"><span className="pill pill-live" style={{ padding: '2px 8px' }}><i /> LIVE ROOMS</span></div>
          <h1 className="page-title">Game night, wherever your friends are.</h1>
          <p className="page-sub">
            Pick a trainer name, then open a room as host or join with a 6-character code. Inside, everyone ticks the games they own while the host picks a ready-made play style — or fine-tunes every rule — and presses Start.
          </p>
          <div className="row wrap" style={{ gap: 8, marginTop: 14 }}>
            <span className="pill"><Crown /> Host picks a preset or custom rules</span>
            <span className="pill"><Gamepad2 /> 23 games in the library match</span>
            <span className="pill"><Users /> Smart Split for 4+ players</span>
            <span className="pill"><Zap /> Focus Shield anti-cheat</span>
          </div>
        </div>
        <div className="online-hero-art" aria-hidden="true">
          <div className="online-ring r1" /><div className="online-ring r2" /><div className="online-ring r3" />
          <Globe2 size={62} />
          <span className="float-chip c1"><Disc3 size={14} /> Wheel of Clues</span>
          <span className="float-chip c2"><Eye size={14} /> Who’s That?</span>
          <span className="float-chip c3"><Sparkles size={14} /> Trivia Blitz</span>
        </div>
      </div>

      {api.error && <div className="alert alert-bad mb-3"><ShieldAlert size={16} /> {api.error}</div>}
      {inviteCode && inviteCode.length === 6 && (
        <div className="alert alert-info mb-3">
          <Link2 size={16} />
          <div style={{ flex: 1 }}><strong>Invite link detected — room <span className="mono">{inviteCode}</span> is filled in below.</strong> Check your trainer name, then click <b>Join room</b>.</div>
        </div>
      )}

      <div className="online-landing-grid">
        <div className="col" style={{ gap: 18 }}>
          <section className="card card-pad">
            <div className="online-step-head">
              <span className="step-dot">1</span>
              <div>
                <div className="card-title" style={{ marginBottom: 2 }}><Sparkles /> Pick your trainer</div>
                <p className="card-sub">Shown to everyone in the room. No account or sign-up needed.</p>
              </div>
            </div>
            <div className="row wrap" style={{ gap: 10, marginTop: 12 }}>
              <div className="avatar-picker">
                {AVATARS.map((a) => (
                  <button key={a.id} type="button" title={a.label} className={`avatar-opt ${avatar === a.id ? 'active' : ''}`} onClick={() => setAvatar(a.id)} aria-label={`Choose avatar: ${a.label}`}>
                    <AvatarGlyph id={a.id} size={19} />
                  </button>
                ))}
              </div>
              <input className="input" style={{ flex: 1, minWidth: 180 }} value={displayName} maxLength={18} onChange={(e) => setDisplayName(e.target.value)} placeholder="Trainer name" aria-label="Trainer name" />
            </div>
            <div className="field-help">Pick any avatar and name your friends will see. You can change both later.</div>
          </section>

          <div>
            <div className="online-step-head" style={{ marginBottom: 10 }}>
              <span className="step-dot">2</span>
              <div>
                <div className="card-title" style={{ marginBottom: 2 }}>Host a room or join a friend</div>
                <p className="card-sub">The host creates a code and controls the setup. Everyone else joins with the code.</p>
              </div>
            </div>
            <div className="online-action-grid">
              <section className="card card-pad online-action-card">
                <div className="online-action-icon host"><Crown /></div>
                <h2 className="card-title" style={{ fontSize: 20 }}>Host a room</h2>
                <p className="card-sub">You get a private 6-character code to share. Once your friend joins, pick the game and press Start.</p>
                <ul className="mini-list">
                  <li>You choose the game, preset and rules</li>
                  <li>Everyone ticks their games so PokéArena finds what you share</li>
                  <li>Wheel of Clues, Who’s That? or Trivia Blitz</li>
                </ul>
                <button className="btn btn-primary btn-lg btn-block mt-3" onClick={handleCreate}>
                  {starting === 'create' ? <Loader2 className="spin-icon" /> : <Plus />} Create a room &amp; get code
                </button>
              </section>

              <section className={`card card-pad online-action-card ${inviteCode ? 'invited' : ''}`}>
                <div className="online-action-icon join"><LogIn /></div>
                <h2 className="card-title" style={{ fontSize: 20 }}>Join a room</h2>
                <p className="card-sub">Enter the host’s 6-character code — or open their invite link and it fills the code in for you.</p>
                <form onSubmit={handleJoin} style={{ marginTop: 14 }}>
                  <div className="row between" style={{ marginBottom: 6 }}>
                    <label className="field-label" htmlFor="join-code" style={{ margin: 0 }}><Link2 size={13} /> Room code</label>
                    <span className={`mono join-code-count ${joinReady ? 'ready' : ''}`}>{joinCode.length}/6</span>
                  </div>
                  <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                    <input
                      id="join-code"
                      className="input input-lg mono join-code-input"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                      placeholder="ABC123"
                      maxLength={6}
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      aria-describedby="join-code-help"
                    />
                    <button type="submit" className="btn btn-primary btn-lg join-room-btn" disabled={!joinReady || starting === 'join'}>
                      {starting === 'join' ? <Loader2 className="spin-icon" /> : <ArrowRight />} Join room
                    </button>
                  </div>
                </form>
                <div className="field-help" id="join-code-help">
                  {joinReady ? 'Code ready — click Join room.' : `Enter all 6 characters (${6 - joinCode.length} to go). Letters and numbers only.`}
                </div>
              </section>
            </div>
          </div>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><ListChecks /> What happens after you’re in</div>
            <div className="online-steps">
              <div><span>1</span><div><strong>Tick the games you own</strong><small>In the room, each player ticks their library on the left. PokéArena shows what everyone has in common (and falls back to Gameless if nothing matches).</small></div></div>
              <div><span>2</span><div><strong>Host picks a play style — or Custom rules</strong><small>Quick presets set every rule at once. Custom rules unlocks every knob. Either way, everyone sees the exact same “Game plan” before starting.</small></div></div>
              <div><span>3</span><div><strong>Host presses Start</strong><small>Everyone is pulled into the live game together. The reveal stays on screen until the host clicks Next round or Next question.</small></div></div>
            </div>
          </section>
        </div>

        <aside className="col" style={{ gap: 18 }}>
          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 12 }}><Users /> Who does what</div>
            <div className="online-steps">
              <div><span><Crown size={13} /></span><div><strong>Host</strong><small>Creates the room, picks the game and rules, starts the game and clicks Next round / Next question after each reveal.</small></div></div>
              <div><span><Gamepad2 size={13} /></span><div><strong>Everyone</strong><small>Ticks their game library, chats, and plays live. In Wheel of Clues and Who’s That? everyone answers at the same time — and Wheel of Clues can even be started solo.</small></div></div>
              <div><span><Settings2 size={13} /></span><div><strong>Rules stay visible</strong><small>The “Game plan” panel lists the exact rules and updates live whenever the host changes something.</small></div></div>
            </div>
          </section>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><Wifi /> Powered by a public relay</div>
            <p className="card-sub">Rooms sync over an encrypted public MQTT-over-WebSocket relay (EMQX with HiveMQ fallback) — no backend needed, which is why this whole site is a static Vercel deploy. Room codes are random, so use a fresh code with people you trust and don’t share personal info in chat.</p>
            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              <span className="pill pill-good"><Check size={11} /> No sign-up</span>
              <span className="pill pill-good"><Check size={11} /> Works across devices</span>
              <span className="pill pill-good"><Check size={11} /> Static hosting friendly</span>
            </div>
          </section>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><Gamepad2 /> No friends online right now?</div>
            <p className="card-sub">Every online game has a solo or local pass-&-play twin. Try Who’s That Pokémon?, Wheel of Clues, Trivia Blitz, Dexle, Stat Showdown, Type Trainer and Poké Sprint — all under Games &amp; Trivia.</p>
            <a href="/games" className="btn btn-secondary btn-block mt-2"><Gamepad2 /> Browse offline games <ArrowRight /></a>
          </section>
        </aside>
      </div>
    </div>
  )
}
