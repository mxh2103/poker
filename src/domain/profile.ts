import type { Confidence, TopicId, Verdict } from './quiz'

export const PROFILE_SCHEMA_VERSION = 1

/** One learner. Everything lives locally on this device. */
export interface Profile {
  schemaVersion: typeof PROFILE_SCHEMA_VERSION
  id: string
  name: string
  /** Accent colour so two people are easy to tell apart on the projector. */
  color: string
  createdAt: string
  updatedAt: string
  progress: Progress
}

export interface Progress {
  /** Append-only answer history; basis for the error profile and spaced review. */
  history: AnswerRecord[]
  topics: Partial<Record<TopicId, TopicStats>>
}

export interface AnswerRecord {
  questionId: string
  topic: TopicId
  seed?: number
  attempt: 1 | 2
  verdict: Verdict
  confidence?: Confidence
  /** Error category for targeted repetition, e.g. "pot-odds", "kicker". */
  mistakeTag?: string
  answeredAt: string
  mode: 'solo' | 'duo'
}

export interface TopicStats {
  answered: number
  correctFirstTry: number
  lastPracticed: string
  /** Next time this topic should come back for review (spaced repetition). */
  dueAt?: string
}

export const PROFILE_COLORS = ['#f2b84b', '#6fc3df', '#e8837c', '#a9d18e'] as const

export function newProfile(name: string, color: string = PROFILE_COLORS[0], now = new Date()): Profile {
  const trimmed = name.trim()
  if (trimmed.length === 0) throw new Error('Name darf nicht leer sein')
  if (trimmed.length > 30) throw new Error('Name ist zu lang (max. 30 Zeichen)')
  const ts = now.toISOString()
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    name: trimmed,
    color,
    createdAt: ts,
    updatedAt: ts,
    progress: { history: [], topics: {} },
  }
}

/** Structural check for imported data. Never trust a file. */
export function isProfile(value: unknown): value is Profile {
  if (typeof value !== 'object' || value === null) return false
  const p = value as Record<string, unknown>
  const progress = p.progress as Record<string, unknown> | undefined
  return (
    p.schemaVersion === PROFILE_SCHEMA_VERSION &&
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 30 &&
    typeof p.color === 'string' &&
    typeof p.createdAt === 'string' &&
    typeof p.updatedAt === 'string' &&
    typeof progress === 'object' &&
    progress !== null &&
    Array.isArray(progress.history) &&
    typeof progress.topics === 'object' &&
    progress.topics !== null
  )
}
