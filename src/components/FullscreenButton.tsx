import { useCallback, useEffect, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'

/** True browser fullscreen using the Fullscreen API (hides browser chrome, not just an in-app overlay). */
export function useFullscreen() {
  const supported = typeof document !== 'undefined' && !!document.fullscreenEnabled
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement)

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await document.documentElement.requestFullscreen()
      }
    } catch {
      // Some browsers (notably iOS Safari) block or don't support element fullscreen; the button hides itself there.
    }
  }, [])

  return { supported, isFullscreen, toggle }
}

export function FullscreenButton({ iconOnly = false, className = '' }: { iconOnly?: boolean; className?: string }) {
  const { supported, isFullscreen, toggle } = useFullscreen()
  if (!supported) return null
  const label = isFullscreen ? 'Exit fullscreen' : 'Fullscreen'
  return (
    <button
      type="button"
      className={iconOnly ? `btn btn-ghost btn-icon fullscreen-btn ${className}` : `btn btn-secondary btn-sm fullscreen-btn ${className}`}
      onClick={toggle}
      title={label}
      aria-label={label}
      aria-pressed={isFullscreen}
    >
      {isFullscreen ? <Minimize2 /> : <Maximize2 />}
      {!iconOnly && <span className="hide-mobile">{label}</span>}
    </button>
  )
}
