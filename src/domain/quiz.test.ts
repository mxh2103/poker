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

  it('refuses to reveal with an answer for another question', () => {
    expect(() => reveal(objective, lock('q2', { kind: 'numeric', value: 14 }))).toThrow()
  })

  it('the public prompt carries no solution data', () => {
    const json = JSON.stringify(objective.prompt)
    expect(json).not.toContain('14.3')
    expect(json).not.toContain('accepted')
  })
})
