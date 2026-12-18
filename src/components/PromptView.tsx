import type { QuestionPrompt } from '../domain/quiz'
import { train } from '../i18n/de'
import { DecisionTable } from './DecisionTable'
import { CardRow } from './PlayingCard'

interface Props {
  prompt: QuestionPrompt
  /** Projector: also list the answer options (they are public, the choice is not). */
  publicChoices?: boolean
  heroLabel?: string
}

/** The public part of a question. Safe for the projector: it only ever sees a QuestionPrompt. */
export function PromptView({ prompt, publicChoices = false, heroLabel }: Props) {
  const hole = prompt.visibleCards?.hole
  const board = prompt.visibleCards?.board
  return (
    <div className="prompt">
      {prompt.kind === 'decision' ? (
        <>
          <DecisionTable table={prompt.table} hole={hole} board={board} heroLabel={heroLabel} />
          {prompt.table.history && prompt.table.history.length > 0 && (
            <div className="history">
              <h3>{train.table.history}</h3>
              <ul>
                {prompt.table.history.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        (board || hole || prompt.hands) && (
          <div className="felt">
            {board && board.length > 0 && (
              <>
                <h3 className="felt__label">Board</h3>
                <CardRow cards={board} size="lg" label="Board" />
              </>
            )}
            {prompt.hands?.map((h) => (
              <div key={h.label} className="felt__hand">
                <h3 className="felt__label">{h.label}</h3>
                <CardRow cards={h.cards} size="lg" label={h.label} />
              </div>
            ))}
            {hole && hole.length > 0 && (
              <>
                <h3 className="felt__label">Deine Karten</h3>
                <CardRow cards={hole} size="lg" label="Deine Karten" />
              </>
            )}
          </div>
        )
      )}
      <p className="prompt__text">{prompt.text}</p>
      {publicChoices && prompt.kind === 'single-choice' && (
        <ol className="public-options" type="A">
          {prompt.options.map((o) => (
            <li key={o.id}>{o.label}</li>
          ))}
        </ol>
      )}
      {publicChoices && prompt.kind === 'order' && (
        <div className="order-public">
          {prompt.items.map((i) => (
            <div key={i.id} className="order-item">
              <strong>{i.label}</strong>
              {i.cards && <CardRow cards={i.cards} size="sm" label={i.label} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
