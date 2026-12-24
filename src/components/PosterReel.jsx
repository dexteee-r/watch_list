import { useEffect, useState } from 'react'

const POSTERS = [
  '501/1253519', // Breaking Bad
  '536/1340287', // Arcane
  '629/1574642', // The Bear
  '211/528026', // Mr. Robot
  '397/992910', // Twin Peaks
  '506/1265637', // Shōgun
  '576/1440521', // Squid Game
  '599/1499142', // Fallout
  '501/1253515', // Better Call Saul
  '48/122213', // Peaky Blinders
  '504/1260189', // The Wire
].map((path) => `https://static.tvmaze.com/uploads/images/original_untouched/${path}.jpg`)

const HOLD_MS = 4500

const shuffled = (list) =>
  list
    .map((item) => [Math.random(), item])
    .sort((a, b) => a[0] - b[0])
    .map(([, item]) => item)

const lessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Affiches qui défilent sans fin, dans un ordre différent à chaque ouverture. Si
 *  l'utilisateur demande moins de mouvement, une seule affiche, fixe. */
export default function PosterReel() {
  const [order] = useState(() => shuffled(POSTERS))
  // Affiches montées : [sortante, actuelle]. `n` ne fait que croître, et sert de clé.
  const [layers, setLayers] = useState([])
  const n = layers.at(-1)?.n ?? -1

  // Chaque affiche est chargée en entier avant d'entrer. Celle qui échoue est sautée.
  useEffect(() => {
    if (n >= 0 && lessMotion()) return
    let active = true
    let timer

    async function advance(next, failures) {
      if (failures === order.length) return // hors ligne : on garde ce qui est affiché
      const image = new Image()
      image.src = order[next % order.length]
      try {
        await image.decode()
      } catch {
        if (active) advance(next + 1, failures + 1)
        return
      }
      if (active) setLayers((prev) => [...prev.slice(-1), { n: next, src: image.src }])
    }

    if (n < 0) advance(0, 0)
    else timer = setTimeout(() => advance(n + 1, 0), HOLD_MS)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [n, order])

  return layers.map((layer) => (
    <img
      key={layer.n}
      src={layer.src}
      alt=""
      className={`absolute inset-0 h-full w-full object-cover ${
        layer.n !== n ? 'reel-out' : layers.length === 1 ? 'wipe' : 'reel-in'
      }`}
    />
  ))
}
