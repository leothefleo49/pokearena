import { Link } from 'react-router-dom'
import {
  ArrowRight, BookOpen, Brain, CalendarDays, Check, Clock, Disc3, Eye, EyeOff, Gamepad2, Globe2, Keyboard, Play,
  ShieldCheck, Sparkles, Swords, Target, Timer, TrendingUp, Trophy, Users, Zap,
} from 'lucide-react'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { useData } from '../data/DataContext'
import { PageFooter } from '../components/Layout'

interface GameCardDef {
  to: string
  eyebrow: string
  title: string
  desc: string
  bullets: string[]
  tags: { label: string; icon: React.ReactNode }[]
  icon: React.ReactNode
  tone: string
  artId: number
  artTypes: string[]
  silhouette?: boolean
  silhouetteColor?: boolean
  badge?: string
}

export default function GamesPage() {
  const { byId } = useData()
  const cards: GameCardDef[] = [
    {
      to: '/play/whos-that?mode=color', eyebrow: 'Classic', title: 'Who’s That Pokémon?', badge: 'Most played',
      desc: 'One clean, transparent Pokémon cut-out. No context, no background. Call its name in original full color — or switch to black or type-colored silhouettes — with optional spelling suggestions, hints and timers. Answers always wait for Enter or Catch it.',
      bullets: ['Original artwork, pure-black silhouettes or type-colored silhouettes', 'Mixed rounds flip Original / Silhouette at random', 'Typeahead only fills the box · Enter or click Catch to submit'],
      tags: [{ label: 'Original', icon: <Eye size={12} /> }, { label: 'Solo / party', icon: <Users size={12} /> }, { label: 'Optional timer', icon: <Timer size={12} /> }],
      icon: <Eye />, tone: '#38bdf8', artId: 352, artTypes: ['normal'],
    },
    {
      to: '/play/whos-that?mode=silhouette', eyebrow: 'Shadow mode', title: 'Who’s That? Silhouette', badge: 'Black or type-colored',
      desc: 'The same game with every Pokémon reduced to its alpha mask. Pick pure black, or type colors that tint the silhouette with its primary type (dual types blend both type colors). Never a background on the Pokémon.',
      bullets: ['No baked-in backgrounds — only the Pokémon’s pixels', 'One image-mode control: Original, Silhouette or Mixed rounds', 'Every one of the 1,347 forms can appear'],
      tags: [{ label: 'Silhouette', icon: <EyeOff size={12} /> }, { label: 'No backgrounds', icon: <Check size={12} /> }, { label: 'Type-color option', icon: <Sparkles size={12} /> }],
      icon: <EyeOff />, tone: '#a78bfa', artId: 352, artTypes: ['normal'], silhouette: true, silhouetteColor: false,
    },
    {
      to: '/play/wheel', eyebrow: 'From the video', title: 'Secret Pokémon: Wheel of Clues', badge: '27 clue types',
      desc: 'One secret Pokémon, one wheel of clue categories. Spin for its color, egg group, weight, a level-up move, a 5-word Pokédex excerpt, a random letter, its cry and more. Winner bans a category from the wheel. Memory mode is ON by default — turn it off to keep every previous clue visible in a numbered list.',
      bullets: ['Color, egg group, types, stats, moves, cry, dex snippet, letter…', 'Memory mode ON/OFF — show all previous clues clearly whenever you want', 'Online: 1 clue per round, 1 hidden guess each, guesses reveal together · solo too'],
      tags: [{ label: 'Deduction', icon: <Disc3 size={12} /> }, { label: 'Local party', icon: <Users size={12} /> }, { label: '27 clue types', icon: <Sparkles size={12} /> }],
      icon: <Disc3 />, tone: '#c084fc', artId: 720, artTypes: ['psychic', 'ghost'],
    },
    {
      to: '/play/trivia', eyebrow: 'Auto-generated', title: 'Trivia Blitz', badge: '9 categories',
      desc: 'Endless multiple-choice trivia generated live from 1,025 species, 16,800+ Pokédex entries, 23 games, 900+ moves and 540 evolution chains. Casual warm-up to Master-level deep cuts.',
      bullets: ['Types, matchups, stats, evolution, lore, games, moves, cries, silhouettes', 'Filter by generation, type, game, forms or special group', 'Solo or pass & play · optional timer on every question'],
      tags: [{ label: '9 categories', icon: <Brain size={12} /> }, { label: '3 difficulties', icon: <Trophy size={12} /> }, { label: 'Solo / party', icon: <Users size={12} /> }],
      icon: <Brain />, tone: '#fbbf24', artId: 199, artTypes: ['water', 'psychic'],
    },
    {
      to: '/play/dexle', eyebrow: 'Wordle, Pokédex-style', title: 'Dexle', badge: 'Daily puzzle',
      desc: 'Six guesses to spell a secret Pokémon’s name. Green, yellow and grey tiles tell you how close you are. A new daily puzzle for everyone, plus endless Free Play at 4–12 letters.',
      bullets: ['Daily shared puzzle with copyable result grid', 'Free Play at any name length from 4 to 12', 'Optional gradual hints and puzzle timer'],
      tags: [{ label: 'Daily', icon: <CalendarDays size={12} /> }, { label: 'Free play', icon: <Sparkles size={12} /> }, { label: 'Share grid', icon: <Zap size={12} /> }],
      icon: <CalendarDays />, tone: '#34d399', artId: 137, artTypes: ['normal'],
    },
    {
      to: '/play/higher-lower', eyebrow: 'Stat party', title: 'Higher or Lower: Stat Showdown', badge: '10 stats + random',
      desc: 'Two Pokémon. One number. Pick the one with the higher Speed, Attack, HP, Weight, Height, Base Stat Total — or let the stat randomise every round. Sneaky stat revision with friends.',
      bullets: ['10 stats plus Random Mix', 'Ties skipped · speed bonuses · review every matchup', 'Solo run or local pass & play up to 32 players'],
      tags: [{ label: 'Comparison', icon: <TrendingUp size={12} /> }, { label: 'Solo / party', icon: <Users size={12} /> }, { label: 'Optional timer', icon: <Timer size={12} /> }],
      icon: <TrendingUp />, tone: '#fb923c', artId: 312, artTypes: ['electric'],
    },
    {
      to: '/play/type-trainer', eyebrow: 'Learn the chart', title: 'Type Trainer', badge: '3 chart eras',
      desc: 'Read attack multipliers against dual-type defenders, hunt for weaknesses, and switch between the modern chart and the old rules — including Gen I’s Ghost-vs-Psychic bug and mutual Bug/Poison weakness.',
      bullets: ['Gen I, Gen II–V and Gen VI+ rulesets', 'Multiplier and weakness-hunt question styles', 'Eligible defenders filtered automatically by era'],
      tags: [{ label: 'Matchups', icon: <Swords size={12} /> }, { label: '3 eras', icon: <Sparkles size={12} /> }, { label: 'Solo / party', icon: <Users size={12} /> }],
      icon: <Swords />, tone: '#f87171', artId: 448, artTypes: ['fighting', 'steel'],
    },
    {
      to: '/play/sprint', eyebrow: 'Typing challenge', title: 'Poké Sprint', badge: '30–120 seconds',
      desc: 'How many Pokémon can you name before the clock runs out? Narrow the scope — Kanto only, Water types only, starters only, one game only — and type as many unique names as you can. Suggestions keep you flying.',
      bullets: ['30s, 45s, 60s, 90s or 120s sprints', 'Smart typeahead spelling help · Enter or Catch to submit', 'Solo or party relay pass-and-play'],
      tags: [{ label: 'Typing', icon: <Keyboard size={12} /> }, { label: 'Scoped pool', icon: <Target size={12} /> }, { label: 'Party relay', icon: <Users size={12} /> }],
      icon: <Keyboard />, tone: '#22d3ee', artId: 101, artTypes: ['electric'],
    },
  ]

  return (
    <div className="page games-page">
      <div className="page-head">
        <div>
          <div className="eyebrow"><Gamepad2 size={13} /> Game night HQ</div>
          <h1 className="page-title">Games, Trivia &amp; Challenges</h1>
          <p className="page-sub">
            Seven deep games plus trivia — every one built on the full Pokédex, playable solo or with friends in the room. Pick a quick play style and start, or open Custom rules for timers, hints, scopes and difficulty. Nothing auto-submits: press Enter or Catch it when ready.
          </p>
        </div>
        <div className="row wrap">
          <span className="pill pill-good"><ShieldCheck size={12} /> Focus Shield anti-cheat on every game</span>
          <span className="pill"><Zap size={12} /> Auto-saved scores &amp; achievements</span>
        </div>
      </div>

      <Link to="/online" className="online-banner card card-hover">
        <div className="online-banner-icon"><Globe2 /></div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="eyebrow" style={{ marginBottom: 4 }}><span className="pill pill-live" style={{ padding: '2px 8px' }}><i /> ONLINE NOW</span></div>
          <h2>Play live with friends in a room</h2>
          <p>Create a room or join with a 6-character code. Everyone ticks the games they own, PokéArena finds what you share, and the host picks a ready-made preset — or Custom rules — while everyone sees the exact game plan live.</p>
        </div>
        <span className="btn btn-primary btn-lg">Open online rooms <ArrowRight /></span>
      </Link>

      <div className="games-grid">
        {cards.map((g) => {
          const art = byId.get(g.artId)
          return (
            <Link key={g.to} to={g.to} className="game-card card card-hover" style={{ ['--game-tone' as string]: g.tone }}>
              <div className="game-card-art-zone" aria-hidden="true">
                {art ? (
                  <PokemonImage
                    pokemon={art}
                    className="game-card-art"
                    silhouette={g.silhouette}
                    silhouetteColor={g.silhouetteColor}
                    loading="lazy"
                    decorative
                  />
                ) : null}
              </div>
              <div className="game-card-body">
                <div className="row between" style={{ marginBottom: 4 }}>
                  <span className="game-card-icon" style={{ ['--game-tone' as string]: g.tone }}>{g.icon}</span>
                </div>
                <div className="game-card-kicker">
                  <span className="eyebrow" style={{ color: g.tone, margin: 0 }}>{g.eyebrow}</span>
                  {g.badge && <span className="pill pill-accent">{g.badge}</span>}
                </div>
                <h2 className="game-card-title">{g.title}</h2>
                <p className="game-card-desc">{g.desc}</p>
                <ul className="game-card-bullets">
                  {g.bullets.map((b) => <li key={b}><Check size={13} /> {b}</li>)}
                </ul>
                <div className="row wrap" style={{ gap: 6, marginTop: 12 }}>
                  {g.tags.map((t) => <span key={t.label} className="pill">{t.icon} {t.label}</span>)}
                </div>
                <div className="game-card-foot">
                  <span className="btn btn-primary"><Play /> Play now</span>
                  <span className="muted" style={{ fontSize: 12 }}>Full setup &amp; customization inside</span>
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      <section className="card card-pad games-info-strip">
        <div className="games-info-item">
          <div className="game-card-icon" style={{ ['--game-tone' as string]: '#c8ff3d' }}><ShieldCheck /></div>
          <div><strong>No cheating, even in a new tab</strong><p>When a game starts, Focus Shield locks the Pokédex, Study Lab, command search and answers across every tab in your browser. Close the game tab and the shield steps down automatically.</p></div>
        </div>
        <div className="games-info-item">
          <div className="game-card-icon" style={{ ['--game-tone' as string]: '#49e3ff' }}><Sparkles /></div>
          <div><strong>Presets first, full customization underneath</strong><p>Themes and accent colors, timers on every game, hint categories, typing suggestions, scopes by gen/type/game/form, local party sizes and more — quick presets stay simple, Custom rules exposes every knob.</p></div>
        </div>
        <div className="games-info-item">
          <div className="game-card-icon" style={{ ['--game-tone' as string]: '#fbbf24' }}><Trophy /></div>
          <div><strong>Progress that means something</strong><p>Earn XP, level up your trainer card, unlock 16 achievements, keep favorites and study streaks, and export your progress as a backup file.</p></div>
        </div>
      </section>

      <div className="row wrap" style={{ gap: 10, marginTop: 20, justifyContent: 'center' }}>
        <Link to="/study" className="btn btn-secondary btn-lg"><BookOpen /> Study Lab: type chart, flashcards, teams &amp; comparisons</Link>
        <Link to="/dex" className="btn btn-secondary btn-lg"><Sparkles /> Browse the full Pokédex</Link>
      </div>
      <PageFooter />
    </div>
  )
}

void [BookOpen, Clock, Play, TypeBadge, Sparkles]
