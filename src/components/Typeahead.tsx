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
  /** Called when a suggestion is clicked / accepted. The suggestion only fills the input; it never submits. */
  onPick?: (p: Pokemon) => void
  /** Called only on explicit submit (Enter with no highlighted suggestion, or the game's Catch button). match is null if the text isn't a recognized name in the pool. */
  onSubmit?: (match: Pokemon | null, raw: string) => void
  allowSuggestions?: boolean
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
  const q = query.trim().toLowerCase()
  if (!q) return <>{text}</>
  const norm = text.toLowerCase()
  // Try to locate the plain query first
  const i = norm.indexOf(q)
  if (i >= 0) {
    return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
  }
  return <>{text}</>
}

export function Typeahead({
  pool, value, onChange, onPick, onSubmit, allowSuggestions = true,
  placeholder = 'Start typing a Pokémon name…', size = 'md', autoFocus = false,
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

  const suggestions: Suggestion[] = useMemo(() => {
    if (!allowSuggestions || !value.trim()) return []
    return suggestPokemon(pool, value, 8)
  }, [pool, value, allowSuggestions])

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

  /** Fill the input with a suggestion. Never submits — the player still presses Enter or clicks Catch. */
  const choose = (p: Pokemon) => {
    onChange(p.display)
    onPickRef.current?.(p)
    setOpen(false)
    setActive(-1)
    window.setTimeout(() => {
      const el = internalRef.current
      if (!el) return
      el.focus()
      const end = el.value.length
      try { el.setSelectionRange(end, end) } catch { /* ignore */ }
    }, 0)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Never treat IME composition confirmation as a submit.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'ArrowDown') {
      if (suggestions.length) {
        e.preventDefault()
        setOpen(true)
        setActive((a) => (a < 0 ? 0 : (a + 1) % suggestions.length))
      }
    } else if (e.key === 'ArrowUp') {
      if (suggestions.length) {
        e.preventDefault()
        setOpen(true)
        setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1))
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (showMenu && active >= 0 && suggestions[active]) {
        // First Enter picks the highlighted suggestion and fills the input; a second Enter submits it.
        choose(suggestions[active].pokemon)
      } else {
        const match = findPokemon(pool, value)
        setOpen(false)
        setActive(-1)
        onSubmitRef.current?.(match, value)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    } else if (e.key === 'Tab' && showMenu && active >= 0 && suggestions[active]) {
      e.preventDefault()
      choose(suggestions[active].pokemon)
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
          onFocus={() => setOpen(value.trim().length > 0)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={ariaLabel || placeholder}
          role="combobox"
          aria-expanded={showMenu}
          aria-autocomplete="list"
        />
        <div className="ta-right">
          {value && !disabled && (
            <button type="button" className="ta-clear" aria-label="Clear" onClick={() => { onChange(''); setOpen(false); setActive(-1); internalRef.current?.focus() }}>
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
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(s.pokemon)}
                >
                  <span className="ta-item-mark"><Sparkles /></span>
                  <span className="ta-item-main">
                    <span className="ta-item-name">
                      <span className="ta-item-name-text"><Highlight text={s.pokemon.display} query={value} /></span>
                      {s.exact && <span className="pill pill-accent ta-exact">EXACT</span>}
                    </span>
                    <span className="ta-item-sub">
                      Gen {genRoman(s.pokemon.gen)} · {padDex(s.pokemon.speciesId)}
                      {!s.pokemon.isDefault && <span> · Form</span>}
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
            <span>Pick a suggestion to fill the box. Nothing submits until you press <b>Enter</b> or click the answer button.</span>
          </div>
        </div>
      )}
      {hintText && !showMenu && !disabled && (
        <div className="field-help">{hintText}</div>
      )}
    </div>
  )
}
