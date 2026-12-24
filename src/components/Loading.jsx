/** Attente : un mot, au même endroit et dans la même taille que ce qui va arriver. */
export default function Loading({ className = 'text-title' }) {
  return (
    <p role="status" className={`animate-pulse text-dim ${className}`}>
      Chargement…
    </p>
  )
}
