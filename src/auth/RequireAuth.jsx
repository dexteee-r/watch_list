import { useAuth } from './context.js'
import LoginPage from './LoginPage.jsx'

export default function RequireAuth({ children }) {
  const { user, loading } = useAuth()

  // Fond nu le temps de vérifier la session : afficher un message ici ferait clignoter
  // chaque ouverture du site.
  if (loading) return <div className="min-h-dvh" role="status" aria-label="Chargement" />
  if (!user) return <LoginPage />
  return children
}
