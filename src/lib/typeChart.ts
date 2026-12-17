export type RulesGen = 'gen1' | 'gen2' | 'modern'

export const RULES_META: { id: RulesGen; label: string; years: string; desc: string }[] = [
  { id: 'gen1', label: 'Gen I', years: '1996–1999', desc: '15 types. Ghost can’t touch Psychic, Bug & Poison hurt each other, and Ice is neutral on Fire.' },
  { id: 'gen2', label: 'Gen II–V', years: '1999–2013', desc: 'Dark and Steel arrive. Steel still resists Ghost and Dark.' },
  { id: 'modern', label: 'Gen VI+', years: '2013–now', desc: 'Fairy joins the chart, and Steel loses its Ghost and Dark resistances.' },
]

const GEN1_TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon']
const GEN2_TYPES = [...GEN1_TYPES, 'dark', 'steel']

export function availableTypes(rules: RulesGen): string[] {
  if (rules === 'gen1') return GEN1_TYPES
  if (rules === 'gen2') return GEN2_TYPES
  return [...GEN2_TYPES, 'fairy']
}

const cache = new WeakMap<object, Map<RulesGen, Record<string, Record<string, number>>>>()

/** Build a historical type chart from the modern chart embedded in core.json. */
export function getTypeChart(modern: Record<string, Record<string, number>>, rules: RulesGen): Record<string, Record<string, number>> {
  let per = cache.get(modern)
  if (!per) {
    per = new Map()
    cache.set(modern, per)
  }
  const hit = per.get(rules)
  if (hit) return hit
  const types = availableTypes(rules)
  const chart: Record<string, Record<string, number>> = {}
  for (const atk of types) {
    chart[atk] = {}
    for (const def of types) {
      chart[atk][def] = modern[atk]?.[def] ?? 1
    }
  }
  if (rules === 'gen1') {
    chart.ice.fire = 1
    chart.bug.poison = 2
    chart.poison.bug = 2
    chart.ghost.psychic = 0
  } else if (rules === 'gen2') {
    chart.ghost.steel = 0.5
    chart.dark.steel = 0.5
  }
  per.set(rules, chart)
  return chart
}

export function effectiveness(chart: Record<string, Record<string, number>>, attack: string, defenders: string[]): number {
  let m = 1
  for (const d of defenders) {
    const row = chart[attack]
    const v = row ? row[d] : 1
    m *= v ?? 1
  }
  return m
}

export function attackerEffectiveness(chart: Record<string, Record<string, number>>, defenders: string[]): { attack: string; mult: number }[] {
  return Object.keys(chart).map((attack) => ({ attack, mult: effectiveness(chart, attack, defenders) }))
}

/** Multipliers of incoming attacks against a defender's typing. */
export function defensiveProfile(chart: Record<string, Record<string, number>>, defenders: string[]) {
  const rows = Object.keys(chart).map((attack) => ({ attack, mult: effectiveness(chart, attack, defenders) }))
  return {
    weak4: rows.filter((r) => r.mult >= 4),
    weak2: rows.filter((r) => r.mult === 2),
    neutral: rows.filter((r) => r.mult === 1),
    resist: rows.filter((r) => r.mult === 0.5),
    resist4: rows.filter((r) => r.mult === 0.25),
    immune: rows.filter((r) => r.mult === 0),
  }
}

export function formatMult(m: number): string {
  if (m === 0) return '0×'
  if (m === 0.25) return '¼×'
  if (m === 0.5) return '½×'
  return `${m}×`
}
