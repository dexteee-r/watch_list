import { useCallback, useEffect, useRef, useState } from 'react'
import { dayLabel } from '../labels.js'

const RATING_VALUES = Array.from({ length: 10 }, (_, i) => i + 1)
const keyOf = (season, number) => `${season}-${number}`

function SeasonRating({ season, value, onChange }) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      aria-label={`Note de la saison ${season}, sur 10`}
      className={`plain-select min-h-11 w-full bg-transparent tabular-nums ${
        value ? 'text-ink' : 'text-soft'
      }`}
    >
      <option value="">Noter</option>
      {RATING_VALUES.map((n) => (
        <option key={n} value={n}>
          {n} sur 10
        </option>
      ))}
    </select>
  )
}

export default function EpisodeGrid({
  seasons,
  watchedSet,
  next,
  isOut,
  onToggle,
  onToggleSeason,
  disabled = false,
  ratings = {},
  onRate,
}) {
  // Glisser-cocher : maintenir le clic sur un épisode puis survoler les autres pour
  // les cocher (ou décocher) d'un coup. L'état appliqué est l'inverse de celui de
  // l'épisode de départ. La sélection = de l'épisode de départ à l'épisode survolé,
  // dans la même saison, en ordre de lecture (robuste si la souris saute une case).
  const [drag, setDrag] = useState(null)
  const dragRef = useRef(null)
  const suppressClick = useRef(false)

  // Épisodes en cours d'enregistrement (clé → état visé) : la case prend tout de suite
  // l'état demandé, sans attendre le serveur. Si l'envoi échoue, elle revient d'elle-même.
  const [pending, setPending] = useState(() => new Map())
  const pendingRef = useRef(pending)
  // Vague de « Tout vu » : saison dont les cases se remplissent l'une après l'autre.
  const [wave, setWave] = useState(null)

  const updateDrag = useCallback((value) => {
    dragRef.current = value
    setDrag(value)
  }, [])

  const updatePending = useCallback((change) => {
    const map = new Map(pendingRef.current)
    change(map)
    pendingRef.current = map
    setPending(map)
  }, [])

  // Affiche `target` sur ces épisodes pendant que `send` les enregistre. Refusé si l'un
  // d'eux est déjà en route : deux envois contraires se croiseraient.
  const commit = useCallback(
    async (season, eps, target, send) => {
      const keys = eps.map((e) => keyOf(season, e.number))
      if (keys.some((k) => pendingRef.current.has(k))) return
      updatePending((map) => keys.forEach((k) => map.set(k, target)))
      try {
        await send()
      } finally {
        updatePending((map) => keys.forEach((k) => map.delete(k)))
      }
    },
    [updatePending],
  )

  useEffect(() => {
    function finishDrag() {
      const d = dragRef.current
      if (!d) return
      updateDrag(null)
      if (d.start === d.end) return // un seul épisode : simple clic, onClick s'en charge
      // Le « click » qui suit le relâchement ne doit pas re-basculer l'épisode de
      // départ. Il part juste après le mouseup, donc on réarme au tour suivant.
      suppressClick.current = true
      setTimeout(() => {
        suppressClick.current = false
      }, 0)
      const range = d.eps.slice(Math.min(d.start, d.end), Math.max(d.start, d.end) + 1)
      commit(d.season, range, d.target, () => onToggleSeason(d.season, range, d.target))
    }
    function cancelDrag() {
      if (dragRef.current) updateDrag(null)
    }
    window.addEventListener('mouseup', finishDrag)
    window.addEventListener('blur', cancelDrag)
    return () => {
      window.removeEventListener('mouseup', finishDrag)
      window.removeEventListener('blur', cancelDrag)
    }
  }, [onToggleSeason, updateDrag, commit])

  function startDrag(e, season, eps, index, shown) {
    if (e.button !== 0 || disabled) return
    setWave(null)
    updateDrag({ season, eps, start: index, end: index, target: !shown })
  }

  function extendDrag(season, index) {
    const d = dragRef.current
    if (!d || d.season !== season || d.end === index) return
    updateDrag({ ...d, end: index })
  }

  if (seasons.length === 0) {
    return <p className="gutter py-8 text-soft">Aucun épisode trouvé.</p>
  }

  // Ce que la case montre : la sélection en cours, sinon l'envoi en cours, sinon l'acquis.
  function isShown(season, number, index) {
    if (
      drag &&
      drag.start !== drag.end &&
      drag.season === season &&
      index >= Math.min(drag.start, drag.end) &&
      index <= Math.max(drag.start, drag.end)
    ) {
      return drag.target
    }
    const key = keyOf(season, number)
    return pending.get(key) ?? watchedSet.has(key)
  }

  return (
    <div className="gutter grid gap-7 pt-8 pb-20 md:gap-6">
      {seasons.map(([season, eps]) => {
        const shown = eps.map((e, i) => isShown(season, e.number, i))
        const count = shown.filter(Boolean).length
        // « Tout vu » ne porte que sur les épisodes déjà sortis.
        const out = eps.filter(isOut)
        const all = out.length > 0 && eps.every((e, i) => shown[i] || !isOut(e))
        return (
          <section
            key={season}
            className={`grid items-center gap-x-[18px] gap-y-2.5 ${
              disabled
                ? 'md:grid-cols-[116px_minmax(0,1fr)]'
                : 'grid-cols-[minmax(0,1fr)_100px_64px] md:grid-cols-[116px_minmax(0,1fr)_100px_76px]'
            }`}
          >
            <h2 className="text-xl leading-tight font-medium">
              Saison {season}
              <small className="block text-[15px] font-normal text-soft tabular-nums">
                {count} sur {eps.length}
              </small>
            </h2>

            <div
              className="order-last col-span-full grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-[3px] select-none md:order-none md:col-span-1"
              // Une saison de deux épisodes ne doit pas faire deux cases géantes.
              style={{ maxWidth: `${eps.length * 130}px` }}
            >
              {eps.map((ep, index) => {
                const upcoming = isOut(ep) ? '' : `, sort le ${dayLabel(ep.airdate)}`
                const isNext = next?.season === season && next.number === ep.number
                return (
                  <button
                    key={ep.id}
                    type="button"
                    disabled={disabled}
                    onMouseDown={(e) => startDrag(e, season, eps, index, shown[index])}
                    onMouseEnter={() => extendDrag(season, index)}
                    onClick={() => {
                      if (suppressClick.current) return
                      setWave(null)
                      commit(season, [ep], !shown[index], () =>
                        onToggle(season, ep.number, shown[index]),
                      )
                    }}
                    title={`${ep.number}. ${ep.name ?? ''}`.trim() + upcoming}
                    aria-label={`Épisode ${ep.number}${ep.name ? `, ${ep.name}` : ''}${upcoming}`}
                    aria-pressed={shown[index]}
                    style={{ '--i': wave === season ? index : 0 }}
                    className={`episode h-12 text-center text-base font-medium tabular-nums md:h-16 ${
                      isNext && !shown[index] ? 'inset-ring-2 inset-ring-ink' : ''
                    } ${upcoming ? 'episode-upcoming' : ''}`}
                  >
                    <span>{ep.number}</span>
                  </button>
                )
              })}
            </div>

            {!disabled && (
              <>
                <SeasonRating
                  season={season}
                  value={ratings[season] ?? null}
                  onChange={(v) => onRate(season, v)}
                />
                <button
                  type="button"
                  disabled={out.length === 0}
                  onClick={() => {
                    setWave(season)
                    const targets = all ? eps : out
                    commit(season, targets, !all, () => onToggleSeason(season, targets, !all))
                  }}
                  aria-label={
                    all ? `Décocher toute la saison ${season}` : `Saison ${season} : tout vu`
                  }
                  className="link text-right disabled:invisible"
                >
                  {all ? 'Annuler' : 'Tout vu'}
                </button>
              </>
            )}
          </section>
        )
      })}
    </div>
  )
}
