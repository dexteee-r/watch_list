// État qui survit à la navigation : revenir sur une page la retrouve telle qu'on l'a
// laissée (données déjà chargées, filtres, position). En mémoire seulement, et vidé à
// chaque changement de compte pour ne jamais montrer les données de quelqu'un d'autre.
import { useEffect, useState } from 'react'

const memory = new Map()

export function clearSession() {
  memory.clear()
}

export function useSessionState(key, initial) {
  const [value, setValue] = useState(() =>
    memory.has(key) ? memory.get(key) : typeof initial === 'function' ? initial() : initial,
  )
  useEffect(() => {
    memory.set(key, value)
  }, [key, value])
  return [value, setValue]
}

export const recallScroll = (key) => memory.get(`scroll:${key}`) ?? 0
export const rememberScroll = (key, y) => memory.set(`scroll:${key}`, y)
