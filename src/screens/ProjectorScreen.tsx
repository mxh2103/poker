import { useEffect, useState, type CSSProperties } from 'react'
import { SolutionDetails } from '../components/FeedbackView'
import { formatAnswer } from '../components/format'
import { PromptView } from '../components/PromptView'
import type { PublicState } from '../domain/duo'
import { CONFIDENCE_LABELS, duo, VERDICT_LABELS } from '../i18n/de'
import { openDuoChannel } from '../duo/channel'

/**
 * Public projector window. It has no access to profiles or the Duo state;
 * it only renders the PublicState it receives over the local channel.
 */
export function ProjectorApp() {
  const [state, setState] = useState<PublicState | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const ch = openDuoChannel((m) => {
      if (m.type === 'state') {
        setState(m.state)
        setConnected(true)
      } else if (m.type === 'bye' && m.from === 'private') {
        setConnected(false)
        setState(null)
      }
    })
    ch.post({ type: 'hello' })
    const bye = () => ch.post({ type: 'bye', from: 'public' })
    window.addEventListener('pagehide', bye)
    document.title = 'Beamer – Fold & Feierabend'
    return () => {
      window.removeEventListener('pagehide', bye)
      ch.close()
    }
  }, [])

  return <ProjectorView state={state} connected={connected} />
}

export function ProjectorView({ state, connected }: { state: PublicState | null; connected: boolean }) {
  if (!state) {
    return (
      <div className="projector projector--idle">
        <p className="projector__brand">♣ Fold &amp; Feierabend</p>
        <p>{connected ? duo.projector.waiting : duo.projector.notConnected}</p>
        <p className="muted small">{duo.projector.tip}</p>
      </div>
    )
  }
  const answering = state.players.find((p) => p.status === 'answering')
  return (
    <div className="projector">
      <header className="projector__head">
        <span className="projector__brand">♣ {state.title}</span>
        <span>{duo.progress(state.progress.index + 1, state.progress.total)}</span>
        <span className="projector__players">
          {state.players.map((p) => (
            <span key={p.name} className="profile-chip profile-chip--small" style={{ '--accent': p.color } as CSSProperties}>
              <span className="profile-chip__dot" aria-hidden="true" />
              {p.name}: {duo.status[p.status]}
            </span>
          ))}
        </span>
      </header>
      {state.phase === 'finished' ? (
        <p className="projector__big">{duo.projector.finished}</p>
      ) : (
        <main className="projector__main">
          {state.prompt && <PromptView prompt={state.prompt} publicChoices heroLabel="Ihr" />}
          {!state.answers && (state.phase === 'handover' || state.phase === 'answer') && (
            <p className="projector__notice">{answering ? duo.projector.answering(answering.name) : duo.projector.handover}</p>
          )}
          {state.answers && state.prompt && (
            <section className="duo-answers">
              {state.answers.map((a, i) => (
                <div key={i} className="duo-answer" style={{ '--accent': state.players[i].color } as CSSProperties}>
                  <h3>{state.players[i].name}</h3>
                  <p className="duo-answer__value">{formatAnswer(state.prompt!, a.answer)}</p>
                  {a.confidence && <p className="muted">({CONFIDENCE_LABELS[a.confidence]})</p>}
                  {a.rationale && <p>„{a.rationale}“</p>}
                  {a.revised && (
                    <p>
                      {duo.revisedLabel}: <strong>{formatAnswer(state.prompt!, a.revised)}</strong>
                    </p>
                  )}
                  {state.feedback && <p className="verdict">{VERDICT_LABELS[state.feedback.verdicts[i]]}</p>}
                </div>
              ))}
            </section>
          )}
          {state.answers && !state.feedback && <p className="projector__notice">{state.agree ? duo.agree : duo.disagree}</p>}
          {state.feedback && state.prompt && (
            <section className="feedback">
              <p>
                <strong>{duo.solution}:</strong> {state.feedback.solution.accepted.map((a) => formatAnswer(state.prompt!, a)).join(' · ')}
              </p>
              <SolutionDetails solution={state.feedback.solution} />
            </section>
          )}
        </main>
      )}
    </div>
  )
}
