import { nextNewTopic, weakGenerators, type SessionState } from '../domain/learning'
import type { Profile } from '../domain/profile'
import { de, TOPIC_LABELS } from '../i18n/de'

interface Props {
  profile: Profile
  saved?: SessionState
  onDaily: () => void
  onResume: () => void
  onAcademy: () => void
  onDecisions: () => void
  onDuo?: () => void
  duoPaused?: boolean
  onReview?: () => void
  onCardLab: () => void
}

const KIND_LABEL = { daily: 'Tagestraining', academy: 'Academy-Runde', decisions: 'Decision-Runde' } as const

export function HomeScreen({ profile, saved, onDaily, onResume, onAcademy, onDecisions, onDuo, duoPaused, onReview, onCardLab }: Props) {
  const topic = nextNewTopic(profile)
  const weak = weakGenerators(profile).length
  return (
    <section className="panel">
      <h1>{de.home.greeting(profile.name)}</h1>
      <p className="muted">{de.home.intro}</p>

      <article className="daily">
        <h2>Heutiges Training (ca. 30 Min.)</h2>
        <p>
          {weak > 0 ? `Kurz-Wiederholung (${weak} Schwachstelle${weak > 1 ? 'n' : ''}), dann ` : ''}
          neues Thema: <strong>{TOPIC_LABELS[topic]}</strong>, danach drei Spielsituationen und ein Rückblick.
        </p>
        {saved ? (
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={onResume}>
              {KIND_LABEL[saved.plan.kind]} fortsetzen ({saved.results.length}/{saved.plan.items.length})
            </button>
            <button type="button" className="btn" onClick={onDaily}>
              Neu beginnen
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onDaily}>
            Training starten
          </button>
        )}
      </article>

      <div className="module-grid">
        <button type="button" className="module module--active" onClick={onAcademy}>
          <h2>{de.home.modules.academy.title}</h2>
          <p>{de.home.modules.academy.text}</p>
        </button>
        <button type="button" className="module module--active" onClick={onDecisions}>
          <h2>{de.home.modules.decisions.title}</h2>
          <p>{de.home.modules.decisions.text}</p>
        </button>
        <button type="button" className={`module ${onDuo ? 'module--active' : ''}`} onClick={onDuo} disabled={!onDuo}>
          <h2>{de.home.modules.duo.title}</h2>
          <p>{de.home.modules.duo.text}</p>
          {!onDuo && <span className="badge">{de.home.comingSoon}</span>}
          {duoPaused && <span className="badge">pausiert – fortsetzen</span>}
        </button>
        <button type="button" className={`module ${onReview ? 'module--active' : ''}`} onClick={onReview} disabled={!onReview}>
          <h2>{de.home.modules.review.title}</h2>
          <p>{de.home.modules.review.text}</p>
          <span className="badge">{onReview ? de.home.experimental : de.home.comingSoon}</span>
        </button>
      </div>
      <button type="button" className="btn btn--ghost" onClick={onCardLab}>
        {de.home.cardLab}
      </button>
    </section>
  )
}
