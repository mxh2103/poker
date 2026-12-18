import { cards as parseCards, SUITS, type Card, type Suit } from '../cards'
import { hitProbability, requiredEquity } from '../odds'
import type { PokerAction, Question, TableSnapshot, TopicId } from '../quiz'
import { amountToCall, legalActions } from '../table'
import { straightOrFlushOuts } from './math'
import { pct } from './text'
import { questionId, type Generator } from './types'
import { createRng, shuffle } from './util'

/**
 * Curated Decision Trainer scenarios at a four-handed table.
 *
 * These are strategy questions: several actions can be defensible, and every
 * explanation states its assumptions. Numbers (pot odds, outs, hit chances) are
 * computed from the table and the cards, never typed in by hand.
 *
 * A seed relabels the suits (♠→♥ …). That keeps the poker situation identical
 * while the cards look different on a repeat, so explanations never name suits.
 */

type Position = TableSnapshot['players'][number]['position']
const SEATS: Position[] = ['BTN', 'SB', 'BB', 'UTG']
const NAMES: Record<Position, string> = { BTN: 'Button', SB: 'Small Blind', BB: 'Big Blind', UTG: 'UTG' }

interface Ctx {
  toCall: number
  pot: number
  /** Required equity to call, as a fraction. */
  need: number
  outs: number
  /** Chance to hit one of the straight/flush outs by the river. */
  hit: number
}

interface Scenario {
  id: string
  topic: TopicId
  title: string
  street: NonNullable<TableSnapshot['street']>
  hero: Position
  hole: string
  board: string
  /** Stack behind (not yet committed) per position. */
  stacks: Record<Position, number>
  /** Committed on the current street. */
  committed?: Partial<Record<Position, number>>
  folded?: Position[]
  /** Total in the middle, including `committed`. */
  pot: number
  history: string[]
  question?: string
  accepted: PokerAction[]
  alternatives: Partial<Record<PokerAction, string>>
  hint: string
  explanation: (c: Ctx) => string
  math?: (c: Ctx) => string[]
  assumptions: string[]
  takeaway: string
}

const deep = (over: Partial<Record<Position, number>> = {}): Record<Position, number> => ({
  BTN: 200,
  SB: 200,
  BB: 200,
  UTG: 200,
  ...over,
})

const potOddsMath = (c: Ctx): string[] => [
  `Pot inklusive Bet: ${c.pot}, du zahlst ${c.toCall}`,
  `Benötigte Equity: ${c.toCall} / (${c.pot} + ${c.toCall}) ≈ ${pct(c.need)}`,
]

const drawMath = (street: 'flop' | 'turn') => (c: Ctx): string[] => [
  `Outs für Flush/Straße: ${c.outs}`,
  street === 'turn'
    ? `Treffer auf dem River: ${c.outs}/46 ≈ ${pct(c.hit)}`
    : `Treffer bis zum River: ≈ ${pct(c.hit)} (Turn oder River)`,
  ...potOddsMath(c),
]

export const SCENARIOS: Scenario[] = [
  {
    id: 'dt-utg-trash',
    topic: 'starthaende',
    title: 'UTG mit schwacher Hand',
    street: 'preflop',
    hero: 'UTG',
    hole: 'Kc 7d',
    board: '',
    stacks: deep({ SB: 199, BB: 198 }),
    committed: { SB: 1, BB: 2 },
    pot: 3,
    history: ['Blinds 1/2. Du bist als Erster dran.'],
    accepted: ['fold'],
    alternatives: {
      call: 'Limpen lädt alle drei Spieler hinter dir ein; du spielst dann einen Pot ohne Position mit einer Hand, die selten stark wird.',
      raise: 'Mit drei Spielern hinter dir hat oft jemand etwas Besseres, und du musst nach dem Flop zuerst handeln.',
      'all-in': '100 Big Blinds für diese Hand zu riskieren, wäre ein großer Fehler.',
    },
    hint: 'Wie viele Spieler kommen noch nach dir, und wie oft wird K-7 ungleichfarbig eine wirklich starke Hand?',
    explanation: () =>
      'K-7 ungleichfarbig sieht wegen des Königs gut aus, trifft aber meist nur ein Paar mit schwachem Kicker. Als Erster am Tisch, mit drei Spielern hinter dir, ist Fold die einfache, gute Entscheidung.',
    assumptions: ['Normale Gegner, keiner foldet auffällig oft.', 'Etwa 100 Big Blinds pro Spieler.'],
    takeaway: 'Früh in der Hand: lieber eng spielen. Ein König allein ist keine starke Hand.',
  },
  {
    id: 'dt-utg-aces',
    topic: 'starthaende',
    title: 'Die beste Starthand',
    street: 'preflop',
    hero: 'UTG',
    hole: 'Ad Ac',
    board: '',
    stacks: deep({ SB: 199, BB: 198 }),
    committed: { SB: 1, BB: 2 },
    pot: 3,
    history: ['Blinds 1/2. Du bist als Erster dran.'],
    accepted: ['raise'],
    alternatives: {
      call: 'Limpen („Slowplay“) lässt mehrere Gegner billig mitspielen – mit jedem zusätzlichen Gegner sinkt deine Gewinnchance deutlich.',
      fold: 'Asse sind die stärkste Starthand. Fold verschenkt sie.',
      'all-in': 'Mit 100 Big Blinds verscheucht ein All-in fast alle schwächeren Hände – du gewinnst dann nur die Blinds.',
    },
    hint: 'Willst du, dass viele Gegner billig mitspielen, oder dass wenige gegen deine starke Hand bezahlen?',
    explanation: () =>
      'Mit Assen willst du einen größeren Pot gegen wenige Gegner. Ein normaler Raise (etwa auf 5–6) baut den Pot auf und lässt schwächere Hände trotzdem callen.',
    assumptions: ['Etwa 100 Big Blinds tief.', 'Gegner callen Raises auch mit schwächeren Händen.'],
    takeaway: 'Starke Hand → erhöhen. Den Pot baust du am besten früh auf.',
  },
  {
    id: 'dt-btn-steal',
    topic: 'position',
    title: 'Button nach Fold',
    street: 'preflop',
    hero: 'BTN',
    hole: 'Ks 9s',
    board: '',
    stacks: deep({ SB: 199, BB: 198 }),
    committed: { SB: 1, BB: 2 },
    folded: ['UTG'],
    pot: 3,
    history: ['Blinds 1/2.', 'UTG foldet.'],
    accepted: ['raise'],
    alternatives: {
      fold: 'Sehr vorsichtig. Am Button sind nur noch die Blinds hinter dir – K-9 gleichfarbig ist hier überdurchschnittlich.',
      call: 'Limpen gibt beiden Blinds eine billige Chance. Ein Raise kann den Pot sofort gewinnen.',
      'all-in': 'Viel zu viel Risiko für einen kleinen Pot.',
    },
    hint: 'Wie viele Spieler sind noch hinter dir, und wer hat nach dem Flop Position?',
    explanation: () =>
      'Am Button mit nur noch zwei Spielern (den Blinds) hinter dir ist K-9 gleichfarbig eine gute Hand. Ein Raise auf etwa 5 gewinnt oft sofort die Blinds; wird gecallt, hast du nach dem Flop Position.',
    assumptions: ['Die Blinds verteidigen nicht übermäßig oft.', 'Etwa 100 Big Blinds tief.'],
    takeaway: 'Später Platz + ordentliche Hand → erhöhen. Position macht Hände besser.',
  },
  {
    id: 'dt-bb-defend',
    topic: 'position',
    title: 'Big Blind gegen Raise',
    street: 'preflop',
    hero: 'BB',
    hole: 'Qd Jc',
    board: '',
    stacks: deep({ UTG: 194, SB: 199, BB: 198 }),
    committed: { UTG: 6, SB: 1, BB: 2 },
    folded: ['BTN', 'SB'],
    pot: 9,
    history: ['Blinds 1/2.', 'UTG erhöht auf 6.', 'Button foldet.', 'Small Blind foldet.'],
    accepted: ['call'],
    alternatives: {
      fold: 'Möglich gegen einen sehr vorsichtigen UTG-Spieler, aber du gibst eine spielbare Hand zu einem günstigen Preis auf.',
      raise: 'Gegen eine UTG-Erhöhung liegt Q-J oft hinten (A-Q, K-Q, Paare). Ein Re-Raise wird vor allem von besseren Händen gecallt.',
      'all-in': 'Gegen eine UTG-Range viel zu riskant.',
    },
    hint: 'Was musst du noch zahlen, und wie viel liegt schon im Pot?',
    explanation: (c) =>
      `Du hast schon 2 im Pot und zahlst nur ${c.toCall} für einen Pot von ${c.pot + c.toCall}. Dafür brauchst du etwa ${pct(c.need)} Equity – Q-J erreicht das gegen viele Erhöhungshände. Call ist hier die Standardwahl; nach dem Flop spielst du aber ohne Position, also vorsichtig.`,
    math: potOddsMath,
    assumptions: ['UTG erhöht mit einer eher starken, aber nicht extrem engen Range.', 'Etwa 100 Big Blinds tief.'],
    takeaway: 'Im Big Blind bekommst du einen Rabatt: Gute Hände nicht zu schnell wegwerfen.',
  },
  {
    id: 'dt-tight-raise',
    topic: 'gegner',
    title: 'Unklare Gegner-Range',
    street: 'preflop',
    hero: 'BTN',
    hole: 'Ac Jd',
    board: '',
    stacks: deep({ UTG: 194, SB: 199, BB: 198 }),
    committed: { UTG: 6, SB: 1, BB: 2 },
    pot: 9,
    history: ['Blinds 1/2.', 'UTG erhöht auf 6. Er hat den ganzen Abend kaum eine Hand gespielt.'],
    accepted: ['call', 'fold'],
    alternatives: {
      raise: 'Gegen einen sehr vorsichtigen Spieler wird ein Re-Raise vor allem von A-K, A-Q und hohen Paaren gecallt – gegen die liegst du hinten.',
      'all-in': 'Wer selten spielt, callt ein All-in meist nur mit Händen, die dich schlagen.',
    },
    hint: 'Welche Hände hat jemand, der kaum spielt und jetzt als Erster erhöht?',
    explanation: () =>
      'A-J ist normalerweise stark. Gegen einen sehr vorsichtigen Spieler, der früh erhöht, sieht es anders aus: Seine Range enthält viele Asse mit besserem Kicker. Call (mit Position) und Fold sind beide vertretbar; ein Re-Raise eher nicht.',
    assumptions: ['Wir haben nur grobe Infos über den Gegner („spielt kaum Hände“).', 'Etwa 100 Big Blinds tief.'],
    takeaway: 'Dieselbe Hand ist je nach Gegner stark oder mittelmäßig. Denk an seine Range.',
  },
  {
    id: 'dt-flop-value',
    topic: 'value-bluff',
    title: 'Top Pair auf trockenem Board',
    street: 'flop',
    hero: 'BTN',
    hole: 'As Kd',
    board: 'Kh 7c 2d',
    stacks: deep({ BTN: 194, BB: 194, SB: 199 }),
    folded: ['UTG', 'SB'],
    pot: 13,
    history: ['Preflop: Du erhöhst am Button auf 6, Big Blind callt. Pot 13.', 'Flop: Big Blind checkt.'],
    accepted: ['bet'],
    alternatives: {
      check: 'Nicht falsch, aber du verschenkst Value: Viele schwächere Hände (7er, kleinere Könige, Paare) würden jetzt einen Einsatz bezahlen.',
      'all-in': '194 in einen Pot von 13 – nur bessere Hände würden callen.',
    },
    hint: 'Wer liegt hier wahrscheinlich vorne, und welche schwächeren Hände würden einen Einsatz bezahlen?',
    explanation: () =>
      'Mit König-Ass hast du das höchste Paar mit dem besten Kicker auf einem Board ohne Flush- oder Straßengefahr. Setz etwa die Hälfte des Pots (6–8), damit schwächere Paare bezahlen.',
    assumptions: ['Der Gegner callt auch mit schwächeren Paaren.', 'Auf diesem Board gibt es kaum Draws.'],
    takeaway: 'Value Bet: Du setzt, weil schlechtere Hände callen. Starke Hand + trockenes Board → setzen.',
  },
  {
    id: 'dt-flop-small-pair',
    topic: 'value-bluff',
    title: 'Kleines Paar, hohes Board',
    street: 'flop',
    hero: 'BTN',
    hole: '5s 5d',
    board: 'Ac Kh Qd',
    stacks: deep({ BTN: 194, BB: 194, SB: 199 }),
    folded: ['UTG', 'SB'],
    pot: 13,
    history: ['Preflop: Du erhöhst am Button auf 6, Big Blind callt. Pot 13.', 'Flop: Big Blind checkt.'],
    accepted: ['check'],
    alternatives: {
      bet: 'Ein Bluff hier wird von allen Assen, Königen, Damen und Straßendraws gecallt – und von allem, was schlechter ist, gefoldet. Du gewinnst damit selten.',
      'all-in': 'Riskiert deinen ganzen Stack mit einer Hand, die fast nur von besseren gecallt wird.',
    },
    hint: 'Welche Hände des Gegners callen einen Einsatz auf A-K-Q – und welche davon schlägst du?',
    explanation: () =>
      'Deine Fünfer sind auf diesem hohen Board nur noch eine Hand, die manchmal am Showdown gewinnt. Ein Einsatz würde vor allem von besseren Händen bezahlt. Checken ist gratis und hält den Pot klein.',
    assumptions: ['Der Gegner callt mit jedem Treffer auf diesem Board.'],
    takeaway: 'Setze, wenn schlechtere Hände callen oder bessere folden. Trifft beides nicht zu: check.',
  },
  {
    id: 'dt-turn-draw-cheap',
    topic: 'outs',
    title: 'Flush-Draw zum fairen Preis',
    street: 'turn',
    hero: 'BB',
    hole: '9h 8h',
    board: 'Ah Kc 4h 2s',
    stacks: deep({ BB: 180, BTN: 170, SB: 199 }),
    committed: { BTN: 10 },
    folded: ['UTG', 'SB'],
    pot: 50,
    history: ['Preflop und Flop: Ihr habt beide je 20 investiert. Pot 40.', 'Turn: Du checkst, Button setzt 10.'],
    accepted: ['call'],
    alternatives: {
      fold: 'Zu vorsichtig: Der Preis ist niedriger als deine Trefferchance.',
      raise: 'Als Semi-Bluff denkbar, aber riskant: Gegen ein Ass callt der Gegner, und dann hast du mehr investiert als nötig.',
      'all-in': 'Viel zu groß: Du hast noch keine Hand, nur einen Draw.',
    },
    hint: 'Vergleiche zwei Zahlen: deine Chance auf den Flush am River und die benötigte Equity.',
    explanation: (c) =>
      `Du hast ${c.outs} Outs für den Flush, also etwa ${pct(c.hit)} auf dem River. Für den Call brauchst du nur ${pct(c.need)}. Der Call ist rechnerisch gut – auch wenn der Flush in vier von fünf Fällen nicht kommt.`,
    math: drawMath('turn'),
    assumptions: ['Ein getroffener Flush gewinnt (der Gegner hat keinen höheren).', 'Ohne Treffer verlierst du.'],
    takeaway: 'Kleiner Einsatz + guter Draw → Call. Rechne: Treffer-Chance gegen Preis.',
  },
  {
    id: 'dt-turn-draw-expensive',
    topic: 'pot-odds',
    title: 'Flush-Draw gegen All-in',
    street: 'turn',
    hero: 'BB',
    hole: '9h 8h',
    board: 'Ah Kc 4h 2s',
    stacks: deep({ BB: 180, BTN: 0, SB: 199 }),
    committed: { BTN: 60 },
    folded: ['UTG', 'SB'],
    pot: 100,
    history: ['Preflop und Flop: Ihr habt beide je 20 investiert. Pot 40.', 'Turn: Du checkst, Button geht All-in mit 60.'],
    accepted: ['fold'],
    alternatives: {
      call: 'Du zahlst zu viel für deinen Draw. Und weil der Gegner All-in ist, kannst du später nichts mehr dazugewinnen.',
    },
    hint: 'Wie viel musst du zahlen, und gibt es später noch Chips zu gewinnen?',
    explanation: (c) =>
      `Mit ${c.outs} Outs triffst du den Flush auf dem River nur in etwa ${pct(c.hit)} der Fälle. Für den Call bräuchtest du aber ${pct(c.need)}. Weil der Gegner All-in ist, gibt es keine späteren Einsätze, die das ausgleichen. Fold.`,
    math: drawMath('turn'),
    assumptions: ['Ein getroffener Flush gewinnt, ohne Treffer verlierst du.', 'Der Gegner ist All-in – keine Implied Odds.'],
    takeaway: 'Großer Einsatz + nur ein Draw → meistens Fold. Draws mögen kleine Preise.',
  },
  {
    id: 'dt-river-bad-call',
    topic: 'fehler',
    title: 'Unnötiger Call am River',
    street: 'river',
    hero: 'BB',
    hole: 'Qd 9s',
    board: 'Kh 9c 4h 7h 2h',
    stacks: deep({ BB: 160, BTN: 115, SB: 199 }),
    committed: { BTN: 45 },
    folded: ['UTG', 'SB'],
    pot: 105,
    history: [
      'Der Button hat den ganzen Abend fast nie gesetzt, nur gecallt.',
      'Flop und Turn: Du hast gesetzt, er hat gecallt. Pot 60.',
      'River: Die vierte Karte einer Farbe kommt. Du checkst, der Button setzt 45.',
    ],
    accepted: ['fold'],
    alternatives: {
      call: 'Der passive Spieler setzt zum ersten Mal – genau als die vierte Farbkarte kommt. Dein mittleres Paar schlägt kaum etwas, womit er so spielt.',
      raise: 'Mit einem mittleren Paar ohne Karte dieser Farbe gibt es keinen Grund zu erhöhen.',
      'all-in': 'Siehe Raise – das riskiert alles mit einer Hand, die fast immer hinten liegt.',
    },
    hint: 'Was ändert die letzte Karte, und wie hat der Gegner bisher gespielt?',
    explanation: (c) =>
      `Rein rechnerisch bräuchtest du ${pct(c.need)} Equity. Aber: Vier Karten einer Farbe liegen auf dem Board, du hast keine davon, und ein passiver Spieler setzt plötzlich. Gegen das, womit er so spielt, gewinnst du mit dem Neunerpaar selten so oft. Fold spart Chips.`,
    math: potOddsMath,
    assumptions: ['Die Einschätzung des Gegners („setzt fast nie“) stimmt ungefähr.', 'Er blufft in dieser Situation selten.'],
    takeaway: 'Pot Odds sind nur die halbe Rechnung: Die Equity hängt davon ab, was der Gegner wirklich hat.',
  },
  {
    id: 'dt-result-bias',
    topic: 'fehler',
    title: 'Ergebnis-Bias',
    street: 'turn',
    hero: 'BB',
    hole: '7c 6c',
    board: 'Qc 9d 3c 2h',
    stacks: deep({ BB: 170, BTN: 155, SB: 199 }),
    committed: { BTN: 15 },
    folded: ['UTG', 'SB'],
    pot: 75,
    history: [
      'Letzte Hand hast du in genau so einer Lage mit einem Flush-Draw gecallt – und verloren.',
      'Jetzt: Pot 60 vor dem Turn. Du checkst, Button setzt 15.',
    ],
    question: 'Welche Aktion wählst du diesmal? Warum?',
    accepted: ['call'],
    alternatives: {
      fold: 'Wenn du jetzt foldest, weil es letztes Mal schiefging, lässt du das Ergebnis über die Entscheidung bestimmen.',
      raise: 'Möglich als Semi-Bluff, aber nicht nötig – der Preis für den Call ist günstig.',
      'all-in': 'Viel zu groß für einen Draw.',
    },
    hint: 'Hat sich an der Rechnung etwas geändert, nur weil du letztes Mal verloren hast?',
    explanation: (c) =>
      `Die letzte Hand ändert nichts an den Zahlen: ${c.outs} Outs ≈ ${pct(c.hit)} auf dem River, benötigt nur ${pct(c.need)}. Der Call ist gut – das Ergebnis einer einzelnen Hand sagt nichts über die Qualität der Entscheidung.`,
    math: drawMath('turn'),
    assumptions: ['Ein getroffener Flush gewinnt, ohne Treffer verlierst du.'],
    takeaway: 'Gute Entscheidung ≠ gutes Ergebnis. Bewerte Entscheidungen, nicht Ausgänge.',
  },
]

function permuteSuits(cs: Card[], map: Record<Suit, Suit>): Card[] {
  return cs.map((c) => ({ rank: c.rank, suit: map[c.suit] }))
}

function scenarioGenerator(s: Scenario): Generator {
  return {
    id: s.id,
    topic: s.topic,
    module: 'decisions',
    title: s.title,
    create(seed): Question {
      const rng = createRng(seed)
      const shuffled = shuffle(SUITS, rng)
      const map = Object.fromEntries(SUITS.map((suit, i) => [suit, shuffled[i]])) as Record<Suit, Suit>
      const hole = permuteSuits(parseCards(s.hole), map)
      const board = s.board ? permuteSuits(parseCards(s.board), map) : []

      const players = SEATS.map((position, seat) => ({
        seat,
        name: NAMES[position],
        position,
        stack: s.stacks[position],
        committed: s.committed?.[position] ?? 0,
        folded: s.folded?.includes(position) ?? false,
      }))
      const base: TableSnapshot = {
        players,
        heroSeat: SEATS.indexOf(s.hero),
        blinds: { small: 1, big: 2 },
        pot: s.pot,
        toCall: 0,
        street: s.street,
        history: s.history,
      }
      const table: TableSnapshot = { ...base, toCall: amountToCall(base) }
      const outs = board.length >= 3 && board.length < 5 ? straightOrFlushOuts(hole, board).length : 0
      const ctx: Ctx = {
        toCall: table.toCall,
        pot: table.pot,
        need: requiredEquity(table.pot, table.toCall),
        outs,
        hit: board.length === 4 ? hitProbability(outs, 46, 1) : board.length === 3 ? hitProbability(outs, 47, 2) : 0,
      }
      const legal = legalActions(table)
      return {
        prompt: {
          id: questionId({ gen: s.id, seed }),
          topic: s.topic,
          grading: 'strategy',
          kind: 'decision',
          seed,
          text: s.question ?? 'Welche Aktion wählst du? Warum?',
          visibleCards: { hole, board },
          legalActions: legal,
          table,
        },
        solution: {
          accepted: s.accepted.map((action) => ({ kind: 'decision', action })),
          hint: s.hint,
          explanation: s.explanation(ctx),
          math: s.math?.(ctx),
          assumptions: s.assumptions,
          takeaway: s.takeaway,
          alternatives: legal
            .filter((a) => !s.accepted.includes(a) && s.alternatives[a])
            .map((a) => ({ label: a, note: s.alternatives[a]! })),
        },
      }
    },
  }
}

export const decisionGenerators: Generator[] = SCENARIOS.map(scenarioGenerator)
