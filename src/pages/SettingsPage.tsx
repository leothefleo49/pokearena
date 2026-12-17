import { useState } from 'react'
import {
  Check, Eye, EyeOff, Image as ImageIcon, Keyboard, Palette, Play, RotateCcw, ShieldCheck, Sparkles, Timer, Volume2,
  Wand2, Zap,
} from 'lucide-react'
import { DEFAULT_SETTINGS, THEMES, useApp, type Settings } from '../store/AppStore'
import { useData } from '../data/DataContext'
import { Segmented, ToggleRow } from '../components/Toggle'
import { PageFooter } from '../components/Layout'
import { PokemonImage } from '../components/PokemonImage'
import { TypeBadge } from '../components/TypeBadge'
import { playCry, sfx } from '../lib/audio'
import { padDex } from '../lib/pokemon'

const ACCENT_PRESETS = ['#c8ff3d', '#49e3ff', '#ff5f7e', '#f6c453', '#a78bfa', '#34d399', '#ff8a3d', '#f472b6', '#60a5fa', '#ffffff']
const BG_OPTIONS: { value: Settings['bgEffect']; label: string; desc: string }[] = [
  { value: 'aurora', label: 'Aurora', desc: 'Soft drifting glow orbs behind glass panels.' },
  { value: 'grid', label: 'Grid', desc: 'Subtle tactical grid with faint glow.' },
  { value: 'orbs', label: 'Orbs+', desc: 'Bolder colour orbs for maximum vibes.' },
  { value: 'plain', label: 'Plain', desc: 'Just clean solid gradients — zero distractions.' },
]

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useApp()
  const { byId } = useData()
  const [savedToast, setSavedToast] = useState('')
  const demo = byId.get(25)

  const flash = (text: string) => {
    setSavedToast(text)
    window.setTimeout(() => setSavedToast(''), 1800)
  }
  const patch = (p: Partial<Settings>) => updateSettings(p)
  const chooseTheme = (id: string) => {
    const t = THEMES.find((x) => x.id === id)
    if (!t) return
    updateSettings({ theme: t.id, accent: t.accent, accent2: t.accent2 })
    flash(`${t.name} theme applied`)
  }

  return (
    <div className="page settings-page">
      <div className="page-head">
        <div>
          <div className="eyebrow"><Wand2 size={13} /> Settings</div>
          <h1 className="page-title">Make the arena yours</h1>
          <p className="page-sub">Themes, accent colors, backgrounds, motion, sound, default answer styles, timers and silhouette colors. Changes apply instantly and save automatically in this browser.</p>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          {savedToast && <span className="pill pill-good"><Check size={12} /> {savedToast}</span>}
          <button className="btn btn-secondary" onClick={() => { resetSettings(); flash('Settings restored to defaults') }}><RotateCcw /> Reset settings</button>
        </div>
      </div>

      <div className="settings-layout">
        <div className="col" style={{ gap: 18 }}>
          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 4 }}><Palette /> Theme &amp; accents</div>
            <p className="card-sub" style={{ marginBottom: 14 }}>Pick a full palette, then fine-tune the two accent colors used for highlights, buttons, progress and silhouettes.</p>
            <div className="theme-grid">
              {THEMES.map((t) => (
                <button key={t.id} className={`theme-card ${settings.theme === t.id ? 'active' : ''}`} onClick={() => chooseTheme(t.id)}>
                  <span className="theme-swatch" style={{ background: t.dark ? `linear-gradient(140deg, #0b1020, #121b33)` : 'linear-gradient(140deg, #f8fbff, #e6edf9)', borderColor: t.accent }}>
                    <i style={{ background: t.accent }} /><i style={{ background: t.accent2 }} />
                  </span>
                  <span style={{ flex: 1, textAlign: 'left' }}><strong>{t.name}</strong><small>{t.dark ? 'Dark palette' : 'Light palette'}</small></span>
                  {settings.theme === t.id && <Check size={16} style={{ color: 'var(--accent)' }} />}
                </button>
              ))}
            </div>

            <div className="settings-colors">
              <div>
                <div className="field-label">Primary accent</div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <label className="color-input">
                    <input type="color" value={settings.accent} onChange={(e) => patch({ accent: e.target.value })} aria-label="Primary accent color" />
                    <span style={{ background: settings.accent }} />
                    <code>{settings.accent}</code>
                  </label>
                  <div className="swatch-row">
                    {ACCENT_PRESETS.map((c) => <button key={c} className={`swatch ${settings.accent.toLowerCase() === c ? 'active' : ''}`} style={{ background: c }} onClick={() => patch({ accent: c })} aria-label={`Set accent ${c}`} />)}
                  </div>
                </div>
              </div>
              <div>
                <div className="field-label">Secondary accent</div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <label className="color-input">
                    <input type="color" value={settings.accent2} onChange={(e) => patch({ accent2: e.target.value })} aria-label="Secondary accent color" />
                    <span style={{ background: settings.accent2 }} />
                    <code>{settings.accent2}</code>
                  </label>
                  <div className="swatch-row">
                    {ACCENT_PRESETS.map((c) => <button key={c} className={`swatch ${settings.accent2.toLowerCase() === c ? 'active' : ''}`} style={{ background: c }} onClick={() => patch({ accent2: c })} aria-label={`Set secondary accent ${c}`} />)}
                  </div>
                </div>
              </div>
            </div>

            <div className="field-label" style={{ marginTop: 16 }}>Background effect</div>
            <div className="bg-options">
              {BG_OPTIONS.map((b) => (
                <button key={b.value} className={`bg-option ${settings.bgEffect === b.value ? 'active' : ''}`} onClick={() => patch({ bgEffect: b.value })}>
                  <strong>{b.label}</strong><small>{b.desc}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 4 }}><ShieldCheck /> Game play defaults</div>
            <p className="card-sub" style={{ marginBottom: 8 }}>These are the starting values when you open a game setup for the first time. Every game also lets you override them per session.</p>
            <ToggleRow
              checked={settings.answerMode === 'auto'}
              onChange={(v) => patch({ answerMode: v ? 'auto' : 'confident' })}
              title={`Default answer style: ${settings.answerMode === 'auto' ? 'Auto-catch' : 'Confident'}`}
              desc={settings.answerMode === 'auto'
                ? 'When you finish spelling a Pokémon’s exact name in a guessing game, it submits itself after a short pause (default). Clicking a suggestion catches instantly.'
                : 'Guessing games wait for you to press Enter or click Catch. Great if you want to double-check your spelling before committing.'}
              icon={<Zap size={15} />}
            />
            <ToggleRow
              checked={settings.typeahead}
              onChange={(v) => patch({ typeahead: v })}
              title="Typeahead spelling suggestions"
              desc="Show matching Pokémon names as you type in guessing games. Helps with long or tricky spellings — turn off for memory-only challenges (and note Wheel of Clues keeps its own default)."
              icon={<Keyboard size={15} />}
            />
            <ToggleRow
              checked={settings.defaultTimer}
              onChange={(v) => patch({ defaultTimer: v })}
              title={`Default timer: ${settings.defaultTimer ? 'On' : 'Off'}`}
              desc="Every game and trivia mode has an optional countdown. This sets whether new setups start with the timer enabled."
              icon={<Timer size={15} />}
            />
            {settings.defaultTimer && (
              <div className="inline-range-row">
                <span className="field-label" style={{ margin: 0 }}>Default timer length</span>
                <input type="range" min={10} max={45} step={5} value={settings.defaultTimerSec} onChange={(e) => patch({ defaultTimerSec: Number(e.target.value) })} className="range" />
                <span className="pill pill-accent mono">{settings.defaultTimerSec}s</span>
              </div>
            )}
            <ToggleRow
              checked={settings.silhouetteColor}
              onChange={(v) => patch({ silhouetteColor: v })}
              title={`Colored silhouettes: ${settings.silhouetteColor ? 'Enabled' : 'Disabled (pure black)'}`}
              desc="When enabled, silhouette rounds in Who’s That Pokémon? tint the pure-black alpha mask with the Pokémon’s type colours. When disabled, silhouettes stay solid black — and there is never a background inside any Pokémon image."
              icon={settings.silhouetteColor ? <Sparkles size={15} /> : <EyeOff size={15} />}
            />
            <div className="field-label" style={{ marginTop: 8 }}><ImageIcon size={13} /> Preferred artwork style</div>
            <Segmented
              value={settings.imageStyle}
              onChange={(v) => patch({ imageStyle: v })}
              options={[{ value: 'art', label: 'Official artwork' }, { value: 'home', label: 'HOME 3D render' }, { value: 'pixel', label: 'Pixel sprite' }]}
            />
            <div className="field-help">All three are transparent PNGs. Official artwork is the default for Who’s That Pokémon?; artwork style can still be changed inside each game setup.</div>
          </section>

          <section className="card card-pad">
            <div className="card-title" style={{ marginBottom: 4 }}><Volume2 /> Sound, motion &amp; celebration</div>
            <p className="card-sub" style={{ marginBottom: 8 }}>Cries and UI effects only play after you interact with the page, in line with browser autoplay rules.</p>
            <ToggleRow
              checked={settings.cries}
              onChange={(v) => { patch({ cries: v }); flash(v ? 'Pokémon cries enabled' : 'Pokémon cries muted') }}
              title="Pokémon cries"
              desc="Play each Pokémon’s cry when it is revealed, on hint clues, in the Pokédex and in cry trivia questions."
              icon={<Volume2 size={15} />}
            />
            <ToggleRow
              checked={settings.sounds}
              onChange={(v) => { patch({ sounds: v }); if (v) sfx('correct', { sounds: true, volume: settings.volume }) }}
              title="Interface sound effects"
              desc="Short synthesized clicks, correct/wrong stings and victory fanfares. No external audio files."
              icon={<Sparkles size={15} />}
            />
            <div className="inline-range-row">
              <span className="field-label" style={{ margin: 0 }}>Master volume</span>
              <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => patch({ volume: Number(e.target.value) })} className="range" aria-label="Volume" />
              <span className="pill pill-accent mono">{Math.round(settings.volume * 100)}%</span>
            </div>
            <ToggleRow
              checked={settings.confetti}
              onChange={(v) => patch({ confetti: v })}
              title="Confetti celebrations"
              desc="Bursts of confetti when you answer correctly, solve a Dexle or win a match."
              icon={<Sparkles size={15} />}
            />
            <ToggleRow
              checked={settings.reduceMotion}
              onChange={(v) => patch({ reduceMotion: v })}
              title="Reduce motion"
              desc="Turns off background drift, transitions, wheel spins and confetti. Recommended if you prefer less movement or use assistive tech."
              icon={<Eye size={15} />}
            />
          </section>
        </div>

        <aside className="settings-aside">
          <div className="card card-pad settings-preview">
            <div className="eyebrow"><Sparkles size={13} /> Live preview</div>
            <h3 className="card-title" style={{ fontSize: 22, marginBottom: 6 }}>Who’s that Pokémon?</h3>
            <p className="card-sub" style={{ marginBottom: 14 }}>Your theme, accent colors, silhouettes and timer settings all show up in-game like this.</p>
            {demo && (
              <div className="settings-demo-stage">
                <PokemonImage pokemon={demo} style={settings.imageStyle} className="settings-demo-art" loading="eager" alt="Preview Pokémon" />
                <div className="row wrap" style={{ gap: 6, justifyContent: 'center' }}>
                  {demo.types.map((t) => <TypeBadge key={t} type={t} />)}
                  <span className="pill mono">{padDex(demo.speciesId)}</span>
                </div>
                <div className="row" style={{ gap: 8, justifyContent: 'center', marginTop: 12 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => { sfx('correct', settings); playCry(demo.id, settings, { force: true }) }}><Play size={13} /> Test sound + cry</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => { updateSettings({ silhouetteColor: !settings.silhouetteColor }); flash(!settings.silhouetteColor ? 'Colored silhouettes ON' : 'Pure black silhouettes') }}><EyeOff size={13} /> {settings.silhouetteColor ? 'Colored silhouettes ON' : 'Pure black'}</button>
                </div>
                <div className="settings-demo-sil">
                  <div className="settings-demo-sil-label">Silhouette preview · {settings.silhouetteColor ? 'colored' : 'pure black'} · no background</div>
                  <PokemonImage pokemon={demo} silhouette silhouetteColor={settings.silhouetteColor} className="settings-sil-art" alt="Silhouette preview" />
                </div>
              </div>
            )}
            <div className="summary-list mt-2">
              <div><span>Theme</span><strong>{THEMES.find((t) => t.id === settings.theme)?.name || settings.theme}</strong></div>
              <div><span>Background</span><strong>{BG_OPTIONS.find((b) => b.value === settings.bgEffect)?.label}</strong></div>
              <div><span>Answer style</span><strong>{settings.answerMode === 'auto' ? 'Auto-catch exact names' : 'Confident (Enter / click)'}</strong></div>
              <div><span>Timers by default</span><strong>{settings.defaultTimer ? `${settings.defaultTimerSec}s` : 'Off'}</strong></div>
              <div><span>Silhouettes</span><strong>{settings.silhouetteColor ? 'Colored when enabled' : 'Pure black'}</strong></div>
              <div><span>Motion</span><strong>{settings.reduceMotion ? 'Reduced' : 'Full'}</strong></div>
            </div>
          </div>
          <div className="card card-pad">
            <div className="card-title" style={{ marginBottom: 8 }}><ShieldCheck /> What is Focus Shield?</div>
            <p className="card-sub">Whenever a game, trivia or online session starts, PokéArena writes a short-lived lock that is shared across every tab of this browser. Other tabs — including new ones you open yourself — show a shield screen instead of the Pokédex, Study Lab, command search, fun facts or any answers. Ending the session or closing its tab releases the lock within a few seconds.</p>
            <div className="alert alert-info mt-2" style={{ fontSize: 12.5 }}><Sparkles size={15} /> <span>It’s a fair-play speed bump, not a security boundary: clearing site data or using another browser/device can bypass it. Play nice!</span></div>
          </div>
        </aside>
      </div>
      <PageFooter />
    </div>
  )
}
