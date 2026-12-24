import { useEffect, useMemo, useState } from 'react'
import DiscoverCard from '../components/DiscoverCard.jsx'
import Loading from '../components/Loading.jsx'
import Notice from '../components/Notice.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { getCatalog, getCatalogFacets, getShows } from '../api/store.js'
import { AIR_STATUS, GENRES, LANGUAGES, TYPES, label } from '../labels.js'
import { useSessionState } from '../session.js'

const PAGE = 48 // taille d'une page de résultats (défaut de l'API)

// Le libellé termine la phrase « Montre-moi les séries …, <tri> d'abord. »
const SORTS = [
  ['popularity', 'les plus populaires'],
  ['rating', 'les mieux notées'],
  ['year_desc', 'les plus récentes'],
  ['year_asc', 'les plus anciennes'],
  ['name_asc', 'celles en A'],
  ['name_desc', 'celles en Z'],
]

const NO_FILTERS = { genre: '', type: '', year: '', status: '', language: '', sort: 'popularity' }

const toQuery = (filters) =>
  new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()

const translated = (values, map, prefix = '') =>
  values
    .map((v) => [v, prefix + label(map, v)])
    .sort((a, b) => a[1].localeCompare(b[1], 'fr'))

// Options des menus : [valeur, texte dans la phrase].
function filterOptions(facets) {
  return {
    genre: translated(facets?.genres ?? [], GENRES, 'du genre '),
    type: translated(facets?.types ?? [], TYPES, 'du type '),
    language: translated(facets?.languages ?? [], LANGUAGES, 'en '),
    status: translated(facets?.statuses ?? [], AIR_STATUS),
    year: (facets?.years ?? []).map((y) => [String(y), `de ${y}`]),
  }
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
  // `query` = la recherche à laquelle `items` répond.
  const [results, setResults] = useSessionState('discover:results', null)
  const [facets, setFacets] = useSessionState('discover:facets', null)
  const [listedIds, setListedIds] = useSessionState('discover:listed', () => new Set())
  const [filters, setFilters] = useSessionState('discover:filters', NO_FILTERS)

  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFilters, setMoreFilters] = useState(false)

  const query = toQuery(filters)
  const upToDate = results?.query === query
  const options = useMemo(() => filterOptions(facets), [facets])

  useEffect(() => {
    let active = true
    getCatalogFacets()
      .then((data) => active && setFacets(data))
      .catch(() => {}) // sans eux, il reste le tri et la recherche
    // Ma liste a pu changer depuis la dernière visite.
    getShows()
      .then((mine) => active && setListedIds(new Set(mine.map((s) => s.tvmaze_id))))
      .catch(() => {}) // sans elle, les séries suivies affichent juste « Ajouter »
    return () => {
      active = false
    }
  }, [setFacets, setListedIds])

  // Les anciens résultats restent affichés, estompés, jusqu'à l'arrivée des nouveaux.
  // `active` écarte la réponse d'un filtre que l'on a déjà changé.
  useEffect(() => {
    if (upToDate) return
    let active = true
    getCatalog(query)
      .then((page) => {
        if (!active) return
        setResults({ query, ...page })
        setError(null)
      })
      .catch(() => active && setError('Impossible de charger les séries. Réessaie.'))
    return () => {
      active = false
    }
  }, [query, upToDate, setResults])

  function handleAdded(id) {
    setListedIds((prev) => new Set(prev).add(id))
  }

  const setFilter = (key) => (value) => setFilters((prev) => ({ ...prev, [key]: value }))

  async function loadMore() {
    setLoadingMore(true)
    try {
      const next = await getCatalog(query, results.items.length)
      setResults((prev) => {
        if (prev.query !== query) return prev // filtre changé entre-temps
        // Le catalogue peut bouger entre deux pages : pas de série en double.
        const seen = new Set(prev.items.map((s) => s.tvmaze_id))
        const items = [...prev.items, ...next.items.filter((s) => !seen.has(s.tvmaze_id))]
        return { ...prev, total: next.total, items }
      })
      setError(null)
    } catch {
      setError('Impossible de charger la suite. Réessaie.')
    } finally {
      setLoadingMore(false)
    }
  }

  const extraActive = Boolean(filters.type || filters.year || filters.status || filters.language)
  const anyFilter = extraActive || filters.genre || filters.sort !== 'popularity'
  const showExtra = moreFilters || extraActive

  return (
    <div className="gutter pt-1.5 pb-20">
      <h1 className="sr-only">Découvrir</h1>
      <SearchBar listedIds={listedIds} onAdd={handleAdded} />

      {!results ? (
        error ? (
          <Notice className="py-8">{error}</Notice>
        ) : (
          <Loading className="py-6 text-lead" />
        )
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
              options={SORTS}
              onChange={setFilter('sort')}
            />{' '}
            d’abord.
          </p>

          <div className="flex min-h-11 flex-wrap items-center gap-x-6 pt-1 pb-6 text-soft">
            <span role="status" className="tabular-nums">
              {upToDate
                ? `${results.total.toLocaleString('fr-FR')} série${results.total > 1 ? 's' : ''}`
                : 'Recherche…'}
            </span>
            {!showExtra && (
              <button type="button" onClick={() => setMoreFilters(true)} className="link">
                Préciser
              </button>
            )}
            {anyFilter && (
              <button type="button" onClick={() => setFilters(NO_FILTERS)} className="link">
                Tout effacer
              </button>
            )}
          </div>

          <Notice className="pb-6">{error}</Notice>

          {results.items.length === 0 ? (
            <p className="max-w-[18ch] py-6 text-title">
              {anyFilter
                ? 'Aucune série ne correspond.'
                : 'Le catalogue se remplit. Reviens dans une minute.'}
            </p>
          ) : (
            <div
              aria-busy={!upToDate}
              className={`grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-x-[18px] sm:gap-y-9 transition-opacity duration-(--base) ${
                upToDate ? '' : 'opacity-40'
              }`}
            >
              {results.items.map((show, i) => (
                <DiscoverCard
                  key={show.tvmaze_id}
                  show={show}
                  rank={i % PAGE}
                  inList={listedIds.has(show.tvmaze_id)}
                  onAdd={handleAdded}
                />
              ))}
            </div>
          )}

          {upToDate && results.items.length < results.total && (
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
