import type { Card } from './cards'

/**
 * Quiz data schema shared by Academy, Decision Trainer and (later) Duo/Review.
 *
 * The core contract is "think first, feedback second". It is enforced in the
 * types: a question is split into a public part (`QuestionPrompt`) that may be
 * shown — also on the projector — and a `QuestionSolution` that is only handed
 * out by `reveal()` once a `LockedAnswer` exists.
 */

/** Daily plan topics (section 5 of the requirements). */
export const TOPICS = [
  'spielablauf',
  'handrangfolge',
  'starthaende',
  'position',
  'aktionen',
  'board',
  'outs',
  'wahrscheinlichkeiten',
  'pot-odds',
  'gegner',
  'value-bluff',
  'fehler',
  'generalprobe',
  'wiederholung',
] as const
export type TopicId = (typeof TOPICS)[number]

export type Confidence = 'geraten' | 'eher-sicher' | 'sicher'
export type PokerAction = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all-in'

/** Objective = rules/math, graded right/wrong. Strategy = heuristic, several defensible answers. */
export type Grading = 'objective' | 'strategy'

interface PromptBase {
  id: string
  topic: TopicId
  grading: Grading
  /** German question text. */
  text: string
  /** Seed used to generate the cards, so the exact exercise can be re-created. */
  seed?: number
  /** Cards visible to the learner. Never contains hidden opponent cards or later streets. */
  visibleCards?: { hole?: Card[]; board?: Card[] }
  /** Other complete hands that are public to everyone (e.g. "Spieler A" vs "Spieler B"). */
  hands?: { label: string; cards: Card[] }[]
}

export type QuestionPrompt =
  | (PromptBase & { kind: 'single-choice'; options: { id: string; label: string }[] })
  | (PromptBase & { kind: 'pick-cards'; from: Card[]; pickCount: number })
  | (PromptBase & { kind: 'order'; items: { id: string; label: string; cards?: Card[] }[] })
  | (PromptBase & { kind: 'numeric'; unit?: '%' | 'Chips' | 'Outs' })
  | (PromptBase & { kind: 'decision'; legalActions: PokerAction[]; table: TableSnapshot })

export type QuestionKind = QuestionPrompt['kind']

/** What the learner can see at the table at decision time. */
export interface TableSnapshot {
  players: {
    seat: number
    name: string
    position: 'BTN' | 'SB' | 'BB' | 'UTG'
    stack: number
    committed: number
    folded: boolean
    /** The stack is not known (imported log); show "?" instead of the number. */
    stackUnknown?: boolean
  }[]
  heroSeat: number
  blinds: { small: number; big: number }
  /** Everything in the middle, including bets already made on this street. */
  pot: number
  toCall: number
  street?: 'preflop' | 'flop' | 'turn' | 'river'
  /** What happened so far in this hand, in plain German, e.g. "UTG erhöht auf 6". */
  history?: string[]
  /** Amount to match, if it differs from the largest committed amount (short big blind). */
  facingBet?: number
  /** Size of the last full bet/raise, if known from the hand's history. */
  lastRaise?: number
  /** After a short all-in: the hero already acted and may only call or fold. */
  raiseClosed?: boolean
}

export type AnswerValue =
  | { kind: 'single-choice'; optionId: string }
  | { kind: 'pick-cards'; cards: Card[] }
  | { kind: 'order'; itemIds: string[] }
  | { kind: 'numeric'; value: number }
  | { kind: 'decision'; action: PokerAction; amount?: number }

export interface QuestionSolution {
  /** Objective: exactly the correct answer. Strategy: all defensible answers. */
  accepted: AnswerValue[]
  /** Tolerance for numeric answers and bet sizes (absolute, in the prompt's unit / chips). */
  tolerance?: number
  /** Optional nudge shown after a wrong first attempt, before the explanation. */
  hint?: string
  explanation: string
  /** Strategy feedback must state its viewpoint and assumptions. */
  assumptions?: string[]
  /** Short rule of thumb to remember. */
  takeaway?: string
  /** Strategy: other reasonable lines and why (not) to take them. */
  alternatives?: { label: string; note: string }[]
  /** Step-by-step calculation, if there is one. */
  math?: string[]
}

export interface Question {
  prompt: QuestionPrompt
  solution: QuestionSolution
}

/** An answer that has been committed. Only this unlocks feedback. */
export interface LockedAnswer {
  questionId: string
  profileId: string
  answer: AnswerValue
  confidence?: Confidence
  rationale?: string
  attempt: 1 | 2
  lockedAt: string
}

export type Verdict = 'correct' | 'incorrect' | 'defensible' | 'questionable'

export interface Feedback {
  verdict: Verdict
  solution: QuestionSolution
}

function sameAnswer(a: AnswerValue, b: AnswerValue, tolerance = 0): boolean {
  switch (a.kind) {
    case 'single-choice':
      return b.kind === a.kind && a.optionId === b.optionId
    case 'numeric':
      return b.kind === a.kind && Math.abs(a.value - b.value) <= tolerance
    case 'order':
      return b.kind === a.kind && a.itemIds.join('|') === b.itemIds.join('|')
    case 'pick-cards': {
      if (b.kind !== a.kind || a.cards.length !== b.cards.length) return false
      const key = (cs: Card[]) => cs.map((c) => `${c.rank}${c.suit}`).sort().join()
      return key(a.cards) === key(b.cards)
    }
    case 'decision':
      // `a` is the accepted answer: if it specifies a size, the given size must match (within tolerance).
      return (
        b.kind === a.kind &&
        a.action === b.action &&
        (a.amount === undefined || (b.amount !== undefined && Math.abs(a.amount - b.amount) <= tolerance))
      )
  }
}

/**
 * The only way to get at a solution. Requires a locked answer for this question.
 */
export function reveal(question: Question, locked: LockedAnswer): Feedback {
  if (locked.questionId !== question.prompt.id) {
    throw new Error('Antwort gehört nicht zu dieser Frage')
  }
  const { solution } = question
  const match = solution.accepted.some((acc) => sameAnswer(acc, locked.answer, solution.tolerance))
  const verdict: Verdict =
    question.prompt.grading === 'objective' ? (match ? 'correct' : 'incorrect') : match ? 'defensible' : 'questionable'
  return { verdict, solution }
}
