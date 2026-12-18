import { GENERATORS } from '../domain/exercises'
import { decisionDrill, makePlan, type SessionPlan } from '../domain/learning'
import type { Profile } from '../domain/profile'
import { randomSeed } from '../domain/rng'
import { TOPIC_LABELS } from '../i18n/de'

/** Curated table situations. Start a mixed round or pick one scenario. */
export function DecisionsScreen({ profile, onStart }: { profile: Profile; onStart: (p: SessionPlan) => void }) {
  const scenarios = GENERATORS.filter((g) => g.module === 'decisions')
  return (
    <section className="panel">
      <h1>Decision Trainer</h1>
      <p className="muted">
        Konkrete Situationen am Vierertisch. Du siehst nur, was du am echten Tisch auch sehen würdest. Erst entscheiden und begründen, dann kommt die
        Auflösung – mit Annahmen und Alternativen statt „der einen richtigen“ Antwort.
      </p>
      <button type="button" className="btn btn--primary" onClick={() => onStart(makePlan('decisions', 'generalprobe', decisionDrill(profile, 5)))}>
        5 gemischte Situationen
      </button>
      <h2 className="spaced">Einzeln üben</h2>
      <ul className="topic-list">
        {scenarios.map((s) => (
          <li key={s.id}>
            <button type="button" className="topic" onClick={() => onStart(makePlan('decisions', s.topic, [{ gen: s.id, seed: randomSeed() }]))}>
              <span className="topic__name">{s.title}</span>
              <span className="topic__stats muted">{TOPIC_LABELS[s.topic]}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small spaced">Für normales Spiel: PokerTH im Browser gegen drei Bots. Hier geht es um einzelne Entscheidungen, nicht um eine Simulation.</p>
    </section>
  )
}
