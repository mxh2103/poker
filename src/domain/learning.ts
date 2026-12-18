import { generatorsFor, getGenerator, GENERATORS, parseQuestionId, type ExerciseRef } from './exercises'
import type { AnswerRecord, Profile, TopicStats } from './profile'
import { TOPICS, type TopicId, type Verdict } from './quiz'
import { randomSeed, shuffle, createRng } from './rng'

/**
 * Learning loop logic: progress bookkeeping, spaced review and the daily
 * 30-minute session plan. Pure functions over a Profile; storage is elsewhere.
 */

export const isPositive = (v: Verdict) => v === 'correct' || v === 'defensible'

/** Days until a topic comes back after 1, 2, 3 … correct first attempts in a row. */
const INTERVAL_DAYS = [1, 2, 4, 7, 14]
const DAY = 24 * 60 * 60 * 1000

/** Topics of the daily plan that introduce something new (the last two are mixes). */
export const NEW_TOPICS: TopicId[] = TOPICS.filter((t) => t !== 'generalprobe' && t !== 'wiederholung')

function firstAttempts(history: AnswerRecord[]): AnswerRecord[] {
  return history.filter((r) => r.attempt === 1)
}

/** Appends an answer and updates topic statistics and the next review date. Recording the same answer twice is a no-op. */
export function recordAnswer(profile: Profile, record: AnswerRecord): Profile {
  // Idempotent: the same lock (question, attempt, time) is never counted twice, e.g. after a double click.
  if (
    profile.progress.history.some(
      (r) => r.questionId === record.questionId && r.attempt === record.attempt && r.answeredAt === record.answeredAt && r.mode === record.mode,
    )
  ) {
    return profile
  }
  const history = [...profile.progress.history, record]
  const prev: TopicStats | undefined = profile.progress.topics[record.topic]
  let stats: TopicStats
  if (record.attempt === 1) {
    const ok = isPositive(record.verdict)
    let streak = 0
    for (const r of firstAttempts(history).filter((h) => h.topic === record.topic).reverse()) {
      if (!isPositive(r.verdict)) break
      streak++
    }
    const at = new Date(record.answeredAt).getTime()
    stats = {
      answered: (prev?.answered ?? 0) + 1,
      correctFirstTry: (prev?.correctFirstTry ?? 0) + (ok ? 1 : 0),
      lastPracticed: record.answeredAt,
      dueAt: ok
        ? new Date(at + INTERVAL_DAYS[Math.min(streak, INTERVAL_DAYS.length) - 1] * DAY).toISOString()
        : record.answeredAt,
    }
  } else {
    stats = { ...(prev ?? { answered: 0, correctFirstTry: 0 }), lastPracticed: record.answeredAt }
  }
  return {
    ...profile,
    progress: { history, topics: { ...profile.progress.topics, [record.topic]: stats } },
  }
}

/**
 * Exercise types whose most recent first attempt went wrong, newest first.
 * Repeating them later uses a new seed, so the cards and answer order change.
 */
export function weakGenerators(profile: Profile): string[] {
  const latest = new Map<string, AnswerRecord>()
  for (const r of firstAttempts(profile.progress.history)) {
    const gen = r.mistakeTag ?? parseQuestionId(r.questionId)?.gen
    if (gen && getGenerator(gen)) latest.set(gen, r)
  }
  return [...latest.entries()]
    .filter(([, r]) => !isPositive(r.verdict))
    .sort((a, b) => b[1].answeredAt.localeCompare(a[1].answeredAt))
    .map(([gen]) => gen)
}

export function dueTopics(profile: Profile, now: Date): TopicId[] {
  return (Object.entries(profile.progress.topics) as [TopicId, TopicStats][])
    .filter(([, s]) => s.dueAt !== undefined && new Date(s.dueAt) <= now)
    .sort((a, b) => a[1].dueAt!.localeCompare(b[1].dueAt!))
    .map(([t]) => t)
}

/** Next topic of the daily plan the person has not practised yet; afterwards the weakest one. */
export function nextNewTopic(profile: Profile): TopicId {
  const fresh = NEW_TOPICS.find((t) => !profile.progress.topics[t])
  if (fresh) return fresh
  const rate = (t: TopicId) => {
    const s = profile.progress.topics[t]!
    return s.answered === 0 ? 0 : s.correctFirstTry / s.answered
  }
  return [...NEW_TOPICS].sort((a, b) => rate(a) - rate(b))[0]
}

export type BlockKind = 'review' | 'new' | 'decisions'

export interface SessionItem {
  ref: ExerciseRef
  block: BlockKind
}

export interface SessionPlan {
  id: string
  createdAt: string
  /** What kind of training this is; shown when resuming. */
  kind: 'daily' | 'academy' | 'decisions'
  /** The new topic of the day. */
  topic: TopicId
  items: SessionItem[]
}

export interface ItemResult {
  questionId: string
  gen: string
  topic: TopicId
  firstVerdict: Verdict
  finalVerdict: Verdict
  attempts: 1 | 2
}

export interface SessionState {
  plan: SessionPlan
  results: ItemResult[]
}

type SeedFn = () => number

/** Round-robin over generators, each with a fresh seed. */
function roundRobin(gens: string[], count: number, seed: SeedFn): ExerciseRef[] {
  if (gens.length === 0) return []
  return Array.from({ length: count }, (_, i) => ({ gen: gens[i % gens.length], seed: seed() }))
}

/** A focused drill for one topic (Academy topic view). */
export function topicDrill(topic: TopicId, count = 5, seed: SeedFn = randomSeed): ExerciseRef[] {
  const gens =
    topic === 'generalprobe' || topic === 'wiederholung'
      ? shuffle(GENERATORS.map((g) => g.id), createRng(seed()))
      : generatorsFor(topic).map((g) => g.id)
  return roundRobin(gens, count, seed)
}

/** Decision Trainer scenarios, those not seen recently first. */
export function decisionDrill(profile: Profile, count = 5, seed: SeedFn = randomSeed, prefer?: TopicId): ExerciseRef[] {
  const lastSeen = new Map<string, string>()
  for (const r of profile.progress.history) {
    const gen = parseQuestionId(r.questionId)?.gen
    if (gen) lastSeen.set(gen, r.answeredAt)
  }
  const gens = shuffle(
    GENERATORS.filter((g) => g.module === 'decisions'),
    createRng(seed()),
  ).sort((a, b) => {
    const pa = prefer && a.topic === prefer ? 0 : 1
    const pb = prefer && b.topic === prefer ? 0 : 1
    return pa - pb || (lastSeen.get(a.id) ?? '').localeCompare(lastSeen.get(b.id) ?? '')
  })
  return gens.slice(0, count).map((g) => ({ gen: g.id, seed: seed() }))
}

/**
 * The daily session (about 30 minutes, no timer):
 * short review of weak spots → new topic → decisions → summary.
 */
export function planSession(profile: Profile, now = new Date(), seed: SeedFn = randomSeed): SessionPlan {
  const review: string[] = []
  for (const gen of weakGenerators(profile)) if (review.length < 3) review.push(gen)
  for (const topic of dueTopics(profile, now)) {
    if (review.length >= 4) break
    const candidates = generatorsFor(topic).map((g) => g.id).filter((g) => !review.includes(g))
    if (candidates.length) review.push(candidates[Math.floor(createRng(seed())() * candidates.length)])
  }

  const topic = nextNewTopic(profile)
  const academy = generatorsFor(topic, 'academy').map((g) => g.id)
  const newGens = academy.length ? academy : generatorsFor(topic).map((g) => g.id)

  const items: SessionItem[] = [
    ...review.map((gen) => ({ ref: { gen, seed: seed() }, block: 'review' as const })),
    ...roundRobin(newGens, 5, seed).map((ref) => ({ ref, block: 'new' as const })),
    ...decisionDrill(profile, 3, seed, topic).map((ref) => ({ ref, block: 'decisions' as const })),
  ]
  return { id: `s-${now.getTime()}-${seed() % 10000}`, createdAt: now.toISOString(), kind: 'daily', topic, items }
}

export interface SessionSummary {
  answered: number
  firstTryOk: number
  /** Exercise types that went wrong on the first try, with their topic. */
  gaps: { gen: string; topic: TopicId }[]
  /** Topics that are due again within a day. */
  reviewTopics: TopicId[]
  /** Concrete next exercise. */
  next: { kind: 'repeat'; gen: string; topic: TopicId } | { kind: 'topic'; topic: TopicId }
}

export function summarize(profile: Profile, results: ItemResult[], now = new Date()): SessionSummary {
  const gaps: SessionSummary['gaps'] = []
  for (const r of results) {
    if (!isPositive(r.firstVerdict) && !gaps.some((g) => g.gen === r.gen)) gaps.push({ gen: r.gen, topic: r.topic })
  }
  const soon = new Date(now.getTime() + DAY)
  const reviewTopics = dueTopics(profile, soon)
  const next: SessionSummary['next'] = gaps.length
    ? { kind: 'repeat', gen: gaps[0].gen, topic: gaps[0].topic }
    : { kind: 'topic', topic: nextNewTopic(profile) }
  return {
    answered: results.length,
    firstTryOk: results.filter((r) => isPositive(r.firstVerdict)).length,
    gaps,
    reviewTopics,
    next,
  }
}

/** A plan for a focused round (Academy topic, Decision Trainer, follow-up exercise). */
export function makePlan(kind: SessionPlan['kind'], topic: SessionPlan['topic'], refs: ExerciseRef[]): SessionPlan {
  const now = new Date()
  return {
    id: `s-${now.getTime()}`,
    createdAt: now.toISOString(),
    kind,
    topic,
    items: refs.map((ref) => ({ ref, block: kind === 'decisions' ? 'decisions' : 'new' })),
  }
}
