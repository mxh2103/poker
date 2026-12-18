import { remainingDeck, type Card } from '../cards'
import { evaluateBest, HandCategory } from '../evaluator'
import { hitProbability, requiredEquity, ruleOfTwoAndFour } from '../odds'
import type { Question } from '../quiz'
import { Deck } from '../rng'
import { cardsText, pct, pctNumber } from './text'
import { questionId, type Generator } from './types'
import { createRng, pick, subSeed } from './util'

/** Cards that turn a hand below a straight into a straight or better on the next card. */
export function straightOrFlushOuts(hole: Card[], board: Card[]): Card[] {
  return remainingDeck([...hole, ...board]).filter(
    (c) => evaluateBest([...hole, ...board, c]).category >= HandCategory.Straight,
  )
}

export const outsCount: Generator = {
  id: 'outs-count',
  topic: 'outs',
  module: 'academy',
  title: 'Outs zählen',
  create(seed): Question {
    let hole: Card[] = []
    let flop: Card[] = []
    let outs: Card[] = []
    for (let i = 0; i < 50000; i++) {
      const deck = new Deck(subSeed(seed, i))
      hole = deck.draw(2)
      flop = deck.draw(3)
      if (evaluateBest([...hole, ...flop]).category > HandCategory.OnePair) continue
      outs = straightOrFlushOuts(hole, flop)
      if (outs.length >= 4) break
    }
    const suitCount = Math.max(...(['s', 'h', 'd', 'c'] as const).map((s) => [...hole, ...flop].filter((c) => c.suit === s).length))
    const hasFlushDraw = suitCount === 4
    return {
      prompt: {
        id: questionId({ gen: 'outs-count', seed }),
        topic: 'outs',
        grading: 'objective',
        kind: 'numeric',
        unit: 'Outs',
        seed,
        text: 'Flop. Wie viele Karten bringen dir auf dem Turn eine Straße oder einen Flush (oder besser)? Zähle jede Karte nur einmal.',
        visibleCards: { hole, board: flop },
      },
      solution: {
        accepted: [{ kind: 'numeric', value: outs.length }],
        tolerance: 0,
        hint: hasFlushDraw
          ? 'Du hast vier Karten einer Farbe. Wie viele dieser Farbe sind noch unbekannt? Gibt es zusätzlich Karten für eine Straße?'
          : 'Welche Ränge würden deine Reihe zu fünf Karten ergänzen? Jeder Rang gibt es viermal – minus die, die du schon siehst.',
        explanation: `${outs.length} Outs: ${cardsText(outs)}.${hasFlushDraw ? ' Eine Farbe hat 13 Karten; 4 siehst du, also bleiben 9 für den Flush.' : ''} Karten, die Flush und Straße zugleich bringen, zählen nur einmal.`,
        assumptions: ['Gefragt sind nur Straße/Flush oder besser. Paar-Verbesserungen (Drilling, zwei Paare) zählen hier nicht.'],
        takeaway: 'Outs sind die unbekannten Karten, die deine Hand verbessern. „Saubere“ Outs helfen dem Gegner nicht mit.',
      },
    }
  },
}

const OUT_CHOICES = [4, 8, 9, 12, 15] as const

export const hitChance: Generator = {
  id: 'hit-probability',
  topic: 'wahrscheinlichkeiten',
  module: 'academy',
  title: 'Trefferwahrscheinlichkeit',
  create(seed): Question {
    const rng = createRng(seed)
    const outs = pick(rng, OUT_CHOICES)
    const fromFlop = rng() < 0.5
    const unseen = fromFlop ? 47 : 46
    const toCome = fromFlop ? 2 : 1
    const p = hitProbability(outs, unseen, toCome)
    const miss = fromFlop
      ? `${unseen - outs}/47 × ${unseen - outs - 1}/46`
      : `${unseen - outs}/46`
    const rule = ruleOfTwoAndFour(outs, toCome)
    return {
      prompt: {
        id: questionId({ gen: 'hit-probability', seed }),
        topic: 'wahrscheinlichkeiten',
        grading: 'objective',
        kind: 'numeric',
        unit: '%',
        seed,
        text: fromFlop
          ? `Du bist am Flop und hast ${outs} Outs. Wie wahrscheinlich triffst du mindestens eins bis zum River (Turn und River kommen noch)? Antwort in Prozent.`
          : `Du bist am Turn und hast ${outs} Outs. Wie wahrscheinlich triffst du auf dem River? Antwort in Prozent.`,
      },
      solution: {
        accepted: [{ kind: 'numeric', value: pctNumber(p) }],
        tolerance: 3,
        hint: `Faustregel: Outs × ${toCome === 2 ? 4 : 2}. Genauer: Rechne aus, wie wahrscheinlich du *nichts* triffst.`,
        explanation: `Genau: ${pct(p)}. Faustregel ${outs} × ${toCome === 2 ? 4 : 2} = ${Math.round(rule * 100)} % – eine Näherung, die bei vielen Outs zu hoch liegt.`,
        math: [
          `Unbekannte Karten aus deiner Sicht: 52 − 2 − ${fromFlop ? 3 : 4} = ${unseen}`,
          `Kein Out: ${miss}`,
          `Treffer = 1 − ${miss} ≈ ${pct(p)}`,
        ],
        assumptions: ['Alle Outs sind „sauber“ und noch im Deck. Gegnerkarten kennst du nicht, sie zählen als unbekannt.'],
        takeaway: 'Trefferchance ist nicht Gewinnchance: Auch mit getroffenem Draw kannst du verlieren.',
      },
    }
  },
}

/** Rounded to a multiple of 5 so the numbers look like real chip amounts. */
function round5(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5)
}

export const potOddsEquity: Generator = {
  id: 'pot-odds-equity',
  topic: 'pot-odds',
  module: 'academy',
  title: 'Pot Odds berechnen',
  create(seed): Question {
    const rng = createRng(seed)
    const pot = pick(rng, [40, 60, 80, 100, 120, 150, 200])
    const bet = round5(pot * pick(rng, [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1]))
    const need = requiredEquity(pot + bet, bet)
    return {
      prompt: {
        id: questionId({ gen: 'pot-odds-equity', seed }),
        topic: 'pot-odds',
        grading: 'objective',
        kind: 'numeric',
        unit: '%',
        seed,
        text: `Im Pot liegen ${pot} Chips. Dein Gegner setzt ${bet}. Wie viel Equity (Anteil am Pot, den du im Schnitt gewinnst) brauchst du mindestens, damit sich der Call rein rechnerisch lohnt? Antwort in Prozent.`,
      },
      solution: {
        accepted: [{ kind: 'numeric', value: pctNumber(need) }],
        tolerance: 1.5,
        hint: 'Teile das, was du zahlen musst, durch den ganzen Pot *nach* deinem Call.',
        explanation: `Du brauchst mindestens ${pct(need)} Equity.`,
        math: [
          `Pot inklusive Bet: ${pot} + ${bet} = ${pot + bet}`,
          `Nach deinem Call: ${pot + bet} + ${bet} = ${pot + 2 * bet}`,
          `Benötigt: ${bet} / ${pot + 2 * bet} ≈ ${pct(need)}`,
        ],
        assumptions: ['Vereinfacht: Künftige Einsätze auf späteren Straßen sind nicht eingerechnet.'],
        takeaway: 'Benötigte Equity = Call ÷ (Pot nach dem Call). Kleiner Bet → billiger Call.',
      },
    }
  },
}

export const potOddsCall: Generator = {
  id: 'pot-odds-call',
  topic: 'pot-odds',
  module: 'academy',
  title: 'Lohnt sich der Call?',
  create(seed): Question {
    let pot = 0
    let bet = 0
    let outs = 0
    let hit = 0
    let need = 0
    for (let i = 0; i < 1000; i++) {
      const rng = createRng(subSeed(seed, i))
      outs = pick(rng, [4, 8, 9, 12])
      pot = pick(rng, [40, 60, 80, 100, 150, 200])
      bet = round5(pot * pick(rng, [0.25, 1 / 3, 0.5, 0.75, 1]))
      hit = hitProbability(outs, 46, 1)
      need = requiredEquity(pot + bet, bet)
      if (Math.abs(hit - need) >= 0.03) break
    }
    const good = hit > need
    return {
      prompt: {
        id: questionId({ gen: 'pot-odds-call', seed }),
        topic: 'pot-odds',
        grading: 'objective',
        kind: 'single-choice',
        seed,
        text: `Turn. Du hast einen Draw mit ${outs} sauberen Outs, sonst nichts. Im Pot liegen ${pot}, dein Gegner setzt ${bet}. Ihr seid danach beide All-in, es kommt also kein weiterer Einsatz. Lohnt sich der Call rein rechnerisch?`,
        options: [
          { id: 'call', label: 'Ja – Call' },
          { id: 'fold', label: 'Nein – Fold' },
        ],
      },
      solution: {
        accepted: [{ kind: 'single-choice', optionId: good ? 'call' : 'fold' }],
        hint: 'Vergleiche zwei Zahlen: deine Trefferchance auf dem River und die benötigte Equity aus den Pot Odds.',
        explanation: good
          ? `Deine Trefferchance (${pct(hit)}) liegt über der benötigten Equity (${pct(need)}). Langfristig gewinnst du mit diesem Call Chips – auch wenn du diesmal verlieren kannst.`
          : `Deine Trefferchance (${pct(hit)}) liegt unter der benötigten Equity (${pct(need)}). Der Call kostet langfristig Chips.`,
        math: [
          `Treffer auf dem River: ${outs}/46 ≈ ${pct(hit)}`,
          `Benötigt: ${bet} / (${pot} + ${bet} + ${bet}) ≈ ${pct(need)}`,
        ],
        assumptions: ['Wenn du triffst, gewinnst du sicher; wenn nicht, verlierst du sicher.', 'Kein weiterer Einsatz (All-in), also keine „Implied Odds“.'],
        takeaway: 'Trefferchance > benötigte Equity → Call. Sonst Fold.',
      },
    }
  },
}

export const potSize: Generator = {
  id: 'pot-size',
  topic: 'spielablauf',
  module: 'academy',
  title: 'Pot-Größe rechnen',
  create(seed): Question {
    const rng = createRng(seed)
    const [sb, bb] = pick(rng, [[1, 2], [5, 10], [10, 20]] as const)
    const raise = bb * pick(rng, [2, 3, 4])
    const btn = rng() < 0.6
    const sbCalls = rng() < 0.3
    // At least one player has to call, otherwise there is no flop.
    const bbCalls = rng() < 0.6 || (!btn && !sbCalls)
    const lines = [`Blinds ${sb}/${bb}.`, `UTG erhöht auf ${raise}.`, `Button ${btn ? 'callt' : 'foldet'}.`, `Small Blind ${sbCalls ? 'callt' : 'foldet'}.`, `Big Blind ${bbCalls ? 'callt' : 'foldet'}.`]
    const parts = [
      { who: 'UTG', amount: raise },
      ...(btn ? [{ who: 'Button', amount: raise }] : []),
      { who: 'Small Blind', amount: sbCalls ? raise : sb },
      { who: 'Big Blind', amount: bbCalls ? raise : bb },
    ]
    const total = parts.reduce((s, p) => s + p.amount, 0)
    return {
      prompt: {
        id: questionId({ gen: 'pot-size', seed }),
        topic: 'spielablauf',
        grading: 'objective',
        kind: 'numeric',
        unit: 'Chips',
        seed,
        text: `Preflop: ${lines.join(' ')} Wie viele Chips liegen jetzt im Pot, bevor der Flop kommt?`,
      },
      solution: {
        accepted: [{ kind: 'numeric', value: total }],
        tolerance: 0,
        hint: 'Gefoldete Blinds bleiben im Pot! Wer callt, bringt seinen Einsatz auf die Höhe des Raises (der Blind zählt dabei mit).',
        explanation: `Im Pot liegen ${total} Chips.`,
        math: parts.map((p) => `${p.who}: ${p.amount}`).concat(`Summe: ${total}`),
        takeaway: 'Blinds sind schon gesetztes Geld: Wer foldet, lässt sie im Pot.',
      },
    }
  },
}
