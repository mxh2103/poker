import { useState } from 'react'
import { RANKS, SUITS, sameCard, type Card } from '../domain/cards'
import { cardName, RANK_LABELS, SUIT_SYMBOLS } from '../i18n/de'
import { PlayingCard } from './PlayingCard'

interface Props {
  label: string
  slots: (Card | null)[]
  /** Cards used elsewhere in the hand (cannot be picked twice). */
  used: Card[]
  onChange: (slots: (Card | null)[]) => void
  /** Slots that may stay empty are shown as "unbekannt". */
  optional?: boolean
}

/** Pick cards for a row of slots via a 52-card grid. Keyboard friendly, no drag and drop. */
export function CardPicker({ label, slots, used, onChange, optional = false }: Props) {
  const [active, setActive] = useState<number>()
  const taken = (c: Card) => used.some((u) => sameCard(u, c)) || slots.some((s, i) => i !== active && s && sameCard(s, c))
  const set = (i: number, c: Card | null) => {
    const next = [...slots]
    next[i] = c
    onChange(next)
    setActive(undefined)
  }
  return (
    <fieldset className="setup card-picker">
      <legend>{label}</legend>
      <div className="card-row">
        {slots.map((c, i) => (
          <button
            key={i}
            type="button"
            className={`slot-btn ${active === i ? 'slot-btn--active' : ''}`}
            aria-label={`${label} ${i + 1}: ${c ? cardName(c.rank, c.suit) : optional ? 'unbekannt' : 'leer'} – ändern`}
            onClick={() => setActive(active === i ? undefined : i)}
          >
            {c ? <PlayingCard card={c} size="sm" /> : <span className="card card--sm card--slot">{optional ? '?' : '+'}</span>}
          </button>
        ))}
      </div>
      {active !== undefined && (
        <div className="picker-grid" role="group" aria-label="Karte wählen">
          {SUITS.map((suit) => (
            <div key={suit} className={`picker-row card--${suit}`}>
              {[...RANKS].reverse().map((rank) => {
                const c = { rank, suit }
                return (
                  <button key={rank} type="button" className="picker-card" disabled={taken(c)} aria-label={cardName(rank, suit)} onClick={() => set(active, c)}>
                    {RANK_LABELS[rank]}
                    {SUIT_SYMBOLS[suit]}
                  </button>
                )
              })}
            </div>
          ))}
          <button type="button" className="btn btn--small" onClick={() => set(active, null)}>
            {optional ? 'Unbekannt / nicht gesehen' : 'Leeren'}
          </button>
        </div>
      )}
    </fieldset>
  )
}
