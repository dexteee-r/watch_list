import { useState } from 'react'

// TVmaze sert deux tailles à la même adresse : 210 px (« medium ») et l'original.
function originalOf(url) {
  return url?.replace('/medium_portrait/', '/original_untouched/')
}

/** Affiche en grand : la petite version tout de suite, l'originale en fondu dès qu'elle est là. */
export default function Poster({ src, alt }) {
  const [ready, setReady] = useState(false)
  if (!src) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-raised text-soft">
        Pas d’affiche
      </div>
    )
  }
  return (
    <>
      <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
      <img
        src={originalOf(src)}
        alt=""
        onLoad={() => setReady(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-(--base) ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  )
}
