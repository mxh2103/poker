import { useState } from 'react'
import { sameCard } from '../domain/cards'
import type { AnswerValue, PokerAction, QuestionPrompt } from '../domain/quiz'
import { validateAmount } from '../domain/table'
import { ACTION_LABELS, train } from '../i18n/de'
import { CardRow, PlayingCard } from './PlayingCard'

interface Props {
  prompt: QuestionPrompt
  value: AnswerValue | undefined
  onChange: (v: AnswerValue | undefined) => void
}

/** Private answer controls. Everything works with buttons and keyboard – no drag and drop. */
export function AnswerInput({ prompt, value, onChange }: Props) {
  switch (prompt.kind) {
    case 'single-choice':
      return (
        <div className="choices" role="radiogroup" aria-label="Antwortmöglichkeiten">
          {prompt.options.map((o) => {
            const on = value?.kind === 'single-choice' && value.optionId === o.id
            return (
              <button key={o.id} type="button" role="radio" aria-checked={on} className={`choice ${on ? 'choice--on' : ''}`} onClick={() => onChange({ kind: 'single-choice', optionId: o.id })}>
                {o.label}
              </button>
            )
          })}
        </div>
      )
    case 'pick-cards': {
      const picked = value?.kind === 'pick-cards' ? value.cards : []
      return (
        <div className="stack">
          <div className="card-row" role="group" aria-label="Karten auswählen">
            {prompt.from.map((c) => {
              const on = picked.some((p) => sameCard(p, c))
              return (
                <PlayingCard
                  key={`${c.rank}${c.suit}`}
                  card={c}
                  size="lg"
                  selected={on}
                  onClick={() => {
                    const next = on ? picked.filter((p) => !sameCard(p, c)) : picked.length < prompt.pickCount ? [...picked, c] : picked
                    onChange(next.length ? { kind: 'pick-cards', cards: next } : undefined)
                  }}
                />
              )
            })}
          </div>
          <p className="muted" aria-live="polite">
            {train.picked(picked.length, prompt.pickCount)}
          </p>
        </div>
      )
    }
    case 'order': {
      const ids = value?.kind === 'order' ? value.itemIds : prompt.items.map((i) => i.id)
      const move = (from: number, to: number) => {
        const next = [...ids]
        ;[next[from], next[to]] = [next[to], next[from]]
        onChange({ kind: 'order', itemIds: next })
      }
      return (
        <ol className="order-list">
          {ids.map((id, idx) => {
            const item = prompt.items.find((i) => i.id === id)!
            return (
              <li key={id} className="order-item">
                <span className="order-item__rank">{idx + 1}.</span>
                <strong>{item.label}</strong>
                {item.cards && <CardRow cards={item.cards} size="sm" label={item.label} />}
                <span className="order-item__buttons">
                  <button type="button" className="btn btn--small" disabled={idx === 0} onClick={() => move(idx, idx - 1)} aria-label={`${item.label} ${train.orderUp}`}>
                    ↑
                  </button>
                  <button type="button" className="btn btn--small" disabled={idx === ids.length - 1} onClick={() => move(idx, idx + 1)} aria-label={`${item.label} ${train.orderDown}`}>
                    ↓
                  </button>
                </span>
              </li>
            )
          })}
        </ol>
      )
    }
    case 'numeric':
      return <NumericInput unit={prompt.unit} key={prompt.id} onChange={onChange} />
    case 'decision':
      return <DecisionInput prompt={prompt} value={value} onChange={onChange} />
  }
}

function NumericInput({ unit, onChange }: { unit?: string; onChange: Props['onChange'] }) {
  const [text, setText] = useState('')
  return (
    <label className="row numeric">
      <span className="sr-only">{train.numericLabel}</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-label={train.numericLabel}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value.replace(',', '.').replace('%', '').trim())
          onChange(e.target.value.trim() !== '' && Number.isFinite(n) ? { kind: 'numeric', value: n } : undefined)
        }}
      />
      {unit && <span>{unit}</span>}
    </label>
  )
}

function DecisionInput({ prompt, onChange }: { prompt: Extract<QuestionPrompt, { kind: 'decision' }>; value: AnswerValue | undefined; onChange: Props['onChange'] }) {
  const [action, setAction] = useState<PokerAction>()
  const [amountText, setAmountText] = useState('')
  const sized = action === 'bet' || action === 'raise'
  const amount = amountText.trim() === '' ? undefined : Number(amountText)
  const error = sized && amount !== undefined ? validateAmount(prompt.table, action, amount) : null

  // The size is optional, but an entered size must be valid – otherwise there is no answer to lock.
  function emit(a: PokerAction, text: string) {
    const amt = text.trim() === '' ? undefined : Number(text)
    if (a !== 'bet' && a !== 'raise') return onChange({ kind: 'decision', action: a })
    if (amt === undefined) return onChange({ kind: 'decision', action: a })
    onChange(validateAmount(prompt.table, a, amt) === null ? { kind: 'decision', action: a, amount: amt } : undefined)
  }

  return (
    <div className="stack">
      <div className="choices choices--actions" role="radiogroup" aria-label="Aktion">
        {prompt.legalActions.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={action === a}
            className={`choice ${action === a ? 'choice--on' : ''}`}
            onClick={() => {
              setAction(a)
              emit(a, amountText)
            }}
          >
            <strong>{ACTION_LABELS[a].en}</strong> <span className="muted">– {ACTION_LABELS[a].de}</span>
          </button>
        ))}
      </div>
      {sized && (
        <label className="stack">
          <span>{train.amount}</span>
          <input
            inputMode="numeric"
            value={amountText}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setAmountText(e.target.value)
              emit(action, e.target.value)
            }}
            aria-describedby="amount-help"
          />
          <span id="amount-help" className={`small ${error ? 'error-text' : 'muted'}`} role={error ? 'alert' : undefined}>
            {error ?? train.amountHelp}
          </span>
        </label>
      )}
    </div>
  )
}
