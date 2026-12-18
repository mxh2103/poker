import { describe, expect, it } from 'vitest'
import type { TableSnapshot } from './quiz'
import { amountToCall, legalActions, validateAmount } from './table'

function table(committed: number[], stacks = [200, 200, 200, 200], folded = [false, false, false, false], heroSeat = 0): TableSnapshot {
  return {
    players: (['BTN', 'SB', 'BB', 'UTG'] as const).map((position, seat) => ({ seat, name: position, position, stack: stacks[seat], committed: committed[seat], folded: folded[seat] })),
    heroSeat,
    blinds: { small: 1, big: 2 },
    pot: committed.reduce((a, b) => a + b, 0),
    toCall: 0,
  }
}

describe('legal actions', () => {
  it('allows check and bet only when nothing is owed', () => {
    expect(legalActions(table([0, 0, 0, 0]))).toEqual(['check', 'bet', 'all-in'])
  })
  it('requires fold, call or raise when a bet is open – no check', () => {
    const t = table([0, 0, 0, 10])
    expect(legalActions(t)).toEqual(['fold', 'call', 'raise', 'all-in'])
    expect(amountToCall(t)).toBe(10)
  })
  it('gives the big blind the option to check or raise', () => {
    expect(legalActions(table([0, 1, 2, 2], undefined, undefined, 2))).toEqual(['check', 'raise', 'all-in'])
  })
  it('turns a call into all-in when the stack is too short', () => {
    const t = table([0, 0, 0, 50], [30, 200, 200, 150])
    expect(legalActions(t)).toEqual(['fold', 'all-in'])
    expect(amountToCall(t)).toBe(30)
  })
  it('offers no raise when every opponent is already all-in', () => {
    const t = table([0, 0, 0, 60], [200, 0, 0, 0], [false, true, true, false])
    expect(legalActions(t)).toEqual(['fold', 'call'])
  })
})

describe('bet sizes', () => {
  it('rejects bets below the big blind and raises below the minimum', () => {
    expect(validateAmount(table([0, 0, 0, 0]), 'bet', 1)).toMatch(/Big Blind/)
    expect(validateAmount(table([0, 0, 0, 0]), 'bet', 6)).toBeNull()
    expect(validateAmount(table([0, 0, 0, 10]), 'raise', 15)).toMatch(/mindestens auf 20/)
    // Preflop: blinds 1/2, UTG raised to 6 (by 4) → minimum re-raise is to 10, as the Academy teaches.
    expect(validateAmount(table([0, 1, 2, 6]), 'raise', 9)).toMatch(/mindestens auf 10/)
    expect(validateAmount(table([0, 1, 2, 6]), 'raise', 10)).toBeNull()
    // Only the blinds in: raise to at least 4.
    expect(validateAmount(table([0, 1, 2, 0], undefined, undefined, 3), 'raise', 3)).toMatch(/mindestens auf 4/)
    expect(validateAmount(table([0, 0, 0, 10]), 'raise', 20)).toBeNull()
    expect(validateAmount(table([0, 0, 0, 10]), 'raise', 200)).toMatch(/All-in/)
  })
})
