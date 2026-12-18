import type { PokerAction, TableSnapshot } from './quiz'

/**
 * Betting rules for a single decision point. Pure and deterministic, so the
 * Decision Trainer can only ever offer actions that are legal at this table.
 */

export function hero(table: TableSnapshot) {
  const p = table.players.find((pl) => pl.seat === table.heroSeat)
  if (!p) throw new Error('Hero-Sitz nicht am Tisch')
  return p
}

/** Highest amount any player has put in on the current street. */
export function currentBet(table: TableSnapshot): number {
  return Math.max(table.facingBet ?? 0, ...table.players.map((p) => p.committed))
}

/** What the hero still has to put in to continue (capped by their stack). */
export function amountToCall(table: TableSnapshot): number {
  const h = hero(table)
  return Math.min(h.stack, Math.max(0, currentBet(table) - h.committed))
}

/**
 * Legal actions for the hero.
 * - Nothing to call: check, and bet (or raise when blinds are already in, i.e. the BB option).
 * - Something to call: fold, call, raise.
 * - All-in whenever the hero has chips; if the stack does not even cover the call,
 *   calling *is* going all-in, so only fold and all-in remain.
 */
export function legalActions(table: TableSnapshot): PokerAction[] {
  const h = hero(table)
  if (h.folded || h.stack <= 0) return []
  const toCall = Math.max(0, currentBet(table) - h.committed)
  const someoneBet = currentBet(table) > 0
  // If every opponent still in the hand is all-in, nobody can respond to a raise.
  const opponentsCanAct = table.players.some((p) => p.seat !== h.seat && !p.folded && p.stack > 0)
  const actions: PokerAction[] = []
  if (!opponentsCanAct || table.raiseClosed) {
    if (toCall === 0) return ['check']
    return h.stack <= toCall ? ['fold', 'all-in'] : ['fold', 'call']
  }
  if (toCall === 0) {
    actions.push('check')
    if (h.stack > 0) actions.push(someoneBet ? 'raise' : 'bet')
  } else if (h.stack <= toCall) {
    actions.push('fold')
  } else {
    actions.push('fold', 'call', 'raise')
  }
  actions.push('all-in')
  return actions
}

/**
 * Validates a bet/raise size, given as the *total* the hero will have in front
 * of them on this street ("raise to"). Returns a German error or null.
 */
export function validateAmount(table: TableSnapshot, action: PokerAction, amount: number): string | null {
  if (action !== 'bet' && action !== 'raise') return null
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) return 'Bitte eine ganze Zahl eingeben.'
  const h = hero(table)
  const maxTotal = h.stack + h.committed
  const bet = currentBet(table)
  if (amount >= maxTotal) return `Das wären alle deine Chips – dafür gibt es „All-in“.`
  if (action === 'bet' && amount < table.blinds.big) return `Ein Bet muss mindestens einen Big Blind (${table.blinds.big}) groß sein.`
  if (action === 'raise') {
    const min = bet + lastRaiseIncrement(table)
    if (amount < min) return `Ein Raise muss mindestens auf ${min} gehen.`
  }
  return null
}

/**
 * Size of the last bet or raise on this street, read from the amounts in front
 * of the players: current bet minus the next-lower level (at least one big blind).
 * Blinds 1/2, UTG raises to 6 → 6 − 2 = 4, so the minimum re-raise is to 10.
 */
export function lastRaiseIncrement(table: TableSnapshot): number {
  if (table.lastRaise !== undefined) return Math.max(table.lastRaise, table.blinds.big)
  const bet = currentBet(table)
  const below = Math.max(0, ...table.players.map((p) => p.committed).filter((c) => c < bet))
  return Math.max(bet - below, table.blinds.big)
}
