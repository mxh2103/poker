import { describe, expect, it } from 'vitest'
import { reveal, type LockedAnswer, type Question } from './quiz'

const objective: Question = {
  prompt: {
    id: 'q1',
    topic: 'pot-odds',
    grading: 'objective',
    kind: 'numeric',
    unit: '%',
    text: 'Pot 100, Gegner setzt 20. Wie viel Equity brauchst du für den Call?',
  },
  solution: { accepted: [{ kind: 'numeric', value: 14.3 }], tolerance: 0.5, explanation: '20 / 140 ≈ 14,3 %' },
}

const strategy: Question = {
  prompt: {
    id: 'q2',
    topic: 'position',
    grading: 'strategy',
    kind: 'single-choice',
    text: 'Was machst du?',
    options: [
      { id: 'fold', label: 'Fold' },
      { id: 'call', label: 'Call' },
      { id: 'raise', label: 'Raise' },
    ],
  },
  solution: {
    accepted: [
      { kind: 'single-choice', optionId: 'call' },
      { kind: 'single-choice', optionId: 'raise' },
    ],
    explanation: '…',
    assumptions: ['Gegner spielen eher passiv'],
  },
}

const lock = (questionId: string, answer: LockedAnswer['answer']): LockedAnswer => ({
  questionId,
  profileId: 'p',
  answer,
  attempt: 1,
  lockedAt: '2026-12-18T00:00:00Z',
})

describe('reveal', () => {
  it('grades objective answers with tolerance', () => {
    expect(reveal(objective, lock('q1', { kind: 'numeric', value: 14 })).verdict).toBe('correct')
    expect(reveal(objective, lock('q1', { kind: 'numeric', value: 20 })).verdict).toBe('incorrect')
  })

  it('allows several defensible answers for strategy questions', () => {
    expect(reveal(strategy, lock('q2', { kind: 'single-choice', optionId: 'raise' })).verdict).toBe('defensible')
    expect(reveal(strategy, lock('q2', { kind: 'single-choice', optionId: 'fold' })).verdict).toBe('questionable')
  })

  it('checks bet size only when the solution specifies one', () => {
    const table = { players: [], heroSeat: 0, blinds: { small: 1, big: 2 }, pot: 100, toCall: 0 }
    const sized: Question = {
      prompt: { id: 'q3', topic: 'value-bluff', grading: 'objective', kind: 'decision', text: '?', legalActions: ['check', 'bet'], table },
      solution: { accepted: [{ kind: 'decision', action: 'bet', amount: 50 }], tolerance: 5, explanation: '…' },
    }
    const bet = (amount?: number) => reveal(sized, lock('q3', { kind: 'decision', action: 'bet', amount })).verdict
    expect(bet(50)).toBe('correct')
    expect(bet(54)).toBe('correct')
    expect(bet(5000)).toBe('incorrect')
    expect(bet(undefined)).toBe('incorrect')

    const actionOnly: Question = { ...sized, solution: { accepted: [{ kind: 'decision', action: 'bet' }], explanation: '…' } }
    expect(reveal(actionOnly, lock('q3', { kind: 'decision', action: 'bet', amount: 5000 })).verdict).toBe('correct')
  })

  it('refuses to reveal with an answer for another question', () => {
    expect(() => reveal(objective, lock('q2', { kind: 'numeric', value: 14 }))).toThrow()
  })

  it('the public prompt carries no solution data', () => {
    const json = JSON.stringify(objective.prompt)
    expect(json).not.toContain('14.3')
    expect(json).not.toContain('accepted')
  })
})
