import { describe, expect, it } from 'vitest'
import { card, cards, cardToString, createDeck, findDuplicates, InvalidCardError, remainingDeck } from './cards'
import { Deck } from './rng'

describe('cards', () => {
  it('parses and formats notation', () => {
    expect(card('As')).toEqual({ rank: 14, suit: 's' })
    expect(card('10h')).toEqual({ rank: 10, suit: 'h' })
    expect(cards('Td 7c').map(cardToString)).toEqual(['Td', '7c'])
  })

  it('rejects unknown cards', () => {
    expect(() => card('1s')).toThrow(InvalidCardError)
    expect(() => card('Ax')).toThrow(InvalidCardError)
  })

  it('has 52 distinct cards in a deck', () => {
    const deck = createDeck()
    expect(deck).toHaveLength(52)
    expect(findDuplicates(deck)).toEqual([])
  })

  it('removes known cards and rejects duplicates in the known set', () => {
    expect(remainingDeck(cards('As Kd'))).toHaveLength(50)
    expect(() => remainingDeck(cards('As As'))).toThrow(InvalidCardError)
  })
})

describe('seeded deck', () => {
  it('is reproducible for the same seed and differs for another seed', () => {
    const a = new Deck(42).draw(7).map(cardToString)
    const b = new Deck(42).draw(7).map(cardToString)
    const c = new Deck(43).draw(7).map(cardToString)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('draws all 52 cards without duplicates and then refuses', () => {
    const deck = new Deck(7)
    const all = deck.draw(52)
    expect(findDuplicates(all)).toEqual([])
    expect(() => deck.draw(1)).toThrow()
  })
})
