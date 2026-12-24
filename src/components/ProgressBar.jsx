/** Filet d'avancement. Décoratif : le compte est toujours écrit en toutes lettres à côté. */
export default function ProgressBar({ value, max }) {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0
  return (
    <div aria-hidden className="mt-3.5 h-0.5 bg-ink/25">
      <div
        className="h-full origin-left bg-ink transition-transform duration-(--ample) ease-out"
        style={{ transform: `scaleX(${ratio})` }}
      />
    </div>
  )
}
