import { Component } from 'react'

/**
 * Capture les erreurs de rendu non gérées (composants enfants) et affiche un
 * écran de repli au lieu d'un écran blanc. Les erreurs dans les gestionnaires
 * d'événements ne sont PAS capturées (limite des Error Boundaries React) — elles
 * restent gérées localement par les états d'erreur des pages.
 *
 * Astuce : monter avec une `key` qui change à la navigation (ex. le pathname)
 * remonte le boundary à chaque route, ce qui le réarme automatiquement.
 */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Erreur non gérée dans le rendu :', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="gutter py-16">
          <h2 className="max-w-[14ch] text-title">Cette page a planté.</h2>
          <p className="mt-4 mb-6 text-soft">Recharge-la pour réessayer.</p>
          <button type="button" onClick={() => window.location.reload()} className="btn">
            Recharger
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
