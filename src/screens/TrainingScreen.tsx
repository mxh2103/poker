import { useMemo, useState } from 'react'
import { QuestionRunner } from '../components/QuestionRunner'
import { createQuestion, getGenerator } from '../domain/exercises'
import { makePlan, summarize, topicDrill, type SessionPlan, type SessionState } from '../domain/learning'
import type { AnswerRecord, Profile } from '../domain/profile'
import { TOPIC_LABELS, train } from '../i18n/de'
import { clearSession, saveSession } from '../storage/sessions'

interface Props {
  profile: Profile
  initial: SessionState
  onRecord: (record: AnswerRecord) => void
  onExit: () => void
  onStart: (plan: SessionPlan) => void
}

/** Runs a planned training. Progress is saved after every exercise; "Pause" just leaves. */
export function TrainingScreen({ profile, initial, onRecord, onExit, onStart }: Props) {
  const [state, setState] = useState(initial)
  const { plan, results } = state
  const index = results.length
  const item = plan.items[index]
  const question = useMemo(() => (item ? createQuestion(item.ref) : undefined), [item])

  // The stored checkpoint counts an exercise as done as soon as it is locked (see onLocked).
  function persist(done: SessionState['results']) {
    const save = done.length >= plan.items.length ? clearSession(profile.id) : saveSession(profile.id, { plan, results: done })
    save.catch(() => {})
  }

  if (!item || !question) return <Summary profile={profile} state={state} onExit={onExit} onStart={onStart} />

  const blockLabel = item.block === 'new' && plan.kind !== 'decisions' ? `${train.blocks.new}: ${TOPIC_LABELS[plan.topic]}` : train.blocks[item.block]
  return (
    <section className="panel">
      <header className="training-head">
        <span className="badge">{blockLabel}</span>
        <span className="muted">{train.progress(index + 1, plan.items.length)}</span>
        <progress max={plan.items.length} value={index} aria-hidden="true" />
      </header>
      <QuestionRunner
        key={question.prompt.id + index}
        question={question}
        profileId={profile.id}
        onRecord={onRecord}
        nextLabel={index + 1 === plan.items.length ? train.finish : train.next}
        onLocked={(r) => persist([...results, r])}
        onDone={(r) => {
          setState({ plan, results: [...results, r] })
          persist([...results, r])
        }}
      />
      <button type="button" className="btn btn--ghost" onClick={onExit}>
        {train.pause}
      </button>
    </section>
  )
}

function Summary({ profile, state, onExit, onStart }: { profile: Profile; state: SessionState; onExit: () => void; onStart: (p: SessionPlan) => void }) {
  const s = summarize(profile, state.results)
  const t = train.summary
  const title = (gen: string) => getGenerator(gen)?.title ?? gen
  const nextPlan = () =>
    s.next.kind === 'repeat'
      ? makePlan('academy', s.next.topic, [0, 1, 2].map(() => ({ gen: (s.next as { gen: string }).gen, seed: Math.floor(Math.random() * 0xffffffff) })))
      : makePlan('academy', s.next.topic, topicDrill(s.next.topic))
  return (
    <section className="panel summary">
      <h1>{t.title}</h1>
      <p>{t.score(s.firstTryOk, s.answered)}</p>
      <p className="muted small">{t.scoreNote}</p>
      <h2>{t.gaps}</h2>
      {s.gaps.length === 0 ? (
        <p>{t.noGaps}</p>
      ) : (
        <ul>
          {s.gaps.map((g) => (
            <li key={g.gen}>
              {title(g.gen)} <span className="muted">({TOPIC_LABELS[g.topic]})</span>
            </li>
          ))}
        </ul>
      )}
      {s.reviewTopics.length > 0 && (
        <>
          <h2>{t.review}</h2>
          <p>{s.reviewTopics.map((x) => TOPIC_LABELS[x]).join(', ')}</p>
        </>
      )}
      <h2>{t.next}</h2>
      <p>{s.next.kind === 'repeat' ? t.nextRepeat(title(s.next.gen)) : t.nextTopic(TOPIC_LABELS[s.next.topic])}</p>
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => onStart(nextPlan())}>
          {t.startNext}
        </button>
        <button type="button" className="btn" onClick={onExit}>
          {t.home}
        </button>
      </div>
      <p className="muted small">{t.pokerth}</p>
    </section>
  )
}
