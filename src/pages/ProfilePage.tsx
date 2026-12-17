import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award, BookOpen, Check, Clock, Download, Edit3, FileJson, Gamepad2, Heart, Lock, RotateCcw, Save, Sparkles, Star,
  Trash2, Trophy, Upload, UserRound, X, Zap,
} from 'lucide-react'
import { useApp, ACHIEVEMENTS, THEMES } from '../store/AppStore'
import { useData } from '../data/DataContext'
import { PokemonImage } from '../components/PokemonImage'
import { Modal } from '../components/Modal'
import { PageFooter } from '../components/Layout'
import { AVATARS, normalizeAvatarId } from '../lib/constants'
import { artUrl, genRoman, padDex } from '../lib/pokemon'
import { AvatarGlyph, AppIcon } from '../components/icons'

const GAME_LABELS: Record<string, string> = {
  whos: 'Who’s That Pokémon?', wheel: 'Wheel of Clues', trivia: 'Trivia Blitz', dexle: 'Dexle',
  higher: 'Higher or Lower', type: 'Type Trainer', sprint: 'Poké Sprint', online: 'Online Room', study: 'Study',
}

const TIER_COLORS: Record<string, string> = { bronze: '#d08a52', silver: '#b7c3d6', gold: '#f6c453', platinum: '#7de3ff' }

export default function ProfilePage() {
  const { profile, updateProfile, stats, level, levelProgress, xp, exportData, importData, resetProgress } = useApp()
  const { byId, core, details } = useData()
  const [nameDraft, setNameDraft] = useState(profile.name)
  const [savedFlash, setSavedFlash] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [cardBusy, setCardBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const fav = useMemo(() => (profile.favoritePokemon != null ? byId.get(profile.favoritePokemon) : null) || byId.get(25) || null, [profile.favoritePokemon, byId])
  const favorites = stats.favorites.map((id) => byId.get(id)).filter(Boolean)
  const unlocked = stats.unlocked || {}
  const unlockedCount = ACHIEVEMENTS.filter((a) => unlocked[a.id]).length
  const seenTypes = useMemo(() => {
    const set = new Set<string>()
    for (const id of stats.viewedDex) { const p = byId.get(id); if (p) p.types.forEach((t) => set.add(t)) }
    return set
  }, [stats.viewedDex, byId])

  const saveName = () => {
    const n = nameDraft.trim().slice(0, 18) || 'Trainer'
    updateProfile({ name: n })
    setNameDraft(n)
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 1600)
  }

  const downloadProgress = () => {
    const blob = new Blob([exportData()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `pokearena-${(profile.name || 'trainer').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-backup.json`; a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const onImportFile = (file: File | null) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const ok = importData(text)
      setImportMsg({ ok, text: ok ? 'Backup restored! Your settings, profile and progress have been imported.' : 'That file doesn’t look like a valid PokéArena backup.' })
      if (ok) { setNameDraft(''); window.setTimeout(() => setImportOpen(false), 1200) }
    }
    reader.readAsText(file)
  }

  const downloadTrainerCard = async () => {
    setCardBusy(true)
    try {
      const W = 1100, H = 620
      const canvas = document.createElement('canvas')
      canvas.width = W; canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no canvas')
      const theme = THEMES.find((t) => t.id === 'midnight') || THEMES[0]
      // Pull actual CSS accent values so the card matches the current theme.
      const cs = getComputedStyle(document.documentElement)
      const accent = cs.getPropertyValue('--accent').trim() || '#c8ff3d'
      const accent2 = cs.getPropertyValue('--accent-2').trim() || '#49e3ff'
      void theme
      const bg = ctx.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, '#080d1b'); bg.addColorStop(0.55, '#0d1730'); bg.addColorStop(1, '#101b36')
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
      // glow orbs
      const glow = (x: number, y: number, r: number, color: string) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
      }
      glow(120, 80, 360, hexA(accent, 0.24)); glow(1030, 560, 380, hexA(accent2, 0.22))
      // border + inner panel
      ctx.strokeStyle = hexA(accent, 0.6); ctx.lineWidth = 3; roundRect(ctx, 18, 18, W - 36, H - 36, 34); ctx.stroke()
      // brand
      ctx.fillStyle = '#ffffff'; ctx.font = '800 30px Sora, Segoe UI, sans-serif'; ctx.fillText('Poké', 56, 82)
      const wPoké = ctx.measureText('Poké').width
      ctx.fillStyle = accent; ctx.fillText('Arena', 56 + wPoké, 82)
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '600 12px Inter, Segoe UI, sans-serif'
      ctx.fillText('OFFICIAL TRAINER CARD', 58, 106)
      // icon badge + name (drawn with vector shapes so the PNG never depends on emoji fonts)
      ctx.fillStyle = hexA(accent, 0.16); roundRect(ctx, 54, 136, 72, 72, 22); ctx.fill()
      ctx.strokeStyle = hexA(accent, 0.55); ctx.lineWidth = 2; roundRect(ctx, 54, 136, 72, 72, 22); ctx.stroke()
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(90, 172, 19, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(71, 172); ctx.lineTo(109, 172); ctx.stroke()
      ctx.fillStyle = '#0b1225'; ctx.beginPath(); ctx.arc(90, 172, 7, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = accent2; ctx.lineWidth = 3; ctx.stroke()
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(90, 172, 2.4, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.font = '800 52px Sora, Segoe UI, sans-serif'; ctx.fillText(profile.name || 'Trainer', 150, 186)
      ctx.fillStyle = accent; ctx.font = '700 18px Inter, Segoe UI, sans-serif'; ctx.fillText(`LEVEL ${level}  ·  ${xp.toLocaleString()} XP`, 152, 218)
      // xp bar
      ctx.fillStyle = 'rgba(255,255,255,.1)'; roundRect(ctx, 152, 234, 430, 10, 5); ctx.fill()
      const grad = ctx.createLinearGradient(152, 0, 582, 0); grad.addColorStop(0, accent); grad.addColorStop(1, accent2)
      ctx.fillStyle = grad; roundRect(ctx, 152, 234, Math.max(10, 430 * levelProgress), 10, 5); ctx.fill()
      // stat tiles
      const tiles = [
        ['Games played', String(stats.gamesPlayed)],
        ['Correct answers', String(stats.totalCorrect)],
        ['Dex discovered', `${stats.viewedDex.length}/1347`],
        ['Achievements', `${unlockedCount}/${ACHIEVEMENTS.length}`],
        ['Favorites', String(stats.favorites.length)],
        ['Best Dexle streak', String(stats.dexleMaxStreak)],
        ['Sprint record', String(stats.sprintBest)],
        ['Wheel wins', String(stats.wheelWins)],
      ]
      tiles.forEach(([label, val], i) => {
        const col = i % 4, row = Math.floor(i / 4)
        const x = 56 + col * 174, y = 330 + row * 112
        ctx.fillStyle = 'rgba(255,255,255,.055)'; roundRect(ctx, x, y, 160, 96, 18); ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, 160, 96, 18); ctx.stroke()
        ctx.fillStyle = '#ffffff'; ctx.font = '800 30px Sora, Segoe UI, sans-serif'; ctx.fillText(val, x + 16, y + 48)
        ctx.fillStyle = 'rgba(255,255,255,.58)'; ctx.font = '600 12.5px Inter, Segoe UI, sans-serif'; ctx.fillText(label, x + 16, y + 74)
      })
      // favorite pokemon image
      const favX = 770, favY = 92, favR = 150
      ctx.save()
      ctx.beginPath(); ctx.arc(favX + favR, favY + favR, favR, 0, Math.PI * 2); ctx.clip()
      const g2 = ctx.createRadialGradient(favX + favR, favY + favR - 30, 10, favX + favR, favY + favR, favR)
      g2.addColorStop(0, hexA(accent2, 0.26)); g2.addColorStop(1, 'rgba(255,255,255,.02)')
      ctx.fillStyle = g2; ctx.fillRect(favX, favY, favR * 2, favR * 2)
      ctx.restore()
      if (fav) {
        try {
          const img = await loadImage(artUrl(fav.id))
          const size = 280
          ctx.drawImage(img, favX + favR - size / 2, favY + favR - size / 2 - 6, size, size)
        } catch { /* image optional */ }
        ctx.textAlign = 'center'
        ctx.fillStyle = '#ffffff'; ctx.font = '800 24px Sora, Segoe UI, sans-serif'; ctx.fillText(fav.display, favX + favR, favY + favR * 2 + 36)
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '600 13px Inter, Segoe UI, sans-serif'; ctx.fillText(`Favorite Pokémon · ${padDex(fav.speciesId)}`, favX + favR, favY + favR * 2 + 58)
        ctx.textAlign = 'left'
      }
      // footer
      ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.font = '500 13px Inter, Segoe UI, sans-serif'
      ctx.fillText(`Every Pokémon. Every clue. One arena.  ·  Generated ${new Date().toLocaleDateString()}`, 58, H - 44)
      ctx.textAlign = 'right'; ctx.fillStyle = accent; ctx.font = '700 13px Inter, Segoe UI, sans-serif'; ctx.fillText('pokearena', W - 58, H - 44); ctx.textAlign = 'left'
      const a = document.createElement('a')
      a.href = canvas.toDataURL('image/png'); a.download = `pokearena-trainer-card-${(profile.name || 'trainer').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`; a.click()
    } catch (e) {
      // ignore canvas failures
    } finally {
      setCardBusy(false)
    }
  }

  return (
    <div className="page profile-page">
      <div className="page-head">
        <div>
          <div className="eyebrow"><UserRound size={13} /> Trainer Profile</div>
          <h1 className="page-title">Your PokéArena journey</h1>
          <p className="page-sub">Level {level} · {xp.toLocaleString()} XP · {unlockedCount} of {ACHIEVEMENTS.length} achievements unlocked. Everything here is stored locally in this browser — export a backup any time.</p>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn btn-primary" onClick={downloadTrainerCard} disabled={cardBusy}><Download /> {cardBusy ? 'Rendering…' : 'Download trainer card PNG'}</button>
        </div>
      </div>

      <div className="profile-layout">
        <section className="trainer-card-visual card">
          <div className="trainer-card-glow" aria-hidden="true" />
          <div className="trainer-card-top">
            <div className="brand-word" style={{ fontSize: 20 }}>Poké<span>Arena</span></div>
            <span className="pill pill-accent">LEVEL {level}</span>
          </div>
          <div className="trainer-card-main">
            <div className="trainer-card-fav">
              {fav && <PokemonImage pokemon={fav} className="trainer-fav-art" loading="eager" alt={fav.display} />}
            </div>
            <div className="trainer-card-id">
              <div className="trainer-card-avatar"><AvatarGlyph id={profile.avatar} size={26} /></div>
              <div>
                <div className="trainer-card-name">{profile.name || 'Trainer'}</div>
                <div className="muted" style={{ fontSize: 12.5 }}>{xp.toLocaleString()} XP · {levelProgress >= 1 ? 'Max level' : `${Math.round(levelProgress * 100)}% to level ${level + 1}`}</div>
              </div>
            </div>
          </div>
          <div className="side-xp" style={{ margin: '14px 0 16px', height: 8 }}><i style={{ width: `${Math.round(levelProgress * 100)}%` }} /></div>
          <div className="trainer-card-stats">
            <div><strong>{stats.gamesPlayed}</strong><span>games played</span></div>
            <div><strong>{stats.totalCorrect}</strong><span>correct answers</span></div>
            <div><strong>{stats.viewedDex.length}<small>/{core.pokemon.length}</small></strong><span>discovered</span></div>
            <div><strong>{unlockedCount}<small>/{ACHIEVEMENTS.length}</small></strong><span>achievements</span></div>
          </div>
          <div className="trainer-card-foot">
            {fav ? <span><Star size={12} /> Favorite: {fav.display} · {fav.genus}</span> : <span>Pick a favorite Pokémon in the Pokédex</span>}
            <span style={{ marginLeft: 'auto' }}>{new Date().toLocaleDateString()}</span>
          </div>
        </section>

        <div className="col" style={{ gap: 18 }}>
          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 12 }}><Edit3 /> Edit trainer</div>
            <label className="field-label" htmlFor="profile-name">Trainer name</label>
            <div className="row" style={{ gap: 8 }}>
              <input id="profile-name" className="input" value={nameDraft} maxLength={18} onChange={(e) => setNameDraft(e.target.value)} placeholder="Trainer name" onKeyDown={(e) => { if (e.key === 'Enter') saveName() }} />
              <button className="btn btn-primary" onClick={saveName}><Save /> {savedFlash ? 'Saved!' : 'Save'}</button>
            </div>
            <div className="field-label" style={{ marginTop: 14 }}>Avatar</div>
            <div className="avatar-picker">
              {AVATARS.map((a) => (
                <button key={a.id} type="button" title={a.label} className={`avatar-opt ${normalizeAvatarId(profile.avatar) === a.id ? 'active' : ''}`} onClick={() => updateProfile({ avatar: a.id })} aria-label={`Choose avatar: ${a.label}`}>
                  <AvatarGlyph id={a.id} size={19} />
                </button>
              ))}
            </div>
            <div className="field-label" style={{ marginTop: 14 }}><Heart size={13} /> Favorite Pokémon (shown on your trainer card)</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {[25, 6, 448, 133, 94, 149, 384, 906].map((id) => {
                const p = byId.get(id)
                if (!p) return null
                return (
                  <button key={id} className={`fav-pick ${profile.favoritePokemon === id ? 'active' : ''}`} onClick={() => updateProfile({ favoritePokemon: id })} title={p.display}>
                    <PokemonImage pokemon={p} style="pixel" className="fav-pick-art" decorative />
                  </button>
                )
              })}
              <Link to="/dex" className="btn btn-ghost btn-sm">Pick any in Pokédex <Sparkles size={13} /></Link>
            </div>
            <div className="field-help">Tip: open any Pokédex entry and press “Set as card favorite” to feature any of the 1,347 forms here. Hearts add Pokémon to your favorites collection below.</div>
          </section>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 10 }}><Zap /> Progress snapshot</div>
            <div className="summary-list">
              <div><span>Dex discovered</span><strong>{stats.viewedDex.length} of {core.pokemon.length}</strong></div>
              <div><span>Types seen in Pokédex</span><strong>{seenTypes.size} of 18</strong></div>
              <div><span>Flashcards mastered</span><strong>{stats.studyMastered.length}</strong></div>
              <div><span>Best Who’s That streak</span><strong>{stats.whosBestStreak}</strong></div>
              <div><span>Best Higher/Lower streak</span><strong>{stats.higherBestStreak}</strong></div>
              <div><span>Best Type Trainer streak</span><strong>{stats.typeBestStreak}</strong></div>
              <div><span>Trivia best score</span><strong>{stats.triviaBest} correct</strong></div>
              <div><span>Wheel wins</span><strong>{stats.wheelWins} of {stats.wheelPlayed}</strong></div>
              <div><span>Dexle solves</span><strong>{stats.dexleWins} of {stats.dexlePlayed}</strong></div>
              <div><span>Online games</span><strong>{stats.onlinePlayed}</strong></div>
            </div>
          </section>
        </div>
      </div>

      <div className="section-head"><h2 className="section-title"><Award /> Achievements <span className="pill">{unlockedCount}/{ACHIEVEMENTS.length}</span></h2></div>
      <div className="achievements-grid">
        {ACHIEVEMENTS.map((a) => {
          const has = !!unlocked[a.id]
          return (
            <div key={a.id} className={`achievement-card card ${has ? 'unlocked' : 'locked'}`} style={{ ['--tier' as string]: TIER_COLORS[a.tier] }}>
              <div className="achievement-icon">{has ? <AppIcon name={a.icon} size={19} /> : <Lock size={18} />}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 6 }}><strong>{a.title}</strong><span className="pill" style={{ fontSize: 9.5, padding: '1px 6px', color: TIER_COLORS[a.tier], borderColor: TIER_COLORS[a.tier] }}>{a.tier}</span></div>
                <p>{a.desc}</p>
                {has && <small><Check size={11} /> Unlocked {new Date(unlocked[a.id]).toLocaleDateString()}</small>}
              </div>
            </div>
          )
        })}
      </div>

      <div className="profile-lower-grid">
        <section className="card card-pad">
          <div className="row between mb-2"><div className="card-title"><Heart /> Favorites <span className="pill">{favorites.length}</span></div><Link to="/dex" className="link-more">Find more <BookOpen size={13} /></Link></div>
          {favorites.length === 0 ? (
            <p className="muted" style={{ fontSize: 13.5 }}>No favorites yet. Open any Pokédex entry and tap the heart — your favorites appear here and on your home page.</p>
          ) : (
            <div className="fav-grid">
              {favorites.map((p) => p && (
                <Link key={p.id} to={`/dex/${p.id}`} className="fav-card" title={p.display}>
                  <PokemonImage pokemon={p} className="fav-card-art" decorative />
                  <strong>{p.display}</strong>
                  <small>{padDex(p.speciesId)} · Gen {genRoman(p.gen)}</small>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <div className="card-title" style={{ marginBottom: 12 }}><Clock /> Recent activity</div>
          {stats.history.length === 0 ? (
            <p className="muted" style={{ fontSize: 13.5 }}>Nothing here yet — finish a game, trivia run, Dexle or online session and it’ll show up in your activity feed.</p>
          ) : (
            <div className="history-list">
              {stats.history.slice(0, 12).map((h, i) => (
                <div key={i} className="history-row">
                  <span className="history-icon">{h.won === true ? <Trophy size={14} /> : h.won === false ? <Gamepad2 size={14} /> : <Gamepad2 size={14} />}</span>
                  <div style={{ flex: 1, minWidth: 0 }}><strong>{h.text}</strong><small>{GAME_LABELS[h.game] || h.game} · {new Date(h.date).toLocaleString()}</small></div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <div className="card-title" style={{ marginBottom: 10 }}><FileJson /> Data &amp; backups</div>
          <p className="card-sub" style={{ marginBottom: 12 }}>Everything lives in this browser’s local storage: settings, profile, stats, favorites, achievements, Dexle streak and game progress. Export a JSON backup to move between devices, or import an old one.</p>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn btn-secondary" onClick={downloadProgress}><Download /> Export backup JSON</button>
            <button className="btn btn-secondary" onClick={() => { setImportMsg(null); setImportOpen(true) }}><Upload /> Import backup</button>
            <button className="btn btn-danger" onClick={() => setResetOpen(true)}><Trash2 /> Reset progress</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => onImportFile(e.target.files?.[0] || null)} />
          <div className="field-help">Backups include your trainer profile, settings and achievements. They never include online rooms or passwords — there are none.</div>
        </section>
      </div>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import a PokéArena backup" subtitle="Choose a previously exported JSON file or paste its contents.">
        <input type="file" accept="application/json,.json" className="input" onChange={(e) => onImportFile(e.target.files?.[0] || null)} />
        <div className="field-label" style={{ marginTop: 14 }}>…or paste JSON</div>
        <textarea className="textarea" rows={7} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder='{ "app": "pokearena", ... }' />
        {importMsg && <div className={`alert ${importMsg.ok ? 'alert-good' : 'alert-bad'} mt-2`}>{importMsg.ok ? <Check size={15} /> : <X size={15} />} {importMsg.text}</div>}
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={() => setImportOpen(false)}>Close</button>
          <button className="btn btn-primary" onClick={() => {
            const ok = importData(importText)
            setImportMsg({ ok, text: ok ? 'Backup restored! Your profile, settings and progress have been imported.' : 'That text doesn’t look like a valid PokéArena backup.' })
            if (ok) { setNameDraft(''); window.setTimeout(() => setImportOpen(false), 1000) }
          }} disabled={!importText.trim()}><Upload /> Import pasted JSON</button>
        </div>
      </Modal>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Reset all progress?" subtitle="This clears stats, achievements, favorites, mastered cards and history. Your settings and profile name stay untouched." actions={
        <>
          <button className="btn btn-secondary" onClick={() => setResetOpen(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => { resetProgress(); setResetOpen(false) }}><RotateCcw /> Yes, reset progress</button>
        </>
      }>
        <div className="alert alert-bad"><Trash2 size={16} /> This cannot be undone. Export a backup first if you might want your progress back.</div>
      </Modal>
      <PageFooter />
    </div>
  )
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function hexA(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  if (Number.isNaN(n)) return `rgba(200,255,61,${alpha})`
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image failed'))
    img.src = src
  })
}


