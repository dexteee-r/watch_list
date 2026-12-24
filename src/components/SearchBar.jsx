import { useEffect, useRef, useState } from 'react'
import { searchShows } from '../api/tvmaze.js'
import { genreList } from '../labels.js'
import { useTravel } from '../navigation.js'
import { useAddShow } from '../useAddShow.js'
import Notice from './Notice.jsx'

const DEBOUNCE_MS = 200
const MAX_SUGGESTIONS = 8
const LISTBOX_ID = 'search-suggestions'
const optionId = (id) => `search-option-${id}`

export default function SearchBar({ listedIds, onAdd }) {
  const { openShow } = useTravel()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1) // index dans les suggestions, -1 = aucune
  const containerRef = useRef(null)

  const suggestions = results.slice(0, MAX_SUGGESTIONS)
  const hasQuery = query.trim().length > 0
  // On montre le panneau dès qu'il y a une requête : suggestions, chargement, ou « rien trouvé ».
  const showPanel = open && hasQuery

  // Recherche debouncée. Toutes les mises à jour d'état se font dans le callback
  // du timer (jamais en synchrone dans le corps de l'effet). `ignore` protège
  // contre les réponses arrivées dans le désordre quand la requête change.
  useEffect(() => {
    const q = query.trim()
    let ignore = false

    const timer = setTimeout(async () => {
      if (!q) {
        setResults([])
        setError(null)
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const shows = await searchShows(q)
        if (!ignore) {
          setResults(shows)
          setHighlight(-1)
          setError(null)
        }
      } catch {
        if (!ignore) setError('La recherche a échoué. Réessaie.')
      } finally {
        if (!ignore) setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [query])

  // Ferme le panneau au clic en dehors du composant.
  useEffect(() => {
    function onDocPointerDown(e) {
      if (!containerRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocPointerDown)
    return () => document.removeEventListener('mousedown', onDocPointerDown)
  }, [])

  function selectShow(show) {
    openShow(show.id, { name: show.name, poster: show.image?.medium })
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setHighlight((h) => Math.min(h + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      if (highlight >= 0 && suggestions[highlight]) {
        e.preventDefault()
        selectShow(suggestions[highlight])
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
      setHighlight(-1)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={LISTBOX_ID}
        aria-autocomplete="list"
        aria-activedescendant={
          highlight >= 0 && suggestions[highlight] ? optionId(suggestions[highlight].id) : undefined
        }
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="Quelle série ?"
        aria-label="Rechercher une série"
        className="h-[1.45em] w-full border-b border-line bg-transparent text-[clamp(2.3rem,7.4vw,6.75rem)] leading-none tracking-[-0.03em] outline-none transition-colors duration-(--base) placeholder:text-dim focus:border-ink"
      />

      <Notice className="mt-3">{error}</Notice>

      {showPanel && !error && (
        <div className="page absolute inset-x-0 top-full z-30 bg-raised">
          {suggestions.length > 0 ? (
            <ul id={LISTBOX_ID} role="listbox" className="max-h-[60dvh] overflow-y-auto">
              {suggestions.map((show, i) => (
                <Suggestion
                  key={show.id}
                  show={show}
                  active={i === highlight}
                  inList={listedIds.has(show.id)}
                  onAdd={onAdd}
                  onHover={() => setHighlight(i)}
                  onSelect={() => selectShow(show)}
                />
              ))}
            </ul>
          ) : (
            <p role="status" className="p-5 text-soft">
              {loading ? 'Recherche…' : `Aucune série trouvée pour « ${query.trim()} ».`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function Suggestion({ show, active, inList, onAdd, onHover, onSelect }) {
  const { add, text, disabled } = useAddShow(show.id, inList, onAdd)
  const meta = [show.premiered?.slice(0, 4), genreList(show.genres)].filter(Boolean).join(', ')
  return (
    <li
      id={optionId(show.id)}
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onClick={onSelect}
      className={`flex cursor-pointer items-center gap-4 px-3 py-2.5 transition-colors duration-(--quick) sm:px-5 ${
        active ? 'bg-line' : ''
      }`}
    >
      <div className="h-[72px] w-12 flex-none bg-cell">
        {show.image?.medium && (
          <img src={show.image.medium} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xl leading-tight">{show.name}</p>
        <p className="truncate text-soft">{meta}</p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          add()
        }}
        disabled={disabled}
        aria-label={`${text} : ${show.name}`}
        className={`min-h-11 flex-none font-medium ${inList ? 'text-soft' : 'underline underline-offset-[5px]'}`}
      >
        {text}
      </button>
    </li>
  )
}
