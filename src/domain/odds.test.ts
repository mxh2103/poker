import { describe, expect, it } from 'vitest'
import { formatPercent, hitProbability, potOddsRatio, requiredEquity, ruleOfTwoAndFour, unseenFromHeroView } from './odds'

describe('pot odds', () => {
  it('pot 100 + bet 20, call 20 → 20/140 ≈ 14.3 % required equity', () => {
    const eq = requiredEquity(100 + 20, 20)
    expect(eq).toBeCloseTo(20 / 140, 10)
    expect(formatPercent(eq)).toBe('14,3 %')
    expect(potOddsRatio(120, 20)).toBe(6)
  })

  it('needs no equity when there is nothing to call', () => {
    expect(requiredEquity(120, 0)).toBe(0)
  })

  it('rejects negative amounts', () => {
    expect(() => requiredEquity(-1, 10)).toThrow(RangeError)
  })
})

describe('hit probability', () => {
  it('flush draw, 9 clean outs on the flop → 1 − 38/47 × 37/46 ≈ 35 % by the river', () => {
    const p = hitProbability(9, unseenFromHeroView(3), 2)
    expect(p).toBeCloseTo(1 - (38 / 47) * (37 / 46), 12)
    expect(formatPercent(p, 0)).toBe('35 %')
  })

  it('one card to come from the turn: 9/46', () => {
    expect(hitProbability(9, unseenFromHeroView(4), 1)).toBeCloseTo(9 / 46, 12)
  })

  it('rule of 2 and 4 is only an approximation', () => {
    expect(ruleOfTwoAndFour(9, 2)).toBeCloseTo(0.36)
    expect(ruleOfTwoAndFour(9, 1)).toBeCloseTo(0.18)
    expect(Math.abs(ruleOfTwoAndFour(9, 2) - hitProbability(9, 47, 2))).toBeGreaterThan(0.005)
  })

  it('edge cases: zero outs, all outs, invalid input', () => {
    expect(hitProbability(0, 47, 2)).toBe(0)
    expect(hitProbability(47, 47, 1)).toBe(1)
    expect(() => hitProbability(48, 47, 2)).toThrow(RangeError)
    expect(() => hitProbability(1.5, 47, 2)).toThrow(RangeError)
  })
})
