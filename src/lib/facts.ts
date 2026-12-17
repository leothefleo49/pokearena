import type { CoreData, DetailsData, Pokemon } from '../data/types'
import { EGG_GROUP_LABELS, GENERATIONS, STAT_META, TYPE_ICONS, labelFor } from './constants'
import { formatHeight, formatWeight, genRoman, heightFt, padDex } from './pokemon'

function topBy(list: Pokemon[], fn: (p: Pokemon) => number): { p: Pokemon; v: number; ties: number } {
  let best = list[0]
  let bv = -Infinity
  for (const p of list) {
    const v = fn(p)
    if (v > bv) { bv = v; best = p }
  }
  return { p: best, v: bv, ties: list.filter((p) => fn(p) === bv).length }
}

function lowBy(list: Pokemon[], fn: (p: Pokemon) => number): { p: Pokemon; v: number; ties: number } {
  let worst = list[0]
  let wv = Infinity
  for (const p of list) {
    const v = fn(p)
    if (v < wv) { wv = v; worst = p }
  }
  return { p: worst, v: wv, ties: list.filter((p) => fn(p) === wv).length }
}

export function buildFacts(core: CoreData, details: DetailsData): string[] {
  const all = core.pokemon
  const base = all.filter((p) => p.isDefault)
  const facts: string[] = []
  const add = (s: string) => facts.push(s)

  const bstAll = topBy(all, (p) => p.bst)
  const bstBase = topBy(base, (p) => p.bst)
  add(`${bstAll.p.display} owns the highest base stat total in the entire Pokédex: ${bstAll.v}. Among base species, ${bstBase.p.display} leads with ${bstBase.v}.`)

  for (let i = 0; i < 6; i++) {
    const top = topBy(base, (p) => p.stats[i])
    const topAll = topBy(all, (p) => p.stats[i])
    if (topAll.v > top.v) {
      add(`${STAT_META[i].full} record: ${topAll.p.display} tops every form at ${topAll.v} base ${STAT_META[i].label}. Among base species, ${top.p.display} leads at ${top.v}.`)
    } else {
      add(`${top.p.display} has the highest base ${STAT_META[i].full} of any base species at ${top.v}${top.ties > 1 ? ` (shared by ${top.ties} Pokémon)` : ''}.`)
    }
  }

  const typeCount = new Map<string, number>()
  for (const p of base) for (const t of p.types) typeCount.set(t, (typeCount.get(t) || 0) + 1)
  const sortedTypes = Array.from(typeCount.entries()).sort((a, b) => b[1] - a[1])
  const rarest = sortedTypes[sortedTypes.length - 1]
  const mostCommon = sortedTypes[0]
  add(`${TYPE_ICONS[mostCommon[0]]} ${mostCommon[0][0].toUpperCase() + mostCommon[0].slice(1)} is the most common type among base species (${mostCommon[1]} Pokémon), while ${TYPE_ICONS[rarest[0]]} ${rarest[0][0].toUpperCase() + rarest[0].slice(1)} is the rarest (${rarest[1]}).`)

  const single = base.filter((p) => p.types.length === 1).length
  const dual = base.length - single
  add(`${dual} base species have two types and ${single} have just one. That means ${Math.round((dual / base.length) * 100)}% of Pokémon are dual-type.`)

  const heaviestBase = topBy(base, (p) => p.weight)
  const heaviestAll = topBy(all, (p) => p.weight)
  const lightestBase = lowBy(base, (p) => p.weight)
  const lightestAll = lowBy(all, (p) => p.weight)
  add(`${heaviestAll.p.display} is the heaviest form on record at ${formatWeight(heaviestAll.v)} — among base species, ${heaviestBase.p.display} takes the scale at ${formatWeight(heaviestBase.v)}. The lightest base species is ${lightestBase.p.display} at just ${(lightestBase.v / 10).toFixed(1)} kg (${(lightestBase.v / 10 * 2.2046).toFixed(2)} lbs).`)
  void lightestAll

  const tallestBase = topBy(base, (p) => p.height)
  const tallestAll = topBy(all, (p) => p.height)
  const shortestBase = lowBy(base, (p) => p.height)
  add(`${tallestAll.p.display} stretches to ${formatHeight(tallestAll.v)}, the tallest form recorded. Among base species ${tallestBase.p.display} towers at ${heightFt(tallestBase.v)}, while ${shortestBase.p.display} is a tiny ${(shortestBase.v / 10).toFixed(1)} m.`)

  const genCounts = new Map<number, number>()
  for (const p of base) genCounts.set(p.gen, (genCounts.get(p.gen) || 0) + 1)
  const genTop = Array.from(genCounts.entries()).sort((a, b) => b[1] - a[1])[0]
  add(`Generation ${genRoman(genTop[0])} (${GENERATIONS.find((g) => g.id === genTop[0])?.region}) introduced the most species: ${genTop[1]} of them.`)

  const gameCounts = core.games.map((g) => ({ g, n: base.filter((p) => p.games.includes(g.id)).length })).sort((a, b) => b.n - a.n)
  add(`${gameCounts[0].g.name} has the largest regional Pokédex in this archive: ${gameCounts[0].n} species (DLC included).`)

  let maxEntries = base[0]
  let maxEntriesN = 0
  for (const p of base) {
    const n = details.species[String(p.speciesId)]?.flavor.length || 0
    if (n > maxEntriesN) { maxEntriesN = n; maxEntries = p }
  }
  add(`${maxEntries.display} has the most version-specific Pokédex entries in the archive: ${maxEntriesN} different English entries across the years.`)

  const leg = base.filter((p) => p.isLegendary).length
  const myth = base.filter((p) => p.isMythical).length
  const baby = base.filter((p) => p.isBaby).length
  add(`The Pokédex officially classifies ${leg} legendary, ${myth} mythical and ${baby} baby Pokémon.`)

  const eggCounts = new Map<string, number>()
  for (const p of base) for (const e of p.eggGroups) eggCounts.set(e, (eggCounts.get(e) || 0) + 1)
  const topEgg = Array.from(eggCounts.entries()).sort((a, b) => b[1] - a[1])[0]
  add(`The ${labelFor(EGG_GROUP_LABELS, topEgg[0])} Egg Group is the most crowded: ${topEgg[1]} base species belong to it.`)

  const movesCount = Object.keys(core.moveNames).length
  add(`Trainers have ${movesCount.toLocaleString()} different moves to teach: the learnsets here cover level-up moves, TMs, HMs, TRs, egg moves and tutors across every game.`)

  const withTwoTypes = base.filter((p) => p.types.length === 2)
  const onlyOneWeak = withTwoTypes.filter((p) => {
    // Fun little check: no 4x weakness
    return !(p.types.length === 2)
  }).length
  void onlyOneWeak
  add(`Every Pokémon in the archive is here: ${base.length} species and ${all.length - base.length} alternate forms — Mega Evolutions, regional variants, Gigantamax forms, cosmetics and all.`)

  add(`You can sort all ${core.pokemon.length.toLocaleString()} forms by base stat total, speed or name, and filter them by generation, type, game availability or special group in the Pokédex.`)

  return facts
}

export function featuredPokemon(base: Pokemon[], dateKey: string, hash: (s: string) => number): Pokemon {
  const seed = hash(`featured-${dateKey}`)
  // Prefer recognisable, fully-realised species from across all generations.
  const pool = base.filter((p) => p.id !== 0 && p.bst >= 300)
  return pool[seed % pool.length] || base[0]
}
