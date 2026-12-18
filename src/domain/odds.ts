/**
 * Poker math used in the trainer. Pure, deterministic functions; every number
 * shown to a learner must come from here (or from enumeration), never be invented.
 */

function assertNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} muss ≥ 0 sein`)
}

/**
 * Equity needed to break even on a call, ignoring future betting (simplified):
 * call / (pot including all bets so far + call).
 *
 * @param potBeforeCall Pot including the opponent's bet, e.g. 100 + 20 = 120.
 * @param callAmount    What you still have to put in, e.g. 20.
 */
export function requiredEquity(potBeforeCall: number, callAmount: number): number {
  assertNonNegative('Pot', potBeforeCall)
  assertNonNegative('Call', callAmount)
  if (callAmount === 0) return 0
  return callAmount / (potBeforeCall + callAmount)
}

/** Pot odds as "x : 1" — how much you can win per chip you call. */
export function potOddsRatio(potBeforeCall: number, callAmount: number): number {
  assertNonNegative('Pot', potBeforeCall)
  if (!(callAmount > 0)) throw new RangeError('Call muss > 0 sein')
  return potBeforeCall / callAmount
}

/**
 * Probability of hitting at least one of `outs` within `cardsToCome` draws
 * from `unseenCards` (no replacement). Flop → river: unseen 47, cardsToCome 2.
 *
 * This is the chance to *hit an out*, not equity: hitting can still lose, and
 * "clean" outs assume none of them help the opponent.
 */
export function hitProbability(outs: number, unseenCards: number, cardsToCome: number): number {
  if (!Number.isInteger(outs) || !Number.isInteger(unseenCards) || !Number.isInteger(cardsToCome)) {
    throw new RangeError('Outs, unbekannte Karten und Anzahl Karten müssen ganze Zahlen sein')
  }
  if (outs < 0 || outs > unseenCards || cardsToCome < 0 || cardsToCome > unseenCards) {
    throw new RangeError('Ungültige Kombination aus Outs, unbekannten Karten und kommenden Karten')
  }
  let missAll = 1
  for (let i = 0; i < cardsToCome; i++) {
    missAll *= (unseenCards - outs - i) / (unseenCards - i)
  }
  return 1 - missAll
}

/** Unseen cards from a single player's view: 52 − 2 hole cards − board cards. */
export function unseenFromHeroView(boardCount: 0 | 3 | 4 | 5): number {
  return 52 - 2 - boardCount
}

/**
 * Rule of 2 and 4 (approximation!): outs × 4 % with two cards to come,
 * outs × 2 % with one card to come. Returns a fraction (0.36 = 36 %).
 */
export function ruleOfTwoAndFour(outs: number, cardsToCome: 1 | 2): number {
  assertNonNegative('Outs', outs)
  return (outs * (cardsToCome === 2 ? 4 : 2)) / 100
}

/** Format a fraction as German percentage, e.g. 0.1428 → "14,3 %". */
export function formatPercent(fraction: number, digits = 1): string {
  return `${(fraction * 100).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} %`
}
