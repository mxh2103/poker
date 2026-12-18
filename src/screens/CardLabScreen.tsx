import { useMemo, useState } from 'react'
import { CardRow } from '../components/PlayingCard'
import { Deck, randomSeed } from '../domain/rng'
import { de } from '../i18n/de'

/** Card component showcase. Deliberately shows no hand evaluation (think first, feedback second). */
export function CardLabScreen() {
  const [seed, setSeed] = useState(() => randomSeed())
  const { hole, board } = useMemo(() => {
    const deck = new Deck(seed)
    return { hole: deck.draw(2), board: deck.draw(5) }
  }, [seed])

  return (
    <section className="panel">
      <h1>{de.cardLab.title}</h1>
      <p className="muted">{de.cardLab.text}</p>
      <div className="felt">
        <h2 className="felt__label">{de.cardLab.board}</h2>
        <CardRow cards={board} size="lg" label={de.cardLab.board} />
        <h2 className="felt__label">{de.cardLab.hole}</h2>
        <CardRow cards={hole} size="lg" label={de.cardLab.hole} />
      </div>
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => setSeed(randomSeed())}>
          {de.cardLab.shuffle}
        </button>
        <span className="muted">
          {de.cardLab.seed}: <code>{seed}</code>
        </span>
      </div>
    </section>
  )
}
