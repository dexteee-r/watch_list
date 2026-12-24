/** Message d'erreur, annoncé aux lecteurs d'écran. */
export default function Notice({ children, className = '' }) {
  if (!children) return null
  return (
    <p role="alert" className={`text-alert ${className}`}>
      {children}
    </p>
  )
}
