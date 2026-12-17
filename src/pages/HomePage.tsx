import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BookOpen, Brain, CalendarDays, Check, Disc3, Dices, Eye, EyeOff, Flame, Gamepad2, Globe2, Heart,
  Keyboard, Lightbulb, Play, RefreshCw, ShieldCheck, Sparkles, Star, Swords, Target, TrendingUp, Trophy, Users, Zap,
} from 'lucide-react'
import { useData } from '../data/DataContext'
import { useApp, ACHIEVEMENTS } from '../store/AppStore'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { AvatarGlyph } from '../components/icons'
import { PageFooter } from '../components/Layout'
import { GENERATIONS } from '../lib/constants'
import { buildFacts, featuredPokemon } from '../lib/facts'
import { hashString, latestFlavor, padDex, todayKey } from '../lib/pokemon'

export default function HomePage() {
  const { core, details, byId } = useData()
  const { profile, stats, level, levelProgress, xp } = useApp()
  const [factIndex, setFactIndex] = useState(() => hashString(todayKey()) % 1000)
  const today = todayKey()
  const featured = useMemo(() => {
    const base = core.pokemon.filter((p) => p.isDefault)
    return featuredPokemon(base, today, hashString)
  }, [core.pokemon, today])
  const favorites = stats.favorites.map((id) => byId.get(id)).filter(Boolean).slice(-4).reverse()
  const facts = useMemo(() => buildFacts(core, details), [core, details])
  const fact = facts[factIndex % facts.length]
  const flavor = latestFlavor(details, featured.speciesId)
  const totalEntries = useMemo(() => Object.values(details.species).reduce((a, s) => a + s.flavor.length, 0), [details.species])
  const unlockedCount = Object.keys(stats.unlocked).length

  const quickGames = [
    { to: '/play/whos-that?mode=color', title: 'Who’s That Pokémon?', desc: 'Full-color cut-outs, zero context.', icon: <Eye />, tone: '#38bdf8', artId: 352, silhouette: false },
    { to: '/play/whos-that?mode=silhouette', title: 'Silhouette Mode', desc: 'Pure black masks. Colored only if you enable it.', icon: <EyeOff />, tone: '#a78bfa', artId: 352, silhouette: true },
    { to: '/play/wheel', title: 'Wheel of Clues', desc: 'The video’s secret-Pokémon wheel game.', icon: <Disc3 />, tone: '#c084fc', artId: 720, silhouette: false },
    { to: '/play/trivia', title: 'Trivia Blitz', desc: 'Auto-built questions from every corner of the dex.', icon: <Brain />, tone: '#fbbf24', artId: 199, silhouette: false },
    { to: '/play/dexle', title: 'Dexle', desc: 'Pokémon Wordle — daily & free play.', icon: <CalendarDays />, tone: '#34d399', artId: 137, silhouette: false },
    { to: '/online', title: 'Play Online', desc: 'Rooms, shared games & Smart Split groups.', icon: <Globe2 />, tone: '#ff5f7e', artId: 25, silhouette: false },
  ]

  const dexShortcuts = [
    { label: 'All 1,025 species', to: '/dex' },
    { label: 'Legendary', to: '/dex?special=legendary' },
    { label: 'Starters', to: '/dex?special=starter' },
    { label: 'Every form', to: '/dex?forms=all' },
    { label: 'Gen IX · Paldea', to: '/dex?gen=9' },
    { label: 'Scarlet & Violet dex', to: '/dex?game=21' },
    { label: 'Legends: Z-A', to: '/dex?game=22' },
  ]

  return (
    <div className="page home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="eyebrow"><Sparkles size={13} /> Welcome back, {profile.name || 'Trainer'}</div>
          <h1 className="home-title">Every Pokémon.<br /><span>Every clue.</span> One arena.</h1>
          <p className="home-sub">
            The encyclopedia-grade Pokédex for all {core.meta.speciesCount.toLocaleString()} species and {core.meta.pokemonCount.toLocaleString()} forms — wrapped around a full game night.
            Who’s That in color or silhouette, the Wheel of Clues from the video, live trivia, Dexle, online rooms and way more.
          </p>
          <div className="row wrap" style={{ gap: 10, marginTop: 20 }}>
            <Link to="/games" className="btn btn-primary btn-lg"><Gamepad2 /> Jump into a game <ArrowRight /></Link>
            <Link to="/dex" className="btn btn-secondary btn-lg"><BookOpen /> Explore the Pokédex</Link>
            <Link to="/online" className="btn btn-secondary btn-lg"><Globe2 /> Play online</Link>
          </div>
          <div className="row wrap" style={{ gap: 7, marginTop: 18 }}>
            {dexShortcuts.map((s) => <Link key={s.to} to={s.to} className="chip">{s.label}</Link>)}
          </div>
        </div>

        <div className="home-featured card">
          <div className="home-featured-bg" aria-hidden="true" />
          <div className="row between" style={{ position: 'relative', zIndex: 1 }}>
            <span className="pill pill-accent"><Star size={12} /> Pokémon of the day</span>
            <span className="pill mono">{padDex(featured.speciesId)}</span>
          </div>
          <div className="home-featured-art">
            <PokemonImage pokemon={featured} className="featured-art" loading="eager" alt={featured.display} />
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div className="row wrap" style={{ gap: 6 }}>{featured.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
            <h2 className="home-featured-name">{featured.display}</h2>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{featured.genus} · BST {featured.bst} · Gen {featured.gen}</div>
            {flavor && <p className="home-featured-quote">“{flavor.text}”<span>— {flavor.version} Pokédex</span></p>}
            <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
              <Link to={`/dex/${featured.id}`} className="btn btn-primary btn-sm">Open entry <ArrowRight /></Link>
              <Link to={`/play/whos-that?mode=silhouette`} className="btn btn-secondary btn-sm"><EyeOff /> Test yourself</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="home-stat-strip card">
        {[
          { v: core.meta.speciesCount.toLocaleString(), l: 'species', icon: <BookOpen /> },
          { v: core.meta.pokemonCount.toLocaleString(), l: 'forms', icon: <Sparkles /> },
          { v: totalEntries.toLocaleString(), l: 'Pokédex entries', icon: <Flame /> },
          { v: core.games.length, l: 'games covered', icon: <Gamepad2 /> },
          { v: '7', l: 'game modes + trivia', icon: <Dices /> },
          { v: `${stats.gamesPlayed}`, l: 'your games played', icon: <Trophy /> },
        ].map((s) => (
          <div key={s.l} className="home-stat">
            <span className="home-stat-icon">{s.icon}</span>
            <strong>{s.v}</strong>
            <span>{s.l}</span>
          </div>
        ))}
      </section>

      <div className="section-head">
        <h2 className="section-title"><Gamepad2 /> Pick a game, any game</h2>
        <Link to="/games" className="link-more">See all games &amp; full setup <ArrowRight /></Link>
      </div>
      <div className="home-games-grid">
        {quickGames.map((g) => {
          const art = byId.get(g.artId)
          return (
            <Link key={g.to} to={g.to} className="home-game-card card card-hover" style={{ ['--tone' as string]: g.tone }}>
              <div className="home-game-art" aria-hidden="true">
                {art && <PokemonImage pokemon={art} silhouette={g.silhouette} loading="lazy" decorative className="home-game-img" />}
              </div>
              <div className="home-game-icon" style={{ ['--tone' as string]: g.tone }}>{g.icon}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{g.title}</h3>
                <p>{g.desc}</p>
              </div>
              <ArrowRight size={17} className="home-game-arrow" />
            </Link>
          )
        })}
      </div>

      <div className="section-head">
        <h2 className="section-title"><BookOpen /> Browse by generation</h2>
        <Link to="/dex" className="link-more">Open full Pokédex <ArrowRight /></Link>
      </div>
      <div className="gen-grid">
        {GENERATIONS.map((g) => {
          const starter = byId.get(g.starters[0])
          const count = core.pokemon.filter((p) => p.isDefault && p.gen === g.id).length
          return (
            <Link key={g.id} to={`/dex?gen=${g.id}`} className="gen-card card card-hover">
              {starter && <PokemonImage pokemon={starter} className="gen-art" loading="lazy" decorative />}
              <div className="gen-roman">GEN {g.roman}</div>
              <div className="gen-region">{g.region}</div>
              <div className="gen-count">{count} species</div>
              <div className="gen-games">{g.games}</div>
            </Link>
          )
        })}
      </div>

      <div className="home-bottom-grid">
        <section className="card card-pad home-fact-card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <div className="card-title"><Lightbulb /> Did you know?</div>
            <button className="btn btn-secondary btn-sm" onClick={() => setFactIndex((i) => (i + 1 + Math.floor(Math.random() * (facts.length - 1))) % facts.length)}><RefreshCw /> Another fact</button>
          </div>
          <p className="home-fact-text">{fact}</p>
          <div className="row wrap" style={{ gap: 7, marginTop: 14 }}>
            <Link to="/study?tab=facts" className="btn btn-secondary btn-sm"><Sparkles /> More fun facts</Link>
            <Link to="/study?tab=compare" className="btn btn-secondary btn-sm"><Swords /> Compare Pokémon</Link>
            <Link to="/study?tab=team" className="btn btn-secondary btn-sm"><ShieldCheck /> Build a team</Link>
          </div>
        </section>

        <section className="card card-pad home-trainer-card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <div className="card-title"><Trophy /> Trainer card</div>
            <Link to="/profile" className="link-more">Profile <ArrowRight /></Link>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <div className="side-avatar" style={{ width: 52, height: 52, borderRadius: 16 }}><AvatarGlyph id={profile.avatar} size={27} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>{profile.name || 'Trainer'}</div>
              <div className="muted" style={{ fontSize: 12 }}>Level {level} · {xp.toLocaleString()} XP</div>
              <div className="side-xp" style={{ marginTop: 7 }}><i style={{ width: `${Math.round(levelProgress * 100)}%` }} /></div>
            </div>
          </div>
          <div className="home-trainer-stats">
            <div><strong>{stats.viewedDex.length}</strong><span>Pokédex entries opened</span></div>
            <div><strong>{unlockedCount}<small>/{ACHIEVEMENTS.length}</small></strong><span>achievements</span></div>
            <div><strong>{stats.totalCorrect}</strong><span>correct answers</span></div>
            <div><strong>{stats.dexleMaxStreak}</strong><span>Dexle streak</span></div>
          </div>
          {favorites.length > 0 ? (
            <div className="row" style={{ gap: 8, marginTop: 12 }}>
              <span className="muted" style={{ fontSize: 12 }}><Heart size={12} style={{ display: 'inline', verticalAlign: -1, color: 'var(--bad)' }} /> Favorites:</span>
              {favorites.map((p) => p && (
                <Link key={p.id} to={`/dex/${p.id}`} className="fav-mini" title={p.display}>
                  <PokemonImage pokemon={p} style="pixel" className="fav-mini-art" decorative />
                </Link>
              ))}
            </div>
          ) : (
            <div className="field-help" style={{ marginTop: 10 }}>Tap the heart on any Pokédex entry to pin your favorites here.</div>
          )}
        </section>
      </div>

      <section className="home-quote card card-pad">
        <div className="home-quote-icon"><ShieldCheck /></div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <strong>Fair play is built in.</strong>
          <p>Every game starts Focus Shield: the Pokédex, Study Lab, command search and all answers are locked in every tab until the session ends. Even opening a new tab won’t let you peek — a live shield screen follows the active game. Close the game tab and it unlocks itself automatically.</p>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="pill pill-good"><Check size={12} /> Cross-tab lock</span>
          <span className="pill pill-good"><Check size={12} /> No leaks in search</span>
          <span className="pill pill-good"><Check size={12} /> Auto-release</span>
        </div>
      </section>

      <PageFooter />
    </div>
  )
}
