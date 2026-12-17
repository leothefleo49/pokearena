import { useEffect, useRef, useState } from 'react'

/** Human-friendly duration label: 0 = Off, 45 = 45s, 120 = 2m, 150 = 2m 30s. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0))
  if (s <= 0) return 'Off'
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return rem ? `${m}m ${rem}s` : `${m}m`
}

/** Countdown label for live timers (mm:ss once a minute or more remains). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds || 0))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

function tidyNumber(n: number): string {
  return String(Number.isInteger(n) ? n : Math.round(n * 100) / 100)
}

/**
 * Custom timer input: type any number and pick seconds or minutes.
 * 0 turns the timer off. Values are always emitted in seconds (max 60 minutes).
 * Changing the unit converts the existing duration, unless you've just typed a new number —
 * then the number you typed is kept and reinterpreted in the newly selected unit (type "5", pick minutes → 5m).
 */
export function DurationField({
  value, onChange, label = 'Timer', maxMinutes = 60,
}: {
  value: number
  onChange: (seconds: number) => void
  label?: string
  maxMinutes?: number
}) {
  const [unit, setUnit] = useState<'s' | 'm'>(() => (value >= 60 && value % 60 === 0 ? 'm' : 's'))
  const [amount, setAmount] = useState<string>(() => {
    if (value <= 0) return '0'
    return String(value >= 60 && value % 60 === 0 ? value / 60 : value)
  })
  const dirtyRef = useRef(false)

  // Keep in sync if the host setting changes from outside (e.g. sync/reset).
  useEffect(() => {
    const factor = unit === 'm' ? 60 : 1
    const current = Math.round((Number(amount) || 0) * factor)
    if (current === value) return
    if (value <= 0) {
      setAmount('0')
    } else if (value >= 60 && value % 60 === 0) {
      setUnit('m')
      setAmount(String(value / 60))
    } else {
      setUnit('s')
      setAmount(String(value))
    }
    dirtyRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const maxFor = (u: 's' | 'm') => (u === 'm' ? maxMinutes : maxMinutes * 60)

  const commit = (raw: string) => {
    dirtyRef.current = true
    const clean = raw.replace(/[^\d.]/g, '')
    if (clean === '' || clean === '.') {
      setAmount(clean)
      return
    }
    const factor = unit === 'm' ? 60 : 1
    const rawNum = Number(clean) || 0
    const clamped = Math.max(0, Math.min(maxFor(unit), rawNum))
    // Keep partial decimals ("2.") while typing, but clamp out-of-range values immediately.
    setAmount(clamped !== rawNum ? tidyNumber(clamped) : clean)
    onChange(Math.round(clamped * factor))
  }

  const changeUnit = (nextUnit: 's' | 'm') => {
    if (nextUnit === unit) return
    const oldFactor = unit === 'm' ? 60 : 1
    if (dirtyRef.current) {
      // Reinterpret the typed number in the new unit: 5 seconds -> pick minutes -> 5 minutes.
      const n = Math.max(0, Math.min(maxFor(nextUnit), Number(amount) || 0))
      setUnit(nextUnit)
      setAmount(tidyNumber(n))
      onChange(Math.round(n * (nextUnit === 'm' ? 60 : 1)))
    } else {
      // Untouched value: preserve the duration (1 minute -> 60 seconds).
      const secs = Math.max(0, Math.min(maxMinutes * 60, Math.round((Number(amount) || 0) * oldFactor)))
      setUnit(nextUnit)
      if (nextUnit === 'm') setAmount(tidyNumber(secs / 60))
      else setAmount(String(secs))
    }
    dirtyRef.current = false
  }

  const blur = () => {
    if (amount.trim() === '' || amount === '.') {
      setAmount('0')
      onChange(0)
      dirtyRef.current = false
      return
    }
    const factor = unit === 'm' ? 60 : 1
    const n = Math.max(0, Math.min(maxFor(unit), Number(amount) || 0))
    setAmount(tidyNumber(n))
    onChange(Math.round(n * factor))
    // Keep dirtyRef true: if the user clicks the unit selector right after typing, the typed number
    // should be reinterpreted in the new unit (e.g. type 5, blur, pick minutes -> 5 minutes).
  }

  return (
    <div className="duration-field">
      <div className="duration-inputs">
        <input
          type="number"
          className="input input-sm duration-num"
          min={0}
          max={maxFor(unit)}
          step="any"
          inputMode="decimal"
          value={amount}
          onChange={(e) => commit(e.target.value)}
          onBlur={blur}
          aria-label={`${label} amount`}
        />
        <select
          className="select select-sm duration-unit"
          value={unit}
          onChange={(e) => changeUnit(e.target.value as 's' | 'm')}
          aria-label={`${label} unit`}
        >
          <option value="s">seconds</option>
          <option value="m">minutes</option>
        </select>
      </div>
      <span className={`duration-readout ${value <= 0 ? 'off' : ''}`}>{value <= 0 ? 'Off' : formatDuration(value)}</span>
    </div>
  )
}
