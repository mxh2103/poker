import { Hand } from 'pokersolver'
import { describe, expect, it } from 'vitest'
import { cards, cardToString, InvalidCardError } from './cards'
import { compareHands, evaluateBest, evaluateFive, HandCategory, showdown } from './evaluator'
import { Deck } from './rng'

const best = (s: string) => evaluateBest(cards(s))

describe('evaluateFive / evaluateBest', () => {
  it('recognises the A-2-3-4-5 straight with a low ace', () => {
    const v = best('As 2d 3c 4h 5s')
    expect(v.category).toBe(HandCategory.Straight)
    expect(v.tiebreak).toEqual([5])
    expect(v.cards.map(cardToString)).toEqual(['5s', '4h', '3c', '2d', 'As'])
    // the wheel loses to a six-high straight
    expect(compareHands(v, best('2d 3c 4h 5s 6d'))).toBeLessThan(0)
  })

  it('does not wrap around (Q-K-A-2-3 is no straight)', () => {
    expect(best('Qs Kd Ac 2h 3s').category).toBe(HandCategory.HighCard)
  })

  it('recognises a royal flush', () => {
    const v = best('Ah Kh Qh Jh Th')
    expect(v.category).toBe(HandCategory.StraightFlush)
    expect(v.isRoyal).toBe(true)
    expect(best('9h Kh Qh Jh Th').isRoyal).toBe(false)
  })

  it('ranks full house above flush', () => {
    const fullHouse = best('Ks Kd Kh 3c 3d')
    const flush = best('Ah Qh 9h 6h 2h')
    expect(fullHouse.category).toBe(HandCategory.FullHouse)
    expect(flush.category).toBe(HandCategory.Flush)
    expect(compareHands(fullHouse, flush)).toBeGreaterThan(0)
  })

  it('finds the best five out of seven', () => {
    // Board offers a straight 5-9, but hero makes a flush with hole cards
    const v = best('Ah 2h 5h 6s 7h 8d 9h')
    expect(v.category).toBe(HandCategory.Flush)
    expect(v.cards.map(cardToString)).toEqual(['Ah', '9h', '7h', '5h', '2h'])

    // Two pair + pair on board: best is two highest pairs + best kicker
    const tp = best('Kc Kd 7s 7h 2c 2d Ah')
    expect(tp.category).toBe(HandCategory.TwoPair)
    expect(tp.tiebreak).toEqual([13, 7, 14])
  })

  it('treats equal hands as a split pot', () => {
    // Board plays: broadway on board
    const r = showdown([cards('2c 3d'), cards('4h 5s')], cards('Ts Jd Qh Kc As'))
    expect(r.winners).toEqual([0, 1])
    // Same pair, same kickers with different suits
    const r2 = showdown([cards('Ac 9d'), cards('Ad 9c')], cards('As 7h 5c 3d 2s'))
    expect(r2.winners).toEqual([0, 1])
  })

  it('uses kickers to break ties', () => {
    const r = showdown([cards('Ac Kd'), cards('Ad Qc')], cards('As 7h 5c 3d 2s'))
    expect(r.winners).toEqual([0])
  })

  it('rejects duplicate cards', () => {
    expect(() => best('As As Kd Qh Jc')).toThrow(InvalidCardError)
    expect(() => evaluateFive(cards('As As Kd Qh Jc'))).toThrow(InvalidCardError)
    expect(() => showdown([cards('As Kd'), cards('As Qc')], cards('2c 3c 4c'))).toThrow(InvalidCardError)
  })

  it('requires five to seven cards', () => {
    expect(() => best('As Kd Qh Jc')).toThrow(InvalidCardError)
    expect(() => best('As Kd Qh Jc Tc 9c 8c 7c')).toThrow(InvalidCardError)
  })
})

describe('cross-check against pokersolver (independent reference)', () => {
  const CATEGORY_NAMES: Record<string, HandCategory> = {
    'High Card': HandCategory.HighCard,
    Pair: HandCategory.OnePair,
    'Two Pair': HandCategory.TwoPair,
    'Three of a Kind': HandCategory.ThreeOfAKind,
    Straight: HandCategory.Straight,
    Flush: HandCategory.Flush,
    'Full House': HandCategory.FullHouse,
    'Four of a Kind': HandCategory.FourOfAKind,
    'Straight Flush': HandCategory.StraightFlush,
    'Royal Flush': HandCategory.StraightFlush,
  }

  it('agrees on category and winners for 3,000 seeded random heads-up showdowns', () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const deck = new Deck(seed)
      const holeA = deck.draw(2)
      const holeB = deck.draw(2)
      const board = deck.draw(5)
      const ours = showdown([holeA, holeB], board)

      const ref = [holeA, holeB].map((h) => Hand.solve([...h, ...board].map(cardToString)))
      ours.values.forEach((v, i) => expect(v.category, `seed ${seed}`).toBe(CATEGORY_NAMES[ref[i].name]))
      const refWinners = Hand.winners(ref).map((w) => ref.indexOf(w)).sort()
      expect(ours.winners, `seed ${seed}`).toEqual(refWinners)
    }
  })
})
