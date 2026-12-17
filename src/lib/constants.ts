export const TYPE_COLORS: Record<string, { main: string; soft: string; deep: string; text: string }> = {
  normal: { main: '#9da3ad', soft: '#c7ccd4', deep: '#5e6470', text: '#10141c' },
  fire: { main: '#ff7a45', soft: '#ffb088', deep: '#c8431a', text: '#1c0d06' },
  water: { main: '#4d9fff', soft: '#8cc4ff', deep: '#1c5fbf', text: '#061226' },
  electric: { main: '#f5cf3a', soft: '#ffe784', deep: '#b89312', text: '#1b1503' },
  grass: { main: '#57c96b', soft: '#93e6a0', deep: '#277d3b', text: '#06170a' },
  ice: { main: '#6fe3e1', soft: '#a9f2f0', deep: '#259fa5', text: '#04191a' },
  fighting: { main: '#d3543f', soft: '#f08b78', deep: '#922c1c', text: '#1c0704' },
  poison: { main: '#b566d9', soft: '#d69bee', deep: '#7a35a0', text: '#160620' },
  ground: { main: '#d6a14a', soft: '#ecc685', deep: '#93651e', text: '#1c1204' },
  flying: { main: '#8fa9f5', soft: '#bdcdfb', deep: '#526bc4', text: '#070d24' },
  psychic: { main: '#ff6392', soft: '#ff9fbd', deep: '#c22b5d', text: '#200610' },
  bug: { main: '#9dbb2f', soft: '#c6dc6c', deep: '#667f14', text: '#111603' },
  rock: { main: '#b8a25a', soft: '#d9c88f', deep: '#7e6c2d', text: '#191405' },
  ghost: { main: '#7065c9', soft: '#a69de8', deep: '#443a98', text: '#0b0820' },
  dragon: { main: '#5a6ff0', soft: '#93a2fb', deep: '#2f42b8', text: '#060b24' },
  dark: { main: '#5a5163', soft: '#918799', deep: '#332d39', text: '#f4f0f7' },
  steel: { main: '#8fa6b8', soft: '#bfd0dd', deep: '#566d80', text: '#081018' },
  fairy: { main: '#f28fcb', soft: '#f9bfe1', deep: '#b94e90', text: '#200817' },
}

export const TYPE_LIST = Object.keys(TYPE_COLORS)

export const GENERATIONS = [
  { id: 1, roman: 'I', region: 'Kanto', games: 'Red · Blue · Yellow', starters: [1, 4, 7], range: '#0001–#0151' },
  { id: 2, roman: 'II', region: 'Johto', games: 'Gold · Silver · Crystal', starters: [152, 155, 158], range: '#0152–#0251' },
  { id: 3, roman: 'III', region: 'Hoenn', games: 'Ruby · Sapphire · Emerald', starters: [252, 255, 258], range: '#0252–#0386' },
  { id: 4, roman: 'IV', region: 'Sinnoh', games: 'Diamond · Pearl · Platinum', starters: [387, 390, 393], range: '#0387–#0493' },
  { id: 5, roman: 'V', region: 'Unova', games: 'Black · White · Black 2 · White 2', starters: [495, 498, 500], range: '#0494–#0649' },
  { id: 6, roman: 'VI', region: 'Kalos', games: 'X · Y', starters: [650, 653, 656], range: '#0650–#0721' },
  { id: 7, roman: 'VII', region: 'Alola', games: 'Sun · Moon · Ultra Sun · Ultra Moon', starters: [722, 725, 728], range: '#0722–#0809' },
  { id: 8, roman: 'VIII', region: 'Galar', games: 'Sword · Shield · Legends: Arceus', starters: [810, 813, 816], range: '#0810–#0905' },
  { id: 9, roman: 'IX', region: 'Paldea', games: 'Scarlet · Violet · Legends: Z-A', starters: [906, 909, 912], range: '#0906–#1025' },
]

export const ROMAN: Record<number, string> = {
  1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII', 9: 'IX',
}

export const STAT_META = [
  { key: 'hp', label: 'HP', full: 'Hit Points', color: '#ff6b81', max: 255 },
  { key: 'attack', label: 'Attack', full: 'Physical Attack', color: '#ff9f43', max: 190 },
  { key: 'defense', label: 'Defense', full: 'Physical Defense', color: '#f5cf3a', max: 230 },
  { key: 'special-attack', label: 'Sp. Atk', full: 'Special Attack', color: '#54a0ff', max: 194 },
  { key: 'special-defense', label: 'Sp. Def', full: 'Special Defense', color: '#5ee6a8', max: 230 },
  { key: 'speed', label: 'Speed', full: 'Speed', color: '#ff7ac8', max: 200 },
]

export const STAT_KEYS = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'] as const

export const TOTAL_STATS = [720, 600, 525, 450, 360, 300]

export const COLOR_LABELS: Record<string, string> = {
  black: 'Black', blue: 'Blue', brown: 'Brown', gray: 'Gray', green: 'Green',
  pink: 'Pink', purple: 'Purple', red: 'Red', white: 'White', yellow: 'Yellow',
}

export const SHAPE_LABELS: Record<string, string> = {
  ball: 'Ball', squiggle: 'Squiggle', fish: 'Fish', arms: 'Arms', blob: 'Blob',
  upright: 'Upright', legs: 'Legs', quadruped: 'Quadruped', wings: 'Wings',
  tentacles: 'Tentacles', heads: 'Heads', humanoid: 'Humanoid', insectoid: 'Insectoid',
  'multi-body': 'Multi Body', 'multi-wing': 'Multi Wing', armor: 'Armor', biped: 'Biped', ufo: 'UFO', 'bug-wings': 'Bug Wings',
}

export const HABITAT_LABELS: Record<string, string> = {
  cave: 'Cave', forest: 'Forest', grassland: 'Grassland', mountain: 'Mountain',
  rare: 'Rare', 'rough-terrain': 'Rough Terrain', sea: 'Sea', urban: 'Urban',
  'waters-edge': "Water's Edge", unknown: 'Unknown',
}

export const GROWTH_LABELS: Record<string, string> = {
  slow: 'Slow', medium: 'Medium Fast', fast: 'Fast', 'medium-slow': 'Medium Slow',
  'fast-then-very-slow': 'Fast then Very Slow', 'slow-then-very-fast': 'Slow then Very Fast',
  erratic: 'Erratic', fluctuating: 'Fluctuating',
}

export const EGG_GROUP_LABELS: Record<string, string> = {
  monster: 'Monster', water1: 'Water 1', water2: 'Water 2', water3: 'Water 3', bug: 'Bug',
  flying: 'Flying', ground: 'Field', field: 'Field', fairy: 'Fairy', plant: 'Grass', grass: 'Grass',
  humanshape: 'Human-Like', 'human-like': 'Human-Like', mineral: 'Mineral', indeterminate: 'Amorphous',
  amorphous: 'Amorphous', ditto: 'Ditto', dragon: 'Dragon', 'no-eggs': 'Undiscovered', undiscovered: 'Undiscovered',
}

export const MOVE_CLASS_LABELS: Record<string, string> = {
  physical: 'Physical', special: 'Special', status: 'Status',
}

export const LANG_LABELS: Record<string, string> = {
  en: 'English', ja: 'Japanese', 'ja-roma': 'Romaji', fr: 'French', de: 'German', es: 'Spanish',
  it: 'Italian', ko: 'Korean', 'zh-hans': 'Chinese (Simplified)', 'zh-hant': 'Chinese (Traditional)',
}

export function pretty(slug: string): string {
  return slug.split('-').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')
}

export function labelFor(map: Record<string, string>, slug: string): string {
  return map[slug] || pretty(slug)
}

export const PLAYER_COLORS = [
  '#ff5f7e', '#58a6ff', '#f5c542', '#4ade80', '#b07bff', '#ff8b3d', '#2dd4bf', '#f472b6',
]

export const AVATARS: { id: string; label: string }[] = [
  { id: 'cap', label: 'Rookie cap' },
  { id: 'spark', label: 'Spark' },
  { id: 'flame', label: 'Flame' },
  { id: 'bolt', label: 'Volt' },
  { id: 'leaf', label: 'Sprout' },
  { id: 'wave', label: 'Ripple' },
  { id: 'moon', label: 'Moonlight' },
  { id: 'star', label: 'Starlight' },
  { id: 'crown', label: 'Champion' },
  { id: 'rocket', label: 'Blast off' },
  { id: 'compass', label: 'Wayfinder' },
  { id: 'shield', label: 'Guardian' },
  { id: 'ghost', label: 'Phantom' },
  { id: 'cat', label: 'Alley cat' },
  { id: 'bird', label: 'Sky bird' },
  { id: 'gem', label: 'Jewel' },
  { id: 'clover', label: 'Lucky clover' },
  { id: 'target', label: 'Sharpshooter' },
]

export const DEFAULT_AVATAR = 'cap'
const AVATAR_ID_SET = new Set<string>(AVATARS.map((a) => a.id))
/** Maps legacy or unknown avatar values (including old emoji saves) to a valid icon id. */
export function normalizeAvatarId(value: unknown): string {
  return typeof value === 'string' && AVATAR_ID_SET.has(value) ? value : DEFAULT_AVATAR
}
