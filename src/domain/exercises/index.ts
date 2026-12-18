import type { Question, TopicId } from '../quiz'
import { bankGenerators } from './banks'
import { decisionGenerators } from './decisions'
import { bestFive, compareHands, orderHands, recognizeHand } from './handRanking'
import { hitChance, outsCount, potOddsCall, potOddsEquity, potSize } from './math'
import { questionId, type ExerciseRef, type Generator } from './types'

export type { ExerciseRef, Generator, ModuleId } from './types'
export { parseQuestionId, questionId } from './types'

export const GENERATORS: Generator[] = [
  recognizeHand('recognize-hand', 'handrangfolge', 'Hand erkennen'),
  compareHands,
  bestFive,
  orderHands,
  recognizeHand('board-read', 'board', 'Board mitlesen'),
  outsCount,
  hitChance,
  potOddsEquity,
  potOddsCall,
  potSize,
  ...bankGenerators,
  ...decisionGenerators,
]

const BY_ID = new Map(GENERATORS.map((g) => [g.id, g]))

export function getGenerator(id: string): Generator | undefined {
  return BY_ID.get(id)
}

export function generatorsFor(topic: TopicId, module?: Generator['module']): Generator[] {
  return GENERATORS.filter((g) => g.topic === topic && (!module || g.module === module))
}

/** Re-creates the exact exercise for a reference. Throws for unknown generators. */
export function createQuestion(ref: ExerciseRef): Question {
  const gen = getGenerator(ref.gen)
  if (!gen) throw new Error(`Unbekannte Übung: ${ref.gen}`)
  const q = gen.create(ref.seed >>> 0)
  if (q.prompt.id !== questionId(ref)) throw new Error('Übung liefert falsche ID')
  return q
}
