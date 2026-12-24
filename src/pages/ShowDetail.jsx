import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import EpisodeGrid from '../components/EpisodeGrid.jsx'
import Loading from '../components/Loading.jsx'
import Notice from '../components/Notice.jsx'
import Poster from '../components/Poster.jsx'
import ProgressBar from '../components/ProgressBar.jsx'
import { getShowDetails, getEpisodes } from '../api/tvmaze.js'
import {
  getShow,
  getProgress,
  addShow,
  removeShow,
  setStatus,
  updateShow,
  markWatched,
  unmarkWatched,
  getRatings,
  setRating,
  deleteRating,
} from '../api/store.js'
import {
  STATUS_LABELS,
  canRewatch,
  countLabel,
  genreList,
  nextLabel,
  rewatchAction,
} from '../labels.js'
import { useTravel } from '../navigation.js'

const NOT_SAVED = 'Modification non enregistrée. Vérifie ta connexion et réessaie.'

// Le résumé TVmaze arrive en HTML. DOMParser le lit sans rien exécuter ni charger, et
// décode les entités (&amp; …) au passage.
function plainText(html) {
  return html
    ? (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').trim()
    : ''
}

function groupBySeason(episodes) {
  const map = new Map()
  for (const ep of episodes) {
    if (!map.has(ep.season)) map.set(ep.season, [])
    map.get(ep.season).push(ep)
  }
  return [...map.entries()]
    .map(([season, eps]) => [season, eps.sort((a, b) => a.number - b.number)])
    .sort((a, b) => a[0] - b[0])
}

// Déjà diffusé ? Sans date connue, on le suppose sorti (même règle que le backend).
const TODAY = new Date().toISOString().slice(0, 10)
const isOut = (ep) => !ep.airdate || ep.airdate <= TODAY

// Prochain épisode = premier sorti et non vu dans l'ordre (même règle que le backend).
function firstUnwatched(seasons, watchedSet) {
  for (const [season, eps] of seasons) {
    const ep = eps.find((e) => isOut(e) && !watchedSet.has(`${season}-${e.number}`))
    if (ep) return { season, number: ep.number }
  }
  return null
}

export default function ShowDetail() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { goBack } = useTravel()
  // Ce que la page d'origine savait déjà : titre et affiche sont là dès la première image.
  const preview = useLocation().state?.preview

  const [details, setDetails] = useState(null)
  const [episodes, setEpisodes] = useState([])
  const [localShow, setLocalShow] = useState(null)
  const [watchedSet, setWatchedSet] = useState(() => new Set())
  const [ratings, setRatings] = useState({})
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [det, eps, local, prog, rats] = await Promise.all([
          getShowDetails(id),
          getEpisodes(id),
          getShow(id),
          getProgress(id),
          getRatings(id),
        ])
        if (!active) return
        setEpisodes(eps)
        setLocalShow(local ?? null)
        setWatchedSet(new Set(prog.map((p) => `${p.season}-${p.episode}`)))
        setRatings(Object.fromEntries(rats.map((r) => [r.season, r.rating])))
        setDetails(det)
      } catch {
        if (active) setError('Impossible de charger cette série. Recharge la page.')
      }
    })()
    return () => {
      active = false
    }
  }, [id])

  const tracked = localShow !== null
  const seasons = useMemo(() => groupBySeason(episodes), [episodes])

  const next = firstUnwatched(seasons, watchedSet)
  const outCount = Math.max(episodes.filter(isOut).length, watchedSet.size)
  const nextAirdate = episodes
    .filter((e) => !isOut(e))
    .map((e) => e.airdate)
    .sort()[0]

  // Reporte à l'écran des épisodes que l'API vient d'enregistrer. On part de l'état
  // courant (`prev`) et non du `watchedSet` lu au moment du clic : plusieurs actions
  // peuvent être en cours en même temps, et chacune effacerait sinon les autres.
  const applyWatched = useCallback((keys, watched) => {
    setWatchedSet((prev) => {
      const result = new Set(prev)
      for (const key of keys) {
        if (watched) result.add(key)
        else result.delete(key)
      }
      return result
    })
  }, [])

  // Re-sync statut + dates (le backend pose started_at au 1er épisode et passe
  // en « Terminé » + finished_at quand tout est vu).
  const refresh = useCallback(async () => {
    const fresh = await getShow(id)
    if (fresh) setLocalShow(fresh)
  }, [id])

  // Lance une action et prévient si elle échoue, au lieu d'échouer en silence.
  const attempt = useCallback(async (action) => {
    setNotice(null)
    try {
      await action()
    } catch {
      setNotice(NOT_SAVED)
    }
  }, [])

  const handleToggle = useCallback(
    (season, number, watched) =>
      attempt(async () => {
        if (watched) await unmarkWatched(id, season, number)
        else await markWatched(id, season, number)
        applyWatched([`${season}-${number}`], !watched)
        await refresh()
      }),
    [id, attempt, applyWatched, refresh],
  )

  // Coche (ou décoche) d'un coup plusieurs épisodes d'une saison. On n'envoie que
  // les épisodes dont l'état change, un par un pour rester sous le rate-limit.
  const handleToggleSeason = useCallback(
    (season, eps, markAll) =>
      attempt(async () => {
        const targets = eps.filter((e) => watchedSet.has(`${season}-${e.number}`) !== markAll)
        if (targets.length === 0) return
        const done = []
        try {
          for (const ep of targets) {
            if (markAll) await markWatched(id, season, ep.number)
            else await unmarkWatched(id, season, ep.number)
            done.push(`${season}-${ep.number}`)
          }
        } finally {
          applyWatched(done, markAll)
          await refresh()
        }
      }),
    [id, watchedSet, attempt, applyWatched, refresh],
  )

  async function handleWatchNext() {
    if (busy || !next) return
    setBusy(true)
    await handleToggle(next.season, next.number, false)
    setBusy(false)
  }

  function handleStatusChange(status) {
    return attempt(async () => {
      await setStatus(id, status)
      // « Terminé » coche tous les épisodes sortis côté backend → on le reflète à l'écran.
      if (status === 'completed') {
        applyWatched(
          episodes.filter(isOut).map((e) => `${e.season}-${e.number}`),
          true,
        )
      }
      await refresh()
    })
  }

  function handleDateChange(field, value) {
    const iso = value ? `${value}T00:00:00Z` : null
    return attempt(async () => {
      await updateShow(id, { [field]: iso })
      setLocalShow((prev) => ({ ...prev, [field]: iso }))
    })
  }

  // « Pas de date » : je ne la connais pas. Le backend ne la remplira plus tout seul.
  function handleDateUnknown(which, unknown) {
    return attempt(async () => {
      await updateShow(id, { [`${which}_unknown`]: unknown })
      await refresh()
    })
  }

  function handleRewatch() {
    return attempt(async () => {
      await updateShow(id, { rewatch: !localShow.rewatch })
      await refresh()
    })
  }

  function handleRate(season, rating) {
    return attempt(async () => {
      if (rating == null) await deleteRating(id, season)
      else await setRating(id, season, rating)
      setRatings((prev) => ({ ...prev, [season]: rating ?? undefined }))
    })
  }

  async function handleAdd() {
    setBusy(true)
    await attempt(async () => setLocalShow(await addShow(id, 'watching')))
    setBusy(false)
  }

  function handleRemove() {
    return attempt(async () => {
      await removeShow(id)
      navigate('/watchlist')
    })
  }

  const name = details?.name ?? preview?.name
  const poster = details ? details.image?.medium : preview?.poster
  const meta = [details?.premiered?.slice(0, 4), genreList(details?.genres)].filter(Boolean)

  return (
    <article>
      <header className="gutter grid grid-cols-[34%_minmax(0,1fr)] gap-x-[clamp(18px,4vw,60px)] gap-y-5 pt-3.5 pb-8 md:grid-cols-[clamp(150px,24vw,320px)_minmax(0,1fr)] md:grid-rows-[1fr_auto]">
        <div
          data-poster={id}
          className="relative aspect-2/3 self-start overflow-hidden bg-raised md:row-span-2"
        >
          {(details || preview) && (
            <Poster key={poster} src={poster} alt={name ? `Affiche de ${name}` : ''} />
          )}
        </div>

        <div className="self-end md:self-start">
          <button type="button" onClick={() => goBack(id)} className="link">
            Retour
          </button>
          {name ? (
            <h1 className="mt-1 mb-3 -ml-[0.04em] text-display wrap-break-word hyphens-auto">
              {/* `key` : le titre ne se relève pas quand les détails arrivent. */}
              <span className="rise-line" key="title">
                <span>{name}</span>
              </span>
            </h1>
          ) : (
            !error && <Loading className="mt-1 mb-3 text-display" />
          )}
          <p className="min-h-[1.5em] text-soft">{meta.join(', ')}</p>
        </div>

        <div className="col-span-full grid items-end gap-x-[4vw] gap-y-5 md:col-span-1 md:col-start-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {error ? (
            <Notice>{error}</Notice>
          ) : (
            details && (
              <>
                <div className="page">
                  {tracked && (
                    <p className="text-lead">
                      {nextLabel({
                        next_season: next?.season,
                        next_episode: next?.number,
                        next_airdate: nextAirdate,
                        rewatch: localShow.rewatch,
                      })}
                    </p>
                  )}
                  <p className="tabular-nums">
                    {tracked
                      ? countLabel(watchedSet.size, outCount)
                      : `${episodes.length} épisodes en ${seasons.length} saison${seasons.length > 1 ? 's' : ''}`}
                  </p>
                  {tracked && <ProgressBar value={watchedSet.size} max={outCount} />}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {!tracked ? (
                      <button type="button" className="btn" disabled={busy} onClick={handleAdd}>
                        Ajouter à ma liste
                      </button>
                    ) : (
                      next && (
                        <button type="button" className="btn" onClick={handleWatchNext}>
                          Épisode vu
                        </button>
                      )
                    )}
                    {tracked && canRewatch(localShow) && (
                      <button type="button" className="btn btn-ghost" onClick={handleRewatch}>
                        {rewatchAction(localShow)}
                      </button>
                    )}
                  </div>
                </div>
                <Summary text={plainText(details.summary)} />
              </>
            )
          )}
        </div>
      </header>

      {details && tracked && (
        <div className="gutter page flex flex-wrap items-end gap-x-11 gap-y-3.5 border-y border-line py-[18px]">
          <Field label="Statut">
            <select
              value={localShow.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="plain-select -ml-1 block min-h-11 bg-transparent text-lg text-ink"
            >
              {Object.entries(STATUS_LABELS).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </Field>
          <DateField
            label="Commencé le"
            value={localShow.started_at}
            unknown={localShow.started_unknown}
            onChange={(value) => handleDateChange('started_at', value)}
            onUnknown={(unknown) => handleDateUnknown('started', unknown)}
          />
          <DateField
            label="Terminé le"
            value={localShow.finished_at}
            unknown={localShow.finished_unknown}
            onChange={(value) => handleDateChange('finished_at', value)}
            onUnknown={(unknown) => handleDateUnknown('finished', unknown)}
          />
          <RemoveButton onConfirm={handleRemove} />
        </div>
      )}

      {details && (
        <div className="page">
          <EpisodeGrid
            seasons={seasons}
            watchedSet={watchedSet}
            next={tracked ? next : null}
            isOut={isOut}
            onToggle={handleToggle}
            onToggleSeason={handleToggleSeason}
            disabled={!tracked}
            ratings={ratings}
            onRate={handleRate}
          />
        </div>
      )}

      {/* Collé en bas de l'écran : visible quelle que soit la saison qu'on est en train de cocher. */}
      <div className={notice ? 'gutter sticky bottom-0 z-30 bg-raised py-4' : ''}>
        <Notice>{notice}</Notice>
      </div>
    </article>
  )
}

function Field({ label, children }) {
  return (
    <label className="text-[15px] text-soft">
      {label}
      {children}
    </label>
  )
}

/** Une date de visionnage, que l'on peut déclarer inconnue. */
function DateField({ label, value, unknown, onChange, onUnknown }) {
  return (
    <div role="group" aria-label={label} className="flex items-end gap-x-3.5">
      {unknown ? (
        <p className="text-[15px] text-soft">
          {label}
          <span className="flex min-h-11 items-center text-lg text-ink">Pas de date</span>
        </p>
      ) : (
        <Field label={label}>
          <input
            type="date"
            value={value?.slice(0, 10) ?? ''}
            onChange={(e) => onChange(e.target.value)}
            className="block min-h-11 bg-transparent text-lg text-ink"
          />
        </Field>
      )}
      <button type="button" onClick={() => onUnknown(!unknown)} className="link text-soft">
        {unknown ? 'Mettre une date' : 'Pas de date'}
      </button>
    </div>
  )
}

// Certains résumés TVmaze font vingt lignes : on en montre six, le reste à la demande.
const LONG_SUMMARY = 420

function Summary({ text }) {
  const [full, setFull] = useState(false)
  if (!text) return null
  const long = text.length > LONG_SUMMARY
  return (
    <div className="page max-w-[60ch] text-ink/85">
      <p className={long && !full ? 'line-clamp-6' : ''}>{text}</p>
      {long && (
        <button type="button" onClick={() => setFull((v) => !v)} className="link">
          {full ? 'Réduire' : 'Lire la suite'}
        </button>
      )}
    </div>
  )
}

// Retirer une série efface aussi ses épisodes vus : on le dit, et on demande.
function RemoveButton({ onConfirm }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="link text-soft md:ml-auto">
        Retirer de ma liste
      </button>
    )
  }
  return (
    <div role="group" className="flex flex-wrap items-center gap-x-5 md:ml-auto">
      <span>Tes épisodes vus seront effacés.</span>
      <button type="button" onClick={onConfirm} className="link text-alert">
        Retirer
      </button>
      <button type="button" autoFocus onClick={() => setAsking(false)} className="link">
        Garder
      </button>
    </div>
  )
}
