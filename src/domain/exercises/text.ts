import type { Card } from '../cards'
import type { HandValue } from '../evaluator'
import { formatPercent } from '../odds'
import { HAND_NAMES, RANK_LABELS, SUIT_SYMBOLS } from '../../i18n/de'

/** Compact, readable card text for explanations: "A♠ 10♥". */
export function cardText(c: Card): string {
  return `${RANK_LABELS[c.rank]}${SUIT_SYMBOLS[c.suit]}`
}

export function cardsText(cs: readonly Card[]): string {
  return cs.map(cardText).join(' ')
}

export function handName(v: HandValue): string {
  if (v.isRoyal) return 'Royal Flush (höchste Straße in einer Farbe)'
  const n = HAND_NAMES[v.category]
  return `${n.en} (${n.de})`
}

export function pct(fraction: number): string {
  return formatPercent(fraction)
}

/** Percent value rounded to one decimal, as a number (e.g. 0.14286 → 14.3). */
export function pctNumber(fraction: number): number {
  return Math.round(fraction * 1000) / 10
}
