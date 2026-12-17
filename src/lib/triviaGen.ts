import type { CoreData, DetailsData, EvoNode, Pokemon } from '../data/types'
import {
  COLOR_LABELS, EGG_GROUP_LABELS, GROWTH_LABELS, HABITAT_LABELS, SHAPE_LABELS, STAT_META, TYPE_COLORS,
  TYPE_LIST, labelFor, ROMAN,
} from './constants'
import { attackerEffectiveness, defensiveProfile, formatMult } from './typeChart'
import { genRoman } from './pokemon'

export type TriviaCategory = 'types' | 'battle' | 'stats' | 'evolution' | 'lore' | 'games' | 'moves' | 'cries' | 'silhouettes'
export type TriviaDifficulty = 'easy' | 'medium' | 'hard'
export type TriviaLevel = 'casual' | 'challenger' | 'master'

export const TRIVIA_CATEGORIES: { id: TriviaCategory; label: string; icon: string; desc: string; defaultOn: boolean }[] = [
  { id: 'types', label: 'Types', icon: 'Flame', desc: 'Primary types, dual types and type combinations.', defaultOn: true },
  { id: 'battle', label: 'Type Matchups', icon: 'Swords', desc: 'Weaknesses, resistances, immunities and multipliers.', defaultOn: true },
  { id: 'stats', label: 'Stats', icon: 'BarChart3', desc: 'Base stats, stat leaders and base stat totals.', defaultOn: true },
  { id: 'evolution', label: 'Evolution', icon: 'GitBranch', desc: 'Evolutions, pre-evolutions and evolution families.', defaultOn: true },
  { id: 'lore', label: 'Pokédex Lore', icon: 'BookOpen', desc: 'Colors, genera, shapes, habitats, egg groups and growth.', defaultOn: true },
  { id: 'games', label: 'Games & History', icon: 'Gamepad2', desc: 'Debut generations, game availability and dex entries.', defaultOn: true },
  { id: 'moves', label: 'Moves & Abilities', icon: 'Disc3', desc: 'Level-up moves, TMs, and standard or hidden abilities.', defaultOn: true },
  { id: 'cries', label: 'Cries', icon: 'Volume2', desc: 'Name the Pokémon from its cry alone.', defaultOn: true },
  { id: 'silhouettes', label: 'Silhouettes', icon: 'EyeOff', desc: 'Who’s that Pokémon? Multiple-choice silhouette rounds.', defaultOn: true },
]

export const TRIVIA_CAT_BY_ID: Record<string, { label: string; icon: string; desc: string }> = Object.fromEntries(TRIVIA_CATEGORIES.map((c) => [c.id, c]))

export interface TriviaQuestion {
  id: string
  category: TriviaCategory
  difficulty: TriviaDifficulty
  prompt: string
  options: string[]
  /** Index into options. Online hosts strip this before sending the question to players. */
  correctIndex: number
  explanation: string
  subjectId?: number
  image?: { id: number; mode: 'silhouette' | 'art' }
  audio?: { id: number }
  /** Prompt may contain a long quoted passage; split for rendering */
  quote?: string
}

export interface TriviaContext {
  core: CoreData
  details: DetailsData
  pool: Pokemon[]
  allBase: Pokemon[]
  byId: Map<number, Pokemon>
  defaultOfSpecies: Map<number, Pokemon>
  evoChildren: Map<number, number[]>
  rng: () => number
}

export function createTriviaContext(core: CoreData, details: DetailsData, pool: Pokemon[], rng: () => number = Math.random): TriviaContext {
  const byId = new Map<number, Pokemon>()
  const defaultOfSpecies = new Map<number, Pokemon>()
  const allBase: Pokemon[] = []
  for (const p of core.pokemon) {
    byId.set(p.id, p)
    if (p.isDefault) {
      defaultOfSpecies.set(p.speciesId, p)
      allBase.push(p)
    }
  }
  const evoChildren = new Map<number, number[]>()
  for (const p of allBase) {
    if (p.evolvesFrom != null) {
      const arr = evoChildren.get(p.evolvesFrom) || []
      if (!arr.includes(p.speciesId)) arr.push(p.speciesId)
      evoChildren.set(p.evolvesFrom, arr)
    }
  }
  return { core, details, pool, allBase, byId, defaultOfSpecies, evoChildren, rng }
}

/* ----------------------------- small utilities ----------------------------- */

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)]
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr))
}

function sampleDistinct<T>(arr: T[], n: number, rng: () => number, exclude: (x: T) => boolean = () => false): T[] {
  const candidates = arr.filter((x) => !exclude(x))
  return shuffle(candidates, rng).slice(0, n)
}

function typeLabel(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function typeCombo(types: string[]): string {
  return types.map(typeLabel).join(' / ')
}

function fmtSpecies(p: Pokemon): string {
  return p.display
}

function numericOptions(correct: number, rng: () => number, spread = 4, min = 0, formatter: (n: number) => string = (n) => String(n)): { options: string[]; correctIndex: number } | null {
  const values = new Set<number>([correct])
  let guard = 0
  const stepChoices = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100]
  while (values.size < 4 && guard++ < 120) {
    const step = stepChoices[Math.floor(rng() * Math.min(stepChoices.length, 7 + spread * 4))]
    const dir = rng() < 0.5 ? -1 : 1
    const v = correct + dir * step
    if (v >= min && v !== correct) values.add(v)
  }
  if (values.size < 4) return null
  const nums = shuffle(Array.from(values), rng)
  const options = nums.map(formatter)
  return { options, correctIndex: options.indexOf(formatter(correct)) }
}

function buildOptions(correct: string, distractors: string[], rng: () => number): { options: string[]; correctIndex: number } | null {
  const uniqDistractors: string[] = []
  for (const d of distractors) {
    if (d !== correct && !uniqDistractors.includes(d)) uniqDistractors.push(d)
    if (uniqDistractors.length === 3) break
  }
  if (uniqDistractors.length < 3) return null
  const options = shuffle([correct, ...uniqDistractors], rng)
  return { options, correctIndex: options.indexOf(correct) }
}

function collectChainIds(node: EvoNode, out: number[]) {
  out.push(node.s)
  for (const c of node.e) collectChainIds(c, out)
}

interface Draft {
  category: TriviaCategory
  difficulty: TriviaDifficulty
  prompt: string
  quote?: string
  options: string[]
  correctIndex: number
  explanation: string
  subjectId?: number
  image?: { id: number; mode: 'silhouette' | 'art' }
  audio?: { id: number }
}

type Template = (ctx: TriviaContext) => Draft | null

/* ----------------------------- Types ----------------------------- */

const typeTemplates: Template[] = [
  // primary type (easy)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const correct = typeLabel(p.types[0])
    const opts = buildOptions(correct, shuffle(TYPE_LIST.filter((t) => !p.types.includes(t)), ctx.rng).map(typeLabel), ctx.rng)
    if (!opts) return null
    return {
      category: 'types', difficulty: 'easy', subjectId: p.id,
      prompt: `What is ${p.display}’s primary type?`, ...opts,
      explanation: `${p.display} is a ${typeCombo(p.types)}-type Pokémon${p.types.length > 1 ? `, with ${typeLabel(p.types[0])} listed first.` : '.'}`,
    }
  },
  // which is [type] type (easy)
  (ctx) => {
    if (ctx.pool.length < 2) return null
    const subject = pick(ctx.pool, ctx.rng)
    const t = pick(subject.types, ctx.rng)
    const correctP = pick(ctx.pool.filter((p) => p.types.includes(t)), ctx.rng)
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (p) => p.types.includes(t))
    const opts = buildOptions(fmtSpecies(correctP), distractors.map(fmtSpecies), ctx.rng)
    if (!opts) return null
    return {
      category: 'types', difficulty: 'easy', subjectId: correctP.id,
      prompt: `Which of these Pokémon is a ${typeLabel(t)}-type?`, ...opts,
      explanation: `${correctP.display} is a ${typeCombo(correctP.types)}-type Pokémon. None of the others have the ${typeLabel(t)} type.`,
    }
  },
  // which is one of X's types (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const correct = typeLabel(pick(p.types, ctx.rng))
    const opts = buildOptions(correct, shuffle(TYPE_LIST.filter((t) => !p.types.includes(t)), ctx.rng).map(typeLabel), ctx.rng)
    if (!opts) return null
    return {
      category: 'types', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these is one of ${p.display}’s types?`, ...opts,
      explanation: `${p.display} is a ${typeCombo(p.types)}-type Pokémon.`,
    }
  },
  // full type combination (medium)
  (ctx) => {
    if (ctx.pool.length < 16) return null
    const p = pick(ctx.pool, ctx.rng)
    const correct = typeCombo(p.types)
    const combos = new Set<string>()
    let guard = 0
    while (combos.size < 30 && guard++ < 200) {
      const count = p.types.length
      const ts = shuffle(TYPE_LIST, ctx.rng).slice(0, count)
      combos.add(typeCombo(ts))
    }
    const distractors = shuffle(Array.from(combos).filter((c) => c !== correct), ctx.rng).slice(0, 3)
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'types', difficulty: 'medium', subjectId: p.id,
      prompt: `What is ${p.display}’s full type combination?`, ...opts,
      explanation: `${p.display} is a ${correct}-type Pokémon.`,
    }
  },
]

/* ----------------------------- Battle ----------------------------- */

function profileExplain(p: Pokemon, chart: Record<string, Record<string, number>>): string {
  const prof = defensiveProfile(chart, p.types)
  const bits: string[] = []
  if (prof.weak2.length || prof.weak4.length) bits.push(`weak to ${[...prof.weak4, ...prof.weak2].map((r) => typeLabel(r.attack)).join(', ')}`)
  if (prof.resist.length || prof.resist4.length) bits.push(`resists ${[...prof.resist4, ...prof.resist].map((r) => typeLabel(r.attack)).join(', ')}`)
  if (prof.immune.length) bits.push(`immune to ${prof.immune.map((r) => typeLabel(r.attack)).join(', ')}`)
  return bits.join('; ')
}

const battleTemplates: Template[] = [
  // super effective (easy)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const rows = attackerEffectiveness(ctx.core.typeChart, p.types)
    const good = rows.filter((r) => r.mult > 1)
    if (!good.length) return null
    const correct = typeLabel(pick(good, ctx.rng).attack)
    const distractors = shuffle(rows.filter((r) => r.mult <= 1), ctx.rng).map((r) => typeLabel(r.attack))
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'battle', difficulty: 'easy', subjectId: p.id,
      prompt: `Which type is super effective against ${p.display} (${typeCombo(p.types)})?`, ...opts,
      explanation: `A ${p.display} is ${profileExplain(p, ctx.core.typeChart)}.`,
    }
  },
  // resisted (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const rows = attackerEffectiveness(ctx.core.typeChart, p.types)
    const good = rows.filter((r) => r.mult > 0 && r.mult < 1)
    if (!good.length) return null
    const hit = pick(good, ctx.rng)
    const correct = typeLabel(hit.attack)
    const distractors = shuffle(rows.filter((r) => r.mult >= 1), ctx.rng).map((r) => typeLabel(r.attack))
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'battle', difficulty: 'medium', subjectId: p.id,
      prompt: `Which type is resisted by ${p.display} (${typeCombo(p.types)})?`, ...opts,
      explanation: `${typeLabel(hit.attack)}-type attacks are ${formatMult(hit.mult)} against ${p.display}. In total it is ${profileExplain(p, ctx.core.typeChart)}.`,
    }
  },
  // immune (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const rows = attackerEffectiveness(ctx.core.typeChart, p.types)
    const good = rows.filter((r) => r.mult === 0)
    if (!good.length) return null
    const correct = typeLabel(pick(good, ctx.rng).attack)
    const distractors = shuffle(rows.filter((r) => r.mult > 0), ctx.rng).map((r) => typeLabel(r.attack))
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'battle', difficulty: 'medium', subjectId: p.id,
      prompt: `Which type has NO effect on ${p.display} (${typeCombo(p.types)})?`, ...opts,
      explanation: `${p.display} is immune to ${typeLabel(correct)}-type moves. Overall it is ${profileExplain(p, ctx.core.typeChart)}.`,
    }
  },
  // exact multiplier (hard)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const rows = attackerEffectiveness(ctx.core.typeChart, p.types)
    const hit = pick(rows, ctx.rng)
    const correct = formatMult(hit.mult)
    const allMults = ['0×', '¼×', '½×', '1×', '2×', '4×']
    const opts = buildOptions(correct, shuffle(allMults.filter((m) => m !== correct), ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'battle', difficulty: 'hard', subjectId: p.id,
      prompt: `What is the total effectiveness of a ${typeLabel(hit.attack)}-type move against ${p.display} (${typeCombo(p.types)})?`, ...opts,
      explanation: `Against ${typeCombo(p.types)}, a ${typeLabel(hit.attack)}-type attack lands at ${correct}.`,
    }
  },
]

/* ----------------------------- Stats ----------------------------- */

const statsTemplates: Template[] = [
  // highest stat among 4 (easy)
  (ctx) => {
    if (ctx.allBase.length < 4) return null
    const statIdx = Math.floor(ctx.rng() * 6)
    const four = shuffle(ctx.allBase, ctx.rng).slice(0, 4)
    const vals = four.map((p) => p.stats[statIdx])
    const max = Math.max(...vals)
    if (vals.filter((v) => v === max).length !== 1) return null
    const correctP = four[vals.indexOf(max)]
    const correct = correctP.display
    const opts = buildOptions(correct, four.filter((p) => p.id !== correctP.id).map((p) => p.display), ctx.rng)
    if (!opts) return null
    return {
      category: 'stats', difficulty: 'easy', subjectId: correctP.id,
      prompt: `Which of these Pokémon has the highest base ${STAT_META[statIdx].label}?`, ...opts,
      explanation: `${four.map((p) => `${p.display} ${p.stats[statIdx]}`).join(' · ')}. ${correctP.display} has the highest.`,
    }
  },
  // highest BST among 4 (medium)
  (ctx) => {
    if (ctx.allBase.length < 4) return null
    const four = shuffle(ctx.allBase, ctx.rng).slice(0, 4)
    const max = Math.max(...four.map((p) => p.bst))
    if (four.filter((p) => p.bst === max).length !== 1) return null
    const correctP = four.find((p) => p.bst === max) as Pokemon
    const opts = buildOptions(correctP.display, four.filter((p) => p.id !== correctP.id).map((p) => p.display), ctx.rng)
    if (!opts) return null
    return {
      category: 'stats', difficulty: 'medium', subjectId: correctP.id,
      prompt: 'Which of these Pokémon has the highest base stat total?', ...opts,
      explanation: `${four.map((p) => `${p.display} ${p.bst}`).join(' · ')}.`,
    }
  },
  // exact base stat (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const statIdx = Math.floor(ctx.rng() * 6)
    const val = p.stats[statIdx]
    const numeric = numericOptions(val, ctx.rng, 2, 1)
    if (!numeric) return null
    return {
      category: 'stats', difficulty: 'medium', subjectId: p.id,
      prompt: `What is ${p.display}’s base ${STAT_META[statIdx].label}?`, ...numeric,
      explanation: `${p.display}’s base stats are ${p.stats.join(' / ')} (HP / Atk / Def / Sp. Atk / Sp. Def / Spe), for a total of ${p.bst}.`,
    }
  },
  // exact BST (hard)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const numeric = numericOptions(p.bst, ctx.rng, 4, 100)
    if (!numeric) return null
    return {
      category: 'stats', difficulty: 'hard', subjectId: p.id,
      prompt: `What is ${p.display}’s base stat total?`, ...numeric,
      explanation: `${p.display}’s base stats add up to ${p.bst}.`,
    }
  },
]

/* ----------------------------- Evolution ----------------------------- */

const evolutionTemplates: Template[] = [
  // What does X evolve into (easy, handles branches)
  (ctx) => {
    const candidates = ctx.pool.filter((p) => (ctx.evoChildren.get(p.speciesId)?.length ?? 0) > 0)
    if (!candidates.length) return null
    const p = pick(candidates, ctx.rng)
    const children = ctx.evoChildren.get(p.speciesId) || []
    const evoNames = uniq(children.map((sid) => ctx.defaultOfSpecies.get(sid)?.display).filter(Boolean) as string[])
    if (!evoNames.length) return null
    const correct = pick(evoNames, ctx.rng)
    const banned = new Set(evoNames)
    // prevent same evolution family as distractors
    const related = new Set<number>()
    const chainId = p.evoChain
    for (const b of ctx.allBase) if (b.evoChain === chainId) related.add(b.speciesId)
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (o) => related.has(o.speciesId)).map((o) => o.display)
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    const branch = evoNames.length > 1
    return {
      category: 'evolution', difficulty: 'easy', subjectId: p.id,
      prompt: branch ? `Which of these is one of ${p.display}’s possible evolutions?` : `What does ${p.display} evolve into?`, ...opts,
      explanation: branch ? `${p.display} can evolve into ${evoNames.join(', ')}.` : `${p.display} evolves into ${correct}.`,
    }
    void banned
  },
  // what evolves into X (easy)
  (ctx) => {
    const candidates = ctx.pool.filter((p) => p.evolvesFrom != null && ctx.defaultOfSpecies.has(p.evolvesFrom))
    if (!candidates.length) return null
    const p = pick(candidates, ctx.rng)
    const parent = ctx.defaultOfSpecies.get(p.evolvesFrom as number)
    if (!parent) return null
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (o) => o.speciesId === parent.speciesId).map((o) => o.display)
    const opts = buildOptions(parent.display, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'evolution', difficulty: 'easy', subjectId: p.id,
      prompt: `Which Pokémon evolves into ${p.display}?`, ...opts,
      explanation: `${parent.display} evolves into ${p.display}.`,
    }
  },
  // odd one out in family (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const chainId = p.evoChain
    if (chainId == null) return null
    const chain = ctx.details.evolutionChains[String(chainId)]
    if (!chain) return null
    const ids: number[] = []
    collectChainIds(chain, ids)
    const family = ids.map((sid) => ctx.defaultOfSpecies.get(sid)).filter(Boolean) as Pokemon[]
    if (family.length < 3) return null
    const inFamily = shuffle(family, ctx.rng).slice(0, 3)
    const familyIds = new Set(family.map((f) => f.speciesId))
    const outsider = pick(ctx.allBase.filter((o) => !familyIds.has(o.speciesId) && o.evoChain !== chainId), ctx.rng)
    const correct = outsider.display
    const opts = buildOptions(correct, inFamily.map((f) => f.display), ctx.rng)
    if (!opts) return null
    return {
      category: 'evolution', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these is NOT part of ${p.display}’s evolution family?`, ...opts,
      explanation: `${correct} is not related by evolution. ${p.display}’s family: ${family.map((f) => f.display).join(', ')}.`,
    }
  },
  // how many direct evolutions (medium/hard)
  (ctx) => {
    const candidates = ctx.pool.filter((p) => (ctx.evoChildren.get(p.speciesId)?.length ?? 0) > 0)
    if (!candidates.length) return null
    const p = pick(candidates, ctx.rng)
    const count = uniq(ctx.evoChildren.get(p.speciesId) || []).length
    const numeric = numericOptions(count, ctx.rng, 1, 0)
    if (!numeric) return null
    return {
      category: 'evolution', difficulty: 'medium', subjectId: p.id,
      prompt: `How many different species can ${p.display} evolve into directly?`, ...numeric,
      explanation: `${p.display} has ${count} direct evolution${count === 1 ? '' : 's'}.`,
    }
  },
]

/* ----------------------------- Lore ----------------------------- */

const loreTemplates: Template[] = [
  // genus (easy)
  (ctx) => {
    const p = pick(ctx.pool.filter((x) => x.genus), ctx.rng)
    if (!p) return null
    const genera = shuffle(uniq(ctx.allBase.map((x) => x.genus).filter((g) => g && g !== p.genus)), ctx.rng)
    const opts = buildOptions(p.genus, genera.slice(0, 3), ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'easy', subjectId: p.id,
      prompt: `What is ${p.display}’s official Pokédex category (genus)?`, ...opts,
      explanation: `${p.display} is classified as the ${p.genus}.`,
    }
  },
  // color (easy)
  (ctx) => {
    const p = pick(ctx.pool.filter((x) => x.color && x.color !== 'unknown'), ctx.rng)
    if (!p) return null
    const colors = Object.keys(COLOR_LABELS).filter((c) => c !== p.color).map((c) => COLOR_LABELS[c])
    const opts = buildOptions(COLOR_LABELS[p.color] || p.color, colors, ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'easy', subjectId: p.id,
      prompt: `What is ${p.display}’s official Pokédex color?`, ...opts,
      explanation: `The Pokédex classifies ${p.display} as ${COLOR_LABELS[p.color] || p.color}.`,
    }
  },
  // shape (easy/medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const shapes = Object.keys(SHAPE_LABELS).filter((s) => s !== p.shape).map((s) => SHAPE_LABELS[s] || s)
    const opts = buildOptions(labelFor(SHAPE_LABELS, p.shape), shuffle(shapes, ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'easy', subjectId: p.id,
      prompt: `What is ${p.display}’s official body shape?`, ...opts,
      explanation: `${p.display} has the ${labelFor(SHAPE_LABELS, p.shape)} body shape.`,
    }
  },
  // egg group (medium)
  (ctx) => {
    const p = pick(ctx.pool.filter((x) => x.eggGroups.length), ctx.rng)
    if (!p) return null
    const correctSlug = pick(p.eggGroups, ctx.rng)
    const correct = labelFor(EGG_GROUP_LABELS, correctSlug)
    const others = uniq(Object.keys(EGG_GROUP_LABELS).filter((g) => !p.eggGroups.includes(g)).map((g) => labelFor(EGG_GROUP_LABELS, g)))
    const opts = buildOptions(correct, shuffle(others, ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these is one of ${p.display}’s Egg Groups?`, ...opts,
      explanation: `${p.display} belongs to the ${p.eggGroups.map((g) => labelFor(EGG_GROUP_LABELS, g)).join(' and ')} Egg Group${p.eggGroups.length > 1 ? 's' : ''}.`,
    }
  },
  // habitat (medium)
  (ctx) => {
    const p = pick(ctx.pool.filter((x) => x.habitat && x.habitat !== 'unknown'), ctx.rng)
    if (!p) return null
    const others = Object.keys(HABITAT_LABELS).filter((h) => h !== p.habitat && h !== 'unknown').map((h) => HABITAT_LABELS[h] || h)
    const opts = buildOptions(labelFor(HABITAT_LABELS, p.habitat), shuffle(others, ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'medium', subjectId: p.id,
      prompt: `What is ${p.display}’s classic Pokédex habitat?`, ...opts,
      explanation: `${p.display} is classified as a ${labelFor(HABITAT_LABELS, p.habitat)} dweller in the classic Pokédex.`,
    }
  },
  // growth rate (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const others = Object.keys(GROWTH_LABELS).filter((g) => g !== p.growthRate).map((g) => labelFor(GROWTH_LABELS, g))
    const opts = buildOptions(labelFor(GROWTH_LABELS, p.growthRate), shuffle(others, ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'lore', difficulty: 'medium', subjectId: p.id,
      prompt: `What is ${p.display}’s experience growth rate?`, ...opts,
      explanation: `${p.display} grows at a ${labelFor(GROWTH_LABELS, p.growthRate)} rate.`,
    }
  },
]

/* ----------------------------- Games ----------------------------- */

const FALLBACK_ENTRY_LABELS = ['Red', 'Silver', 'Crystal', 'Emerald', 'Platinum', 'Black', 'X', 'Moon', 'Ultra Sun', 'Sword', 'Legends: Arceus', 'Scarlet']

const gameTemplates: Template[] = [
  // debut generation (easy)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const correct = `Generation ${genRoman(p.gen)}`
    const gens = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((g) => g !== p.gen).map((g) => `Generation ${genRoman(g)}`)
    const opts = buildOptions(correct, shuffle(gens, ctx.rng), ctx.rng)
    if (!opts) return null
    return {
      category: 'games', difficulty: 'easy', subjectId: p.id,
      prompt: `In which generation did ${p.display} make its debut?`, ...opts,
      explanation: `${p.display} was introduced in Generation ${genRoman(p.gen)} (${ctx.core.games.find((g) => g.gen === p.gen)?.region || 'a new region'}).`,
    }
  },
  // game availability (medium)
  (ctx) => {
    const candidates = ctx.pool.filter((p) => p.games.length > 0 && ctx.core.games.filter((g) => !p.games.includes(g.id)).length >= 3)
    if (!candidates.length) return null
    const p = pick(candidates, ctx.rng)
    const available = ctx.core.games.filter((g) => p.games.includes(g.id))
    const correctGame = pick(available, ctx.rng)
    const notAvailable = ctx.core.games.filter((g) => !p.games.includes(g.id))
    const opts = buildOptions(correctGame.short, shuffle(notAvailable, ctx.rng).slice(0, 3).map((g) => g.short), ctx.rng)
    if (!opts) return null
    return {
      category: 'games', difficulty: 'medium', subjectId: p.id,
      prompt: `In which of these games can ${p.display} be found in the regional Pokédex?`, ...opts,
      explanation: `${p.display} appears in ${available.map((g) => g.short).join(', ')}.`,
    }
  },
  // which debuted in gen N (medium)
  (ctx) => {
    const byGen = new Map<number, Pokemon[]>()
    for (const p of ctx.pool) {
      const arr = byGen.get(p.gen) || []
      arr.push(p)
      byGen.set(p.gen, arr)
    }
    const gens = Array.from(byGen.keys()).filter((g) => ctx.allBase.some((p) => p.gen !== g))
    if (!gens.length) return null
    const gen = pick(gens, ctx.rng)
    const correctP = pick(byGen.get(gen) || [], ctx.rng)
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (p) => p.gen === gen).map((p) => p.display)
    const opts = buildOptions(correctP.display, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'games', difficulty: 'medium', subjectId: correctP.id,
      prompt: `Which of these Pokémon was introduced in Generation ${genRoman(gen)}?`, ...opts,
      explanation: `${correctP.display} debuted in Generation ${genRoman(gen)}. The other three were introduced in different generations.`,
    }
  },
  // dex entry version (hard)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const sp = ctx.details.species[String(p.speciesId)]
    if (!sp || sp.flavor.length < 4) return null
    const entry = pick(sp.flavor, ctx.rng)
    const correct = entry[0]
    const sameSpeciesLabels = sp.flavor.map((f) => f[0]).filter((l) => l !== correct)
    const fallback = FALLBACK_ENTRY_LABELS.filter((l) => l !== correct)
    const pool = uniq([...shuffle(sameSpeciesLabels, ctx.rng), ...shuffle(fallback, ctx.rng)]).slice(0, 3)
    const opts = buildOptions(correct, pool, ctx.rng)
    if (!opts) return null
    return {
      category: 'games', difficulty: 'hard', subjectId: p.id,
      prompt: `Which game version is this Pokédex entry for ${p.display} from?`, quote: entry[1], ...opts,
      explanation: `That entry comes from Pokémon ${correct}.`,
    }
  },
  // national dex number (hard)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const num = p.speciesId
    const numeric = numericOptions(num, ctx.rng, 5, 1, (n) => `#${String(n).padStart(4, '0')}`)
    if (!numeric) return null
    return {
      category: 'games', difficulty: 'hard', subjectId: p.id,
      prompt: `What is ${p.display}’s National Pokédex number?`, ...numeric,
      explanation: `${p.display} is National Dex #${String(num).padStart(4, '0')}.`,
    }
  },
]

/* ----------------------------- Moves & abilities ----------------------------- */

const moveTemplates: Template[] = [
  // level-up move (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const ids = ctx.core.speciesMoves[String(p.speciesId)]?.[0] || []
    const names = uniq(ids.map((id) => ctx.core.moveNames[String(id)]).filter(Boolean))
    if (!names.length) return null
    const correct = pick(names, ctx.rng)
    const allMoves = shuffle(Object.values(ctx.core.moveNames), ctx.rng)
    const distractors: string[] = []
    for (const m of allMoves) {
      if (m !== correct && !names.includes(m)) distractors.push(m)
      if (distractors.length === 3) break
    }
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'moves', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these moves can ${p.display} learn by level-up?`, ...opts,
      explanation: `${p.display} can learn ${correct} by level-up.`,
    }
  },
  // TM move (medium)
  (ctx) => {
    const p = pick(ctx.pool, ctx.rng)
    const ids = ctx.core.speciesMoves[String(p.speciesId)]?.[1] || []
    const names = uniq(ids.map((id) => ctx.core.moveNames[String(id)]).filter(Boolean))
    if (!names.length) return null
    const correct = pick(names, ctx.rng)
    const allMoves = shuffle(Object.values(ctx.core.moveNames), ctx.rng)
    const distractors: string[] = []
    for (const m of allMoves) {
      if (m !== correct && !names.includes(m)) distractors.push(m)
      if (distractors.length === 3) break
    }
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'moves', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these moves can ${p.display} learn from a TM or HM?`, ...opts,
      explanation: `${p.display} can learn ${correct} from a TM/TR/HM.`,
    }
  },
  // ability (medium)
  (ctx) => {
    const p = pick(ctx.pool.filter((x) => x.abilities.length > 0), ctx.rng)
    if (!p) return null
    const own = p.abilities.map((a) => a[0])
    const correct = pick(own, ctx.rng)
    const allAbilities = shuffle(uniq(Object.values(ctx.details.abilities).map((a) => a.name)), ctx.rng)
    const distractors = allAbilities.filter((a) => !own.includes(a)).slice(0, 3)
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'moves', difficulty: 'medium', subjectId: p.id,
      prompt: `Which of these is a possible Ability for ${p.display}?`, ...opts,
      explanation: `${p.display} can have ${p.abilities.map((a) => `${a[0]}${a[1] ? ' (hidden)' : ''}`).join(' or ')}.`,
    }
  },
  // which mon has ability (hard)
  (ctx) => {
    const subject = pick(ctx.pool.filter((x) => x.abilities.length > 0), ctx.rng)
    if (!subject) return null
    const ability = pick(subject.abilities, ctx.rng)
    const correct = subject.display
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (o) => o.abilities.some((a) => a[2] === ability[2]) || o.display === correct).map((o) => o.display)
    const opts = buildOptions(correct, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'moves', difficulty: 'hard', subjectId: subject.id,
      prompt: `Which of these Pokémon can have the Ability ${ability[0]}?`, ...opts,
      explanation: `${subject.display} can have ${ability[0]}${ability[1] ? ' as its hidden Ability' : ''}.`,
    }
  },
]

/* ----------------------------- Cries & silhouettes ----------------------------- */

const cryTemplates: Template[] = [
  (ctx) => {
    const basePool = ctx.pool.filter((p) => p.isDefault)
    const source = basePool.length ? basePool : ctx.pool
    const p = pick(source, ctx.rng)
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (o) => o.id === p.id || o.speciesId === p.speciesId).map((o) => o.display)
    const opts = buildOptions(p.display, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'cries', difficulty: 'easy', subjectId: p.id, audio: { id: p.id },
      prompt: 'Whose cry is this?', ...opts,
      explanation: `That’s the cry of ${p.display}.`,
    }
  },
]

const silhouetteTemplates: Template[] = [
  (ctx) => {
    const basePool = ctx.pool.filter((p) => p.isDefault)
    const source = basePool.length ? basePool : ctx.pool
    const p = pick(source, ctx.rng)
    const distractors = sampleDistinct(ctx.allBase, 3, ctx.rng, (o) => o.id === p.id || o.speciesId === p.speciesId).map((o) => o.display)
    const opts = buildOptions(p.display, distractors, ctx.rng)
    if (!opts) return null
    return {
      category: 'silhouettes', difficulty: 'medium', subjectId: p.id, image: { id: p.id, mode: 'silhouette' },
      prompt: 'Who’s that Pokémon?', ...opts,
      explanation: `It’s ${p.display}, the ${p.genus || 'Mystery Pokémon'}!`,
    }
  },
]

const TEMPLATES: Record<TriviaCategory, Template[]> = {
  types: typeTemplates, battle: battleTemplates, stats: statsTemplates, evolution: evolutionTemplates,
  lore: loreTemplates, games: gameTemplates, moves: moveTemplates, cries: cryTemplates, silhouettes: silhouetteTemplates,
}

const LEVEL_ALLOWS: Record<TriviaLevel, TriviaDifficulty[]> = {
  casual: ['easy', 'medium'],
  challenger: ['easy', 'medium', 'hard'],
  master: ['medium', 'hard'],
}

export const TRIVIA_LEVELS: { id: TriviaLevel; label: string; desc: string }[] = [
  { id: 'casual', label: 'Casual', desc: 'Easy and medium questions — great for a warm-up.' },
  { id: 'challenger', label: 'Challenger', desc: 'The full mix of easy, medium and hard questions.' },
  { id: 'master', label: 'Master', desc: 'Medium and hard questions only. Bring your Pokédex brain.' },
]

export function generateTriviaQuestions(
  ctx: TriviaContext,
  count: number,
  categories: TriviaCategory[],
  level: TriviaLevel = 'challenger',
): TriviaQuestion[] {
  const enabled = categories.filter((c) => TEMPLATES[c] && TEMPLATES[c].length)
  if (!enabled.length || !ctx.pool.length) return []
  const allowed = new Set(LEVEL_ALLOWS[level])
  const out: TriviaQuestion[] = []
  const seenPrompts = new Set<string>()
  const subjectCounts = new Map<number, number>()
  let order = shuffle(enabled, ctx.rng)
  let idx = 0
  let attempts = 0
  const maxAttempts = Math.max(400, count * 80)
  let qid = 0
  while (out.length < count && attempts < maxAttempts) {
    attempts++
    if (idx >= order.length) {
      order = shuffle(enabled, ctx.rng)
      idx = 0
    }
    const cat = order[idx++]
    let templates = TEMPLATES[cat].filter((_, i) => true)
    // Templates don't carry a static difficulty; try each template and check its draft difficulty.
    let draft: Draft | null = null
    const tryOrder = shuffle(templates, ctx.rng)
    for (const tpl of tryOrder) {
      const d = tpl(ctx)
      if (!d) continue
      if (!allowed.has(d.difficulty)) continue
      if (seenPrompts.has(d.prompt + '|' + d.options.join('|'))) continue
      if (d.subjectId != null && (subjectCounts.get(d.subjectId) || 0) >= 2) continue
      draft = d
      break
    }
    // Fallback: relax difficulty restriction if we're running short near the end
    if (!draft && attempts > count * 35) {
      for (const tpl of tryOrder) {
        const d = tpl(ctx)
        if (!d) continue
        if (seenPrompts.has(d.prompt + '|' + d.options.join('|'))) continue
        draft = d
        break
      }
    }
    if (!draft) continue
    seenPrompts.add(draft.prompt + '|' + draft.options.join('|'))
    if (draft.subjectId != null) subjectCounts.set(draft.subjectId, (subjectCounts.get(draft.subjectId) || 0) + 1)
    qid++
    out.push({ ...draft, id: `q${qid}-${Math.floor(ctx.rng() * 1e9).toString(36)}` })
  }
  return out
}

/** Strip the answer from a question for online clients. */
export function publicQuestion(q: TriviaQuestion): Omit<TriviaQuestion, 'correctIndex' | 'explanation'> {
  const { correctIndex: _c, explanation: _e, ...rest } = q
  return rest
}

export const TYPE_COLOR_NAMES = TYPE_COLORS
export const ROMAN_MAP = ROMAN
