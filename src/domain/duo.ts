import { cardIndex } from './cards'
import { isPositive } from './learning'
import type { Profile } from './profile'
import { reveal, type Verdict, type AnswerValue, type Confidence, type Feedback, type Question, type QuestionPrompt } from './quiz'
import type { ExerciseRef } from './exercises'

/**
 * Duo session state machine (one computer, optional projector window).
 *
 * The private window owns the full state. The projector only ever receives
 * `toPublicState(state)`, which is built field by field: before both players
 * have locked, it contains the question and "has answered: yes/no" – nothing else.
 */

export type DisplayMode = 'extended' | 'mirrored'

export interface DuoPlayer {
  profileId: string
  name: string
  color: string
}

export interface DuoAnswer {
  answer: AnswerValue
  confidence?: Confidence
  rationale?: string
  lockedAt: string
}

export type DuoPhase =
  | 'handover' // neutral screen before the next private answer
  | 'answer' // the current player answers privately
  | 'compare' // both locked: answers visible, discussion, optional revision
  | 'revealed' // solution shown

export interface DuoItem {
  ref: ExerciseRef
  /** Index 0/1 of who answers first; alternates per exercise. */
  firstPlayer: 0 | 1
  answers: [DuoAnswer | undefined, DuoAnswer | undefined]
  revised: [DuoAnswer | undefined, DuoAnswer | undefined]
}

export interface DuoState {
  id: string
  mode: DisplayMode
  players: [DuoPlayer, DuoPlayer]
  title: string
  items: DuoItem[]
  index: number
  phase: DuoPhase
  /** Who is (or is about to be) answering privately. */
  turn: 0 | 1
  finished: boolean
}

export function newDuoState(players: [Profile, Profile], refs: ExerciseRef[], mode: DisplayMode, title: string, now = new Date()): DuoState {
  if (players[0].id === players[1].id) throw new Error('Duo braucht zwei verschiedene Profile')
  return {
    id: `duo-${now.getTime()}`,
    mode,
    players: players.map((p) => ({ profileId: p.id, name: p.name, color: p.color })) as [DuoPlayer, DuoPlayer],
    title,
    items: refs.map((ref, i) => ({ ref, firstPlayer: (i % 2) as 0 | 1, answers: [undefined, undefined], revised: [undefined, undefined] })),
    index: 0,
    phase: 'handover',
    turn: 0,
    finished: refs.length === 0,
  }
}

export function currentItem(s: DuoState): DuoItem | undefined {
  return s.items[s.index]
}

function setItem(s: DuoState, item: DuoItem): DuoState {
  const items = [...s.items]
  items[s.index] = item
  return { ...s, items }
}

/** The handover screen was confirmed: the current player starts answering. */
export function startAnswer(s: DuoState): DuoState {
  if (s.phase !== 'handover') throw new Error('Falsche Phase')
  return { ...s, phase: 'answer' }
}

/** Locks the current player's answer. After the second lock, both answers become visible. */
export function lockAnswer(s: DuoState, a: DuoAnswer): DuoState {
  const item = currentItem(s)
  if (s.phase !== 'answer' || !item) throw new Error('Falsche Phase')
  if (item.answers[s.turn]) throw new Error('Schon beantwortet')
  const answers = [...item.answers] as DuoItem['answers']
  answers[s.turn] = a
  const next = setItem(s, { ...item, answers })
  const other = (1 - s.turn) as 0 | 1
  return answers[other] ? { ...next, phase: 'compare' } : { ...next, phase: 'handover', turn: other }
}

/** After the discussion, a player may lock a second decision. The original stays. */
export function reviseAnswer(s: DuoState, player: 0 | 1, a: DuoAnswer): DuoState {
  const item = currentItem(s)
  if (s.phase !== 'compare' || !item) throw new Error('Falsche Phase')
  const revised = [...item.revised] as DuoItem['revised']
  revised[player] = a
  return setItem(s, { ...item, revised })
}

export function revealSolution(s: DuoState): DuoState {
  if (s.phase !== 'compare') throw new Error('Falsche Phase')
  return { ...s, phase: 'revealed' }
}

export function nextItem(s: DuoState): DuoState {
  if (s.phase !== 'revealed') throw new Error('Falsche Phase')
  const index = s.index + 1
  if (index >= s.items.length) return { ...s, index, finished: true }
  return { ...s, index, phase: 'handover', turn: s.items[index].firstPlayer }
}

/** Do the two original answers say the same thing? */
export function sameDecision(a: AnswerValue, b: AnswerValue): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))
}

/** Card picks are sets (click order does not matter); orderings stay ordered. */
function normalize(a: AnswerValue): AnswerValue {
  if (a.kind !== 'pick-cards') return a
  return { kind: 'pick-cards', cards: [...a.cards].sort((x, y) => cardIndex(x) - cardIndex(y)) }
}

export function feedbackFor(question: Question, s: DuoState, player: 0 | 1, which: 'answers' | 'revised'): Feedback | undefined {
  const item = currentItem(s)
  const a = item?.[which][player]
  if (!item || !a) return undefined
  return reveal(question, {
    questionId: question.prompt.id,
    profileId: s.players[player].profileId,
    answer: a.answer,
    confidence: a.confidence,
    attempt: which === 'answers' ? 1 : 2,
    lockedAt: a.lockedAt,
  })
}

// ---------- Public (projector) view ----------

export interface PublicPlayer {
  name: string
  color: string
  status: 'waiting' | 'answering' | 'locked'
}

export interface PublicAnswer {
  answer: AnswerValue
  confidence?: Confidence
  rationale?: string
  revised?: AnswerValue
}

export interface PublicState {
  title: string
  mode: DisplayMode
  progress: { index: number; total: number }
  phase: DuoPhase | 'finished'
  players: [PublicPlayer, PublicPlayer]
  prompt?: QuestionPrompt
  /** Only present once both players have locked. */
  answers?: [PublicAnswer, PublicAnswer]
  agree?: boolean
  /** Only present after the reveal. */
  feedback?: { verdicts: [Verdict, Verdict]; solution: Feedback['solution'] }
}

/**
 * Builds what the projector may show. Never spreads private objects: every
 * field is picked explicitly, and answers are only included after both locks.
 */
export function toPublicState(s: DuoState, question: Question | undefined): PublicState {
  const item = currentItem(s)
  const both = !!item?.answers[0] && !!item?.answers[1]
  const status = (p: 0 | 1): PublicPlayer['status'] =>
    item?.answers[p] ? 'locked' : s.phase === 'answer' && s.turn === p ? 'answering' : 'waiting'
  const pub = (p: 0 | 1): PublicAnswer => {
    const a = item!.answers[p]!
    return { answer: a.answer, confidence: a.confidence, rationale: a.rationale, revised: item!.revised[p]?.answer }
  }
  const base: PublicState = {
    title: s.title,
    mode: s.mode,
    progress: { index: Math.min(s.index, s.items.length), total: s.items.length },
    phase: s.finished ? 'finished' : s.phase,
    players: [0, 1].map((p) => ({ name: s.players[p].name, color: s.players[p].color, status: status(p as 0 | 1) })) as [PublicPlayer, PublicPlayer],
    prompt: s.finished ? undefined : question?.prompt,
  }
  if (!both || s.finished) return base
  const withAnswers: PublicState = { ...base, answers: [pub(0), pub(1)], agree: sameDecision(item!.answers[0]!.answer, item!.answers[1]!.answer) }
  if (s.phase !== 'revealed' || !question) return withAnswers
  const verdict = (p: 0 | 1) => (feedbackFor(question, s, p, item!.revised[p] ? 'revised' : 'answers')!.verdict)
  return { ...withAnswers, feedback: { verdicts: [verdict(0), verdict(1)], solution: question.solution } }
}

export interface DuoResult {
  name: string
  firstTryOk: number
  answered: number
}

export function duoResults(s: DuoState, questions: (ref: ExerciseRef) => Question): [DuoResult, DuoResult] {
  return [0, 1].map((p) => {
    let ok = 0
    let answered = 0
    for (const item of s.items) {
      const a = item.answers[p as 0 | 1]
      if (!a) continue
      answered++
      const q = questions(item.ref)
      const fb = reveal(q, { questionId: q.prompt.id, profileId: '', answer: a.answer, attempt: 1, lockedAt: a.lockedAt })
      if (isPositive(fb.verdict)) ok++
    }
    return { name: s.players[p as 0 | 1].name, firstTryOk: ok, answered }
  }) as [DuoResult, DuoResult]
}
