import { describe, expect, it } from 'vitest'
import { lockAnswer, newDuoState, nextItem, revealSolution, reviseAnswer, sameDecision, startAnswer, toPublicState, type DuoAnswer } from './duo'
import { createQuestion } from './exercises'
import { newProfile } from './profile'

const anna = newProfile('Anna')
const ben = newProfile('Ben')
const refs = [
  { gen: 'pot-odds-call', seed: 1 },
  { gen: 'pot-odds-call', seed: 2 },
]
const q = (i: number) => createQuestion(refs[i])
const answer = (optionId: string, rationale: string): DuoAnswer => ({
  answer: { kind: 'single-choice', optionId },
  confidence: 'sicher',
  rationale,
  lockedAt: '2026-12-18T10:00:00.000Z',
})

describe('Duo state machine and the public/private boundary', () => {
  it('shows nothing private on the projector until both have locked', () => {
    let s = newDuoState([anna, ben], refs, 'extended', 'Test')
    expect(toPublicState(s, q(0)).players.map((p) => p.status)).toEqual(['waiting', 'waiting'])
    s = startAnswer(s)
    expect(toPublicState(s, q(0)).players[0].status).toBe('answering')
    s = lockAnswer(s, answer('fold', 'GEHEIM-ANNA'))
    expect(s.phase).toBe('handover')
    expect(s.turn).toBe(1)
    const pub = toPublicState(s, q(0))
    const json = JSON.stringify(pub)
    expect(pub.answers).toBeUndefined()
    expect(pub.feedback).toBeUndefined()
    expect(json).not.toContain('GEHEIM-ANNA')
    expect(json).not.toContain('sicher')
    expect(json).not.toContain(q(0).solution.explanation)
    expect(pub.players[0].status).toBe('locked')

    s = lockAnswer(startAnswer(s), answer('call', 'GEHEIM-BEN'))
    expect(s.phase).toBe('compare')
    const both = toPublicState(s, q(0))
    expect(both.answers?.map((a) => a.rationale)).toEqual(['GEHEIM-ANNA', 'GEHEIM-BEN'])
    expect(both.agree).toBe(false)
    // Discussion first: still no solution on the projector.
    expect(both.feedback).toBeUndefined()
    expect(JSON.stringify(both)).not.toContain(q(0).solution.explanation)
  })

  it('keeps the original answer when someone changes their mind, then reveals for both', () => {
    let s = newDuoState([anna, ben], refs, 'mirrored', 'Test')
    s = lockAnswer(startAnswer(s), answer('fold', ''))
    s = lockAnswer(startAnswer(s), answer('call', ''))
    s = reviseAnswer(s, 0, { answer: { kind: 'single-choice', optionId: 'call' }, lockedAt: '2026-12-18T10:05:00.000Z' })
    expect(s.items[0].answers[0]?.answer).toEqual({ kind: 'single-choice', optionId: 'fold' })
    s = revealSolution(s)
    const pub = toPublicState(s, q(0))
    expect(pub.answers?.[0].revised).toEqual({ kind: 'single-choice', optionId: 'call' })
    expect(pub.feedback?.solution.explanation).toBe(q(0).solution.explanation)
  })

  it('alternates who answers first, and refuses answering twice', () => {
    let s = newDuoState([anna, ben], refs, 'extended', 'Test')
    s = startAnswer(s)
    const locked = lockAnswer(s, answer('fold', ''))
    expect(() => lockAnswer({ ...locked, phase: 'answer', turn: 0 }, answer('call', ''))).toThrow()
    s = lockAnswer(startAnswer(locked), answer('call', ''))
    s = nextItem(revealSolution(s))
    expect(s.turn).toBe(1)
    expect(s.phase).toBe('handover')
    expect(() => newDuoState([anna, anna], refs, 'extended', 'x')).toThrow()
  })

  it('treats the same picked cards in a different click order as agreement', () => {
    const c = createQuestion({ gen: 'best-five', seed: 4 })
    if (c.prompt.kind !== 'pick-cards') throw new Error('kind')
    const five = c.prompt.from.slice(0, 5)
    expect(sameDecision({ kind: 'pick-cards', cards: five }, { kind: 'pick-cards', cards: [...five].reverse() })).toBe(true)
    expect(sameDecision({ kind: 'order', itemIds: ['a', 'b'] }, { kind: 'order', itemIds: ['b', 'a'] })).toBe(false)
  })
})
