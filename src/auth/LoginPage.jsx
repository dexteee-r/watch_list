import { useState } from 'react'
import Notice from '../components/Notice.jsx'
import { useAuth } from './context.js'

// Affiches de l'écran d'accueil, une au hasard à chaque ouverture.
const POSTERS = ['211/528026', '548/1371406', '501/1253519', '504/1262352'].map(
  (path) => `https://static.tvmaze.com/uploads/images/original_untouched/${path}.jpg`,
)

export default function LoginPage() {
  const { login } = useAuth()
  const [poster] = useState(() => POSTERS[Math.floor(Math.random() * POSTERS.length)])
  const [posterReady, setPosterReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await login(email.trim(), password)
    } catch (err) {
      setError(err.message ?? 'Connexion impossible.')
      setSubmitting(false)
    }
  }

  const field =
    'block h-12 w-full border-b border-soft bg-transparent text-xl text-ink outline-none transition-[border-color,box-shadow] duration-(--quick) focus:border-ink focus:shadow-[0_1px_0_var(--color-ink)]'

  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
      <form
        onSubmit={handleSubmit}
        className="gutter order-2 w-full max-w-[640px] self-center py-7 md:order-none md:py-10"
      >
        <h1
          aria-label="Watch List"
          className="mb-[0.45em] -ml-[0.04em] text-[clamp(3.5rem,9vw,8.25rem)] leading-[0.92] tracking-[-0.04em]"
        >
          {['Watch', 'List'].map((word, i) => (
            <span key={word} aria-hidden className="rise-line" style={{ '--i': i }}>
              <span>{word}</span>
            </span>
          ))}
        </h1>

        <label className="mb-[22px] block text-soft">
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
        </label>

        <div className="relative mb-[22px]">
          <label className="block text-soft">
            Mot de passe
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${field} pr-24`}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            className="absolute right-0 bottom-0.5 min-h-11 text-soft hover:text-ink"
          >
            {showPassword ? 'Masquer' : 'Afficher'}
          </button>
        </div>

        <Notice className="mb-[22px]">{error}</Notice>

        <button type="submit" disabled={submitting} className="btn">
          {submitting ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="mt-[22px] text-soft">Pas de compte ? Demande à l’administrateur.</p>
      </form>

      <div className="relative h-[34dvh] overflow-hidden bg-raised md:h-auto">
        {/* Montée seulement une fois chargée, pour que le volet dévoile une image complète. */}
        <img src={poster} alt="" className="hidden" onLoad={() => setPosterReady(true)} />
        {posterReady && (
          <img src={poster} alt="" className="wipe absolute inset-0 h-full w-full object-cover" />
        )}
      </div>
    </main>
  )
}
