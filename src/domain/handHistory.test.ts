import { describe, expect, it } from 'vitest'
import { cards } from './cards'
import { HandCategory } from './evaluator'
import { legalActions } from './table'
import { decisionPoint, emptyHand, handFingerprint, handProblems, heroDecisionPoints, replay, reviewFacts, suggestedMistakes, type ManualHand } from './handHistory'

function drawHand(): ManualHand {
  return {
    ...emptyHand(new Date('2026-12-18T10:00:00Z')),
    hero: 'BB',
    hole: cards('9h 8h'),
    board: [...cards('Ah Kc 4h 2s'), null],
    actions: [
      { street: 'preflop', position: 'UTG', action: 'fold' },
      { street: 'preflop', position: 'BTN', action: 'raise', amount: 6 },
      { street: 'preflop', position: 'SB', action: 'fold' },
      { street: 'preflop', position: 'BB', action: 'call' },
      { street: 'flop', position: 'BB', action: 'check' },
      { street: 'flop', position: 'BTN', action: 'bet', amount: 10 },
      { street: 'flop', position: 'BB', action: 'call' },
      { street: 'turn', position: 'BB', action: 'check' },
      { street: 'turn', position: 'BTN', action: 'bet', amount: 40 },
      { street: 'turn', position: 'BB', action: 'call' },
    ],
  }
}

describe('manual hand replay', () => {
  it('tracks pot, stacks and streets', () => {
    const s = replay(drawHand())
    // 1 (SB dead) + 6 + 6 + 10 + 10 + 40 + 40
    expect(s.pot).toBe(113)
    expect(s.street).toBe('turn')
    expect(s.seats.find((x) => x.position === 'BB')!.stack).toBe(200 - 56)
  })

  it('rejects illegal actions with the step number', () => {
    const h = drawHand()
    h.actions[4] = { street: 'flop', position: 'BB', action: 'call' } // nothing to call
    expect(() => replay(h)).toThrow(/Aktion 5/)
    const h2 = drawHand()
    h2.actions[1] = { street: 'preflop', position: 'BTN', action: 'raise', amount: 3 }
    expect(() => replay(h2)).toThrow(/mindestens auf 4/)
  })

  it('pauses right before the hero decision and hides what happened later', () => {
    const h = drawHand()
    const points = heroDecisionPoints(h)
    expect(points).toEqual([3, 4, 6, 7, 9])
    const p = decisionPoint(h, 9)
    expect(p.table.toCall).toBe(40)
    expect(p.table.pot).toBe(73)
    expect(p.board).toHaveLength(4)
    expect(p.table.history?.join(' ')).not.toContain('BB (du) callt 40')
    expect(p.actual).toEqual({ street: 'turn', position: 'BB', action: 'call' })
  })

  it('first action on a new street starts with nothing committed', () => {
    const p = decisionPoint(drawHand(), 4)
    expect(p.table.street).toBe('flop')
    expect(p.table.toCall).toBe(0)
    expect(p.table.players.every((pl) => pl.committed === 0)).toBe(true)
    expect(p.board).toHaveLength(3)
  })

  it('computes objective facts and flags a clearly overpriced draw call', () => {
    const p = decisionPoint(drawHand(), 9)
    const f = reviewFacts(p)
    expect(f.category).toBe(HandCategory.HighCard)
    expect(f.outs).toBe(9)
    expect(f.hit).toBeCloseTo(9 / 46, 5)
    expect(f.needed).toBeCloseTo(40 / 113, 5)
    expect(suggestedMistakes(p, f)).toEqual(['pot-odds'])
  })

  it('treats unknown board cards as unknown instead of guessing', () => {
    const h = drawHand()
    h.board = [null, null, null, null, null]
    const f = reviewFacts(decisionPoint(h, 9))
    expect(f.unknownBoard).toBe(true)
    expect(f.category).toBeUndefined()
    expect(f.outs).toBeUndefined()
    expect(f.needed).toBeDefined()
  })

  it('validates cards and detects duplicates by content', () => {
    const h = drawHand()
    expect(handProblems(h)).toEqual([])
    const dup = { ...h, board: [...cards('9h Kc 4h 2s'), null] }
    expect(handProblems(dup).join()).toMatch(/Doppelte Karte/)
    const copy = { ...h, id: 'other', createdAt: 'later' }
    expect(handFingerprint(copy)).toBe(handFingerprint(h))
  })

  it('rejects a new street while players still owe a response to a bet', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'BTN',
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'UTG', action: 'raise', amount: 6 },
        { street: 'flop', position: 'BTN', action: 'check' },
      ],
    }
    expect(() => replay(h)).toThrow(/Aktion 2: Die Setzrunde \(preflop\) ist noch nicht fertig: Button, Small Blind, Big Blind/)
    // The big blind keeps the option even when everyone just calls.
    h.actions = [
      { street: 'preflop', position: 'UTG', action: 'call' },
      { street: 'preflop', position: 'BTN', action: 'call' },
      { street: 'preflop', position: 'SB', action: 'call' },
      { street: 'flop', position: 'SB', action: 'check' },
    ]
    expect(() => replay(h)).toThrow(/Big Blind muss noch handeln/)
    h.actions.splice(3, 0, { street: 'preflop', position: 'BB', action: 'check' })
    expect(replay(h).street).toBe('flop')
    // Acting twice without a new bet is not allowed either.
    h.actions.push({ street: 'flop', position: 'SB', action: 'check' })
    expect(() => replay(h)).toThrow(/Small Blind ist hier nicht am Zug/)
  })

  it('needed equity only counts the pot the hero can actually win', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'BTN',
      stacks: { BTN: 20, SB: 200, BB: 200, UTG: 200 },
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'UTG', action: 'all-in' },
        { street: 'preflop', position: 'BTN', action: 'call' },
      ],
    }
    const p = decisionPoint(h, 1)
    expect(p.table.toCall).toBe(20)
    expect(p.table.pot).toBe(203)
    expect(p.winnablePot).toBe(23) // 1 + 2 + 20 of UTG's 200
    expect(reviewFacts(p).needed).toBeCloseTo(20 / 43)
  })

  it('enforces the acting order and valid blinds', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'BB',
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'BB', action: 'check' },
        { street: 'preflop', position: 'UTG', action: 'call' },
      ],
    }
    expect(() => replay(h)).toThrow(/Aktion 1: Big Blind ist hier nicht am Zug – zuerst ist UTG dran/)
    // Folded players are skipped; postflop the small blind starts.
    h.actions = [
      { street: 'preflop', position: 'UTG', action: 'fold' },
      { street: 'preflop', position: 'BTN', action: 'call' },
      { street: 'preflop', position: 'SB', action: 'fold' },
      { street: 'preflop', position: 'BB', action: 'check' },
      { street: 'flop', position: 'BTN', action: 'check' },
    ]
    expect(() => replay(h)).toThrow(/Aktion 5: Button ist hier nicht am Zug – zuerst ist Big Blind dran/)
    h.actions[4] = { street: 'flop', position: 'BB', action: 'check' }
    expect(replay(h).street).toBe('flop')

    h.blinds = { small: -1, big: 2 }
    expect(handProblems(h)).toContain('Blinds müssen positive ganze Zahlen sein.')
    expect(() => replay(h)).toThrow(/Blinds müssen/)
    h.blinds = { small: 5, big: 2 }
    expect(handProblems(h)).toContain('Der Small Blind darf nicht größer als der Big Blind sein.')
  })

  it('a short big blind still sets the full preflop bring-in', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'SB',
      stacks: { BTN: 200, SB: 200, BB: 1, UTG: 200 },
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'UTG', action: 'call' },
        { street: 'preflop', position: 'BTN', action: 'call' },
        { street: 'preflop', position: 'SB', action: 'check' },
      ],
    }
    expect(() => replay(h)).toThrow(/Aktion 3: Small Blind kann hier nicht „check“/)
    h.actions[2] = { street: 'preflop', position: 'SB', action: 'call' }
    const s = replay(h)
    expect(s.pot).toBe(2 + 2 + 2 + 1)
    expect(decisionPoint(h, 2).table.toCall).toBe(1)
  })

  it('a short all-in does not reopen raising for players who already acted', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'UTG',
      stacks: { BTN: 7, SB: 200, BB: 200, UTG: 200 },
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'UTG', action: 'raise', amount: 6 },
        { street: 'preflop', position: 'BTN', action: 'all-in' },
        { street: 'preflop', position: 'SB', action: 'fold' },
        { street: 'preflop', position: 'BB', action: 'call' },
        { street: 'preflop', position: 'UTG', action: 'raise', amount: 9 },
      ],
    }
    expect(() => replay(h)).toThrow(/Aktion 5: UTG kann hier nicht „raise“ \(erlaubt: fold, call\)/)
    const p = decisionPoint(h, 4)
    expect(p.table.toCall).toBe(1)
    expect(legalActions(p.table)).toEqual(['fold', 'call'])
    // BB had not acted yet, so BB may still raise over the short all-in.
    expect(legalActions(decisionPoint({ ...h, hero: 'BB' }, 3).table)).toContain('raise')
    h.actions[4] = { street: 'preflop', position: 'UTG', action: 'call' }
    expect(replay(h).pot).toBe(1 + 7 + 7 + 7)
  })

  it('several short all-ins that add up to a full raise reopen raising', () => {
    const h: ManualHand = {
      ...emptyHand(new Date('2026-12-18T10:00:00Z')),
      hero: 'UTG',
      stacks: { BTN: 8, SB: 10, BB: 200, UTG: 200 },
      hole: cards('Ah Kh'),
      actions: [
        { street: 'preflop', position: 'UTG', action: 'raise', amount: 6 },
        { street: 'preflop', position: 'BTN', action: 'all-in' },
        { street: 'preflop', position: 'SB', action: 'all-in' },
        { street: 'preflop', position: 'BB', action: 'call' },
        { street: 'preflop', position: 'UTG', action: 'raise', amount: 14 },
      ],
    }
    expect(legalActions(decisionPoint(h, 4).table)).toContain('raise')
    expect(replay(h).pot).toBe(8 + 10 + 10 + 14)
    h.actions[4] = { street: 'preflop', position: 'UTG', action: 'raise', amount: 13 }
    expect(() => replay(h)).toThrow(/mindestens auf 14/)
  })
})
