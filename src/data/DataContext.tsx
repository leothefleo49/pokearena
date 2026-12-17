import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CoreData, DetailsData, EvoNode, GameInfo, Pokemon, PoolFilter, SpeciesDetail } from './types'

interface DataContextValue {
  core: CoreData
  details: DetailsData
  byId: Map<number, Pokemon>
  defaults: Pokemon[]
  gameById: Map<number, GameInfo>
  defaultOfSpecies: Map<number, Pokemon>
  evoChildren: Map<number, number[]>
  evoParent: Map<number, number>
  species: (id: number) => SpeciesDetail | undefined
  chainFor: (speciesId: number) => EvoNode | undefined
  allSpeciesInChain: (speciesId: number) => number[]
  basePool: (filter?: Partial<PoolFilter>) => Pokemon[]
}

const DataContext = createContext<DataContextValue | null>(null)

function collectChainIds(node: EvoNode, out: number[]) {
  out.push(node.s)
  for (const c of node.e) collectChainIds(c, out)
}

export const DEFAULT_FILTER: PoolFilter = {
  gens: [],
  types: [],
  games: [],
  formMode: 'base',
  special: 'any',
}

export function filterPool(core: CoreData, evoChildren: Map<number, number[]>, filter: PoolFilter): Pokemon[] {
  const starterSet = new Set(core.meta.starters)
  const pseudoSet = new Set(core.meta.pseudoLegendaries)
  const gameSet = filter.games.length ? new Set(filter.games) : null
  const genSet = filter.gens.length ? new Set(filter.gens) : null
  const typeSet = filter.types.length ? new Set(filter.types) : null
  return core.pokemon.filter((p) => {
    if (filter.formMode === 'base' && !p.isDefault) return false
    if (filter.formMode === 'battle' && !p.isDefault && p.formKind !== 1) return false
    if (genSet && !genSet.has(p.gen)) return false
    if (typeSet) {
      if (filter.matchAllTypes) {
        if (!p.types.every((t) => typeSet.has(t))) return false
      } else if (!p.types.some((t) => typeSet.has(t))) return false
    }
    if (gameSet) {
      if (filter.matchAllGames) {
        if (!filter.games.every((g) => p.games.includes(g))) return false
      } else if (!p.games.some((g) => gameSet.has(g))) return false
    }
    switch (filter.special) {
      case 'legendary':
        if (!p.isLegendary) return false
        break
      case 'mythical':
        if (!p.isMythical) return false
        break
      case 'starter':
        if (!starterSet.has(p.speciesId)) return false
        break
      case 'baby':
        if (!p.isBaby) return false
        break
      case 'pseudo':
        if (!pseudoSet.has(p.speciesId)) return false
        break
      case 'fully-evolved':
        if ((evoChildren.get(p.speciesId)?.length ?? 0) > 0) return false
        break
      case 'unevolved':
        if (!(p.isBaby || (p.evolvesFrom === null && (evoChildren.get(p.speciesId)?.length ?? 0) > 0))) return false
        break
      default:
        break
    }
    return true
  })
}

export function buildPool(core: CoreData, filter: Partial<PoolFilter> = {}): Pokemon[] {
  const f: PoolFilter = { ...DEFAULT_FILTER, ...filter }
  // Build evo children lazily for special filters
  const evoChildren = new Map<number, number[]>()
  for (const p of core.pokemon) {
    if (p.isDefault && p.evolvesFrom != null) {
      const arr = evoChildren.get(p.evolvesFrom) || []
      arr.push(p.speciesId)
      evoChildren.set(p.evolvesFrom, arr)
    }
  }
  return filterPool(core, evoChildren, f)
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [core, setCore] = useState<CoreData | null>(null)
  const [details, setDetails] = useState<DetailsData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const base = import.meta.env.BASE_URL || '/'
    Promise.all([
      fetch(`${base}data/core.json`).then((r) => { if (!r.ok) throw new Error('Could not load Pokédex core data'); return r.json() as Promise<CoreData> }),
      fetch(`${base}data/details.json`).then((r) => { if (!r.ok) throw new Error('Could not load Pokédex details'); return r.json() as Promise<DetailsData> }),
    ])
      .then(([c, d]) => { if (alive) { setCore(c); setDetails(d) } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
    return () => { alive = false }
  }, [])

  const value = useMemo<DataContextValue | null>(() => {
    if (!core || !details) return null
    const byId = new Map<number, Pokemon>()
    const defaults: Pokemon[] = []
    const defaultOfSpecies = new Map<number, Pokemon>()
    for (const p of core.pokemon) {
      byId.set(p.id, p)
      if (p.isDefault) {
        defaults.push(p)
        defaultOfSpecies.set(p.speciesId, p)
      }
    }
    const gameById = new Map(core.games.map((g) => [g.id, g]))
    const evoChildren = new Map<number, number[]>()
    const evoParent = new Map<number, number>()
    for (const p of core.pokemon) {
      if (p.isDefault && p.evolvesFrom != null) {
        const arr = evoChildren.get(p.evolvesFrom) || []
        arr.push(p.speciesId)
        evoChildren.set(p.evolvesFrom, arr)
        evoParent.set(p.speciesId, p.evolvesFrom)
      }
    }
    const allSpeciesInChain = (speciesId: number) => {
      const def = defaultOfSpecies.get(speciesId)
      const chain = def?.evoChain != null ? details.evolutionChains[String(def.evoChain)] : undefined
      if (!chain) return [speciesId]
      const ids: number[] = []
      collectChainIds(chain, ids)
      return ids
    }
    const ctx: DataContextValue = {
      core, details, byId, defaults, gameById, defaultOfSpecies, evoChildren, evoParent,
      species: (id) => details.species[String(id)],
      chainFor: (speciesId) => {
        const def = defaultOfSpecies.get(speciesId)
        return def?.evoChain != null ? details.evolutionChains[String(def.evoChain)] : undefined
      },
      allSpeciesInChain,
      basePool: (filter = {}) => filterPool(core, evoChildren, { ...DEFAULT_FILTER, ...filter }),
    }
    return ctx
  }, [core, details])

  if (error) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="boot-ball">!</div>
          <h1>PokéArena couldn't load its Pokédex</h1>
          <p>{error}</p>
          <button className="btn btn-primary" onClick={() => location.reload()}>Try again</button>
        </div>
      </div>
    )
  }

  if (!value) {
    return (
      <div className="boot-screen">
        <div className="boot-inner">
          <div className="boot-ball spinning"><span /></div>
          <div className="boot-logo">Poké<span>Arena</span></div>
          <div className="boot-bar"><i /></div>
          <p>Opening the Pokédex… 1,025 species · 16,800+ entries</p>
        </div>
      </div>
    )
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

export function usePokedex() {
  const { core, details, byId, defaults, gameById, defaultOfSpecies, evoChildren, evoParent, species, chainFor, allSpeciesInChain, basePool } = useData()
  return { core, details, byId, defaults, gameById, defaultOfSpecies, evoChildren, evoParent, species, chainFor, allSpeciesInChain, basePool }
}

