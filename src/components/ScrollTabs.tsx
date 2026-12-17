import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Horizontally scrollable tab bar with an always-visible custom slider and arrow
 * controls whenever the tabs overflow. System scrollbars are hidden here because
 * mobile browsers overlay/hide them, which made cut-off tabs look unscrollable.
 */
export function ScrollTabs({
  children, className = '', style, ariaLabel,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
  ariaLabel?: string
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const trackId = useId()
  const [view, setView] = useState({ overflow: false, thumb: 0.3, left: 0, atStart: true, atEnd: true })

  const update = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    const overflow = max > 2
    const thumb = overflow ? Math.max(0.16, el.clientWidth / el.scrollWidth) : 1
    const left = overflow && max > 0 ? (el.scrollLeft / max) * (1 - thumb) : 0
    const atStart = el.scrollLeft <= 1
    const atEnd = el.scrollLeft >= max - 1
    setView((prev) => {
      if (prev.overflow === overflow && Math.abs(prev.thumb - thumb) < 0.002 && Math.abs(prev.left - left) < 0.002 && prev.atStart === atStart && prev.atEnd === atEnd) return prev
      return { overflow, thumb, left, atStart, atEnd }
    })
  }, [])

  useEffect(() => {
    update()
  })

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    for (const child of Array.from(el.children)) ro.observe(child)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [update])

  const scrollByDir = (dir: -1 | 1) => {
    const el = trackRef.current
    if (!el) return
    const reduce = document.documentElement.dataset.motion === 'reduce'
    el.scrollBy({ left: dir * Math.max(170, el.clientWidth * 0.55), behavior: reduce ? 'auto' : 'smooth' })
  }

  const dragSlider = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current
    const bar = e.currentTarget
    if (!el) return
    e.preventDefault()
    const rect = bar.getBoundingClientRect()
    const max = el.scrollWidth - el.clientWidth
    const move = (clientX: number) => {
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))
      el.scrollLeft = ratio * max
      update()
    }
    move(e.clientX)
    const onMove = (ev: PointerEvent) => move(ev.clientX)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return (
    <div className={`tabs-shell ${view.overflow ? 'is-overflow' : ''} ${className}`} style={style}>
      <div className="tabs-scroll-wrap">
        {view.overflow && (
          <button type="button" className="tabs-arrow left" onClick={() => scrollByDir(-1)} disabled={view.atStart} aria-label="Scroll tabs left" tabIndex={-1}>
            <ChevronLeft />
          </button>
        )}
        <div className="tabs tabs-track" id={trackId} ref={trackRef} role="tablist" aria-label={ariaLabel} onScroll={update}>
          {children}
        </div>
        {view.overflow && (
          <button type="button" className="tabs-arrow right" onClick={() => scrollByDir(1)} disabled={view.atEnd} aria-label="Scroll tabs right" tabIndex={-1}>
            <ChevronRight />
          </button>
        )}
      </div>
      {view.overflow && (
        <div
          className="tabs-slider"
          role="scrollbar"
          aria-controls={trackId}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((view.left / Math.max(0.001, 1 - view.thumb)) * 100)}
          onPointerDown={dragSlider}
        >
          <div className="tabs-slider-thumb" style={{ width: `${view.thumb * 100}%`, left: `${view.left * 100}%` }} />
        </div>
      )}
    </div>
  )
}
