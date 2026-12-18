import type { AnswerValue, QuestionPrompt } from '../domain/quiz'
import { cardsText } from '../domain/exercises/text'
import { ACTION_LABELS } from '../i18n/de'

/** Human-readable German text for an answer, in the context of its prompt. */
export function formatAnswer(prompt: QuestionPrompt, a: AnswerValue): string {
  switch (a.kind) {
    case 'single-choice':
      return prompt.kind === 'single-choice' ? (prompt.options.find((o) => o.id === a.optionId)?.label ?? a.optionId) : a.optionId
    case 'pick-cards':
      return cardsText(a.cards)
    case 'order':
      return prompt.kind === 'order'
        ? a.itemIds.map((id) => prompt.items.find((i) => i.id === id)?.label ?? id).join(' > ')
        : a.itemIds.join(' > ')
    case 'numeric': {
      const unit = prompt.kind === 'numeric' && prompt.unit ? ` ${prompt.unit}` : ''
      return `${a.value.toLocaleString('de-DE')}${unit}`
    }
    case 'decision': {
      const l = ACTION_LABELS[a.action]
      return `${l.en} (${l.de})${a.amount !== undefined ? ` auf ${a.amount}` : ''}`
    }
  }
}

/** Default answer for kinds that always have a value (order starts as shown). */
export function initialAnswer(prompt: QuestionPrompt): AnswerValue | undefined {
  return prompt.kind === 'order' ? { kind: 'order', itemIds: prompt.items.map((i) => i.id) } : undefined
}
