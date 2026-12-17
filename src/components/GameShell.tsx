import { useEffect, useState, type ReactNode } from 'react'
import { LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import { useApp } from '../store/AppStore'
import { Brand } from './Logo'
import { FullscreenButton } from './FullscreenButton'

/** Claims the cross-tab Focus Shield for as long as the calling game is mounted. */
export function useFocusLock(gameId: string, title: string) {
  const { acquireLock, heartbeatLock, releaseLock } = useApp()
  useEffect(() => {
    acquireLock(gameId, title)
    const iv = window.setInterval(() => heartbeatLock(), 1000)
    return () => {
      window.clearInterval(iv)
      releaseLock()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, title])
}

export function GameShell({
  gameId, title, icon, onExit, children, meta, exitLabel = 'End session',
}: {
  gameId: string
  title: string
  icon: ReactNode
  onExit: () => void
  children: ReactNode
  meta?: ReactNode
  exitLabel?: string
}) {
  useFocusLock(gameId, title)
  useEffect(() => {
    const prev = document.title
    document.title = `${title} · Focus Shield active · PokéArena`
    return () => { document.title = prev }
  }, [title])
  return (
    <div className="focus-shell">
      <header className="focus-topbar">
        <Brand subtitle={false} />
        <div className="focus-title">{icon}<span>{title}</span></div>
        <div className="focus-top-meta">
          {meta}
          <FullscreenButton />
          <span className="shield-pill" title="Encyclopedia, Study and other data pages are locked in every tab until this session ends.">
            <ShieldCheck /> Focus Shield ON
          </span>
          <button className="btn btn-secondary btn-sm" onClick={onExit}>
            <LogOut /> {exitLabel}
          </button>
        </div>
      </header>
      <main className="focus-body">{children}</main>
    </div>
  )
}

export function FocusShield({ title, gameTitle, expiresAt }: { title?: string; gameTitle?: string; expiresAt?: number }) {
  const [, force] = useTick()
  const remain = expiresAt ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)) : 0
  void force
  return (
    <div className="focus-shield">
      <div className="shield-card">
        <div className="shield-icon"><LockKeyhole /></div>
        <span className="pill pill-live"><i /> FOCUS SHIELD ACTIVE</span>
        <h1>Game in progress</h1>
        <p>
          <strong>{title || 'PokéArena'}</strong> is being played in another tab{gameTitle ? <> (<em>{gameTitle}</em>)</> : null}.
          The encyclopedia, study tools and all answers are locked across every tab so nobody can look them up mid-game.
        </p>
        <div className="shield-rules">
          <div className="shield-rule"><ShieldCheck /><span>Pokédex, Study Lab, facts and search are hidden while a game is live.</span></div>
          <div className="shield-rule"><ShieldCheck /><span>No peeking in a new tab — this shield follows the active session.</span></div>
          <div className="shield-rule"><ShieldCheck /><span>When the game ends (or its tab closes), everything unlocks automatically.</span></div>
        </div>
        <p style={{ fontSize: 13 }}>
          Finish or close the game tab to continue.{remain > 0 && <> Unlocking automatically in <span className="shield-count">{remain}s</span> if that tab is gone.</>}
        </p>
      </div>
    </div>
  )
}

function useTick() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const iv = window.setInterval(() => setN((x) => x + 1), 400)
    return () => window.clearInterval(iv)
  }, [])
  return [n, setN] as const
}
