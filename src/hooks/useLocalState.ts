import { useCallback, useEffect, useRef, useState } from 'react'

/** Persisted state hook with shallow merge for object defaults. */
export function useLocalState<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>, () => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return initial
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && initial && typeof initial === 'object' && !Array.isArray(initial)) {
        return { ...(initial as object), ...(parsed as object) } as T
      }
      return parsed as T
    } catch {
      return initial
    }
  })
  const initialRef = useRef(initial)
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(state)) } catch { /* ignore */ }
  }, [key, state])
  const reset = useCallback(() => setState(initialRef.current), [])
  return [state, setState, reset]
}

/** Countdown timer in seconds. Returns remaining seconds (float). */
export function useCountdown(active: boolean, seconds: number, onEnd: () => void, resetKey?: string | number) {
  const [left, setLeft] = useState(seconds)
  const endRef = useRef(onEnd)
  endRef.current = onEnd
  useEffect(() => {
    if (!active || seconds <= 0) {
      setLeft(seconds)
      return
    }
    const endAt = Date.now() + seconds * 1000
    setLeft(seconds)
    let ended = false
    const tick = () => {
      const rem = Math.max(0, (endAt - Date.now()) / 1000)
      setLeft(rem)
      if (rem <= 0 && !ended) {
        ended = true
        endRef.current()
      }
    }
    const iv = window.setInterval(tick, 100)
    return () => window.clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seconds, resetKey])
  return left
}
