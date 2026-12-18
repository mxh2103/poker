import { describe, expect, it } from 'vitest'
import { parseQuestionId } from './exercises'
import { planSession, recordAnswer, summarize, weakGenerators, type ItemResult } from './learning'
import { newProfile, type AnswerRecord } from './profile'
import { createRng } from './rng'

const seq = () => {
  const rng = createRng(42)
  return () => Math.floor(rng() * 0xffffffff)
}

const rec = (questionId: string, verdict: AnswerRecord['verdict'], answeredAt: string, attempt: 1 | 2 = 1): AnswerRecord => ({
  questionId,
  topic: 'handrangfolge',
  attempt,
  verdict,
  answeredAt,
  mode: 'solo',
  mistakeTag: parseQuestionId(questionId)?.gen,
})

describe('progress bookkeeping', () => {
  it('counts first attempts, and schedules review sooner after a mistake', () => {
    let p = newProfile('Anna')
    p = recordAnswer(p, rec('compare-hands:1', 'incorrect', '2026-12-18T10:00:00.000Z'))
    expect(p.progress.topics.handrangfolge).toMatchObject({ answered: 1, correctFirstTry: 0, dueAt: '2026-12-18T10:00:00.000Z' })
    p = recordAnswer(p, rec('compare-hands:1', 'correct', '2026-12-18T10:01:00.000Z', 2))
    expect(p.progress.topics.handrangfolge!.answered).toBe(1)
    p = recordAnswer(p, rec('best-five:2', 'correct', '2026-12-18T10:02:00.000Z'))
    p = recordAnswer(p, rec('best-five:3', 'correct', '2026-12-18T10:03:00.000Z'))
    expect(p.progress.topics.handrangfolge).toMatchObject({ answered: 3, correctFirstTry: 2, dueAt: '2026-12-20T10:03:00.000Z' })
    expect(p.progress.history).toHaveLength(4)
  })

  it('ignores the exact same answer recorded twice (e.g. a double click)', () => {
    let p = newProfile('Anna')
    const r = rec('compare-hands:1', 'incorrect', '2026-12-18T10:00:00.000Z')
    p = recordAnswer(recordAnswer(p, r), r)
    expect(p.progress.history).toHaveLength(1)
    expect(p.progress.topics.handrangfolge!.answered).toBe(1)
  })

  it('marks an exercise type as weak until it is answered right on the first try', () => {
    let p = newProfile('Ben')
    p = recordAnswer(p, rec('compare-hands:1', 'incorrect', '2026-12-18T10:00:00.000Z'))
    expect(weakGenerators(p)).toEqual(['compare-hands'])
    p = recordAnswer(p, rec('compare-hands:5', 'correct', '2026-12-19T10:00:00.000Z'))
    expect(weakGenerators(p)).toEqual([])
  })
})

describe('daily session plan', () => {
  it('starts a new person with the first topic, then decisions – no review yet', () => {
    const plan = planSession(newProfile('Anna'), new Date('2026-12-18T10:00:00Z'), seq())
    expect(plan.topic).toBe('spielablauf')
    expect(plan.items.filter((i) => i.block === 'review')).toHaveLength(0)
    expect(plan.items.filter((i) => i.block === 'new')).toHaveLength(5)
    expect(plan.items.filter((i) => i.block === 'decisions')).toHaveLength(3)
  })

  it('repeats a mistake with a new seed (new cards) and moves on to the next topic', () => {
    let p = newProfile('Anna')
    p = recordAnswer(p, { ...rec('rules-ablauf:1', 'correct', '2026-12-18T10:00:00.000Z'), topic: 'spielablauf' })
    p = recordAnswer(p, rec('compare-hands:12345', 'incorrect', '2026-12-18T10:05:00.000Z'))
    const plan = planSession(p, new Date('2026-12-19T10:00:00Z'), seq())
    const review = plan.items.filter((i) => i.block === 'review')
    expect(review[0].ref.gen).toBe('compare-hands')
    expect(review[0].ref.seed).not.toBe(12345)
    // Hand ranking was already touched (and is now in review), so the plan moves on.
    expect(plan.topic).toBe('starthaende')
  })

  it('summarises gaps and a concrete next exercise, not just a score', () => {
    const p = newProfile('Anna')
    const results: ItemResult[] = [
      { questionId: 'compare-hands:1', gen: 'compare-hands', topic: 'handrangfolge', firstVerdict: 'incorrect', finalVerdict: 'correct', attempts: 2 },
      { questionId: 'best-five:1', gen: 'best-five', topic: 'handrangfolge', firstVerdict: 'correct', finalVerdict: 'correct', attempts: 1 },
    ]
    const s = summarize(p, results)
    expect(s).toMatchObject({ answered: 2, firstTryOk: 1, gaps: [{ gen: 'compare-hands', topic: 'handrangfolge' }], next: { kind: 'repeat', gen: 'compare-hands' } })
  })
})
