import type { Feedback, LockedAnswer, QuestionPrompt, QuestionSolution } from '../domain/quiz'
import { isPositive } from '../domain/learning'
import { ACTION_LABELS, train, VERDICT_LABELS } from '../i18n/de'
import { formatAnswer } from './format'

export interface Attempt {
  locked: LockedAnswer
  feedback: Feedback
}

interface Props {
  prompt: QuestionPrompt
  first: Attempt
  second?: Attempt
  /** Duo: label for whose answers these are. */
  who?: string
  /** Only verdict and answers; the caller shows SolutionDetails once for everyone. */
  compact?: boolean
}

/** Full resolution after the answer is locked: why, the math, alternatives, assumptions. */
export function FeedbackView({ prompt, first, second, who, compact = false }: Props) {
  const final = second ?? first
  const { solution, verdict } = final.feedback
  const ok = isPositive(verdict)
  const conf = first.locked.confidence
  return (
    <section className="feedback" aria-live="polite">
      <p className={`verdict verdict--${ok ? 'ok' : 'bad'}`}>
        {who ? `${who}: ` : ''}
        {VERDICT_LABELS[verdict]}
      </p>
      <dl className="feedback__answers">
        {second && (
          <>
            <dt>{train.firstAnswer}</dt>
            <dd>
              {formatAnswer(prompt, first.locked.answer)} – {VERDICT_LABELS[first.feedback.verdict]}
            </dd>
          </>
        )}
        <dt>{train.yourAnswer}</dt>
        <dd>{formatAnswer(prompt, final.locked.answer)}</dd>
        <dt>{train.accepted(solution.accepted.length)}</dt>
        <dd>{solution.accepted.map((a) => formatAnswer(prompt, a)).join(' · ')}</dd>
      </dl>
      {conf === 'sicher' && !isPositive(first.feedback.verdict) && (
        <p className="note">Du warst dir sicher – genau solche Stellen lohnen die Wiederholung.</p>
      )}
      {conf === 'geraten' && isPositive(first.feedback.verdict) && <p className="note">Gut geraten! Schau dir die Begründung trotzdem an.</p>}
      {!compact && prompt.grading === 'strategy' && <p className="muted small">{train.strategyNote}</p>}
      {!compact && <SolutionDetails solution={solution} />}
    </section>
  )
}

/** Why, math, alternatives, assumptions and takeaway. Shared by solo feedback and the projector. */
export function SolutionDetails({ solution }: { solution: QuestionSolution }) {
  return (
    <>
      <h3>{train.why}</h3>
      <p>{solution.explanation}</p>
      {solution.math && solution.math.length > 0 && (
        <>
          <h3>{train.math}</h3>
          <ol className="math">
            {solution.math.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ol>
        </>
      )}
      {solution.alternatives && solution.alternatives.length > 0 && (
        <>
          <h3>{train.alternatives}</h3>
          <ul>
            {solution.alternatives.map((a) => (
              <li key={a.label}>
                <strong>{ACTION_LABELS[a.label as keyof typeof ACTION_LABELS]?.en ?? a.label}:</strong> {a.note}
              </li>
            ))}
          </ul>
        </>
      )}
      {solution.assumptions && solution.assumptions.length > 0 && (
        <>
          <h3>{train.assumptions}</h3>
          <ul>
            {solution.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </>
      )}
      {solution.takeaway && (
        <p className="takeaway">
          <strong>{train.takeaway}:</strong> {solution.takeaway}
        </p>
      )}
    </>
  )
}
