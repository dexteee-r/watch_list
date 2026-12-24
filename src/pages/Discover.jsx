import { useEffect, useMemo, useState } from 'react'
import DiscoverCard from '../components/DiscoverCard.jsx'
import Loading from '../components/Loading.jsx'
import Notice from '../components/Notice.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { getShowsPage, getRecentShows, extractFacets } from '../api/tvmaze.js'
import { getShows } from '../api/store.js'
import { AIR_STATUS, GENRES, LANGUAGES, TYPES, label } from '../labels.js'
import { useSessionState } from '../session.js'

const DISPLAY_STEP = 48

// Critères de tri (clé → libellé + comparateur). Le libellé termine la phrase
// « Montre-moi les séries …, <tri> d'abord. »
const SORTS = {
  popularity: ['les plus populaires', (a, b) => (b.weight ?? 0) - (a.weight ?? 0)],
  rating: ['les mieux notées', (a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0)],
  year_desc: ['les plus récentes', (a, b) => (b.premiered ?? '').localeCompare(a.premiered ?? '')],
  year_asc: ['les plus anciennes', (a, b) => (a.premiered ?? '').localeCompare(b.premiered ?? '')],
  name_asc: ['celles en A', (a, b) => a.name.localeCompare(b.name)],
  name_desc: ['celles en Z', (a, b) => b.name.localeCompare(a.name)],
}

const NO_FILTERS = { genre: '', type: '', year: '', status: '', language: '', sort: 'popularity' }

function mergeUnique(prev, next) {
  const seen = new Set(prev.map((s) => s.id))
  return [...prev, ...next.filter((s) => !seen.has(s.id))]
}

const distinct = (values) => [...new Set(values.filter(Boolean))].sort()

const translated = (values, map, prefix = '') =>
  values
    .map((v) => [v, prefix + label(map, v)])
    .sort((a, b) => a[1].localeCompare(b[1], 'fr'))

// Options de filtres déduites des séries chargées : [valeur, texte dans la phrase].
function filterOptions(shows) {
  const { genres, types, languages } = extractFacets(shows)
  const years = distinct(shows.map((s) => s.premiered?.slice(0, 4))).reverse()
  return {
    genre: translated(genres, GENRES, 'du genre '),
    type: translated(types, TYPES, 'du type '),
    language: translated(languages, LANGUAGES, 'en '),
    status: translated(distinct(shows.map((s) => s.status)), AIR_STATUS),
    year: years.map((y) => [y, `de ${y}`]),
  }
}

// Filtrage + tri, côté navigateur (TVmaze ne sait pas le faire).
function applyFilters(shows, { genre, type, year, status, language, sort }) {
  return shows
    .filter(
      (s) =>
        (!genre || s.genres?.includes(genre)) &&
        (!type || s.type === type) &&
        (!year || s.premiered?.slice(0, 4) === year) &&
        (!status || s.status === status) &&
        (!language || s.language === language),
    )
    .sort(SORTS[sort][1])
}

/** Un choix au milieu d'une phrase. */
function Pick({ name, any, value, options, onChange }) {
  return (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="pick"
    >
      {any && <option value="">{any}</option>}
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  )
}

export default function Discover() {
  // Gardé en mémoire : revenir d'une fiche retrouve la même grille, au même endroit.
  const [shows, setShows] = useSessionState('discover:shows', null)
  const [listedIds, setListedIds] = useSessionState('discover:listed', () => new Set())
  const [filters, setFilters] = useSessionState('discover:filters', NO_FILTERS)
  const [displayCount, setDisplayCount] = useSessionState('discover:count', DISPLAY_STEP)
  const [loadedPage, setLoadedPage] = useSessionState('discover:page', 0)
  const [hasMore, setHasMore] = useSessionState('discover:more', true)
  // Nouveautés (fin du catalogue TVmaze) chargées à la demande au tri « Plus récentes ».
  const [recentLoaded, setRecentLoaded] = useSessionState('discover:recent', false)

  const options = useMemo(() => filterOptions(shows ?? []), [shows])
  const visible = useMemo(() => applyFilters(shows ?? [], filters), [shows, filters])

  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadingRecent, setLoadingRecent] = useState(false)
  const [moreFilters, setMoreFilters] = useState(false)

  useEffect(() => {
    let active = true
    // Première page du catalogue : seulement si on ne l'a pas déjà.
    getShowsPage(0)
      .then((page) => active && setShows((prev) => prev ?? page))
      .catch(() => active && setError('Impossible de charger les séries. Recharge la page.'))
    // Ma liste, elle, a pu changer depuis la dernière visite.
    getShows()
      .then((mine) => active && setListedIds(new Set(mine.map((s) => s.tvmaze_id))))
      .catch(() => {}) // sans elle, les séries suivies affichent juste « Ajouter »
    return () => {
      active = false
    }
  }, [setShows, setListedIds])

  function handleAdded(id) {
    setListedIds((prev) => new Set(prev).add(id))
  }

  // Changer un filtre ou le tri repart de la première « page » d'affichage.
  function setFilter(key) {
    return (value) => {
      setFilters((prev) => ({ ...prev, [key]: value }))
      setDisplayCount(DISPLAY_STEP)
      if (key === 'sort' && value === 'year_desc') loadRecent()
    }
  }

  function resetFilters() {
    setFilters(NO_FILTERS)
    setDisplayCount(DISPLAY_STEP)
  }

  // « Les plus récentes » charge d'abord les nouveautés depuis la fin du catalogue
  // TVmaze (sinon on ne trie que les séries anciennes déjà chargées). Une seule fois.
  async function loadRecent() {
    if (recentLoaded || loadingRecent) return
    setLoadingRecent(true)
    try {
      const recent = await getRecentShows()
      setShows((prev) => mergeUnique(prev ?? [], recent))
      setRecentLoaded(true)
    } catch {
      /* on garde les séries déjà chargées */
    } finally {
      setLoadingRecent(false)
    }
  }

  async function loadMore() {
    setDisplayCount((c) => c + DISPLAY_STEP)
    // Recharge une page d'index TVmaze si le pool local s'amenuise.
    if (hasMore && !loadingMore && visible.length - displayCount < 2 * DISPLAY_STEP) {
      setLoadingMore(true)
      try {
        const next = await getShowsPage(loadedPage + 1)
        if (next.length === 0) {
          setHasMore(false)
        } else {
          setShows((prev) => mergeUnique(prev, next))
          setLoadedPage((p) => p + 1)
        }
      } catch {
        /* on garde ce qu'on a déjà */
      } finally {
        setLoadingMore(false)
      }
    }
  }

  const extraActive = Boolean(filters.type || filters.year || filters.status || filters.language)
  const anyFilter = extraActive || filters.genre || filters.sort !== 'popularity'
  const showExtra = moreFilters || extraActive

  return (
    <div className="gutter pt-1.5 pb-20">
      <h1 className="sr-only">Découvrir</h1>
      <SearchBar listedIds={listedIds} onAdd={handleAdded} />

      {error && !shows ? (
        <Notice className="py-8">{error}</Notice>
      ) : !shows ? (
        <Loading className="py-6 text-lead" />
      ) : (
        <>
          <p className="pt-5 text-[clamp(1.2rem,2.2vw,1.75rem)] leading-[1.9] text-soft">
            Montre-moi les séries{' '}
            <Pick
              name="Genre"
              any="de tous les genres"
              value={filters.genre}
              options={options.genre}
              onChange={setFilter('genre')}
            />
            {showExtra && (
              <>
                {', '}
                <Pick
                  name="Type"
                  any="de tous les types"
                  value={filters.type}
                  options={options.type}
                  onChange={setFilter('type')}
                />
                {', '}
                <Pick
                  name="Année"
                  any="de toutes les années"
                  value={filters.year}
                  options={options.year}
                  onChange={setFilter('year')}
                />
                {', '}
                <Pick
                  name="Langue"
                  any="dans toutes les langues"
                  value={filters.language}
                  options={options.language}
                  onChange={setFilter('language')}
                />
                {', '}
                <Pick
                  name="Statut de diffusion"
                  any="terminées ou non"
                  value={filters.status}
                  options={options.status}
                  onChange={setFilter('status')}
                />
              </>
            )}
            {', '}
            <Pick
              name="Tri"
              value={filters.sort}
              options={Object.entries(SORTS).map(([k, [text]]) => [k, text])}
              onChange={setFilter('sort')}
            />{' '}
            d’abord.
          </p>

          <div className="flex min-h-11 flex-wrap items-center gap-x-6 pt-1 pb-6 text-soft">
            <span role="status" className="tabular-nums">
              {loadingRecent
                ? 'Chargement des séries récentes…'
                : `${visible.length} série${visible.length > 1 ? 's' : ''}`}
            </span>
            {!showExtra && (
              <button type="button" onClick={() => setMoreFilters(true)} className="link">
                Préciser
              </button>
            )}
            {anyFilter && (
              <button type="button" onClick={resetFilters} className="link">
                Tout effacer
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <p className="max-w-[18ch] py-6 text-title">Aucune série ne correspond.</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-x-[18px] sm:gap-y-9">
              {visible.slice(0, displayCount).map((show, i) => (
                <DiscoverCard
                  key={show.id}
                  show={show}
                  rank={i % DISPLAY_STEP}
                  inList={listedIds.has(show.id)}
                  onAdd={handleAdded}
                />
              ))}
            </div>
          )}

          {(displayCount < visible.length || hasMore) && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="btn btn-ghost mt-12"
            >
              {loadingMore ? 'Chargement…' : 'Voir plus de séries'}
            </button>
          )}
        </>
      )}
    </div>
  )
}
