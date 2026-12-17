import {
  Bird, BookOpen, Brain, Bug, CaseSensitive, Cat, CircleDot, Clover, Cog, Compass, Crown, Disc3, Droplets, Eye,
  Feather, Flame, Gamepad2, Gem, Ghost, Globe2, GraduationCap, Heart, Layers, Leaf, Moon, Mountain, Origami, Palette,
  Rocket, Shield, Skull, Snowflake, Sparkles, Star, Swords, Target, TrendingUp, Zap, type LucideIcon,
} from 'lucide-react'
import { normalizeAvatarId } from '../lib/constants'

/** Crisp Lucide icons for each of the 18 Pokémon types. */
const TYPE_ICON_MAP: Record<string, LucideIcon> = {
  normal: CircleDot,
  fire: Flame,
  water: Droplets,
  electric: Zap,
  grass: Leaf,
  ice: Snowflake,
  fighting: Swords,
  poison: Skull,
  ground: Mountain,
  flying: Feather,
  psychic: Brain,
  bug: Bug,
  rock: Gem,
  ghost: Ghost,
  dragon: Origami,
  dark: Moon,
  steel: Cog,
  fairy: Sparkles,
}

export function TypeIcon({ type, size = 14, className, strokeWidth = 2.3 }: { type: string; size?: number; className?: string; strokeWidth?: number }) {
  const Icon = TYPE_ICON_MAP[type] || CircleDot
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />
}

const APP_ICON_MAP: Record<string, LucideIcon> = {
  Gamepad2, Eye, Flame, GraduationCap, Disc3, Crown, CaseSensitive, Brain, TrendingUp, Swords, Zap, Globe2,
  BookOpen, Heart, Layers, Palette, Sparkles,
}

/** Maps named achievement / toast icons to Lucide components. */
export function AppIcon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const Icon = APP_ICON_MAP[name] || Sparkles
  return <Icon size={size} className={className} aria-hidden="true" />
}

const AVATAR_ICON_MAP: Record<string, LucideIcon> = {
  cap: GraduationCap,
  spark: Sparkles,
  flame: Flame,
  bolt: Zap,
  leaf: Leaf,
  wave: Droplets,
  moon: Moon,
  star: Star,
  crown: Crown,
  rocket: Rocket,
  compass: Compass,
  shield: Shield,
  ghost: Ghost,
  cat: Cat,
  bird: Bird,
  gem: Gem,
  clover: Clover,
  target: Target,
}

/** Icon-based trainer avatar (replaces the old emoji avatars). */
export function AvatarGlyph({ id, size = 18, className, strokeWidth = 2.1 }: { id?: string | null; size?: number; className?: string; strokeWidth?: number }) {
  const Icon = AVATAR_ICON_MAP[normalizeAvatarId(id)] || GraduationCap
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />
}
