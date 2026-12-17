import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen, ChevronRight, Dices, FlaskConical, Gamepad2, Globe2, Home, Search, Settings, ShieldCheck, Sparkles, Trophy, UserRound, X, Zap,
} from 'lucide-react'
import { Brand, LogoMark } from './Logo'
import { useApp, type AchievementDef } from '../store/AppStore'
import { useData } from '../data/DataContext'
import { useOnline } from '../online/OnlineProvider'
import { padDex, suggestPokemon, genRoman } from '../lib/pokemon'
import { TypeDots } from './TypeBadge'
import { AvatarGlyph, AppIcon } from './icons'
import { FullscreenButton } from './FullscreenButton'

const NAV_MAIN = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/games', label: 'Games & Trivia', icon: Gamepad2, badge: 'LIVE' },
  { to: '/online', label: 'Play Online', icon: Globe2, badge: 'NEW' },
]
const NAV_EXPLORE = [
  { to: '/dex', label: 'Pokédex', icon: BookOpen },
  { to: '/study', label: 'Study Lab', icon: FlaskConical },
]
const NAV_YOU = [
  { to: '/profile', label: 'Trainer Profile', icon: UserRound },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const PAGE_ROUTES = [
  { to: '/', label: 'Home', sub: 'Your game-night hub', icon: Home, keys: 'home dashboard start' },
  { to: '/games', label: 'Games & Trivia', sub: 'All 7 games + trivia', icon: Gamepad2, keys: 'games play trivia wheel wordle dexle higher lower type sprint' },
  { to: '/online', label: 'Play Online', sub: 'Create or join a room', icon: Globe2, keys: 'online room friends multiplayer lobby' },
  { to: '/dex', label: 'Pokédex', sub: 'Every Pokémon, every detail', icon: BookOpen, keys: 'dex pokedex encyclopedia pokemon stats' },
  { to: '/study', label: 'Study Lab', sub: 'Type chart, flashcards, teams', icon: FlaskConical, keys: 'study learn type chart team compare facts moves abilities' },
  { to: '/profile', label: 'Trainer Profile', sub: 'XP, favorites, achievements', icon: UserRound, keys: 'profile trainer achievements favorites export card' },
  { to: '/settings', label: 'Settings', sub: 'Themes, timers, shield & preferences', icon: Settings, keys: 'settings theme accent colors timers sound answer mode' },
]

function titleForPath(pathname: string): string {
  if (pathname === '/') return 'Home'
  if (pathname.startsWith('/dex/')) return 'Pokédex · Entry'
  if (pathname.startsWith('/dex')) return 'Pokédex'
  if (pathname.startsWith('/play/')) return 'Games & Trivia · Live'
  if (pathname.startsWith('/games')) return 'Games & Trivia'
  if (pathname.startsWith('/online')) return 'Play Online'
  if (pathname.startsWith('/study')) return 'Study Lab'
  if (pathname.startsWith('/profile')) return 'Trainer Profile'
  if (pathname.startsWith('/settings')) return 'Settings'
  return 'PokéArena'
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { stats, profile, newAchievements, clearNewAchievements, lock, xp, level, levelProgress } = useApp()
  const online = useOnline()
  const liveLobby = online.role && online.room?.phase === 'lobby' ? online.room : null
  const { core } = useData()
  const [cmdkOpen, setCmdkOpen] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')
  const [cmdActive, setCmdActive] = useState(0)
  const cmdInputRef = useRef<HTMLInputElement>(null)

  // Close the palette whenever a game takes the Focus Shield or the route changes.
  useEffect(() => { setCmdkOpen(false) }, [location.pathname, lock])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (lock) return
        e.preventDefault()
        setCmdkOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lock])

  useEffect(() => {
    if (cmdkOpen) {
      setCommandQuery('')
      setCmdActive(0)
      window.setTimeout(() => cmdInputRef.current?.focus(), 30)
    }
  }, [cmdkOpen])

  // Auto-dismiss achievement toasts
  useEffect(() => {
    if (!newAchievements.length) return
    const t = window.setTimeout(() => clearNewAchievements(), 5200)
    return () => window.clearTimeout(t)
  }, [newAchievements, clearNewAchievements])

  const cmdPages = useMemo(() => {
    const q = commandQuery.trim().toLowerCase()
    if (!q) return PAGE_ROUTES
    return PAGE_ROUTES.filter((p) => p.label.toLowerCase().includes(q) || p.keys.includes(q) || p.sub.toLowerCase().includes(q))
  }, [commandQuery])
  const cmdPokemon = useMemo(() => {
    const q = commandQuery.trim()
    if (!q) return []
    return suggestPokemon(core.pokemon, q, 7).map((s) => s.pokemon)
  }, [commandQuery, core.pokemon])
  const flatCmd = useMemo(() => {
    const items: { go: () => void }[] = []
    for (const p of cmdPages) items.push({ go: () => navigate(p.to) })
    for (const p of cmdPokemon) items.push({ go: () => navigate(`/dex/${p.id}`) })
    return items
  }, [cmdPages, cmdPokemon, navigate])

  useEffect(() => { setCmdActive(0) }, [commandQuery])

  const onCmdKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setCmdkOpen(false); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setCmdActive((a) => Math.min(flatCmd.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCmdActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const item = flatCmd[cmdActive]
      if (item) { item.go(); setCmdkOpen(false) }
    }
  }

  const navClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? 'active' : ''}`
  const isGamesActive = location.pathname.startsWith('/games') || location.pathname.startsWith('/play')

  return (
    <>
      <div className="bg-fx" aria-hidden="true">
        <div className="bg-orb o1" /><div className="bg-orb o2" /><div className="bg-orb o3" />
      </div>
      <div className="app-shell">
        <aside className="sidebar">
          <NavLink to="/" aria-label="PokéArena home"><Brand /></NavLink>
          <nav aria-label="Primary">
            <div className="nav-group">
              <div className="nav-group-title">Play</div>
              {NAV_MAIN.map((item) => {
                const Icon = item.icon
                if (item.to === '/games') {
                  return (
                    <NavLink key={item.to} to={item.to} className={`nav-link ${isGamesActive ? 'active' : ''}`}>
                      <Icon /><span>{item.label}</span>{item.badge && <span className="nav-badge">{item.badge}</span>}
                    </NavLink>
                  )
                }
                if (item.to === '/online') {
                  return (
                    <NavLink key={item.to} to={item.to} className={navClass}>
                      <Icon /><span>{item.label}</span>
                      {liveLobby ? <span className="nav-badge nav-badge-live"><i />{liveLobby.code}</span> : item.badge && <span className="nav-badge">{item.badge}</span>}
                    </NavLink>
                  )
                }
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                    <Icon /><span>{item.label}</span>{item.badge && <span className="nav-badge">{item.badge}</span>}
                  </NavLink>
                )
              })}
            </div>
            <div className="nav-group">
              <div className="nav-group-title">Explore</div>
              {NAV_EXPLORE.map((item) => {
                const Icon = item.icon
                return <NavLink key={item.to} to={item.to} className={navClass}><Icon /><span>{item.label}</span></NavLink>
              })}
            </div>
            <div className="nav-group">
              <div className="nav-group-title">You</div>
              {NAV_YOU.map((item) => {
                const Icon = item.icon
                return <NavLink key={item.to} to={item.to} className={navClass}><Icon /><span>{item.label}</span></NavLink>
              })}
            </div>
          </nav>
          <div className="sidebar-foot">
            <NavLink to="/profile" className="side-card">
              <div className="side-card-top">
                <div className="side-avatar"><AvatarGlyph id={profile.avatar} size={19} /></div>
                <div style={{ minWidth: 0 }}>
                  <div className="side-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{profile.name || 'Trainer'}</div>
                  <div className="side-lvl">Level {level} · {xp.toLocaleString()} XP</div>
                </div>
              </div>
              <div className="side-xp"><i style={{ width: `${Math.round(levelProgress * 100)}%` }} /></div>
            </NavLink>
            <div className="side-tip">
              <ShieldCheck />
              <span>Focus Shield seals the Pokédex in every tab while you play.</span>
            </div>
          </div>
        </aside>

        <div className="main-wrap">
          <header className="topbar">
            <div className="topbar-crumb">
              <span>PokéArena</span><ChevronRight /><strong>{titleForPath(location.pathname)}</strong>
            </div>
            <button className="top-search" onClick={() => setCmdkOpen(true)} aria-label="Search Pokémon or jump to a page">
              <Search /><span>Search Pokémon or jump to…</span><kbd className="kbd">⌘K</kbd>
            </button>
            {liveLobby && (
              <NavLink to="/online" className="room-live-chip" title={`Room ${liveLobby.code} is live — click to return to the lobby`}>
                <span className="room-live-dot" /><Globe2 size={13} /> Room <b className="mono">{liveLobby.code}</b> live
              </NavLink>
            )}
            <FullscreenButton />
            <span className="shield-chip" title="Focus Shield locks all data pages across tabs whenever a game starts.">
              <ShieldCheck /> Shield ready
            </span>
            <NavLink to="/profile" className="top-avatar" aria-label="Open trainer profile"><AvatarGlyph id={profile.avatar} size={18} /></NavLink>
          </header>

          <div className="mobile-bar">
            <NavLink to="/" aria-label="PokéArena home"><Brand subtitle={false} /></NavLink>
            <span className="spacer" />
            {liveLobby && (
              <NavLink to="/online" className="mobile-room-chip" aria-label={`Room ${liveLobby.code} live — return to lobby`}>
                <span className="room-live-dot" /><span className="mono">{liveLobby.code}</span>
              </NavLink>
            )}
            <button className="btn btn-ghost btn-icon" onClick={() => setCmdkOpen(true)} aria-label="Search"><Search /></button>
            <FullscreenButton iconOnly />
            <NavLink to="/profile" className="top-avatar" aria-label="Open trainer profile"><AvatarGlyph id={profile.avatar} size={18} /></NavLink>
          </div>

          {children}
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}><Home />Home</NavLink>
        <NavLink to="/games" className={() => (isGamesActive ? 'active' : '')}><Gamepad2 />Games</NavLink>
        <NavLink to="/dex" className={navClass}><BookOpen />Pokédex</NavLink>
        <NavLink to="/online" className={navClass}><Globe2 />Online</NavLink>
        <NavLink to="/study" className={navClass}><FlaskConical />Study</NavLink>
      </nav>

      {cmdkOpen && !lock && (
        <div className="cmdk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setCmdkOpen(false) }}>
          <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command palette">
            <div className="cmdk-input">
              <Search />
              <input
                ref={cmdInputRef}
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                onKeyDown={onCmdKey}
                placeholder="Search every Pokémon or jump to a page…"
                aria-label="Search Pokémon or pages"
              />
              <button className="modal-close" onClick={() => setCmdkOpen(false)} aria-label="Close search"><X /></button>
            </div>
            <div className="cmdk-body">
              {cmdPages.length > 0 && (
                <>
                  <div className="cmdk-group">Jump to</div>
                  {cmdPages.map((p, i) => {
                    const Icon = p.icon
                    return (
                      <button key={p.to} className={`cmdk-item ${cmdActive === i ? 'active' : ''}`} onMouseEnter={() => setCmdActive(i)} onClick={() => { navigate(p.to); setCmdkOpen(false) }}>
                        <span className="cmdk-item-icon"><Icon /></span>
                        <span><span className="cmdk-item-title">{p.label}</span><span className="cmdk-item-sub" style={{ display: 'block' }}>{p.sub}</span></span>
                      </button>
                    )
                  })}
                </>
              )}
              {cmdPokemon.length > 0 && (
                <>
                  <div className="cmdk-group">Pokémon</div>
                  {cmdPokemon.map((p, j) => {
                    const idx = cmdPages.length + j
                    return (
                      <button key={p.id} className={`cmdk-item ${cmdActive === idx ? 'active' : ''}`} onMouseEnter={() => setCmdActive(idx)} onClick={() => { navigate(`/dex/${p.id}`); setCmdkOpen(false) }}>
                        <span className="cmdk-item-icon" style={{ background: 'transparent' }}><img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.id}.png`} alt="" loading="lazy" /></span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span className="cmdk-item-title">{p.display}</span>
                          <span className="cmdk-item-sub" style={{ display: 'block' }}>{padDex(p.speciesId)} · Gen {genRoman(p.gen)} · {p.genus}</span>
                        </span>
                        <TypeDots types={p.types} />
                      </button>
                    )
                  })}
                </>
              )}
              {commandQuery.trim() && cmdPages.length === 0 && cmdPokemon.length === 0 && (
                <div className="ta-empty">Nothing found for “{commandQuery}”. Try a Pokémon name or a page like “settings”.</div>
              )}
            </div>
            <div className="cmdk-foot">
              <span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navigate</span>
              <span><kbd className="kbd">↵</kbd> open</span>
              <span><kbd className="kbd">esc</kbd> close</span>
              <span style={{ marginLeft: 'auto' }}>{core.meta.pokemonCount.toLocaleString()} Pokémon indexed</span>
            </div>
          </div>
        </div>
      )}

      {newAchievements.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {newAchievements.slice(-2).map((a: AchievementDef) => (
            <div className="toast" key={a.id + a.title}>
              <div className="toast-icon"><AppIcon name={a.icon} size={19} /></div>
              <div>
                <div className="toast-title"><Trophy size={12} style={{ display: 'inline', verticalAlign: -1, marginRight: 4, color: 'var(--accent)' }} />Achievement unlocked · {a.title}</div>
                <div className="toast-desc">{a.desc}</div>
              </div>
              <button onClick={clearNewAchievements} aria-label="Dismiss"><X size={15} /></button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

export function PageFooter() {
  const { stats, profile } = useApp()
  return (
    <footer className="app-foot">
      <LogoMark size={22} />
      <span>PokéArena · Fan-made, non-commercial project. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. Data via PokéAPI.</span>
      <span style={{ marginLeft: 'auto' }} className="hide-mobile">{profile.name} · {stats.viewedDex.length}/1,347 discovered</span>
    </footer>
  )
}
