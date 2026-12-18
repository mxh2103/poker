import { useEffect, useRef, useState } from 'react'
import { parseQuestionId } from '../domain/exercises'
import { isPositive, type ItemResult } from '../domain/learning'
import type { AnswerRecord } from '../domain/profile'
import { reveal, type AnswerValue, type Confidence, type LockedAnswer, type Question } from '../domain/quiz'
import { train } from '../i18n/de'
import { AnswerInput } from './AnswerInput'
import { ConfidencePicker } from './ConfidencePicker'
import { FeedbackView, type Attempt } from './FeedbackView'
import { initialAnswer } from './format'
import { PromptView } from './PromptView'

interface Props {
  question: Question
  profileId: string
  mode?: AnswerRecord['mode']
  onRecord: (record: AnswerRecord) => void
  onDone: (result: ItemResult) => void
  /**
   * Called after every lock with the result so far. Lets the caller checkpoint the
   * exercise as answered right away, so a pause/reload before "Weiter" cannot
   * replay an exercise whose solution was already seen.
   */
  onLocked?: (result: ItemResult) => void
  nextLabel?: string
}

type Phase = 'answer' | 'retry-offer' | 'feedback'

/**
 * One exercise, think first: answer → lock → (if wrong: optional hint, second try) → resolution.
 * The solution is only ever touched through `reveal()`, after a LockedAnswer exists.
 * Use with `key={question.prompt.id}` so each exercise starts fresh.
 */
export function QuestionRunner({ question, profileId, mode = 'solo', onRecord, onDone, onLocked, nextLabel = train.next }: Props) {
  const { prompt } = question
  const [phase, setPhase] = useState<Phase>('answer')
  const [attempt, setAttempt] = useState<1 | 2>(1)
  const [value, setValue] = useState<AnswerValue | undefined>(() => initialAnswer(prompt))
  const [confidence, setConfidence] = useState<Confidence>()
  const [rationale, setRationale] = useState('')
  const [first, setFirst] = useState<Attempt>()
  const [second, setSecond] = useState<Attempt>()
  const [hint, setHint] = useState(false)
  const [inputKey, setInputKey] = useState(0)
  const top = useRef<HTMLElement>(null)

  // New exercise: start at the top and move keyboard/screen-reader focus to it.
  useEffect(() => {
    top.current?.focus({ preventScroll: true })
    top.current?.scrollIntoView?.({ block: 'start' })
  }, [prompt.id])

  function lock() {
    if (!value) return
    const locked: LockedAnswer = {
      questionId: prompt.id,
      profileId,
      answer: value,
      confidence,
      rationale: rationale.trim() || undefined,
      attempt,
      lockedAt: new Date().toISOString(),
    }
    const feedback = reveal(question, locked)
    const ok = isPositive(feedback.verdict)
    onRecord({
      questionId: prompt.id,
      topic: prompt.topic,
      seed: prompt.seed,
      attempt,
      verdict: feedback.verdict,
      confidence,
      mistakeTag: ok ? undefined : parseQuestionId(prompt.id)?.gen,
      answeredAt: locked.lockedAt,
      mode,
    })
    const now = { locked, feedback }
    if (attempt === 1) {
      setFirst(now)
      setPhase(ok ? 'feedback' : 'retry-offer')
      onLocked?.(result(now))
    } else {
      setSecond(now)
      setPhase('feedback')
      onLocked?.(result(first!, now))
    }
  }

  function result(a: Attempt, b?: Attempt): ItemResult {
    return {
      questionId: prompt.id,
      gen: parseQuestionId(prompt.id)?.gen ?? prompt.id,
      topic: prompt.topic,
      firstVerdict: a.feedback.verdict,
      finalVerdict: (b ?? a).feedback.verdict,
      attempts: b ? 2 : 1,
    }
  }

  function retry() {
    setAttempt(2)
    setValue(initialAnswer(prompt))
    setInputKey((k) => k + 1)
    setPhase('answer')
  }

  function done() {
    onDone(result(first!, second))
  }

  return (
    <article className="question" ref={top} tabIndex={-1} aria-label="Aufgabe">
      <PromptView prompt={prompt} />

      {phase === 'answer' && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            lock()
          }}
        >
          {attempt === 2 && <p className="badge">{train.retry}</p>}
          <AnswerInput key={inputKey} prompt={prompt} value={value} onChange={setValue} />
          {attempt === 1 && <ConfidencePicker value={confidence} onChange={setConfidence} />}
          {prompt.grading === 'strategy' && attempt === 1 && (
            <label className="stack wide">
              <span>{train.rationale}</span>
              <textarea rows={2} value={rationale} maxLength={500} onChange={(e) => setRationale(e.target.value)} />
            </label>
          )}
          <button type="submit" className="btn btn--primary" disabled={!value}>
            {train.lock}
          </button>
          <p className="muted small">{train.lockHelp}</p>
        </form>
      )}

      {phase === 'retry-offer' && first && (
        <div className="stack retry">
          <p className="verdict verdict--bad">{prompt.grading === 'objective' ? train.wrongFirst : train.questionableFirst}</p>
          {first.feedback.solution.hint &&
            (hint ? (
              <p className="hint">💡 {first.feedback.solution.hint}</p>
            ) : (
              <button type="button" className="btn" onClick={() => setHint(true)}>
                {train.showHint}
              </button>
            ))}
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={retry}>
              {train.retry}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setPhase('feedback')}>
              {train.giveUp}
            </button>
          </div>
        </div>
      )}

      {phase === 'feedback' && first && (
        <>
          <FeedbackView prompt={prompt} first={first} second={second} />
          <button type="button" className="btn btn--primary" onClick={done} autoFocus>
            {nextLabel}
          </button>
        </>
      )}
    </article>
  )
}
