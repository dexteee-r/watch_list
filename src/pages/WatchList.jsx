import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import Loading from '../components/Loading.jsx'
import Notice from '../components/Notice.jsx'
import Poster from '../components/Poster.jsx'
import ProgressBar from '../components/ProgressBar.jsx'
import { getShowsWithProgress, updateShow, watchNext } from '../api/store.js'
import { STATUS_FILTERS, canRewatch, countLabel, nextLabel, rewatchAction } from '../labels.js'
import { rise } from '../motion.js'
import { isPlainClick, useTravel } from '../navigation.js'
import { useSessionState } from '../session.js'

// Délai avant qu'un titre survolé prenne l'écran : traverser la liste en diagonale pour
// atteindre un bouton ne doit pas changer de série en route.
const HOVER_INTENT_MS = 90

const matches = (show, filter) =>
  filter === 'all' || (filter === 'rewatch' ? show.rewatch : show.status === filter)

export default function WatchList() {
  const [shows, setShows] = useSessionState('list:shows', null)
  // null = pas encore choisi : « En cours », ou « Toutes » si rien n'est en cours.
  const [chosenFilter, setChosenFilter] = useSessionState('list:filter', null)
  const [openId, setOpenId] = useSessionState('list:open', null)
  // Séries terminées pendant cette visite : elles restent en place jusqu'au prochain
  // changement de filtre, au lieu de disparaître sous le curseur.
  const [justDone, setJustDone] = useState(() => new Set())
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    getShowsWithProgress()
      .then((data) => active && setShows(data))
      .catch(() => active && setError('Impossible de charger ta liste. Recharge la page.'))
    return () => {
      active = false
    }
  }, [setShows])

  const counts = useMemo(() => {
    const count = ([key]) => [key, (shows ?? []).filter((s) => matches(s, key)).length]
    return Object.fromEntries(STATUS_FILTERS.map(count))
  }, [shows])

  const filter = chosenFilter ?? (counts.watching ? 'watching' : 'all')
  const visible = useMemo(
    () =>
      (shows ?? []).filter(
        (s) => matches(s, filter) || justDone.has(s.tvmaze_id),
      ),
    [shows, filter, justDone],
  )
  const open = visible.find((s) => s.tvmaze_id === openId) ?? visible[0]

  function changeFilter(next) {
    setChosenFilter(next)
    setJustDone(new Set())
  }

  // Évite les requêtes « épisode vu » concurrentes sur la même série (clics rapides) qui
  // liraient le même « prochain non vu » → on attend la fin de la précédente.
  const pendingNext = useRef(new Set())

  async function handleWatchNext(id) {
    if (pendingNext.current.has(id)) return
    pendingNext.current.add(id)
    setError(null)
    try {
      const res = await watchNext(id)
      const done = res.watched >= res.total
      if (done) setJustDone((prev) => new Set(prev).add(id))
      setShows((prev) =>
        prev.map((s) =>
          s.tvmaze_id === id
            ? {
                ...s,
                watched: res.watched,
                next_season: res.next_season,
                next_episode: res.next_episode,
                // Dernier épisode coché : le backend a terminé la série.
                status: done ? 'completed' : s.status,
              }
            : s,
        ),
      )
    } catch {
      setError('Épisode non enregistré. Réessaie.')
    } finally {
      pendingNext.current.delete(id)
    }
  }

  async function handleRewatch({ tvmaze_id: id, rewatch }) {
    setError(null)
    try {
      await updateShow(id, { rewatch: !rewatch })
      setShows((prev) => prev.map((s) => (s.tvmaze_id === id ? { ...s, rewatch: !rewatch } : s)))
    } catch {
      setError('Modification non enregistrée. Réessaie.')
    }
  }

  if (!shows) {
    return (
      <div className="gutter py-4">
        {error ? <Notice>{error}</Notice> : <Loading />}
      </div>
    )
  }

  if (shows.length === 0) {
    return (
      <div className="gutter py-8">
        <h1 className="max-w-[14ch] text-title">Ta liste est vide.</h1>
        <p className="mt-4 mb-6 text-soft">Ajoute une première série pour suivre tes épisodes.</p>
        <Link to="/" className="btn">
          Découvrir des séries
        </Link>
      </div>
    )
  }

  return (
    <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,38%)] md:gap-x-[4vw] md:pl-(--gutter)">
      <h1 className="sr-only">Ma liste</h1>

      <div className="order-2 px-4 md:order-none md:px-0">
        <div className="flex flex-wrap gap-x-[18px] py-2.5 md:gap-x-6 md:pb-6">
          {STATUS_FILTERS.map(([key, text]) => (
            <button
              key={key}
              type="button"
              onClick={() => changeFilter(key)}
              aria-pressed={key === filter}
              className={`min-h-11 underline-offset-8 transition-colors duration-(--quick) hover:text-ink ${
                key === filter ? 'text-ink underline' : 'text-soft'
              }`}
            >
              {text} <span className="tabular-nums">{counts[key]}</span>
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="max-w-[16ch] py-4 text-title">Rien ici pour le moment.</p>
        ) : (
          // `key` : changer de filtre rejoue l'entrée en cascade.
          <ol key={filter} className="pb-16">
            {visible.map((show, i) => (
              <ShowTitle
                key={show.tvmaze_id}
                show={show}
                rank={i}
                open={show === open}
                onOpen={() => setOpenId(show.tvmaze_id)}
              />
            ))}
          </ol>
        )}
      </div>

      {open && (
        <Screen
          show={open}
          error={error}
          onWatchNext={handleWatchNext}
          onRewatch={handleRewatch}
        />
      )}
    </div>
  )
}

const previewOf = (show) => ({ name: show.name, poster: show.poster_url })

function ShowTitle({ show, rank, open, onOpen }) {
  const { openShow } = useTravel()
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  // À la souris, le survol a déjà ouvert la série : le clic mène à la fiche. Au doigt, le
  // premier appui l'ouvre et le second mène à la fiche.
  function handleClick(e) {
    if (!isPlainClick(e)) return
    e.preventDefault()
    clearTimeout(timer.current)
    if (open) openShow(show.tvmaze_id, previewOf(show))
    else onOpen()
  }

  return (
    <motion.li variants={rise} custom={rank} initial="hidden" animate="visible">
      <Link
        to={`/show/${show.tvmaze_id}`}
        state={{ preview: previewOf(show) }}
        aria-current={open || undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') timer.current = setTimeout(onOpen, HOVER_INTENT_MS)
        }}
        onPointerLeave={() => clearTimeout(timer.current)}
        onFocus={(e) => e.target.matches(':focus-visible') && onOpen()}
        onClick={handleClick}
        className={`block w-fit max-w-full py-[3px] text-title wrap-break-word transition-[color,translate] duration-(--ample) ease-out ${
          open ? 'translate-x-[18px] text-ink max-md:pr-[18px]' : 'text-dim'
        }`}
      >
        {show.name}
      </Link>
    </motion.li>
  )
}

/** L'unique affiche de la page, avec l'épisode à suivre. */
function Screen({ show, error, onWatchNext, onRewatch }) {
  const { openShow } = useTravel()
  const id = show.tvmaze_id

  // On garde l'affiche précédente dessous le temps que le volet la recouvre. `n` donne
  // une clé neuve à chaque passage, pour que le volet rejoue même en revenant en arrière.
  const [layers, setLayers] = useState([{ n: 0, show }])
  const top = layers[layers.length - 1]
  if (top.show.tvmaze_id !== id) setLayers([top, { n: top.n + 1, show }])

  return (
    <section
      aria-label={show.name}
      className="sticky top-(--bar) z-10 h-[46dvh] min-h-[330px] overflow-hidden bg-ground md:h-[calc(100dvh-var(--bar))] md:min-h-[440px] max-md:[@media(max-height:560px)]:static"
    >
      <div data-poster={id} className="absolute inset-0 overflow-hidden bg-ground">
        {layers.map((layer) => (
          <div key={layer.n} className={`absolute inset-0 ${layer.n > 0 ? 'wipe' : ''}`}>
            <Poster
              src={layer.show.poster_url}
              alt={layer === top ? `Affiche de ${layer.show.name}` : ''}
            />
          </div>
        ))}
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ground/95 from-45% to-transparent px-4 pt-24 pb-5 md:px-[26px] md:pt-28 md:pb-7">
        <p className="text-lead">{nextLabel(show.next_season, show.next_episode, show.rewatch)}</p>
        <p className="tabular-nums">{countLabel(show.watched, show.total_episodes ?? 0)}</p>
        <ProgressBar value={show.watched} max={show.total_episodes} />
        <Notice className="mt-3">{error}</Notice>
        <div className="mt-4 flex flex-wrap gap-2">
          {show.next_season != null && (
            <button type="button" className="btn" onClick={() => onWatchNext(id)}>
              Épisode vu
            </button>
          )}
          {canRewatch(show) && (
            <button type="button" className="btn btn-ghost" onClick={() => onRewatch(show)}>
              {rewatchAction(show)}
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => openShow(id, previewOf(show))}
          >
            Ouvrir la fiche
          </button>
        </div>
      </div>
    </section>
  )
}
