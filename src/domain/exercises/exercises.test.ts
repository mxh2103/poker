import { describe, expect, it } from 'vitest'
import { findDuplicates, type Card } from '../cards'
import { evaluateBest, showdown } from '../evaluator'
import { hitProbability, requiredEquity } from '../odds'
import type { AnswerValue, Question } from '../quiz'
import { amountToCall, legalActions } from '../table'
import { bankItemsForTesting } from './banks'
import { createQuestion, GENERATORS } from './index'

const SEEDS = Array.from({ length: 25 }, (_, i) => (i * 2654435761 + 17) >>> 0)

function visibleCards(q: Question): Card[] {
  const p = q.prompt
  return [...(p.visibleCards?.hole ?? []), ...(p.visibleCards?.board ?? []), ...(p.hands ?? []).flatMap((h) => h.cards)]
}

function answerFitsPrompt(q: Question, a: AnswerValue): boolean {
  const p = q.prompt
  switch (a.kind) {
    case 'single-choice':
      return p.kind === 'single-choice' && p.options.some((o) => o.id === a.optionId)
    case 'pick-cards':
      return p.kind === 'pick-cards' && a.cards.length === p.pickCount && a.cards.every((c) => p.from.some((f) => f.rank === c.rank && f.suit === c.suit))
    case 'order':
      return p.kind === 'order' && [...a.itemIds].sort().join() === p.items.map((i) => i.id).sort().join()
    case 'numeric':
      return p.kind === 'numeric' && Number.isFinite(a.value)
    case 'decision':
      return p.kind === 'decision' && p.legalActions.includes(a.action)
  }
}

describe.each(GENERATORS.map((g) => [g.id, g] as const))('generator %s', (id, gen) => {
  it('is deterministic, consistent and never leaks the solution into the prompt', () => {
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: id, seed })
      expect(createQuestion({ gen: id, seed })).toEqual(q)
      expect(q.prompt.id).toBe(`${id}:${seed}`)
      expect(q.prompt.topic).toBe(gen.topic)
      expect(q.solution.accepted.length).toBeGreaterThan(0)
      for (const a of q.solution.accepted) expect(answerFitsPrompt(q, a)).toBe(true)
      if (q.prompt.kind === 'single-choice') {
        const ids = q.prompt.options.map((o) => o.id)
        expect(new Set(ids).size).toBe(ids.length)
      }
      // Only hands that are dealt together must be duplicate-free (order-hands shows independent examples).
      if (q.prompt.kind !== 'order') expect(findDuplicates(visibleCards(q))).toEqual([])
      const promptJson = JSON.stringify(q.prompt)
      expect(promptJson).not.toContain(q.solution.explanation)
      if (q.solution.takeaway) expect(promptJson).not.toContain(q.solution.takeaway)
      if (q.prompt.grading === 'objective') expect(q.solution.accepted.length === 1 || q.prompt.kind === 'pick-cards').toBe(true)
    }
  })
})

describe('objective answers match the evaluator and the math module', () => {
  it('recognize-hand: accepted category is the evaluated one', () => {
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: 'recognize-hand', seed })
      const v = evaluateBest(visibleCards(q))
      expect(q.solution.accepted[0]).toEqual({ kind: 'single-choice', optionId: `c${v.category}` })
    }
  })

  it('compare-hands: accepted winner matches showdown(), including split pots', () => {
    let splits = 0
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: 'compare-hands', seed })
      const [a, b] = q.prompt.hands!
      const r = showdown([a.cards, b.cards], q.prompt.visibleCards!.board!)
      const expected = r.winners.length === 2 ? 'split' : r.winners[0] === 0 ? 'a' : 'b'
      if (expected === 'split') splits++
      expect(q.solution.accepted[0]).toEqual({ kind: 'single-choice', optionId: expected })
    }
    expect(splits).toBeGreaterThan(0)
  })

  it('best-five: every accepted pick is as strong as the best hand', () => {
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: 'best-five', seed })
      const best = evaluateBest(visibleCards(q)).score
      for (const a of q.solution.accepted) {
        if (a.kind !== 'pick-cards') throw new Error('kind')
        expect(evaluateBest(a.cards).score).toBe(best)
      }
    }
  })

  it('pot-odds-equity follows call / (pot after call)', () => {
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: 'pot-odds-equity', seed })
      const [pot, bet] = q.prompt.text.match(/\d+/g)!.map(Number)
      const a = q.solution.accepted[0]
      expect(a.kind === 'numeric' && a.value).toBeCloseTo(requiredEquity(pot + bet, bet) * 100, 1)
    }
  })

  it('hit-probability uses the exact formula (flush draw on the flop ≈ 35 %)', () => {
    expect(hitProbability(9, 47, 2)).toBeCloseTo(1 - (38 / 47) * (37 / 46), 10)
    for (const seed of SEEDS) {
      const q = createQuestion({ gen: 'hit-probability', seed })
      const outs = Number(q.prompt.text.match(/(\d+) Outs/)![1])
      const fromFlop = q.prompt.text.includes('Flop')
      const a = q.solution.accepted[0]
      expect(a.kind === 'numeric' && a.value).toBeCloseTo(hitProbability(outs, fromFlop ? 47 : 46, fromFlop ? 2 : 1) * 100, 1)
    }
  })

  it('repeating an exercise with a new seed changes the cards', () => {
    const a = createQuestion({ gen: 'compare-hands', seed: 1 })
    const b = createQuestion({ gen: 'compare-hands', seed: 2 })
    expect(visibleCards(a)).not.toEqual(visibleCards(b))
  })
})

describe('decision scenarios', () => {
  const decisionGens = GENERATORS.filter((g) => g.module === 'decisions')

  it('only accept legal actions and describe every alternative they list', () => {
    for (const g of decisionGens) {
      const q = createQuestion({ gen: g.id, seed: 7 })
      if (q.prompt.kind !== 'decision') throw new Error('kind')
      expect(q.prompt.legalActions).toEqual(legalActions(q.prompt.table))
      expect(q.prompt.table.toCall).toBe(amountToCall(q.prompt.table))
      expect(q.prompt.grading).toBe('strategy')
      expect(q.solution.assumptions?.length).toBeGreaterThan(0)
      for (const alt of q.solution.alternatives ?? []) expect(q.prompt.legalActions).toContain(alt.label)
      const committed = q.prompt.table.players.reduce((s, p) => s + p.committed, 0)
      expect(q.prompt.table.pot).toBeGreaterThanOrEqual(committed)
    }
  })

  it('never name a suit in explanations (suits are relabelled per seed)', () => {
    for (const g of decisionGens) {
      const q = createQuestion({ gen: g.id, seed: 3 })
      const text = [q.solution.explanation, ...(q.solution.alternatives ?? []).map((a) => a.note), q.prompt.text, ...(q.prompt.kind === 'decision' ? q.prompt.table.history ?? [] : [])].join(' ')
      expect(text).not.toMatch(/Pik|Herz|Karo|Kreuz|♠|♥|♦|♣/)
    }
  })

  it('keep the situation but change the cards between seeds', () => {
    const a = createQuestion({ gen: 'dt-turn-draw-cheap', seed: 1 })
    const b = createQuestion({ gen: 'dt-turn-draw-cheap', seed: 99 })
    expect(a.solution.explanation).toBe(b.solution.explanation)
    expect(a.prompt.visibleCards).not.toEqual(b.prompt.visibleCards)
  })

  it('computes pot odds and outs from the table (flush draw: 9 outs)', () => {
    const q = createQuestion({ gen: 'dt-turn-draw-cheap', seed: 5 })
    expect(q.solution.explanation).toContain('9 Outs')
    expect(q.solution.explanation).toContain('19,6 %')
    expect(q.solution.explanation).toContain('16,7 %')
  })
})

describe('curated banks', () => {
  it('accept only existing options, and objective items have exactly one answer', () => {
    for (const bank of bankItemsForTesting) {
      for (const item of bank.items) {
        for (const id of item.accepted) expect(item.options.map((o) => o.id)).toContain(id)
        if (bank.grading === 'objective') expect(item.accepted).toHaveLength(1)
        if (bank.grading === 'strategy') expect(item.explanation.length).toBeGreaterThan(20)
      }
    }
  })
})
