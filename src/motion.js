// Jetons de mouvement pour framer-motion. Mêmes valeurs que index.css (--quick, --base,
// --ample) : une seule partition pour tout le site. Règles d'usage : docs/DESIGN.md.
export const QUICK = 0.16
export const BASE = 0.32
export const AMPLE = 0.62
export const EASE_OUT = [0.16, 1, 0.3, 1]

// Stagger plafonné : au-delà du 10e élément, tout arrive ensemble. Une longue liste
// ne doit jamais faire attendre.
const STAGGER = 0.04
const STAGGER_MAX = 9

// Entrée d'un élément de liste ; `custom` = son rang.
export const rise = {
  hidden: { opacity: 0, y: 28 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: AMPLE, ease: EASE_OUT, delay: Math.min(i, STAGGER_MAX) * STAGGER },
  }),
}
