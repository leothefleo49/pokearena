export type AbilityTuple = [name: string, hidden: number, slug: string]

export interface Pokemon {
  id: number
  name: string
  display: string
  speciesId: number
  isDefault: boolean
  formKind: 0 | 1 | 2
  gen: number
  types: string[]
  stats: number[]
  bst: number
  height: number
  weight: number
  abilities: AbilityTuple[]
  baseExp: number
  color: string
  shape: string
  eggGroups: string[]
  habitat: string
  growthRate: string
  captureRate: number
  baseHappiness: number
  hatchCounter: number
  genderRate: number
  genus: string
  isBaby: boolean
  isLegendary: boolean
  isMythical: boolean
  evolvesFrom: number | null
  evoChain: number | null
  games: number[]
  art: number
  cry: number
  cryLegacy: number
  order: number
}

export interface GameInfo {
  id: number
  key: string
  name: string
  short: string
  abbr: string
  gen: number
  year: number
  region: string
  color: string
}

export interface CoreMeta {
  generated: string
  source: string
  pokemonCount: number
  speciesCount: number
  formKindCounts: Record<string, number>
  starters: number[]
  pseudoLegendaries: number[]
  statKeys: string[]
}

export interface CoreData {
  meta: CoreMeta
  games: GameInfo[]
  types: string[]
  typeChart: Record<string, Record<string, number>>
  typeMeta: Record<string, { name: string; gen: number }>
  moveNames: Record<string, string>
  pokemon: Pokemon[]
  speciesMoves: Record<string, [number[], number[], number[], number[], number[]]>
  formsBySpecies: Record<string, number[]>
}

export interface SpeciesDetail {
  flavor: [string, string][]
  names: [string, string][]
  dexNumbers: Record<string, number>
  genus: string
  formsSwitchable: boolean
  genderDifferences: boolean
  varieties: number[]
  evoChain: number | null
  babies: boolean
}

export interface EvoVia {
  trigger: string
  min_level?: number
  min_happiness?: number
  min_beauty?: number
  min_affection?: number
  time_of_day?: string
  gender?: string
  relative_physical_stats?: string
  item?: string
  held_item?: string
  known_move?: string
  known_move_type?: string
  location?: string
  trade_species?: string
  rain?: number
  upsideDown?: number
}

export interface EvoNode {
  s: number
  v?: EvoVia
  e: EvoNode[]
}

export interface MoveDetail {
  name: string
  type: string
  class: string
  power: number | null
  accuracy: number | null
  pp: number | null
  priority: number
  gen: number
  desc: string
}

export interface AbilityDetail {
  name: string
  desc: string
  gen: number
}

export interface PastData {
  types?: [number, string[]][]
  stats?: [number, Record<string, number>][]
  abilities?: [number, AbilityTuple[]][]
}

export interface PokedexMeta {
  name: string
  region: string | null
  vgs: string[]
  count: number
}

export interface DetailsData {
  species: Record<string, SpeciesDetail>
  evolutionChains: Record<string, EvoNode>
  past: Record<string, PastData>
  abilities: Record<string, AbilityDetail>
  moves: Record<string, MoveDetail>
  pokedexes: Record<string, PokedexMeta>
}

export type FormMode = 'base' | 'battle' | 'all'
export type SpecialFilter = 'any' | 'legendary' | 'mythical' | 'starter' | 'baby' | 'pseudo' | 'fully-evolved' | 'unevolved'

export interface PoolFilter {
  gens: number[]
  types: string[]
  games: number[]
  formMode: FormMode
  special: SpecialFilter
  /** If true, a Pokémon must have ALL selected types (otherwise any selected type). */
  matchAllTypes?: boolean
  /** If true, a Pokémon must appear in ALL selected games (otherwise any selected game). */
  matchAllGames?: boolean
}
