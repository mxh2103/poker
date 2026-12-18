import { assertUniqueCards, cardIndex, type Card } from './cards'
import { evaluateBest, HandCategory } from './evaluator'
import { straightOrFlushOuts } from './exercises/math'
import { hitProbability, requiredEquity } from './odds'
import type { PokerAction, TableSnapshot, TopicId } from './quiz'
import { legalActions, validateAmount } from './table'

/**
 * Manually entered hands for Session Review (the fallback until a real PokerTH
 * export has been inspected). A hand is replayed step by step so that the
 * learner sees exactly the situation before one of their own decisions – and
 * nothing that happened later.
 */

export type Position = TableSnapshot['players'][number]['position']
export type Street = NonNullable<TableSnapshot['street']>

/** Seat order around the table (clockwise). */
export const SEATS: Position[] = ['BTN', 'SB', 'BB', 'UTG']
const PREFLOP_ORDER: Position[] = ['UTG', 'BTN', 'SB', 'BB']
const POSTFLOP_ORDER: Position[] = ['SB', 'BB', 'UTG', 'BTN']
export const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river']
const BOARD_COUNT: Record<Street, number> = { preflop: 0, flop: 3, turn: 4, river: 5 }
const NAMES: Record<Position, string> = { BTN: 'Button', SB: 'Small Blind', BB: 'Big Blind', UTG: 'UTG' }

export interface HandAction {
  street: Street
  position: Position
  action: PokerAction
  /** For bet/raise: the total in front of the player on this street ("raise to"). */
  amount?: number
}

export interface ManualHand {
  id: string
  createdAt: string
  blinds: { small: number; big: number }
  hero: Position
  /** Stacks at the start of the hand, before blinds. */
  stacks: Record<Position, number>
  hole: Card[]
  /** Five slots; null = unknown or not dealt. Never guessed. */
  board: (Card | null)[]
  actions: HandAction[]
  note?: string
  /** Seats nobody sat in (three-handed hands). Default: all four seats are taken. */
  absent?: Position[]
  /** Stacks that the source did not contain; the stored number is only a placeholder for the rules engine. */
  unknownStacks?: Position[]
  /** Player names from an imported log. */
  names?: Partial<Record<Position, string>>
}

export function seatName(hand: ManualHand, pos: Position): string {
  return hand.names?.[pos] ?? NAMES[pos]
}

export function emptyHand(now = new Date()): ManualHand {
  return {
    id: `h-${now.getTime()}`,
    createdAt: now.toISOString(),
    blinds: { small: 1, big: 2 },
    hero: 'BTN',
    stacks: { BTN: 200, SB: 200, BB: 200, UTG: 200 },
    hole: [],
    board: [null, null, null, null, null],
    actions: [],
  }
}

interface Seat {
  position: Position
  stack: number
  committed: number
  /** Everything this player has put in during the whole hand. */
  invested: number
  folded: boolean
}

/** Betting state of the current street. */
export interface Round {
  /** What everyone has to match. Preflop at least the big blind, even if the BB is short. */
  facingBet: number
  /** Size of the last full bet or raise (the minimum raise increment). */
  lastFullRaise: number
  /**
   * The bet each player last acted against. A player may raise again only if the
   * bet has since grown by at least a full raise – possibly through several short
   * all-ins together (TDA reopening rule); otherwise they may only call or fold.
   */
  actedAgainst: Partial<Record<Position, number>>
}

export interface ReplayState {
  street: Street
  seats: Seat[]
  pot: number
  history: string[]
  round: Round
}

function freshRound(street: Street, blinds: ManualHand['blinds']): Round {
  return { facingBet: street === 'preflop' ? blinds.big : 0, lastFullRaise: blinds.big, actedAgainst: {} }
}

function verb(a: HandAction, put: number): string {
  switch (a.action) {
    case 'fold':
      return 'foldet'
    case 'check':
      return 'checkt'
    case 'call':
      return `callt ${put}`
    case 'bet':
      return `setzt ${a.amount}`
    case 'raise':
      return `erhöht auf ${a.amount}`
    case 'all-in':
      return `geht All-in (${put})`
  }
}

function snapshotFor(state: ReplayState, hand: ManualHand, actor: Position): TableSnapshot {
  const base: TableSnapshot = {
    players: state.seats
      .map((s, seat) => ({
        seat,
        name: seatName(hand, s.position),
        position: s.position,
        stack: s.stack,
        committed: s.committed,
        folded: s.folded,
        ...(hand.unknownStacks?.includes(s.position) ? { stackUnknown: true } : {}),
      }))
      .filter((p) => !hand.absent?.includes(p.position)),
    heroSeat: SEATS.indexOf(actor),
    blinds: hand.blinds,
    pot: state.pot,
    toCall: 0,
    street: state.street,
    history: [...state.history],
  }
  const me = base.players.find((p) => p.seat === base.heroSeat)!
  const bet = Math.max(state.round.facingBet, ...base.players.map((p) => p.committed))
  return {
    ...base,
    toCall: Math.min(me.stack, Math.max(0, bet - me.committed)),
    facingBet: bet,
    lastRaise: state.round.lastFullRaise,
    raiseClosed: raiseClosed(state.round, bet, actor),
  }
}

function raiseClosed(round: Round, bet: number, actor: Position): boolean {
  const before = round.actedAgainst[actor]
  return before !== undefined && bet - before < round.lastFullRaise
}

/** The next player in acting order after `last` (or the first of the street) who still has to act. */
function nextToAct(street: Street, last: Position | null, open: Position[]): Position | undefined {
  const order = actingOrder(street)
  const start = last === null ? 0 : order.indexOf(last) + 1
  for (let k = 0; k < order.length; k++) {
    const pos = order[(start + k) % order.length]
    if (open.includes(pos)) return pos
  }
  return undefined
}

function blindProblem(blinds: ManualHand['blinds']): string | undefined {
  const ok = (n: number) => Number.isInteger(n) && n > 0
  if (!ok(blinds.small) || !ok(blinds.big)) return 'Blinds müssen positive ganze Zahlen sein.'
  if (blinds.small > blinds.big) return 'Der Small Blind darf nicht größer als der Big Blind sein.'
  return undefined
}

export class ReplayError extends Error {
  readonly index: number
  constructor(index: number, message: string) {
    super(index < 0 ? message : `Aktion ${index + 1}: ${message}`)
    this.index = index
  }
}

/**
 * Replays the first `upTo` actions. Throws ReplayError for an illegal action
 * (wrong street order, check facing a bet, too small raise, more chips than the stack …).
 */
export function replay(hand: ManualHand, upTo = hand.actions.length): ReplayState {
  const blindError = blindProblem(hand.blinds)
  if (blindError) throw new ReplayError(-1, blindError)
  const absent = (pos: Position) => hand.absent?.includes(pos) ?? false
  if (absent('SB') || absent('BB') || absent(hand.hero)) throw new ReplayError(-1, 'Small Blind, Big Blind und du müssen am Tisch sitzen.')
  const seats: Seat[] = SEATS.map((position) => ({ position, stack: absent(position) ? 0 : hand.stacks[position], committed: 0, invested: 0, folded: absent(position) }))
  const name = (pos: Position) => seatName(hand, pos)
  const post = (pos: Position, amount: number) => {
    const s = seats[SEATS.indexOf(pos)]
    const put = Math.min(amount, s.stack)
    s.stack -= put
    s.committed += put
    s.invested += put
    return put
  }
  /** Players who still have to act in the current betting round. */
  let pending = new Set<Position>(seats.filter((s) => s.stack > 0).map((s) => s.position))
  /** Who acted last on this street; the next actor is the next open seat after them. */
  let lastActor: Position | null = null
  let round = freshRound('preflop', hand.blinds)
  const stillToAct = () => {
    const live = seats.filter((s) => !s.folded)
    if (live.length < 2) return []
    const bet = Math.max(round.facingBet, ...seats.map((s) => s.committed))
    const canAct = live.filter((s) => s.stack > 0)
    // Nobody left to bet against: only an open call still has to be answered.
    if (canAct.length < 2) return canAct.filter((s) => s.committed < bet)
    return canAct.filter((s) => pending.has(s.position) || s.committed < bet)
  }
  let pot = post('SB', hand.blinds.small) + post('BB', hand.blinds.big)
  const history = [`Blinds ${hand.blinds.small}/${hand.blinds.big}.`]
  let street: Street = 'preflop'

  for (let i = 0; i < upTo; i++) {
    const a = hand.actions[i]
    if (STREETS.indexOf(a.street) < STREETS.indexOf(street)) throw new ReplayError(i, 'Straße liegt vor der vorherigen Aktion.')
    if (seats.filter((s) => !s.folded).length < 2) throw new ReplayError(i, 'Die Hand ist schon vorbei – alle anderen haben gefoldet.')
    if (a.street !== street) {
      const open = stillToAct()
      if (open.length) throw new ReplayError(i, `Die Setzrunde (${street}) ist noch nicht fertig: ${open.map((s) => name(s.position)).join(', ')} muss noch handeln.`)
      if (STREETS.indexOf(a.street) !== STREETS.indexOf(street) + 1 && seats.filter((s) => !s.folded && s.stack > 0).length >= 2)
        throw new ReplayError(i, 'Eine Straße wurde übersprungen.')
      street = a.street
      pending = new Set(seats.filter((s) => !s.folded && s.stack > 0).map((s) => s.position))
      lastActor = null
      round = freshRound(street, hand.blinds)
      for (const s of seats) s.committed = 0
      const shown = hand.board.slice(0, BOARD_COUNT[street])
      history.push(`${street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River'}${shown.every(Boolean) ? '' : ' (Karten teilweise unbekannt)'}: Pot ${pot}.`)
    }
    const seat = seats[SEATS.indexOf(a.position)]
    if (seat.folded) throw new ReplayError(i, `${name(a.position)} hat schon gefoldet.`)
    const next = nextToAct(street, lastActor, stillToAct().map((x) => x.position))
    if (next !== a.position) throw new ReplayError(i, `${name(a.position)} ist hier nicht am Zug${next ? ` – zuerst ist ${name(next)} dran` : ''}.`)
    const table = snapshotFor({ street, seats, pot, history, round }, hand, a.position)
    const legal = legalActions(table)
    if (!legal.includes(a.action)) throw new ReplayError(i, `${name(a.position)} kann hier nicht „${a.action}“ (erlaubt: ${legal.join(', ') || 'nichts'}).`)
    let put = 0
    if (a.action === 'fold') seat.folded = true
    else if (a.action === 'call') put = post(a.position, table.toCall)
    else if (a.action === 'all-in') put = post(a.position, seat.stack)
    else if (a.action === 'bet' || a.action === 'raise') {
      if (a.amount === undefined) throw new ReplayError(i, 'Bitte einen Betrag angeben.')
      const err = validateAmount(table, a.action, a.amount)
      if (err) throw new ReplayError(i, err)
      put = post(a.position, a.amount - seat.committed)
    }
    pot += put
    pending.delete(a.position)
    lastActor = a.position
    const facing = table.facingBet ?? 0
    if (seat.committed > facing) {
      // Everyone else still in the hand has to respond to the higher bet …
      pending = new Set(seats.filter((s) => !s.folded && s.stack > 0 && s !== seat).map((s) => s.position))
      const increment = seat.committed - facing
      // … but only a full bet/raise reopens raising for players who already acted.
      const lastFullRaise = increment >= round.lastFullRaise ? increment : round.lastFullRaise
      round = { facingBet: seat.committed, lastFullRaise, actedAgainst: { ...round.actedAgainst, [a.position]: seat.committed } }
    } else {
      round = { ...round, actedAgainst: { ...round.actedAgainst, [a.position]: facing } }
    }
    history.push(`${name(a.position)}${a.position === hand.hero ? ' (du)' : ''} ${verb(a, put)}.`)
  }
  return { street, seats, pot, history, round }
}

/** Indices of the hero's own decisions – the points a review can pause at. */
export function heroDecisionPoints(hand: ManualHand): number[] {
  return hand.actions.flatMap((a, i) => (a.position === hand.hero ? [i] : []))
}

export interface DecisionPoint {
  table: TableSnapshot
  hole: Card[]
  /** Only the board cards that were visible at that moment (null = unknown). */
  board: (Card | null)[]
  /** What the hero actually did – hidden until the new answer is locked. */
  actual: HandAction
  /**
   * The part of the pot the hero can actually win by calling: chips beyond the
   * hero's stack (unmatched excess, side pots) are left out.
   */
  winnablePot: number
}

/** The table as the player of action `index` saw it right before acting. */
export function tableBefore(hand: ManualHand, index: number): { table: TableSnapshot; state: ReplayState } {
  const actual = hand.actions[index]
  const state = replay(hand, index)
  // The street may change with this very action (first action on the flop).
  const street = actual.street
  const visible = { ...state, street, seats: state.street === street ? state.seats : state.seats.map((s) => ({ ...s, committed: 0 })) }
  if (state.street !== street) visible.round = freshRound(street, hand.blinds)
  if (state.street !== street) visible.history = [...state.history, `${street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River'}: Pot ${state.pot}.`]
  return { table: snapshotFor(visible, hand, actual.position), state }
}

export function decisionPoint(hand: ManualHand, index: number): DecisionPoint {
  const actual = hand.actions[index]
  if (!actual || actual.position !== hand.hero) throw new Error('Keine eigene Entscheidung an dieser Stelle')
  const street = actual.street
  const { table, state } = tableBefore(hand, index)
  const heroSeat = state.seats[SEATS.indexOf(hand.hero)]
  const cap = heroSeat.invested + table.toCall
  const winnablePot = state.seats.reduce((sum, s) => sum + (s === heroSeat ? s.invested : Math.min(s.invested, cap)), 0)
  return {
    table,
    winnablePot,
    hole: hand.hole,
    board: hand.board.slice(0, BOARD_COUNT[street]),
    actual,
  }
}

export interface ReviewFacts {
  /** Required equity for a call (simplified), if there was something to call. */
  needed?: number
  /** Best hand at that moment; undefined if board cards are unknown. */
  category?: HandCategory
  outs?: number
  /** Chance to hit straight/flush outs by the river. */
  hit?: number
  unknownBoard: boolean
}

/** Objective facts about a decision point. Nothing about hidden opponent cards. */
export function reviewFacts(p: DecisionPoint): ReviewFacts {
  const unknownBoard = p.board.some((c) => c === null) || p.hole.length !== 2
  const facts: ReviewFacts = { unknownBoard }
  if (p.table.toCall > 0) facts.needed = requiredEquity(p.winnablePot, p.table.toCall)
  if (unknownBoard) return facts
  const board = p.board as Card[]
  if (board.length >= 3) {
    facts.category = evaluateBest([...p.hole, ...board]).category
    if (board.length < 5 && facts.category < HandCategory.Straight) {
      facts.outs = straightOrFlushOuts(p.hole, board).length
      facts.hit = board.length === 3 ? hitProbability(facts.outs, 47, 2) : hitProbability(facts.outs, 46, 1)
    }
  }
  return facts
}

/** Mistake categories a learner can tag, and the exercises they lead to tomorrow. */
export const MISTAKE_CATEGORIES = {
  'pot-odds': { label: 'Pot Odds / Preis', topic: 'pot-odds', gen: 'pot-odds-call' },
  outs: { label: 'Outs falsch eingeschätzt', topic: 'outs', gen: 'outs-count' },
  handstaerke: { label: 'Handstärke falsch gelesen', topic: 'handrangfolge', gen: 'compare-hands' },
  position: { label: 'Position nicht beachtet', topic: 'position', gen: 'rules-position' },
  starthand: { label: 'Starthand zu schwach', topic: 'starthaende', gen: 'rules-starthaende' },
  gegner: { label: 'Gegner falsch eingeschätzt', topic: 'gegner', gen: 'strategy-gegner' },
  ergebnis: { label: 'Vom Ergebnis leiten lassen', topic: 'fehler', gen: 'strategy-fehler' },
} as const satisfies Record<string, { label: string; topic: TopicId; gen: string }>
export type MistakeCategory = keyof typeof MISTAKE_CATEGORIES

/**
 * A conservative automatic hint: the hero called with only a draw (no pair+)
 * while the hit chance was clearly below the price. Everything else is left to
 * the learner's own judgement.
 */
export function suggestedMistakes(p: DecisionPoint, facts: ReviewFacts): MistakeCategory[] {
  const out: MistakeCategory[] = []
  if (
    p.actual.action === 'call' &&
    facts.needed !== undefined &&
    facts.hit !== undefined &&
    facts.category !== undefined &&
    facts.category <= HandCategory.HighCard &&
    facts.hit + 0.03 < facts.needed
  ) {
    out.push('pot-odds')
  }
  return out
}

/** Validates the cards of a hand: hole cards complete, no duplicates. Returns German errors. */
export function handProblems(hand: ManualHand): string[] {
  const problems: string[] = []
  if (hand.hole.length !== 2) problems.push('Bitte beide eigenen Karten eintragen.')
  const known = [...hand.hole, ...hand.board.filter((c): c is Card => c !== null)]
  try {
    assertUniqueCards(known)
  } catch (e) {
    problems.push((e as Error).message)
  }
  const blindError = blindProblem(hand.blinds)
  if (blindError) problems.push(blindError)
  for (const pos of SEATS) {
    if (hand.absent?.includes(pos)) continue
    if (!Number.isInteger(hand.stacks[pos]) || hand.stacks[pos] <= 0) problems.push(`Stack ${NAMES[pos]} muss eine positive ganze Zahl sein.`)
  }
  if (!blindError) {
    try {
      replay(hand)
    } catch (e) {
      problems.push((e as Error).message)
    }
  }
  if (heroDecisionPoints(hand).length === 0) problems.push('Es gibt noch keine eigene Aktion, die man nachspielen könnte.')
  return problems
}

/** Content fingerprint for duplicate detection (ignores id and creation time). */
export function handFingerprint(hand: ManualHand): string {
  const c = (x: Card | null) => (x ? cardIndex(x) : -1)
  return JSON.stringify([hand.blinds, hand.hero, hand.stacks, hand.hole.map(c), hand.board.map(c), hand.actions, hand.absent ?? []])
}

/** Usual acting order on a street (for the entry form's suggestions). */
export function actingOrder(street: Street): Position[] {
  return street === 'preflop' ? PREFLOP_ORDER : POSTFLOP_ORDER
}
