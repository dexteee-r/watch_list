import { useEffect, useLayoutEffect } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { useAuth } from './auth/context.js'
import RequireAuth from './auth/RequireAuth.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Discover from './pages/Discover.jsx'
import ShowDetail from './pages/ShowDetail.jsx'
import WatchList from './pages/WatchList.jsx'
import { recallScroll, rememberScroll } from './session.js'

const navItem =
  'flex min-h-11 items-center transition-colors duration-(--quick) hover:text-ink'

function navClass({ isActive }) {
  return `${navItem} ${isActive ? 'text-ink shadow-[inset_0_-2px_var(--color-ink)]' : 'text-soft'}`
}

function Header() {
  const { user, signOut } = useAuth()
  return (
    <header className="gutter sticky top-0 z-40 flex h-(--bar) items-center gap-x-[18px] bg-ground sm:gap-x-7">
      <Link to="/" className="mr-auto flex min-h-11 items-center text-[21px] font-semibold">
        Watch List
      </Link>
      <nav className="flex items-center gap-x-[18px] sm:gap-x-7">
        <NavLink to="/" end className={navClass}>
          Découvrir
        </NavLink>
        <NavLink to="/watchlist" className={navClass}>
          Ma liste
        </NavLink>
      </nav>
      <button
        type="button"
        onClick={() => signOut()}
        title={user?.email}
        className={`${navItem} text-soft`}
      >
        Quitter
      </button>
    </header>
  )
}

// Nouvelle page → en haut. Retour arrière → là où on était.
function ScrollMemory() {
  const { key } = useLocation()
  const type = useNavigationType()

  useLayoutEffect(() => {
    window.scrollTo({ top: type === 'POP' ? recallScroll(key) : 0, behavior: 'instant' })
  }, [key, type])

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    const save = () => rememberScroll(key, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [key])

  return null
}

function Pages() {
  const location = useLocation()

  // Pas de `lazy` ici : une page chargée à la demande passe toujours par un état
  // d'attente, qui casserait le voyage de l'affiche. Les pages sont légères (~10 ko).
  // `key` = pathname → le boundary se réarme à chaque navigation (un crash de page
  // n'enferme pas l'app) et la page rejoue son fondu d'entrée.
  return (
    <main key={location.pathname} className="page">
      <ErrorBoundary>
        <Routes location={location}>
          <Route path="/" element={<Discover />} />
          <Route path="/watchlist" element={<WatchList />} />
          <Route path="/show/:id" element={<ShowDetail />} />
        </Routes>
      </ErrorBoundary>
      <ScrollMemory />
    </main>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <RequireAuth>
          {/* Sans transitions React : la page doit changer d'un bloc pendant une
              View Transition (cf. navigation.js). */}
          <BrowserRouter useTransitions={false}>
            <Header />
            <Pages />
          </BrowserRouter>
        </RequireAuth>
      </MotionConfig>
    </AuthProvider>
  )
}
