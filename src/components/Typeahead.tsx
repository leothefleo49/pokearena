import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CornerDownLeft, Search, Sparkles, X } from 'lucide-react'
import type { Pokemon } from '../data/types'
import { findPokemon, padDex, suggestPokemon, type Suggestion } from '../lib/pokemon'
import { genRoman } from '../lib/pokemon'
import { TypeDots } from './TypeBadge'

export interface TypeaheadProps {
  pool: Pokemon[]
  value: string
  onChange: (v: string) => void
  /** Called when a suggestion is clicked / accepted. */
  onPick?: (p: Pokemon) => void
  /** Called on explicit submit (Enter / confirm) or auto-submit. match is null if the text isn't a recognized name in the pool. */
  onSubmit?: (match: Pokemon | null, raw: string, source: 'enter' | 'auto' | 'pick') => void
  allowSuggestions?: boolean
  autoSubmit?: boolean
  autoSubmitDelay?: number
  placeholder?: string
  size?: 'md' | 'lg' | 'sm'
  autoFocus?: boolean
  disabled?: boolean
  inputRef?: React.RefObject<HTMLInputElement | null>
  hintText?: ReactNode
  ariaLabel?: string
  id?: string
  /** Overrides the text shown in the dropdown when there are no matches. */
  emptyText?: string
  className?: string
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!q) return <>{text}</>
  const norm = text.toLowerCase()
  // Try to locate the plain query first
  const i = norm.indexOf(query.trim().toLowerCase())
  if (i >= 0) {
    return <>{text.slice(0, i)}<mark>{text.slice(i, i + query.trim().length)}</mark>{text.slice(i + query.trim().length)}</>
  }
  return <>{text}</>
}

export function Typeahead({
  pool, value, onChange, onPick, onSubmit, allowSuggestions = true, autoSubmit = false,
  autoSubmitDelay = 850, placeholder = 'Start typing a Pokémon name…', size = 'md', autoFocus = false,
  disabled = false, inputRef, hintText, ariaLabel, id, emptyText, className = '',
}: TypeaheadProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const wrapRef = useRef<HTMLDivElement>(null)
  const internalRef = useRef<HTMLInputElement | null>(null)
  const onSubmitRef = useRef(onSubmit)
  onSubmitRef.current = onSubmit
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const lastAutoRef = useRef('')

  const suggestions: Suggestion[] = useMemo(() => {
    if (!allowSuggestions || !value.trim()) return []
    return suggestPokemon(pool, value, 8)
  }, [pool, value, allowSuggestions])

  const exactMatch = useMemo(() => findPokemon(pool, value), [pool, value])
  const showMenu = open && allowSuggestions && !disabled && value.trim().length > 0

  useEffect(() => {
    setActive(-1)
  }, [value])

  useEffect(() => {
    if (!open) return
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocDown)
    return () => document.removeEventListener('mousedown', onDocDown)
  }, [open])

  // Auto-catch: when the typed text exactly spells a Pokémon in the pool, submit after a short pause.
  useEffect(() => {
    if (!autoSubmit || disabled || !exactMatch) return
    if (lastAutoRef.current === value) return
    const t = window.setTimeout(() => {
      if (lastAutoRef.current === value) return
      lastAutoRef.current = value
      onSubmitRef.current?.(exactMatch, value, 'auto')
    }, autoSubmitDelay)
    return () => window.clearTimeout(t)
  }, [autoSubmit, disabled, exactMatch, value, autoSubmitDelay])

  const choose = (p: Pokemon, submitOverride?: boolean) => {
    onChange(p.display)
    setOpen(false)
    setActive(-1)
    onPickRef.current?.(p)
    const shouldSubmit = submitOverride ?? autoSubmit
    if (shouldSubmit) {
      lastAutoRef.current = p.display
      onSubmitRef.current?.(p, p.display, 'pick')
    } else {
      internalRef.current?.focus()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (suggestions.length) {
        e.preventDefault()
        setOpen(true)
        setActive((a) => (a + 1) % suggestions.length)
      }
    } else if (e.key === 'ArrowUp') {
      if (suggestions.length) {
        e.preventDefault()
        setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1))
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (showMenu && active >= 0 && suggestions[active]) {
        choose(suggestions[active].pokemon, true)
      } else {
        const match = findPokemon(pool, value)
        if (match) lastAutoRef.current = value
        setOpen(false)
        onSubmitRef.current?.(match, value, 'enter')
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    } else if (e.key === 'Tab' && showMenu && active >= 0 && suggestions[active]) {
      e.preventDefault()
      choose(suggestions[active].pokemon, false)
    }
  }

  const setRefs = (node: HTMLInputElement | null) => {
    internalRef.current = node
    if (inputRef) (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = node
  }

  const inputClass = `input ${size === 'lg' ? 'input-lg' : size === 'sm' ? 'input-sm' : ''}`

  return (
    <div className={`typeahead ${className}`} ref={wrapRef}>
      <div className="typeahead-input-wrap">
        <Search className="lead" aria-hidden="true" />
        <input
          ref={setRefs}
          id={id}
          className={inputClass}
          value={value}
          onChange={(e) => { onChange(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={ariaLabel || placeholder}
          role="combobox"
          aria-expanded={showMenu}
          aria-autocomplete="list"
        />
        <div className="ta-right">
          {autoSubmit && exactMatch && !disabled && value.trim() && <span className="ta-spinner" aria-label="Auto-catching" />}
          {value && !disabled && (
            <button type="button" className="ta-clear" aria-label="Clear" onClick={() => { onChange(''); setOpen(true); internalRef.current?.focus() }}>
              <X />
            </button>
          )}
        </div>
      </div>

      {showMenu && (
        <div className="ta-menu" role="listbox">
          {suggestions.length > 0 ? (
            <>
              <div className="ta-head">Spelling suggestions</div>
              {suggestions.map((s, i) => (
                <button
                  key={s.pokemon.id}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  className={`ta-item ${i === active ? 'active' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(s.pokemon)}
                >
                  <span className="ta-item-mark"><Sparkles /></span>
                  <span className="ta-item-main">
                    <span className="ta-item-name">
                      <Highlight text={s.pokemon.display} query={value} />
                      {s.exact && <span className="pill pill-accent" style={{ padding: '1px 6px', fontSize: 9.5 }}>EXACT</span>}
                    </span>
                    <span className="ta-item-sub">
                      Gen {genRoman(s.pokemon.gen)} · {padDex(s.pokemon.speciesId)}
                      {!s.pokemon.isDefault && <span> · {s.pokemon.display !== s.pokemon.name ? 'Form' : 'Form'}</span>}
                    </span>
                  </span>
                  <TypeDots types={s.pokemon.types} />
                </button>
              ))}
            </>
          ) : (
            <div className="ta-empty">{emptyText || 'No Pokémon match that spelling yet. Keep typing or try fewer letters.'}</div>
          )}
          <div className="ta-foot">
            <CornerDownLeft size={12} />
            {hintText ?? (autoSubmit
              ? 'Auto-catch is ON — an exact name submits itself after a beat. Click a suggestion to catch instantly.'
              : 'Confident mode — pick a suggestion or press Enter to lock in your answer.')}
          </div>
        </div>
      )}
      {hintText && !showMenu && !disabled && (
        <div className="field-help">{hintText}</div>
      )}
    </div>
  )
}
