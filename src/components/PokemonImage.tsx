import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Pokemon } from '../data/types'
import { imageSources, type ImageStyle } from '../lib/pokemon'
import { TYPE_COLORS } from '../lib/constants'

function useResolvedSrc(sources: string[]): string {
  const key = sources.join('|')
  const [resolved, setResolved] = useState('')
  useEffect(() => {
    let cancelled = false
    let idx = 0
    const tryNext = () => {
      if (cancelled || idx >= sources.length) return
      const src = sources[idx++]
      const img = new Image()
      img.onload = () => { if (!cancelled) setResolved(src) }
      img.onerror = () => tryNext()
      img.src = src
    }
    setResolved('')
    tryNext()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return resolved || sources[0]
}

export interface PokemonImageProps {
  pokemon?: Pokemon
  id?: number
  types?: string[]
  hasArt?: boolean
  style?: ImageStyle
  shiny?: boolean
  silhouette?: boolean
  silhouetteColor?: boolean
  alt?: string
  className?: string
  imgClassName?: string
  loading?: 'lazy' | 'eager'
  draggable?: boolean
  decorative?: boolean
  /** Inline styles applied to the wrapper / image */
  wrapStyle?: CSSProperties
}

/**
 * Renders a Pokémon as a transparent PNG (no baked-in background, ever).
 * In silhouette mode the alpha channel becomes a pure mask: solid black by default,
 * or a type-coloured gradient when `silhouetteColor` is enabled.
 */
export function PokemonImage({
  pokemon, id, types, hasArt, style = 'art', shiny = false, silhouette = false, silhouetteColor = false,
  alt, className = '', imgClassName = '', loading = 'lazy', draggable = false, decorative = false, wrapStyle,
}: PokemonImageProps) {
  const pid = pokemon?.id ?? id ?? 0
  const pTypes = types ?? pokemon?.types ?? ['normal']
  const artAvailable = hasArt ?? (pokemon ? pokemon.art === 1 : true)
  const sources = useMemo(() => {
    const list = imageSources(pid, style, shiny)
    if (!artAvailable) return list.filter((s) => !s.includes('/official-artwork/'))
    return list
  }, [pid, style, shiny, artAvailable])
  const key = sources.join('|')

  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [key])
  const maskSrc = useResolvedSrc(sources)

  const label = decorative ? '' : (alt ?? (pokemon ? pokemon.display : `Pokémon #${pid}`))
  const commonStyle = wrapStyle || {}

  if (silhouette) {
    const c1 = TYPE_COLORS[pTypes[0] || 'normal']?.main || '#8a93a6'
    const c2 = TYPE_COLORS[pTypes[1] || pTypes[0] || 'normal']?.main || c1
    const bg = silhouetteColor
      ? `linear-gradient(140deg, ${c1}, ${c2})`
      : 'var(--silhouette, #02050c)'
    const maskStyle: CSSProperties = {
      width: '100%', height: '100%',
      WebkitMaskImage: `url("${maskSrc}")`,
      maskImage: `url("${maskSrc}")`,
      WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
      WebkitMaskSize: 'contain', maskSize: 'contain',
      WebkitMaskPosition: 'center', maskPosition: 'center',
      background: bg,
      filter: silhouetteColor ? 'none' : 'drop-shadow(0 10px 18px rgba(0,0,0,.28))',
      ...commonStyle,
    }
    return (
      <div className={`poke-mask-wrap ${silhouetteColor ? 'sil-colored' : 'sil-pure'} ${className}`} role={decorative ? undefined : 'img'} aria-label={label || undefined} aria-hidden={decorative || undefined}>
        <div className={`poke-mask ${imgClassName}`} style={maskStyle} />
      </div>
    )
  }

  return (
    <img
      className={`poke-img ${className} ${imgClassName}`}
      src={sources[Math.min(idx, sources.length - 1)]}
      alt={label}
      loading={loading}
      draggable={draggable}
      style={commonStyle}
      onError={() => setIdx((i) => (i < sources.length - 1 ? i + 1 : i))}
    />
  )
}
