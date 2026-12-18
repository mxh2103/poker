import type { CSSProperties } from 'react'
import type { Card } from '../domain/cards'
import type { TableSnapshot } from '../domain/quiz'
import { train } from '../i18n/de'
import { CardRow, PlayingCard } from './PlayingCard'

interface Props {
  table: TableSnapshot
  hole?: Card[]
  board?: Card[]
  /** Projector view: larger, and the hero is labelled by seat instead of "Du". */
  heroLabel?: string
}

const AREAS = ['bottom', 'left', 'top', 'right'] as const

/**
 * Original four-handed table. The hero always sits at the bottom; seats follow
 * clockwise. Opponents' cards are always face down – they are never part of the
 * prompt, so there is nothing to leak.
 */
export function DecisionTable({ table, hole, board = [], heroLabel = train.table.you }: Props) {
  const t = train.table
  const n = table.players.length
  const heroIndex = table.players.findIndex((p) => p.seat === table.heroSeat)
  const slots: (Card | undefined)[] = [...board, ...Array<undefined>(Math.max(0, 5 - board.length)).fill(undefined)]

  return (
    <div className="poker-table" role="group" aria-label="Spieltisch">
      {table.players.map((p, i) => {
        const area = AREAS[(i - heroIndex + n) % n]
        const isHero = p.seat === table.heroSeat
        return (
          <div key={p.seat} className={`seat seat--${area} ${p.folded ? 'seat--folded' : ''} ${isHero ? 'seat--hero' : ''}`} style={{ gridArea: area } as CSSProperties}>
            <div className="seat__head">
              <span className="seat__pos">{p.position}</span>
              {p.position === 'BTN' && <span className="dealer-chip" aria-label="Dealer-Button">D</span>}
              <span className="seat__name">{isHero ? heroLabel : p.name}</span>
            </div>
            <div className="seat__cards">
              {isHero && hole ? (
                <CardRow cards={hole} size="md" label="Deine Karten" />
              ) : p.folded ? (
                <span className="muted">{t.folded}</span>
              ) : (
                <span className="card-row" aria-label="Verdeckte Karten">
                  <PlayingCard faceDown size="sm" />
                  <PlayingCard faceDown size="sm" />
                </span>
              )}
            </div>
            <div className="seat__chips">
              <span>
                {t.stack}: <strong>{p.stackUnknown ? '?' : p.stack}</strong>
              </span>
              {p.committed > 0 && (
                <span className="bet-chip">
                  {t.bet}: <strong>{p.committed}</strong>
                </span>
              )}
            </div>
          </div>
        )
      })}
      <div className="table-center" style={{ gridArea: 'center' }}>
        <div className="table-center__meta">
          {table.street && <span className="badge">{t.streets[table.street]}</span>}
          <span className="badge">{t.blinds(table.blinds.small, table.blinds.big)}</span>
        </div>
        <CardRow cards={slots} size="md" label="Board" />
        <div className="table-center__pot">
          <span>
            {t.pot}: <strong>{table.pot}</strong>
          </span>
          <span>
            {t.toCall}: <strong>{table.toCall}</strong>
          </span>
        </div>
      </div>
    </div>
  )
}
