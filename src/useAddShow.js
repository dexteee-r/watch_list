import { useState } from 'react'
import { addShow } from './api/store.js'

/** Ajout d'une série à « À voir » : état de l'envoi + texte du bouton, partagés entre la
 *  grille et la recherche. */
export function useAddShow(id, inList, onAdded) {
  const [state, setState] = useState('idle') // idle | adding | failed

  async function add() {
    if (inList || state === 'adding') return
    setState('adding')
    try {
      await addShow(id, 'plan_to_watch')
      setState('idle')
      onAdded(id)
    } catch {
      setState('failed')
    }
  }

  const text = inList
    ? 'Dans ma liste'
    : { idle: 'Ajouter', adding: 'Ajout…', failed: 'Échec, réessayer' }[state]
  return { add, text, disabled: inList || state === 'adding' }
}
