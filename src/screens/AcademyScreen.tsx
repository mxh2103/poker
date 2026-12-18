import { generatorsFor } from '../domain/exercises'
import { makePlan, topicDrill, weakGenerators, type SessionPlan } from '../domain/learning'
import type { Profile } from '../domain/profile'
import { TOPICS } from '../domain/quiz'
import { TOPIC_LABELS } from '../i18n/de'

/** Free topic choice: each topic starts a short drill of five exercises. */
export function AcademyScreen({ profile, onStart }: { profile: Profile; onStart: (p: SessionPlan) => void }) {
  const weak = new Set(weakGenerators(profile))
  return (
    <section className="panel">
      <h1>Poker Academy</h1>
      <p className="muted">Such dir ein Thema aus. Jede Runde hat fünf Aufgaben mit neuen Karten. Abbrechen geht jederzeit.</p>
      <ol className="topic-list">
        {TOPICS.map((topic, i) => {
          const stats = profile.progress.topics[topic]
          const gens = generatorsFor(topic)
          const hasWeak = gens.some((g) => weak.has(g.id))
          return (
            <li key={topic}>
              <button type="button" className="topic" onClick={() => onStart(makePlan('academy', topic, topicDrill(topic)))}>
                <span className="topic__day">Tag {i + 1}</span>
                <span className="topic__name">{TOPIC_LABELS[topic]}</span>
                <span className="topic__stats muted">
                  {stats ? `${stats.correctFirstTry}/${stats.answered} im ersten Versuch` : 'noch nicht geübt'}
                  {hasWeak && <span className="badge badge--warn">wiederholen</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
