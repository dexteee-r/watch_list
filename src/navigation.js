// Navigation avec « shared element transition » : l'affiche cliquée voyage jusqu'à la
// fiche, et en revient. Repose sur l'API View Transitions du navigateur ; là où elle
// n'existe pas (ou si l'utilisateur demande moins de mouvement), on navigue simplement.
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { flushSync } from 'react-dom'

const NAME = 'poster'

const posterOf = (id) => document.querySelector(`[data-poster="${id}"]`)

function canTransition() {
  return (
    typeof document.startViewTransition === 'function' &&
    !document.hidden &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

// `update` change la page (et peut renvoyer une promesse). Le même nom est posé sur
// l'affiche de départ puis sur celle d'arrivée : c'est ce qui la fait voyager.
function transition(id, update) {
  if (!canTransition()) {
    update()
    return
  }
  const from = posterOf(id)
  let to = null
  if (from) from.style.viewTransitionName = NAME
  const run = document.startViewTransition(async () => {
    await update()
    if (from) from.style.viewTransitionName = ''
    to = from && posterOf(id)
    if (to) to.style.viewTransitionName = NAME
  })
  run.ready.catch(() => {}) // transition sautée (onglet masqué…) : la page a changé quand même
  run.finished
    .catch(() => {})
    .then(() => {
      if (to) to.style.viewTransitionName = ''
    })
}

export function useTravel() {
  const navigate = useNavigate()
  const location = useLocation()

  // `preview` = { name, poster } : la fiche s'affiche tout de suite avec ce qu'on sait déjà.
  const openShow = useCallback(
    (id, preview) => {
      transition(id, () => flushSync(() => navigate(`/show/${id}`, { state: { preview } })))
    },
    [navigate],
  )

  const goBack = useCallback(
    (id) => {
      // « default » = page ouverte directement (lien, rechargement) : pas d'historique
      // dans l'appli, on retombe sur l'accueil.
      if (location.key === 'default') {
        transition(id, () => flushSync(() => navigate('/')))
        return
      }
      transition(
        id,
        () =>
          new Promise((resolve) => {
            // Le routeur réagit lui aussi à popstate : on lui laisse un tour pour rendre la page.
            window.addEventListener('popstate', () => setTimeout(resolve), { once: true })
            navigate(-1)
          }),
      )
    },
    [navigate, location.key],
  )

  return { openShow, goBack }
}

// Clic « ouvrir dans un nouvel onglet » & co : on laisse faire le navigateur.
export function isPlainClick(e) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
}
