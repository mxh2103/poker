import type { Card } from '../domain/cards'
import { cardName, RANK_LABELS, SUIT_SYMBOLS } from '../i18n/de'

interface Props {
  card?: Card
  /** Face down: used for hidden opponent cards and cards not dealt yet. */
  faceDown?: boolean
  size?: 'sm' | 'md' | 'lg'
  selected?: boolean
  onClick?: () => void
}

/** A playing card with large, real suit symbols. Rendered as a button when clickable. */
export function PlayingCard({ card, faceDown = false, size = 'md', selected = false, onClick }: Props) {
  const hidden = faceDown || !card
  const className = [
    'card',
    `card--${size}`,
    hidden ? 'card--back' : `card--${card.suit}`,
    selected ? 'card--selected' : '',
    onClick ? 'card--clickable' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const label = hidden ? 'Verdeckte Karte' : cardName(card.rank, card.suit)
  const face = hidden ? null : (
    <>
      <span className="card__corner" aria-hidden="true">
        <span className="card__rank">{RANK_LABELS[card.rank]}</span>
        <span className="card__suit">{SUIT_SYMBOLS[card.suit]}</span>
      </span>
      <span className="card__pip" aria-hidden="true">
        {SUIT_SYMBOLS[card.suit]}
      </span>
    </>
  )

  if (onClick) {
    return (
      <button type="button" className={className} aria-label={label} aria-pressed={selected} onClick={onClick}>
        {face}
      </button>
    )
  }
  return (
    <span className={className} role="img" aria-label={label}>
      {face}
    </span>
  )
}

interface RowProps {
  cards: (Card | undefined)[]
  size?: Props['size']
  label?: string
}

/** A row of cards; undefined entries render as empty slots (e.g. turn/river not dealt yet). */
export function CardRow({ cards, size, label }: RowProps) {
  return (
    <div className="card-row" role="group" aria-label={label}>
      {cards.map((c, i) => (c ? <PlayingCard key={i} card={c} size={size} /> : <span key={i} className={`card card--${size ?? 'md'} card--slot`} aria-hidden="true" />))}
    </div>
  )
}
