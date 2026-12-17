import {
  BookOpen, Brain, CaseSensitive, Disc3, Dna, Egg, Flame, HeartPulse, Layers, MapPin, Palette, Ruler,
  Scale, Shapes, Shield, ShieldAlert, ShieldCheck, Sigma, Sparkles, Sword, Swords, Tag, TrendingUp, Users,
  Volume2, Wand2, Wind, type LucideProps,
} from 'lucide-react'

const MAP: Record<string, React.ComponentType<LucideProps>> = {
  Palette, Egg, Layers, Flame, Sparkles, HeartPulse, Sword, Shield, Brain, ShieldCheck, Wind, Sigma,
  Scale, Ruler, Dna, Shapes, MapPin, TrendingUp, Users, Tag, Wand2, ShieldAlert, Swords, Disc3, BookOpen,
  CaseSensitive, Volume2,
}

export function ClueIcon({ name, ...props }: { name: string } & LucideProps) {
  const Cmp = MAP[name] || Sparkles
  return <Cmp {...props} />
}
