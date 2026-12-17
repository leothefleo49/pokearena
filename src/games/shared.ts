import { GENERATIONS } from '../lib/constants'

export function genLabel(gen: number): string {
  return GENERATIONS.find((g) => g.id === gen)?.region || `Generation ${gen}`
}

export function genTitle(gen: number): string {
  return `Generation ${GENERATIONS.find((g) => g.id === gen)?.roman || gen}`
}
