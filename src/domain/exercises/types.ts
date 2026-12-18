import type { Question, TopicId } from '../quiz'

/** A reproducible reference to one concrete exercise: generator + seed. */
export interface ExerciseRef {
  gen: string
  seed: number
}

export type ModuleId = 'academy' | 'decisions'

export interface Generator {
  id: string
  topic: TopicId
  module: ModuleId
  /** Short German label, shown in topic lists and in the session summary. */
  title: string
  create(seed: number): Question
}

export function questionId(ref: ExerciseRef): string {
  return `${ref.gen}:${ref.seed >>> 0}`
}

export function parseQuestionId(id: string): ExerciseRef | undefined {
  const m = /^([a-z0-9-]+):(\d+)$/.exec(id)
  return m ? { gen: m[1], seed: Number(m[2]) } : undefined
}
