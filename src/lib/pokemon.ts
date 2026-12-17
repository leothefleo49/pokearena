import type { DetailsData, EvoNode, EvoVia, Pokemon, SpeciesDetail } from '../data/types'
import { GENERATIONS, ROMAN, TYPE_COLORS } from './constants'

export const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon'
export const CRY_BASE = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon'

export type ImageStyle = 'art' | 'home' | 'pixel'

export function imageSources(id: number, style: ImageStyle = 'art', shiny = false): string[] {
  const s = shiny ? 'shiny/' : ''
  const out: string[] = []
  if (style === 'art') {
    out.push(`${SPRITE_BASE}/other/official-artwork/${s}${id}.png`)
    if (shiny) out.push(`${SPRITE_BASE}/other/official-artwork/${id}.png`)
    out.push(`${SPRITE_BASE}/other/home/${s}${id}.png`)
    out.push(`${SPRITE_BASE}/${s}${id}.png`)
  } else if (style === 'home') {
    out.push(`${SPRITE_BASE}/other/home/${s}${id}.png`)
    if (shiny) out.push(`${SPRITE_BASE}/other/home/${id}.png`)
    out.push(`${SPRITE_BASE}/other/official-artwork/${id}.png`)
    out.push(`${SPRITE_BASE}/${id}.png`)
  } else {
    out.push(`${SPRITE_BASE}/${s}${id}.png`)
    if (shiny) out.push(`${SPRITE_BASE}/${id}.png`)
  }
  return out
}

export function artUrl(id: number, shiny = false): string {
  return imageSources(id, 'art', shiny)[0]
}

export function cryUrl(id: number, legacy = false): string {
  return `${CRY_BASE}/${legacy ? 'legacy' : 'latest'}/${id}.ogg`
}

export function padDex(id: number): string {
  return '#' + String(id).padStart(4, '0')
}

export function genRoman(gen: number): string {
  return ROMAN[gen] || String(gen)
}

export function genRegion(gen: number): string {
  return GENERATIONS.find((g) => g.id === gen)?.region || ''
}

export function genLabel(gen: number): string {
  return GENERATIONS.find((g) => g.id === gen)?.region || `Generation ${gen}`
}

/** Normalize a user-typed Pokémon name for comparison. */
export function normalizeName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/♀/g, 'f')
    .replace(/♂/g, 'm')
    .replace(/[^a-z0-9]/g, '')
}

const REGION_PREFIXES: [string, string[]][] = [
  ['alolan', ['alola']], ['galarian', ['galar']], ['hisuian', ['hisui']], ['paldean', ['paldea']],
]

interface NameEntry {
  p: Pokemon
  display: string
  slug: string
  aliases: string[]
}

const nameCache = new WeakMap<Pokemon, NameEntry>()

export function nameEntry(p: Pokemon): NameEntry {
  let e = nameCache.get(p)
  if (!e) {
    const display = normalizeName(p.display)
    const slug = normalizeName(p.name)
    const set = new Set<string>([display, slug])
    // Accept "raichu alolan" style word order and "mega charizard x"/"charizard mega x".
    for (const [prefix, alts] of REGION_PREFIXES) {
      if (display.startsWith(prefix)) {
        const rest = display.slice(prefix.length)
        for (const alt of alts) set.add(rest + alt)
      }
    }
    for (const region of ['alola', 'galar', 'hisui', 'paldea']) {
      if (display.includes(region)) {
        for (const w of ['alolan', 'galarian', 'hisuian', 'paldean']) {
          if (display.startsWith(w)) set.add(display.slice(w.length) + region)
        }
      }
    }
    if (display.startsWith('mega')) {
      // "Mega Charizard X" -> accept "charizard x", "mega charizard x" and the slug "charizard-mega-x".
      const m = display.match(/^mega(.+?)([xy])$/)
      if (m) set.add(m[1] + m[2])
    }
    e = { p, display, slug, aliases: Array.from(set) }
    nameCache.set(p, e)
  }
  return e
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  if (Math.abs(a.length - b.length) > 2) return 3
  let prev = new Array(b.length + 1)
  let cur = new Array(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i
    let rowMin = cur[0]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      if (cur[j] < rowMin) rowMin = cur[j]
    }
    if (rowMin > 2) return 3
    const tmp = prev
    prev = cur
    cur = tmp
  }
  return prev[b.length]
}

export interface Suggestion {
  pokemon: Pokemon
  score: number
  exact?: boolean
}

/** Rank name suggestions for typeahead spelling help. */
export function suggestPokemon(pool: Pokemon[], query: string, limit = 7): Suggestion[] {
  const q = normalizeName(query)
  if (!q) return []
  const scored: Suggestion[] = []
  for (const p of pool) {
    const e = nameEntry(p)
    let best = 999
    let exact = false
    for (const a of e.aliases) {
      if (a === q) { best = 0; exact = true; break }
      if (a.startsWith(q)) best = Math.min(best, 1 + (a.length - q.length) * 0.02)
      else if (a.includes(q)) best = Math.min(best, 3 + a.indexOf(q) * 0.1)
    }
    if (best === 999 && q.length >= 4) {
      const d = levenshtein(q, e.display)
      if (d <= 2) best = 6 + d
      else {
        const d2 = levenshtein(q, e.slug)
        if (d2 <= 2) best = 7 + d2
      }
    }
    if (best < 999) {
      if (p.isDefault) best -= 0.01
      scored.push({ pokemon: p, score: best, exact })
    }
  }
  scored.sort((a, b) => a.score - b.score || a.pokemon.display.length - b.pokemon.display.length || a.pokemon.display.localeCompare(b.pokemon.display))
  return scored.slice(0, limit)
}

/** Resolve typed text to the exact Pokémon it names inside the pool (if any). */
export function findPokemon(pool: Pokemon[], input: string): Pokemon | null {
  const q = normalizeName(input)
  if (!q) return null
  let exact: Pokemon | null = null
  for (const p of pool) {
    const e = nameEntry(p)
    if (e.aliases.includes(q)) {
      if (p.isDefault) return p
      if (!exact) exact = p
    }
  }
  return exact
}

export function findBySlug(pool: Pokemon[], slug: string): Pokemon | null {
  return pool.find((p) => p.name === slug) || null
}

export function formatHeight(dm: number): string {
  const m = dm / 10
  const totalIn = Math.round(dm * 3.93700787)
  const ft = Math.floor(totalIn / 12)
  const inch = totalIn % 12
  return `${m.toFixed(1)} m · ${ft}′${String(inch).padStart(2, '0')}″`
}

export function formatWeight(hg: number): string {
  const kg = hg / 10
  const lbs = kg * 2.20462262
  return `${kg.toFixed(1)} kg · ${lbs.toFixed(1)} lbs`
}

export function weightLbs(hg: number): string {
  return `${(hg / 10 * 2.20462262).toFixed(1)} lbs`
}

export function heightFt(dm: number): string {
  const totalIn = Math.round(dm * 3.93700787)
  return `${Math.floor(totalIn / 12)}′${String(totalIn % 12).padStart(2, '0')}″`
}

export function genderLabel(rate: number): string {
  if (rate < 0) return 'Genderless'
  if (rate === 0) return '100% male'
  if (rate === 8) return '100% female'
  const female = (rate / 8) * 100
  const male = 100 - female
  return `${male}% ♂ · ${female}% ♀`
}

export function genderSplit(rate: number): { male: number; female: number } | null {
  if (rate < 0) return null
  const female = (rate / 8) * 100
  return { male: 100 - female, female }
}

export function typeColor(type: string): string {
  return TYPE_COLORS[type]?.main || '#8a93a6'
}

export function primaryColor(p: Pokemon): string {
  return typeColor(p.types[0] || 'normal')
}

export function latestFlavor(details: DetailsData, speciesId: number): { version: string; text: string } | null {
  const sp = details.species[String(speciesId)]
  if (!sp || !sp.flavor.length) return null
  const [version, text] = sp.flavor[sp.flavor.length - 1]
  return { version, text }
}

export function flavorFor(speciesId: number, details: DetailsData, version?: string): { version: string; text: string } | null {
  const sp = details.species[String(speciesId)]
  if (!sp || !sp.flavor.length) return null
  if (version) {
    const hit = sp.flavor.find(([v]) => v === version)
    if (hit) return { version: hit[0], text: hit[1] }
  }
  return latestFlavor(details, speciesId)
}

export function randomOf<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Deterministic PRNG for daily puzzles. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function todayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/* ---------- Evolution helpers ---------- */

export function flattenEvoNodes(node: EvoNode | undefined, depth = 0): { node: EvoNode; depth: number; parents: number[] }[] {
  if (!node) return []
  const out: { node: EvoNode; depth: number; parents: number[] }[] = []
  const walk = (n: EvoNode, d: number, parents: number[]) => {
    out.push({ node: n, depth: d, parents })
    for (const c of n.e) walk(c, d + 1, [...parents, n.s])
  }
  walk(node, depth, [])
  return out
}

export function directEvolutions(chain: EvoNode | undefined, speciesId: number): EvoNode[] {
  const hit = flattenEvoNodes(chain).find((x) => x.node.s === speciesId)
  return hit ? hit.node.e : []
}

export function findEvoNode(chain: EvoNode | undefined, speciesId: number): EvoNode | null {
  return flattenEvoNodes(chain).find((x) => x.node.s === speciesId)?.node ?? null
}

export function describeVia(via: EvoVia | undefined): string {
  if (!via) return 'Special method'
  const parts: string[] = []
  const trig = via.trigger
  if (via.min_level) parts.push(`Lv. ${via.min_level}`)
  else if (trig === 'use-item') parts.push('Use item')
  else if (trig === 'trade') parts.push('Trade')
  else if (trig === 'trade-item' || trig === 'trade-with-item') parts.push('Trade holding item')
  else if (trig === 'level-up') parts.push(via.min_happiness ? 'Level up' : 'Level up')
  else if (trig === 'shed') parts.push('Empty slot + Poké Ball')
  else if (trig === 'spin') parts.push('Spin')
  else if (trig === 'tower-of-darkness') parts.push('Tower of Darkness')
  else if (trig === 'tower-of-waters') parts.push('Tower of Waters')
  else if (trig === 'three-critical-hits') parts.push('Land 3 critical hits')
  else if (trig === 'take-damage') parts.push('Take damage outside battle')
  else if (trig === 'other') parts.push('Special method')
  else parts.push(trig.replace(/-/g, ' '))
  if (via.item) parts.push(via.item)
  if (via.held_item) parts.push(`holding ${via.held_item}`)
  if (via.time_of_day) parts.push(via.time_of_day === 'day' ? 'during the day' : via.time_of_day === 'night' ? 'at night' : via.time_of_day)
  if (via.min_happiness) parts.push(`friendship ≥ ${via.min_happiness}`)
  if (via.min_beauty) parts.push(`beauty ≥ ${via.min_beauty}`)
  if (via.min_affection) parts.push(`affection ≥ ${via.min_affection}`)
  if (via.known_move) parts.push(`knowing ${via.known_move}`)
  if (via.known_move_type) parts.push(`knowing a ${via.known_move_type}-type move`)
  if (via.location) parts.push(`at ${via.location}`)
  if (via.gender) parts.push(`if ${via.gender}`)
  if (via.rain) parts.push('while raining')
  if (via.upsideDown) parts.push('console upside down')
  if (via.relative_physical_stats) parts.push(`when ${via.relative_physical_stats}`)
  if (via.trade_species) parts.push(`for ${via.trade_species}`)
  return parts.join(' · ')
}

/* ---------- Forms / species ---------- */

export function speciesDisplayName(id: number, defaultsById: Map<number, Pokemon>, details?: DetailsData): string {
  const p = defaultsById.get(id)
  if (p) return p.display
  const sp = details?.species[String(id)]
  const en = sp?.names.find(([l]) => l === 'en')
  return en ? en[1] : `#${id}`
}

export function formKindLabel(kind: number): string {
  return kind === 0 ? 'Base species' : kind === 1 ? 'Battle / regional form' : 'Cosmetic form'
}

export function statTotalAtLevel(base: number, isHp: boolean, level: number, iv = 31, ev = 0, nature = 1): number {
  if (isHp) return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10
  return Math.floor((Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5) * nature)
}

export function displayVarietyName(p: Pokemon): string {
  return p.display
}

export function speciesDetail(details: DetailsData, speciesId: number): SpeciesDetail | undefined {
  return details.species[String(speciesId)]
}
