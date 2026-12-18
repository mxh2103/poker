import { assertUniqueCards, InvalidCardError, type Card, type Rank } from './cards'

/**
 * Texas Hold'em hand evaluator.
 *
 * Straightforward reference implementation: a 5-card evaluator plus exhaustive
 * search over all 5-card subsets (21 for seven cards). Speed is irrelevant for a
 * trainer; clarity is not. Correctness is cross-checked in tests against the
 * independent `pokersolver` library on thousands of seeded random hands.
 */

export const HandCategory = {
  HighCard: 0,
  OnePair: 1,
  TwoPair: 2,
  ThreeOfAKind: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  FourOfAKind: 7,
  StraightFlush: 8,
} as const
export type HandCategory = (typeof HandCategory)[keyof typeof HandCategory]

export interface HandValue {
  category: HandCategory
  /** Ranks that decide ties, most significant first (wheel straight → [5]). */
  tiebreak: Rank[]
  /** Totally ordered number; higher wins, equal means split. */
  score: number
  /** The five cards that make the hand, ordered by significance. */
  cards: Card[]
  /** Royal flush is a straight flush to the ace; flagged for display only. */
  isRoyal: boolean
}

function encodeScore(category: HandCategory, tiebreak: readonly number[]): number {
  let score = category
  for (let i = 0; i < 5; i++) score = score * 15 + (tiebreak[i] ?? 0)
  return score
}

/** Straight high card for a set of distinct ranks sorted descending, or null. Handles A-2-3-4-5. */
function straightHigh(distinctDesc: readonly Rank[]): Rank | null {
  if (distinctDesc.length !== 5) return null
  if (distinctDesc[0] - distinctDesc[4] === 4) return distinctDesc[0]
  if (distinctDesc[0] === 14 && distinctDesc[1] === 5 && distinctDesc[4] === 2) return 5
  return null
}

export function evaluateFive(hand: readonly Card[]): HandValue {
  if (hand.length !== 5) throw new InvalidCardError('Genau fünf Karten erwartet')
  assertUniqueCards(hand)

  const counts = new Map<Rank, number>()
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1)
  // Groups ordered by size, then rank: e.g. full house → [[K,3],[4,2]]
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const distinctDesc = groups.map(([r]) => r).sort((a, b) => b - a)

  const isFlush = hand.every((c) => c.suit === hand[0].suit)
  const high = straightHigh(distinctDesc)

  let category: HandCategory
  let tiebreak: Rank[]
  if (high !== null && isFlush) {
    category = HandCategory.StraightFlush
    tiebreak = [high]
  } else if (groups[0][1] === 4) {
    category = HandCategory.FourOfAKind
    tiebreak = [groups[0][0], groups[1][0]]
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = HandCategory.FullHouse
    tiebreak = [groups[0][0], groups[1][0]]
  } else if (isFlush) {
    category = HandCategory.Flush
    tiebreak = distinctDesc
  } else if (high !== null) {
    category = HandCategory.Straight
    tiebreak = [high]
  } else if (groups[0][1] === 3) {
    category = HandCategory.ThreeOfAKind
    tiebreak = groups.map(([r]) => r)
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = HandCategory.TwoPair
    tiebreak = groups.map(([r]) => r)
  } else if (groups[0][1] === 2) {
    category = HandCategory.OnePair
    tiebreak = groups.map(([r]) => r)
  } else {
    category = HandCategory.HighCard
    tiebreak = distinctDesc
  }

  return {
    category,
    tiebreak,
    score: encodeScore(category, tiebreak),
    cards: orderCards(hand, groups, high),
    isRoyal: category === HandCategory.StraightFlush && high === 14,
  }
}

function orderCards(hand: readonly Card[], groups: [Rank, number][], straight: Rank | null): Card[] {
  if (straight === 5) {
    // Wheel: show 5-4-3-2-A
    return [...hand].sort((a, b) => (b.rank === 14 ? 1 : b.rank) - (a.rank === 14 ? 1 : a.rank))
  }
  const order = new Map(groups.map(([r], i) => [r, i]))
  return [...hand].sort((a, b) => order.get(a.rank)! - order.get(b.rank)! || b.rank - a.rank)
}

function* combinations<T>(items: readonly T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) {
    yield [...acc]
    return
  }
  for (let i = start; i <= items.length - (k - acc.length); i++) {
    acc.push(items[i])
    yield* combinations(items, k, i + 1, acc)
    acc.pop()
  }
}

/** Best five-card hand out of 5–7 cards (hole cards + board). */
export function evaluateBest(available: readonly Card[]): HandValue {
  if (available.length < 5 || available.length > 7) {
    throw new InvalidCardError('Fünf bis sieben Karten erwartet')
  }
  assertUniqueCards(available)
  let best: HandValue | null = null
  for (const five of combinations(available, 5)) {
    const value = evaluateFive(five)
    if (best === null || value.score > best.score) best = value
  }
  return best!
}

/** >0 if a wins, <0 if b wins, 0 for a split. */
export function compareHands(a: HandValue, b: HandValue): number {
  return Math.sign(a.score - b.score)
}

export interface ShowdownResult {
  values: HandValue[]
  /** Indices of the player(s) sharing the pot. More than one → split pot. */
  winners: number[]
}

/** Showdown between players' hole cards on a shared board. Rejects duplicate cards across all hands. */
export function showdown(holeCards: readonly (readonly Card[])[], board: readonly Card[]): ShowdownResult {
  assertUniqueCards([...holeCards.flat(), ...board])
  const values = holeCards.map((hole) => evaluateBest([...hole, ...board]))
  const top = Math.max(...values.map((v) => v.score))
  const winners = values.flatMap((v, i) => (v.score === top ? [i] : []))
  return { values, winners }
}
