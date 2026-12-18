// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQuestion } from '../domain/exercises'
import type { Question } from '../domain/quiz'
import { QuestionRunner } from './QuestionRunner'

afterEach(cleanup)

const question: Question = {
  prompt: {
    id: 'pot-odds-call:1',
    topic: 'pot-odds',
    grading: 'objective',
    kind: 'single-choice',
    text: 'Lohnt sich der Call?',
    options: [
      { id: 'call', label: 'Ja – Call' },
      { id: 'fold', label: 'Nein – Fold' },
    ],
  },
  solution: {
    accepted: [{ kind: 'single-choice', optionId: 'call' }],
    hint: 'GEHEIMER-HINWEIS',
    explanation: 'GEHEIME-ERKLAERUNG',
    takeaway: 'GEHEIMER-MERKSATZ',
  },
}

const body = () => document.body.textContent ?? ''

describe('QuestionRunner – think first, feedback second', () => {
  it('shows nothing of the solution before the answer is locked', () => {
    render(<QuestionRunner question={question} profileId="p1" onRecord={() => {}} onDone={() => {}} />)
    expect(body()).not.toMatch(/GEHEIM/)
    fireEvent.click(screen.getByRole('radio', { name: 'Nein – Fold' }))
    // Selected, but not locked yet: still nothing.
    expect(body()).not.toMatch(/GEHEIM/)
    expect(screen.getByRole('button', { name: 'Antwort festlegen' })).toBeTruthy()
  })

  it('after a wrong first try offers an optional hint and a second try, without the explanation', () => {
    const onRecord = vi.fn()
    const onDone = vi.fn()
    render(<QuestionRunner question={question} profileId="p1" onRecord={onRecord} onDone={onDone} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Nein – Fold' }))
    fireEvent.click(screen.getByRole('button', { name: 'Antwort festlegen' }))
    expect(body()).toContain('Noch nicht ganz')
    expect(body()).not.toContain('GEHEIME-ERKLAERUNG')
    expect(body()).not.toContain('GEHEIMER-HINWEIS')
    fireEvent.click(screen.getByRole('button', { name: 'Denkanstoß zeigen' }))
    expect(body()).toContain('GEHEIMER-HINWEIS')
    expect(body()).not.toContain('GEHEIME-ERKLAERUNG')

    fireEvent.click(screen.getByRole('button', { name: 'Zweiter Versuch' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Ja – Call' }))
    fireEvent.click(screen.getByRole('button', { name: 'Antwort festlegen' }))
    expect(body()).toContain('GEHEIME-ERKLAERUNG')
    expect(body()).toContain('GEHEIMER-MERKSATZ')
    expect(onRecord.mock.calls.map(([r]) => [r.attempt, r.verdict, r.mistakeTag])).toEqual([
      [1, 'incorrect', 'pot-odds-call'],
      [2, 'correct', undefined],
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ firstVerdict: 'incorrect', finalVerdict: 'correct', attempts: 2 }))
  })

  it('only offers legal actions at the table (no check when a bet is open)', () => {
    const q = createQuestion({ gen: 'dt-turn-draw-cheap', seed: 1 })
    render(<QuestionRunner question={q} profileId="p1" onRecord={() => {}} onDone={() => {}} />)
    const actions = screen.getAllByRole('radio').map((b) => b.textContent)
    expect(actions.some((a) => a?.startsWith('Check'))).toBe(false)
    expect(actions.some((a) => a?.startsWith('Call'))).toBe(true)
    // Hidden opponent cards are face down; explanation and math are absent.
    expect(body()).not.toContain(q.solution.explanation)
    expect(screen.getAllByLabelText('Verdeckte Karte').length).toBeGreaterThan(0)
  })

  it('blocks locking while an entered bet size is invalid (blank size stays optional)', () => {
    const q = createQuestion({ gen: 'dt-utg-aces', seed: 1 })
    render(<QuestionRunner question={q} profileId="p1" onRecord={() => {}} onDone={() => {}} />)
    const lock = () => screen.getByRole('button', { name: 'Antwort festlegen' }) as HTMLButtonElement
    fireEvent.click(screen.getByRole('radio', { name: /^Raise/ }))
    expect(lock().disabled).toBe(false)
    const amount = document.querySelector('input[inputmode=numeric]')!
    fireEvent.change(amount, { target: { value: '0' } })
    expect(lock().disabled).toBe(true)
    expect(body()).toMatch(/mindestens auf 4/)
    fireEvent.change(amount, { target: { value: '6' } })
    expect(lock().disabled).toBe(false)
    fireEvent.change(amount, { target: { value: '' } })
    expect(lock().disabled).toBe(false)
  })
})
