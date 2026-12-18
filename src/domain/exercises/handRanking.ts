import type { Card } from '../cards'
import { cardIndex } from '../cards'
import { evaluateBest, evaluateFive, HandCategory, type HandValue } from '../evaluator'
import type { Question, TopicId } from '../quiz'
import { Deck } from '../rng'
import { RANK_LABELS } from '../../i18n/de'
import { cardsText, handName } from './text'
import type { Generator } from './types'
import { createRng, pickWeighted, shuffle, subSeed } from './util'
import { questionId } from './types'

const MAX_TRIES = 20000

function dealSeven(seed: number, accept: (v: HandValue, hole: Card[], board: Card[]) => boolean) {
  let last: { hole: Card[]; board: Card[]; value: HandValue } | undefined
  for (let i = 0; i < MAX_TRIES; i++) {
    const deck = new Deck(subSeed(seed, i))
    const hole = deck.draw(2)
    const board = deck.draw(5)
    const value = evaluateBest([...hole, ...board])
    last = { hole, board, value }
    if (accept(value, hole, board)) return last
  }
  return last!
}

function categoryLabel(c: HandCategory): string {
  return handName({ category: c, isRoyal: false } as HandValue)
}

const TARGET_WEIGHTS: (readonly [HandCategory, number])[] = [
  [HandCategory.HighCard, 1],
  [HandCategory.OnePair, 2],
  [HandCategory.TwoPair, 2],
  [HandCategory.ThreeOfAKind, 2],
  [HandCategory.Straight, 2],
  [HandCategory.Flush, 2],
  [HandCategory.FullHouse, 2],
  [HandCategory.FourOfAKind, 1],
]

export function recognizeHand(id: string, topic: TopicId, title: string): Generator {
  return {
    id,
    topic,
    module: 'academy',
    title,
    create(seed): Question {
      const rng = createRng(seed)
      const target = pickWeighted(rng, TARGET_WEIGHTS)
      const { hole, board, value } = dealSeven(seed, (v) => v.category === target)
      const actual = value.category
      const near = [actual - 1, actual + 1, actual - 2, actual + 2, actual + 3, actual - 3].filter(
        (c) => c >= 0 && c <= 8,
      ) as HandCategory[]
      const distractors = near.slice(0, 3)
      const options = shuffle([actual, ...distractors], rng).map((c) => ({ id: `c${c}`, label: categoryLabel(c) }))
      return {
        prompt: {
          id: questionId({ gen: id, seed }),
          topic,
          grading: 'objective',
          kind: 'single-choice',
          seed,
          text:
            topic === 'board'
              ? 'Lies das Board mit: Was ist deine beste Hand aus deinen zwei Karten und den fünf Gemeinschaftskarten?'
              : 'Was ist deine beste Hand?',
          visibleCards: { hole, board },
          options,
        },
        solution: {
          accepted: [{ kind: 'single-choice', optionId: `c${actual}` }],
          hint: 'Geh systematisch vor: Fünf Karten einer Farbe? Fünf in einer Reihe? Dann erst Paare, Drillinge, Vierlinge zählen.',
          explanation: `Deine besten fünf Karten: ${cardsText(value.cards)} → ${handName(value)}.`,
          takeaway: 'Es zählen immer die besten fünf von sieben Karten – egal, wie viele davon deine eigenen sind.',
        },
      }
    },
  }
}

function rankList(v: HandValue): string {
  return v.tiebreak.map((r) => RANK_LABELS[r]).join('-')
}

export const compareHands: Generator = {
  id: 'compare-hands',
  topic: 'handrangfolge',
  module: 'academy',
  title: 'Zwei Hände vergleichen',
  create(seed): Question {
    const rng = createRng(seed)
    const mode = pickWeighted(rng, [
      ['split', 2],
      ['same-category', 4],
      ['any', 4],
    ] as const)
    let found: { a: Card[]; b: Card[]; board: Card[]; va: HandValue; vb: HandValue } | undefined
    for (let i = 0; i < MAX_TRIES; i++) {
      const deck = new Deck(subSeed(seed, i))
      const a = deck.draw(2)
      const b = deck.draw(2)
      const board = deck.draw(5)
      const va = evaluateBest([...a, ...board])
      const vb = evaluateBest([...b, ...board])
      found = { a, b, board, va, vb }
      if (mode === 'any') break
      if (mode === 'split' && va.score === vb.score) break
      if (mode === 'same-category' && va.category === vb.category && va.score !== vb.score && va.category > 0) break
    }
    const { a, b, board, va, vb } = found!
    const winner = va.score > vb.score ? 'a' : vb.score > va.score ? 'b' : 'split'
    let reason: string
    if (winner === 'split') {
      reason = 'Beide besten fünf Karten sind exakt gleich stark – der Pot wird geteilt (Split Pot). Farben entscheiden beim Hold’em nie.'
    } else if (va.category !== vb.category) {
      const [w, l] = winner === 'a' ? [va, vb] : [vb, va]
      reason = `${handName(w)} schlägt ${handName(l)}.`
    } else {
      reason = `Beide haben ${handName(va)}. Dann entscheiden die Ränge der Reihe nach: A ${rankList(va)} gegen B ${rankList(vb)} – der erste Unterschied zählt (oft der Kicker).`
    }
    return {
      prompt: {
        id: questionId({ gen: 'compare-hands', seed }),
        topic: 'handrangfolge',
        grading: 'objective',
        kind: 'single-choice',
        seed,
        text: 'Showdown: Wer gewinnt den Pot?',
        visibleCards: { board },
        hands: [
          { label: 'Spieler A', cards: a },
          { label: 'Spieler B', cards: b },
        ],
        options: [
          { id: 'a', label: 'Spieler A gewinnt' },
          { id: 'b', label: 'Spieler B gewinnt' },
          { id: 'split', label: 'Split Pot (geteilt)' },
        ],
      },
      solution: {
        accepted: [{ kind: 'single-choice', optionId: winner }],
        hint: 'Bestimme für jeden Spieler einzeln die besten fünf Karten. Bei gleicher Kategorie: Ränge von oben nach unten vergleichen.',
        explanation: `A: ${cardsText(va.cards)} → ${handName(va)}. B: ${cardsText(vb.cards)} → ${handName(vb)}. ${reason}`,
        takeaway: 'Gleiche Kategorie? Dann gewinnt der höhere Rang, danach der Kicker. Sind alle fünf gleich: Split Pot.',
      },
    }
  },
}

function* fiveOfSeven(cs: Card[]): IterableIterator<Card[]> {
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++) yield cs.filter((_, k) => k !== i && k !== j)
}

export const bestFive: Generator = {
  id: 'best-five',
  topic: 'handrangfolge',
  module: 'academy',
  title: 'Beste fünf aus sieben',
  create(seed): Question {
    const rng = createRng(seed)
    const target = pickWeighted(rng, TARGET_WEIGHTS.slice(1))
    const { hole, board, value } = dealSeven(seed, (v) => v.category === target)
    const all = [...hole, ...board]
    const accepted = [...fiveOfSeven(all)]
      .filter((five) => evaluateFive(five).score === value.score)
      .map((five) => ({ kind: 'pick-cards' as const, cards: five }))
    const from = [...all].sort((x, y) => cardIndex(x) - cardIndex(y))
    return {
      prompt: {
        id: questionId({ gen: 'best-five', seed }),
        topic: 'handrangfolge',
        grading: 'objective',
        kind: 'pick-cards',
        seed,
        text: 'Tippe die fünf Karten an, die zusammen deine beste Hand bilden.',
        visibleCards: { hole, board },
        from,
        pickCount: 5,
      },
      solution: {
        accepted,
        hint: 'Finde zuerst die Kategorie (z. B. Flush oder zwei Paare). Danach füllst du mit den höchsten übrigen Karten (Kicker) auf.',
        explanation:
          `Beste Hand: ${cardsText(value.cards)} → ${handName(value)}.` +
          (accepted.length > 1 ? ' Hier gibt es mehrere gleich starke Auswahlen; jede davon zählt.' : ''),
        takeaway: 'Erst die Kategorie, dann die Kicker: immer die höchsten Karten, die die Hand nicht verschlechtern.',
      },
    }
  },
}

function sampleFive(seed: number, category: HandCategory): HandValue {
  for (let i = 0; i < MAX_TRIES * 5; i++) {
    const v = evaluateFive(new Deck(subSeed(seed, i)).draw(5))
    if (v.category === category) return v
  }
  throw new Error('Keine Hand gefunden')
}

export const orderHands: Generator = {
  id: 'order-hands',
  topic: 'handrangfolge',
  module: 'academy',
  title: 'Hände sortieren',
  create(seed): Question {
    const rng = createRng(seed)
    // Categories that are quick to sample: high card … full house.
    const cats = shuffle([0, 1, 2, 3, 4, 5, 6] as HandCategory[], rng).slice(0, 4)
    const hands = cats.map((c, i) => ({ id: `h${i}`, value: sampleFive(subSeed(seed, 100 + i), c) }))
    const labels = ['Hand A', 'Hand B', 'Hand C', 'Hand D']
    const items = hands.map((h, i) => ({ id: h.id, label: labels[i], cards: h.value.cards }))
    const correct = [...hands].sort((x, y) => y.value.score - x.value.score)
    return {
      prompt: {
        id: questionId({ gen: 'order-hands', seed }),
        topic: 'handrangfolge',
        grading: 'objective',
        kind: 'order',
        seed,
        text: 'Sortiere die vier Hände von der stärksten (oben) zur schwächsten (unten). Es sind vier unabhängige Beispiele.',
        items,
      },
      solution: {
        accepted: [{ kind: 'order', itemIds: correct.map((h) => h.id) }],
        hint: 'Reihenfolge von oben: Straight Flush, Vierling, Full House, Flush, Straße, Drilling, zwei Paare, ein Paar, höchste Karte.',
        explanation: correct
          .map((h, i) => `${i + 1}. ${labels[hands.indexOf(h)]}: ${handName(h.value)}`)
          .join(' · '),
        takeaway: 'Merksatz: Flush schlägt Straße, Full House schlägt Flush.',
      },
    }
  },
}

