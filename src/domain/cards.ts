/**
 * Card primitives. A card is a rank (2–14, Ace = 14) and a suit.
 * String notation follows the common "As", "Td", "7c" convention (T = ten).
 */

export type Suit = 's' | 'h' | 'd' | 'c'
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14

export interface Card {
  readonly rank: Rank
  readonly suit: Suit
}

export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c']
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

const RANK_CHARS: Record<Rank, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A',
}

const CHAR_TO_RANK: Record<string, Rank> = Object.fromEntries(
  Object.entries(RANK_CHARS).map(([rank, ch]) => [ch, Number(rank) as Rank]),
)

export class InvalidCardError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidCardError'
  }
}

export function card(notation: string): Card {
  const text = notation.trim()
  const rankPart = text.length === 3 && text.startsWith('10') ? 'T' : text.slice(0, -1).toUpperCase()
  const suitPart = text.slice(-1).toLowerCase()
  const rank = CHAR_TO_RANK[rankPart]
  if (rank === undefined || !SUITS.includes(suitPart as Suit)) {
    throw new InvalidCardError(`Unbekannte Karte: "${notation}"`)
  }
  return { rank, suit: suitPart as Suit }
}

/** Parse "As Kd 7c" or ["As", "Kd"] into cards. */
export function cards(input: string | readonly string[]): Card[] {
  const parts = typeof input === 'string' ? input.trim().split(/[\s,]+/).filter(Boolean) : input
  return parts.map(card)
}

export function cardToString(c: Card): string {
  return `${RANK_CHARS[c.rank]}${c.suit}`
}

export function rankChar(rank: Rank): string {
  return RANK_CHARS[rank]
}

/** Stable index 0–51, useful as a key and for duplicate detection. */
export function cardIndex(c: Card): number {
  return SUITS.indexOf(c.suit) * 13 + (c.rank - 2)
}

export function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit
}

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })))
}

export function findDuplicates(list: readonly Card[]): Card[] {
  const seen = new Set<number>()
  const dupes: Card[] = []
  for (const c of list) {
    const i = cardIndex(c)
    if (seen.has(i)) dupes.push(c)
    seen.add(i)
  }
  return dupes
}

export function assertUniqueCards(list: readonly Card[]): void {
  const dupes = findDuplicates(list)
  if (dupes.length > 0) {
    throw new InvalidCardError(`Doppelte Karte(n): ${dupes.map(cardToString).join(', ')}`)
  }
}

/** Remaining deck after removing the given (known) cards. */
export function remainingDeck(known: readonly Card[]): Card[] {
  assertUniqueCards(known)
  const used = new Set(known.map(cardIndex))
  return createDeck().filter((c) => !used.has(cardIndex(c)))
}
