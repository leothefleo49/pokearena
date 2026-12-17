import confetti from 'canvas-confetti'
import type { Settings } from '../store/AppStore'
import { cryUrl } from './pokemon'

let currentCry: HTMLAudioElement | null = null
let audioCtx: AudioContext | null = null

export function stopCry() {
  if (currentCry) {
    try { currentCry.pause() } catch { /* ignore */ }
    currentCry = null
  }
}

export function playCry(id: number, settings: Pick<Settings, 'cries' | 'volume'>, opts: { legacy?: boolean; force?: boolean } = {}) {
  if (!opts.force && !settings.cries) return
  stopCry()
  try {
    const audio = new Audio(cryUrl(id, opts.legacy))
    audio.volume = Math.max(0, Math.min(1, settings.volume))
    currentCry = audio
    audio.play().catch(() => { /* autoplay may be blocked until interaction */ })
  } catch { /* ignore */ }
}

function ctx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      audioCtx = new AC()
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
    return audioCtx
  } catch {
    return null
  }
}

type SfxName = 'click' | 'correct' | 'wrong' | 'win' | 'lose' | 'tick' | 'spin' | 'reveal' | 'connect'

const SFX_NOTES: Record<SfxName, { f: number; t: number; d: number; type?: OscillatorType }[]> = {
  click: [{ f: 660, t: 0, d: 0.05, type: 'triangle' }],
  tick: [{ f: 880, t: 0, d: 0.035, type: 'square' }],
  connect: [{ f: 520, t: 0, d: 0.08 }, { f: 780, t: 0.08, d: 0.1 }],
  correct: [{ f: 523.25, t: 0, d: 0.11 }, { f: 659.25, t: 0.09, d: 0.11 }, { f: 783.99, t: 0.18, d: 0.2 }],
  wrong: [{ f: 220, t: 0, d: 0.16, type: 'sawtooth' }, { f: 164.81, t: 0.12, d: 0.24, type: 'sawtooth' }],
  win: [{ f: 523.25, t: 0, d: 0.1 }, { f: 659.25, t: 0.1, d: 0.1 }, { f: 783.99, t: 0.2, d: 0.1 }, { f: 1046.5, t: 0.3, d: 0.35 }],
  lose: [{ f: 392, t: 0, d: 0.16 }, { f: 329.63, t: 0.15, d: 0.16 }, { f: 261.63, t: 0.3, d: 0.35 }],
  spin: [{ f: 300, t: 0, d: 0.06, type: 'triangle' }, { f: 420, t: 0.07, d: 0.06, type: 'triangle' }, { f: 560, t: 0.14, d: 0.08, type: 'triangle' }],
  reveal: [{ f: 440, t: 0, d: 0.2, type: 'sine' }, { f: 880, t: 0, d: 0.35, type: 'sine' }],
}

export function sfx(name: SfxName, settings: Pick<Settings, 'sounds' | 'volume'>) {
  if (!settings.sounds) return
  const c = ctx()
  if (!c) return
  const now = c.currentTime
  const master = c.createGain()
  master.gain.value = Math.max(0, Math.min(1, settings.volume)) * 0.22
  master.connect(c.destination)
  for (const n of SFX_NOTES[name]) {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = n.type || 'sine'
    osc.frequency.setValueAtTime(n.f, now + n.t)
    g.gain.setValueAtTime(0.0001, now + n.t)
    g.gain.exponentialRampToValueAtTime(1, now + n.t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d)
    osc.connect(g)
    g.connect(master)
    osc.start(now + n.t)
    osc.stop(now + n.t + n.d + 0.03)
  }
}

export function fireConfetti(settings: Pick<Settings, 'confetti' | 'reduceMotion' | 'accent' | 'accent2'>, intensity: 'small' | 'big' = 'small') {
  if (!settings.confetti || settings.reduceMotion) return
  try {
    const colors = [settings.accent, settings.accent2, '#ffffff', '#ffd166']
    if (intensity === 'small') {
      confetti({ particleCount: 55, spread: 68, origin: { y: 0.7 }, colors, scalar: 0.9, disableForReducedMotion: true })
    } else {
      confetti({ particleCount: 130, spread: 95, origin: { y: 0.62 }, colors, scalar: 1.05, disableForReducedMotion: true })
      window.setTimeout(() => confetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors, disableForReducedMotion: true }), 180)
      window.setTimeout(() => confetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors, disableForReducedMotion: true }), 300)
    }
  } catch { /* ignore */ }
}
