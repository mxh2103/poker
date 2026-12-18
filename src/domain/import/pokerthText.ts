import { assertUniqueCards, card, type Card } from '../cards'
import { replay, tableBefore, heroDecisionPoints, type HandAction, type ManualHand, type Position, type Street } from '../handHistory'
import { legalActions } from '../table'

/**
 * Import for the text protocol that the PokerTH web client exports
 * ("PokerTH — Protokoll"). Checked against a real export (18.12.2026).
 *
 * What the format contains, and how it is read:
 * - Header "Protokoll — Tisch von <Name> — <Datum>": <Name> is you.
 * - Per hand: number, blinds, dealer ("Geber"), your own hole cards (also after a fold).
 * - Actions "<Name>: Fold|Check|Call|Bet|Raise|All-in [Betrag]". The amount is
 *   the player's **total on this street** ("raise to"), not the increment:
 *   "Raise 84" then "Raise 259" then "Call 259"; "Fold 10" is the small blind
 *   that was already in.
 * - Street lines "--- Flop [3♠, Q♥, 9♠] · Pot: 538 ---" with the pot at that point.
 * - Winners "🏆 <Name> +<Betrag>" (an uncalled rest comes back as its own line),
 *   showdowns "<Name>: <Karten> — <Hand>", "☠ <Name> ausgeschieden".
 *
 * What it does **not** contain: stacks. Only a player who went all-in reveals
 * theirs; every other stack stays unknown and is shown as "?".
 * Seats are read from the preflop order (first actor is UTG, or the button
 * three-handed) and checked against the dealer. Every hand is replayed with
 * the same rules engine as manual entry, and the pots printed in the log must
 * come out exactly – otherwise the hand is not imported.
 */

export interface ImportedHand {
  number: number
  /** Present only if the hand replays and matches the log. */
  hand?: ManualHand
  problems: string[]
  /** e.g. "Hand #8 · 5♦ 7♠ · du: Call, Call, Call, All-in". */
  summary: string
  /** The log stops inside this hand (the export was cut off). */
  truncated: boolean
  heroDecisions: number
}

export interface PokerThImport {
  hero?: string
  /** Date/time from the header, as written. */
  played?: string
  hands: ImportedHand[]
  /** Problems with the file as a whole (e.g. not a PokerTH protocol). */
  problems: string[]
}

const SUIT: Record<string, string> = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c', '♤': 's', '♡': 'h', '♢': 'd', '♧': 'c' }
const ACTION: Record<string, HandAction['action']> = { Fold: 'fold', Check: 'check', Call: 'call', Bet: 'bet', Raise: 'raise', 'All-in': 'all-in' }
const STREET: Record<string, Street> = { Flop: 'flop', Turn: 'turn', River: 'river' }

/** "1 243" / "1.243" / "1 243" → 1243 */
function num(s: string): number {
  return Number(s.replace(/[\s\u00a0\u202f.]/g, ''))
}

function parseCard(token: string): Card {
  const m = /^(10|[2-9TJQKA])\s*([♠♥♦♣♤♡♢♧])\uFE0F?$/.exec(token.trim())
  if (!m) throw new Error(`Unbekannte Karte „${token}“`)
  return card(`${m[1] === '10' ? 'T' : m[1]}${SUIT[m[2]]}`)
}

function parseCards(list: string): Card[] {
  return list
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(parseCard)
}

export function looksLikePokerThText(text: string): boolean {
  return /PokerTH/.test(text.slice(0, 400)) && /══ Hand # \d+/.test(text)
}

interface RawAction {
  name: string
  action: HandAction['action']
  amount?: number
  street: Street
}

interface RawHand {
  number: number
  blinds: { small: number; big: number }
  dealer?: string
  hole?: string
  actions: RawAction[]
  /** Street lines: pot as printed, and how many actions came before it. */
  streets: { street: Street; cards: string; pot: number; after: number }[]
  wins: { name: string; amount: number }[]
  others: Set<string>
  unknownLines: string[]
}

const RE = {
  header: /Tisch von (.+?) — (.+)$/,
  hand: /^══ Hand # (\d+) — Blinds ([\d\s\u00a0\u202f.]+)\/([\d\s\u00a0\u202f.]+) ══$/,
  dealer: /^🔘\s*Geber: (.+)$/,
  hole: /^Meine Karten: (.+)$/,
  street: /^--- (Flop|Turn|River) \[(.*)\] · Pot: ([\d\s\u00a0\u202f.]+) ---$/,
  win: /^🏆\s*(.+?) \+([\d\s\u00a0\u202f.]+)$/,
  out: /^☠\s*(.+) ausgeschieden$/,
  action: /^(.+?): (Fold|Check|Call|Bet|Raise|All-in)(?: ([\d\s\u00a0\u202f.]+))?$/,
  show: /^(.+?): (.+?) — /,
}

function split(text: string): { hero?: string; played?: string; raw: RawHand[]; problems: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim())
  const raw: RawHand[] = []
  let hero: string | undefined
  let played: string | undefined
  let cur: RawHand | undefined
  for (const line of lines) {
    if (!line) continue
    let m: RegExpExecArray | null
    if (!cur && (m = RE.header.exec(line))) {
      hero = m[1].trim()
      played = m[2].trim()
    } else if ((m = RE.hand.exec(line))) {
      cur = { number: Number(m[1]), blinds: { small: num(m[2]), big: num(m[3]) }, actions: [], streets: [], wins: [], others: new Set(), unknownLines: [] }
      raw.push(cur)
    } else if (!cur) {
      continue
    } else if ((m = RE.dealer.exec(line))) {
      cur.dealer = m[1].trim()
    } else if ((m = RE.hole.exec(line))) {
      cur.hole = m[1].trim()
    } else if ((m = RE.street.exec(line))) {
      cur.streets.push({ street: STREET[m[1]], cards: m[2], pot: num(m[3]), after: cur.actions.length })
    } else if ((m = RE.win.exec(line))) {
      cur.wins.push({ name: m[1].trim(), amount: num(m[2]) })
    } else if ((m = RE.out.exec(line))) {
      // Information only: the player is gone from the next hand on.
    } else if ((m = RE.action.exec(line))) {
      const street = cur.streets.at(-1)?.street ?? 'preflop'
      cur.actions.push({ name: m[1].trim(), action: ACTION[m[2]], amount: m[3] !== undefined ? num(m[3]) : undefined, street })
    } else if ((m = RE.show.exec(line))) {
      cur.others.add(m[1].trim()) // showdown – the cards themselves are not used
    } else {
      cur.unknownLines.push(line)
    }
  }
  const problems: string[] = []
  if (!raw.length) problems.push('Keine Hände gefunden. Ist das ein PokerTH-Protokoll?')
  if (!hero) problems.push('Kopfzeile „Tisch von …“ fehlt – unklar, welcher Spieler du bist.')
  return { hero, played, raw, problems }
}

const ORDER: Record<number, Position[]> = { 3: ['BTN', 'SB', 'BB'], 4: ['UTG', 'BTN', 'SB', 'BB'] }

function build(r: RawHand, hero: string, played: string | undefined, now: Date, isLast: boolean): ImportedHand {
  const problems: string[] = []
  const truncated = isLast && r.wins.length === 0
  const heroActs = r.actions.filter((a) => a.name === hero).map((a) => a.action)
  const summary = `Hand #${r.number}${r.hole ? ` · ${r.hole}` : ''}${heroActs.length ? ` · du: ${heroActs.map((a) => a[0].toUpperCase() + a.slice(1)).join(', ')}` : ''}`
  const result = (extra: Partial<ImportedHand> = {}): ImportedHand => ({ number: r.number, problems, summary, truncated, heroDecisions: 0, ...extra })

  if (r.unknownLines.length) problems.push(`Unbekannte Zeile: „${r.unknownLines[0]}“`)
  if (!r.hole) problems.push('Deine Karten fehlen.')

  // Seats: preflop order of first appearance, plus a big blind that never acted (walk).
  const seq: string[] = []
  for (const a of r.actions) if (a.street === 'preflop' && !seq.includes(a.name)) seq.push(a.name)
  // You were dealt in ("Meine Karten"), even if the log stops before your first action.
  const roster = new Set([...r.actions.map((a) => a.name), ...r.wins.map((w) => w.name), ...r.others, ...(r.hole ? [hero] : [])])
  for (const n of roster) if (!seq.includes(n)) seq.push(n)
  const order = ORDER[seq.length]
  if (!order) {
    problems.push(`${seq.length} Spieler am Tisch – unterstützt sind bisher 3 oder 4.`)
    return result()
  }
  const pos = new Map(seq.map((n, i) => [n, order[i]]))
  if (r.dealer && pos.get(r.dealer) !== 'BTN') problems.push(`Geber „${r.dealer}“ passt nicht zur Reihenfolge der Aktionen.`)
  if (!pos.has(hero)) problems.push('Du kommst in dieser Hand nicht vor.')
  if (problems.length) return result()

  let hole: Card[] = []
  const board: (Card | null)[] = [null, null, null, null, null]
  try {
    hole = parseCards(r.hole!)
    const expected: Street[] = ['flop', 'turn', 'river']
    const want: Record<string, number> = { flop: 3, turn: 1, river: 1 }
    r.streets.forEach((s, i) => {
      if (s.street !== expected[i]) throw new Error(`Straßen in falscher Reihenfolge: „${s.street}“ an Stelle ${i + 1}.`)
      const n = parseCards(s.cards).length
      if (n !== want[s.street]) throw new Error(`${s.street === 'flop' ? 'Flop' : s.street === 'turn' ? 'Turn' : 'River'} hat ${n} statt ${want[s.street]} Karte(n).`)
    })
    const shown = r.streets.flatMap((s) => parseCards(s.cards))
    shown.slice(0, 5).forEach((c, i) => (board[i] = c))
    if (hole.length !== 2) throw new Error(`Deine Karten „${r.hole}“ sind keine zwei Karten.`)
    assertUniqueCards([...hole, ...shown])
  } catch (e) {
    problems.push((e as Error).message)
    return result()
  }

  // Stacks: only all-in players reveal theirs (everything they put in, over all streets).
  const total = new Map<string, number>()
  const allIn = new Set<string>()
  for (const n of seq) {
    const perStreet = new Map<Street, number>()
    if (pos.get(n) === 'SB') perStreet.set('preflop', r.blinds.small)
    if (pos.get(n) === 'BB') perStreet.set('preflop', r.blinds.big)
    for (const a of r.actions) {
      if (a.name !== n || a.amount === undefined) continue
      perStreet.set(a.street, Math.max(perStreet.get(a.street) ?? 0, a.amount))
      if (a.action === 'all-in') allIn.add(n)
    }
    total.set(n, [...perStreet.values()].reduce((x, y) => x + y, 0))
  }
  const placeholder = [...total.values()].reduce((x, y) => x + y, 0) + 100 * r.blinds.big
  const stacks = { BTN: 0, SB: 0, BB: 0, UTG: 0 } as Record<Position, number>
  const names: Partial<Record<Position, string>> = {}
  for (const n of seq) {
    const p = pos.get(n)!
    stacks[p] = allIn.has(n) ? total.get(n)! : placeholder
    names[p] = n
  }

  const hand: ManualHand = {
    id: `pokerth-${(played ?? '').replace(/\D/g, '')}-${r.number}`,
    createdAt: now.toISOString(),
    blinds: r.blinds,
    hero: pos.get(hero)!,
    stacks,
    hole,
    board,
    actions: r.actions.map((a) => ({
      street: a.street,
      position: pos.get(a.name)!,
      action: a.action,
      ...(a.action === 'bet' || a.action === 'raise' ? { amount: a.amount } : {}),
    })),
    note: `PokerTH${played ? `, ${played}` : ''}, Hand #${r.number}${truncated ? ' (Protokoll endet in dieser Hand)' : ''}`,
    names,
    ...(order.length === 3 ? { absent: ['UTG'] as Position[] } : {}),
    unknownStacks: seq.filter((n) => !allIn.has(n)).map((n) => pos.get(n)!),
  }

  // PokerTH writes "All-in" also when the player only calls with a bigger stack
  // (nobody left to raise against); the rest comes back. That is a call here.
  const uncalledAt: number[] = []
  try {
    for (let i = 0; i < hand.actions.length; i++) {
      const a = hand.actions[i]
      if (a.action !== 'all-in') continue
      const { table } = tableBefore(hand, i)
      const legal = legalActions(table)
      if (!legal.includes('all-in') && legal.includes('call')) {
        const me = table.players.find((p) => p.seat === table.heroSeat)!
        const said = r.actions[i].amount ?? 0
        hand.actions[i] = { ...a, action: 'call' }
        uncalledAt[i] = Math.max(0, said - me.committed - table.toCall)
      }
    }
    // Every amount in the log ("Call 259", "Fold 10", "All-in 87") is the player's
    // street total after the action; it has to match the replay exactly.
    for (let i = 0; i < hand.actions.length; i++) {
      const said = r.actions[i].amount
      if (said === undefined || uncalledAt[i] !== undefined) continue
      const after = replay(hand, i + 1).seats.find((x) => x.position === hand.actions[i].position)!
      if (after.committed !== said)
        problems.push(`Aktion ${i + 1} (${r.actions[i].name}: ${r.actions[i].action} ${said}): nachgerechnet stehen danach ${after.committed} im Pot dieser Straße.`)
    }
    const uncalledBefore = (k: number) => uncalledAt.slice(0, k).reduce((x, y) => x + (y ?? 0), 0)
    const final = replay(hand)
    for (const s of r.streets) {
      const pot = replay(hand, s.after).pot + uncalledBefore(s.after)
      if (pot !== s.pot) problems.push(`${s.street === 'flop' ? 'Flop' : s.street === 'turn' ? 'Turn' : 'River'}: Pot laut Protokoll ${s.pot}, nachgerechnet ${pot}.`)
    }
    if (r.wins.length) {
      const won = r.wins.reduce((x, w) => x + w.amount, 0)
      const pot = final.pot + uncalledBefore(hand.actions.length)
      if (won !== pot) problems.push(`Gewinne laut Protokoll ${won}, nachgerechnet ${pot}.`)
    }
  } catch (e) {
    problems.push((e as Error).message)
  }
  if (problems.length) return result()
  return result({ hand, heroDecisions: heroDecisionPoints(hand).length })
}

export function parsePokerThText(text: string, now = new Date()): PokerThImport {
  const { hero, played, raw, problems } = split(text)
  if (!hero) return { hero, played, hands: [], problems }
  return { hero, played, problems, hands: raw.map((r, i) => build(r, hero, played, now, i === raw.length - 1)) }
}
