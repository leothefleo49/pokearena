import type { CoreData, DetailsData, Pokemon } from '../data/types'
import {
  COLOR_LABELS, EGG_GROUP_LABELS, GROWTH_LABELS, HABITAT_LABELS, SHAPE_LABELS, labelFor,
} from './constants'
import { defensiveProfile } from './typeChart'
import { formatHeight, formatWeight, genRoman, genderLabel, heightFt, randomOf, weightLbs } from './pokemon'

export type ClueCategoryId =
  | 'color' | 'eggGroup' | 'typeCount' | 'primaryType' | 'secondaryType'
  | 'hp' | 'attack' | 'defense' | 'specialAttack' | 'spDef' | 'speed' | 'bst'
  | 'weight' | 'height' | 'generation' | 'shape' | 'habitat' | 'growthRate' | 'gender' | 'genus'
  | 'ability' | 'weakness4' | 'levelMove' | 'tmMove' | 'dexSnippet' | 'letter' | 'cry'

export interface ClueDef {
  id: ClueCategoryId
  label: string
  icon: string
  desc: string
  defaultOn: boolean
  color: string
}

export const CLUE_DEFS: ClueDef[] = [
  { id: 'color', label: 'Official Color', icon: 'Palette', desc: 'The species’ Pokédex colour classification.', defaultOn: true, color: '#ff6b9d' },
  { id: 'eggGroup', label: 'Egg Group', icon: 'Egg', desc: 'One of the Pokémon’s Egg Groups.', defaultOn: true, color: '#ffd166' },
  { id: 'typeCount', label: 'Number of Types', icon: 'Layers', desc: 'How many types it has: one or two.', defaultOn: true, color: '#4dd4ff' },
  { id: 'primaryType', label: 'Primary Type', icon: 'Flame', desc: 'The first type listed for the Pokémon.', defaultOn: true, color: '#ff8a3d' },
  { id: 'secondaryType', label: 'Secondary Type', icon: 'Sparkles', desc: 'Its second type (only appears on dual-type Pokémon).', defaultOn: false, color: '#f472b6' },
  { id: 'hp', label: 'Base HP', icon: 'HeartPulse', desc: 'Base Hit Points stat.', defaultOn: false, color: '#fb7185' },
  { id: 'attack', label: 'Base Attack', icon: 'Sword', desc: 'Base physical Attack stat.', defaultOn: false, color: '#fb923c' },
  { id: 'defense', label: 'Base Defense', icon: 'Shield', desc: 'Base physical Defense stat.', defaultOn: false, color: '#facc15' },
  { id: 'specialAttack', label: 'Special Attack', icon: 'Brain', desc: 'Base Special Attack stat.', defaultOn: true, color: '#60a5fa' },
  { id: 'spDef', label: 'Sp. Defense', icon: 'ShieldCheck', desc: 'Base Special Defense stat.', defaultOn: false, color: '#34d399' },
  { id: 'speed', label: 'Speed', icon: 'Wind', desc: 'Base Speed stat.', defaultOn: true, color: '#f472b6' },
  { id: 'bst', label: 'Base Stat Total', icon: 'Sigma', desc: 'All six base stats added together.', defaultOn: true, color: '#a78bfa' },
  { id: 'weight', label: 'Official Weight', icon: 'Scale', desc: 'Its Pokédex weight in lbs and kg.', defaultOn: true, color: '#f59e0b' },
  { id: 'height', label: 'Official Height', icon: 'Ruler', desc: 'Its Pokédex height in feet and metres.', defaultOn: true, color: '#38bdf8' },
  { id: 'generation', label: 'Generation', icon: 'Dna', desc: 'The generation the species was introduced in.', defaultOn: true, color: '#c084fc' },
  { id: 'shape', label: 'Official Shape', icon: 'Shapes', desc: 'The species’ official body shape.', defaultOn: true, color: '#2dd4bf' },
  { id: 'habitat', label: 'Habitat', icon: 'MapPin', desc: 'Its classic Pokédex habitat classification.', defaultOn: false, color: '#4ade80' },
  { id: 'growthRate', label: 'Growth Rate', icon: 'TrendingUp', desc: 'How quickly it gains experience.', defaultOn: false, color: '#a3e635' },
  { id: 'gender', label: 'Gender Ratio', icon: 'Users', desc: 'The chance of hatching male or female.', defaultOn: false, color: '#f9a8d4' },
  { id: 'genus', label: 'Pokédex Genus', icon: 'Tag', desc: 'Its species category, like “Mouse Pokémon”.', defaultOn: false, color: '#fcd34d' },
  { id: 'ability', label: 'Possible Ability', icon: 'Wand2', desc: 'One ability it can have, including hidden abilities.', defaultOn: false, color: '#c4b5fd' },
  { id: 'weakness4', label: '4× Weakness', icon: 'ShieldAlert', desc: 'A type it takes quadruple damage from (dual types only).', defaultOn: false, color: '#f87171' },
  { id: 'levelMove', label: 'Level-Up Move', icon: 'Swords', desc: 'A move it can learn by levelling up.', defaultOn: true, color: '#fb923c' },
  { id: 'tmMove', label: 'TM / HM Move', icon: 'Disc3', desc: 'A move it can learn from a TM, HM or TR.', defaultOn: true, color: '#22d3ee' },
  { id: 'dexSnippet', label: 'Pokédex Excerpt', icon: 'BookOpen', desc: 'Five words from one of its Pokédex entries.', defaultOn: true, color: '#fbbf24' },
  { id: 'letter', label: 'Letter in Name', icon: 'CaseSensitive', desc: 'A random letter that appears in its name.', defaultOn: true, color: '#e879f9' },
  { id: 'cry', label: 'Pokémon Cry', icon: 'Volume2', desc: 'Listen to its cry — no visual, just audio.', defaultOn: true, color: '#34d399' },
]

export const CLUE_BY_ID: Record<string, ClueDef> = Object.fromEntries(CLUE_DEFS.map((c) => [c.id, c]))
export const DEFAULT_CLUE_IDS: ClueCategoryId[] = CLUE_DEFS.filter((c) => c.defaultOn).map((c) => c.id)

export interface RevealedClue {
  cat: ClueCategoryId
  label: string
  icon: string
  value: string
  sub?: string
  audioId?: number
}

export interface ClueContext {
  core: CoreData
  details: DetailsData
}

function pickWordsSnippet(text: string, p: Pokemon): string | null {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length < 5) return null
  const avoid = [p.display.toLowerCase(), p.name.replace(/-/g, ' ').toLowerCase()]
  const names = avoid.filter((a) => a.length >= 4)
  for (let attempt = 0; attempt < 40; attempt++) {
    const start = Math.floor(Math.random() * (words.length - 4))
    const win = words.slice(start, start + 5)
    const low = win.join(' ').toLowerCase()
    if (names.some((n) => low.includes(n))) continue
    // avoid awkward boundaries: don't start with a comma/period and don't end mid-hyphen
    if (/^[,.;:!?)]/.test(win[0])) continue
    if (/-$/.test(win[4])) continue
    return win.join(' ')
  }
  const start = Math.floor(Math.random() * (words.length - 4))
  return words.slice(start, start + 5).join(' ')
}

/** Build one clue for a Pokémon. Returns null when the category cannot describe this Pokémon. */
export function buildClue(catId: ClueCategoryId, p: Pokemon, ctx: ClueContext): RevealedClue | null {
  const def = CLUE_BY_ID[catId]
  if (!def) return null
  const base = { cat: catId, label: def.label, icon: def.icon }
  switch (catId) {
    case 'color':
      return { ...base, value: labelFor(COLOR_LABELS, p.color) }
    case 'eggGroup': {
      if (!p.eggGroups.length) return null
      return { ...base, value: labelFor(EGG_GROUP_LABELS, randomOf(p.eggGroups)) }
    }
    case 'typeCount':
      return { ...base, value: `${p.types.length}`, sub: p.types.length === 1 ? 'single type' : 'dual type' }
    case 'primaryType':
      return { ...base, value: p.types[0] }
    case 'secondaryType':
      return p.types[1] ? { ...base, value: p.types[1] } : null
    case 'hp':
      return { ...base, value: `${p.stats[0]}` }
    case 'attack':
      return { ...base, value: `${p.stats[1]}` }
    case 'defense':
      return { ...base, value: `${p.stats[2]}` }
    case 'specialAttack':
      return { ...base, value: `${p.stats[3]}` }
    case 'spDef':
      return { ...base, value: `${p.stats[4]}` }
    case 'speed':
      return { ...base, value: `${p.stats[5]}` }
    case 'bst':
      return { ...base, value: `${p.bst}` }
    case 'weight':
      return { ...base, value: `${weightLbs(p.weight)} lbs`, sub: `${(p.weight / 10).toFixed(1)} kg` }
    case 'height':
      return { ...base, value: heightFt(p.height), sub: `${(p.height / 10).toFixed(1)} m` }
    case 'generation':
      return { ...base, value: `Generation ${genRoman(p.gen)}` }
    case 'shape':
      return { ...base, value: labelFor(SHAPE_LABELS, p.shape) }
    case 'habitat':
      return p.habitat && p.habitat !== 'unknown' ? { ...base, value: labelFor(HABITAT_LABELS, p.habitat) } : null
    case 'growthRate':
      return { ...base, value: labelFor(GROWTH_LABELS, p.growthRate) }
    case 'gender':
      return { ...base, value: genderLabel(p.genderRate) }
    case 'genus':
      return p.genus ? { ...base, value: p.genus.replace(/ Pokémon$/, '') } : null
    case 'ability': {
      if (!p.abilities.length) return null
      const a = randomOf(p.abilities)
      return { ...base, value: a[0], sub: a[1] ? 'hidden ability' : 'standard ability' }
    }
    case 'weakness4': {
      const prof = defensiveProfile(ctx.core.typeChart, p.types)
      if (!prof.weak4.length) return null
      const hit = randomOf(prof.weak4)
      return { ...base, value: hit.attack, sub: 'takes 4× damage' }
    }
    case 'levelMove': {
      const ids = ctx.core.speciesMoves[String(p.speciesId)]?.[0] || []
      const names = ids.map((id) => ctx.core.moveNames[String(id)]).filter(Boolean)
      if (!names.length) return null
      return { ...base, value: randomOf(names) }
    }
    case 'tmMove': {
      const ids = ctx.core.speciesMoves[String(p.speciesId)]?.[1] || []
      const names = ids.map((id) => ctx.core.moveNames[String(id)]).filter(Boolean)
      if (!names.length) return null
      return { ...base, value: randomOf(names) }
    }
    case 'dexSnippet': {
      const sp = ctx.details.species[String(p.speciesId)]
      if (!sp || !sp.flavor.length) return null
      for (let attempt = 0; attempt < 8; attempt++) {
        const entry = randomOf(sp.flavor)
        const snippet = pickWordsSnippet(entry[1], p)
        if (snippet) return { ...base, value: `“${snippet}…”`, sub: `from a ${entry[0]} Pokédex entry` }
      }
      return null
    }
    case 'letter': {
      const letters = Array.from(new Set((p.display.toUpperCase().match(/[A-Z]/g) || [])))
      if (!letters.length) return null
      return { ...base, value: randomOf(letters), sub: 'appears in its name' }
    }
    case 'cry':
      return { ...base, value: 'Play the cry', audioId: p.id, sub: 'no picture — trust your ears' }
    default:
      return null
  }
}

/** Categories from `enabled` that can currently produce a clue for this Pokémon and haven't been used. */
export function selectableClueIds(enabled: string[], banned: string[], used: string[], p: Pokemon, ctx: ClueContext): ClueCategoryId[] {
  return enabled
    .filter((id) => !banned.includes(id) && !used.includes(id))
    .filter((id) => buildClue(id as ClueCategoryId, p, ctx) !== null) as ClueCategoryId[]
}

/** Clue categories that have at least one valid clue for a Pokémon (used for wheel segment rendering/debug). */
export function validClueIdsFor(p: Pokemon, ctx: ClueContext, ids: string[]): ClueCategoryId[] {
  return ids.filter((id) => buildClue(id as ClueCategoryId, p, ctx) !== null) as ClueCategoryId[]
}

/** A human-friendly recap used on result screens. */
export function clueSummary(clues: RevealedClue[]): string {
  return clues.map((c) => `${c.label}: ${c.value}`).join(' · ')
}

export function clueResultLine(p: Pokemon): string {
  return `${p.display} · ${formatHeight(p.height)} · ${formatWeight(p.weight)}`
}
