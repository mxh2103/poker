import { describe, expect, it } from 'vitest'
import { cards } from '../cards'
import { decisionPoint, replay, reviewFacts } from '../handHistory'
import { legalActions } from '../table'
import sample from './__fixtures__/pokerth-protokoll-2026-12-18.txt?raw'
import { looksLikePokerThText, parsePokerThText } from './pokerthText'


const now = new Date('2026-12-18T18:00:00Z')

describe('PokerTH text protocol (real export, 18.12.2026)', () => {
  const r = parsePokerThText(sample, now)
  const byNo = (n: number) => r.hands.find((h) => h.number === n)!

  it('reads the header and every hand', () => {
    expect(looksLikePokerThText(sample)).toBe(true)
    expect(r.problems).toEqual([])
    expect(r.hero).toBe('mxh')
    expect(r.played).toBe('18.12.2026, 17:14:29')
    expect(r.hands.map((h) => h.number)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1))
  })

  it('replays all 20 complete hands with exactly the pots and winnings printed in the log', () => {
    const complete = r.hands.filter((h) => !h.truncated)
    expect(complete).toHaveLength(20)
    for (const h of complete) expect({ n: h.number, problems: h.problems }).toEqual({ n: h.number, problems: [] })
  })

  it('amounts are street totals ("raise to"), not increments', () => {
    const h = byNo(2).hand!
    // mxh (UTG) calls 20, Crazy Ivan raises to 84, Falcon Fay to 259, Ivan calls 259 → flop pot 538.
    expect(h.actions.slice(0, 6).map((a) => [a.position, a.action, a.amount])).toEqual([
      ['UTG', 'call', undefined],
      ['BTN', 'fold', undefined],
      ['SB', 'raise', 84],
      ['BB', 'raise', 259],
      ['UTG', 'fold', undefined],
      ['SB', 'call', undefined],
    ])
    expect(replay(h, 6).pot).toBe(538)
  })

  it('maps seats from the dealer and the preflop order, three- and four-handed', () => {
    const h4 = byNo(1).hand!
    expect(h4.names).toEqual({ BTN: 'mxh', SB: 'Sir Raise-a-lot', BB: 'Crazy Ivan', UTG: 'Falcon Fay' })
    expect(h4.hero).toBe('BTN')
    const h3 = byNo(20).hand!
    expect(h3.absent).toEqual(['UTG'])
    expect(h3.names).toEqual({ BTN: 'mxh', SB: 'Crazy Ivan', BB: 'Falcon Fay' })
  })

  it('keeps your hole cards (also after a fold) and the board, and never invents stacks', () => {
    const h = byNo(1).hand!
    expect(h.hole).toEqual(cards('4d 2c'))
    expect(h.board).toEqual([null, null, null, null, null])
    expect(h.unknownStacks?.sort()).toEqual(['BB', 'BTN', 'SB', 'UTG'])
    const h5 = byNo(5).hand!
    expect(h5.board).toEqual(cards('Qd 7c Kh 2d 5d'))
    // An all-in shows the whole stack: mxh had 169 + 365 + 87 = 621 in hand 20.
    const h20 = byNo(20).hand!
    expect(h20.stacks.BTN).toBe(621)
    expect(h20.unknownStacks).toEqual(['SB', 'BB'])
    const p = decisionPoint(h20, h20.actions.findIndex((a) => a.street === 'turn' && a.position === 'BTN'))
    expect(p.table.toCall).toBe(87)
    expect(p.table.players.find((x) => x.position === 'SB')?.stackUnknown).toBe(true)
    // Only the 87 Ivan's 992 bet can be matched is winnable: 1108 + 87.
    expect(p.winnablePot).toBe(1108 + 87)
    expect(reviewFacts(p).needed).toBeCloseTo(87 / (1108 + 87 + 87))
  })

  it('an "All-in" that only calls a smaller all-in is a call; the rest goes back', () => {
    const h = byNo(8).hand!
    const last = h.actions.at(-1)!
    expect(last).toEqual({ street: 'river', position: 'SB', action: 'call' })
    expect(h.stacks.SB).toBe(64 + 832 + 1697 + 2719)
  })

  it('short all-in on the river does not let the earlier bettor re-raise', () => {
    const h = byNo(13).hand!
    const i = h.actions.length - 1
    expect(h.actions[i]).toEqual({ street: 'river', position: 'SB', action: 'call' })
    expect(legalActions(decisionPoint({ ...h, hero: 'SB' }, i).table)).toEqual(['fold', 'call'])
  })

  it('a cut-off last hand is marked and has no decision of yours', () => {
    const h = byNo(21)
    expect(h.truncated).toBe(true)
    expect(h.heroDecisions).toBe(0)
  })

  it('rejects a hand whose numbers do not add up', () => {
    const broken = sample.replace('--- Flop [3♠, Q♥, 9♠] · Pot: 538 ---', '--- Flop [3♠, Q♥, 9♠] · Pot: 540 ---')
    const h = parsePokerThText(broken, now).hands.find((x) => x.number === 2)!
    expect(h.hand).toBeUndefined()
    expect(h.problems).toEqual(['Flop: Pot laut Protokoll 540, nachgerechnet 538.'])
  })

  it('rejects text that is not a PokerTH protocol', () => {
    expect(looksLikePokerThText('Hallo Welt')).toBe(false)
    expect(parsePokerThText('══ Hand # 1 — Blinds 10/20 ══').problems).toContain('Kopfzeile „Tisch von …“ fehlt – unklar, welcher Spieler du bist.')
  })

  it('rejects duplicate or malformed cards instead of saving a hand that cannot be reviewed', () => {
    const dup = sample.replace('Meine Karten: J♠ 10♦', 'Meine Karten: Q♦ 10♦')
    const h = parsePokerThText(dup, now).hands.find((x) => x.number === 5)!
    expect(h.hand).toBeUndefined()
    expect(h.problems.join(' ')).toMatch(/Doppelte Karte/)
    const one = sample.replace('Meine Karten: J♠ 10♦', 'Meine Karten: J♠')
    expect(parsePokerThText(one, now).hands.find((x) => x.number === 5)!.problems.join(' ')).toMatch(/keine zwei Karten/)
  })

  it('checks the number of cards on each street and the street order', () => {
    const short = sample.replace('--- Flop [Q♦, 7♣, K♥] · Pot: 90 ---', '--- Flop [7♣, K♥] · Pot: 90 ---')
    const h = parsePokerThText(short, now).hands.find((x) => x.number === 5)!
    expect(h.hand).toBeUndefined()
    expect(h.problems).toEqual(['Flop hat 2 statt 3 Karte(n).'])
    const swapped = sample.replace('--- Turn [2♦] · Pot: 130 ---', '--- River [2♦] · Pot: 130 ---')
    expect(parsePokerThText(swapped, now).hands.find((x) => x.number === 5)!.problems.join(' ')).toMatch(/falscher Reihenfolge/)
  })

  it('every logged amount (call, fold, check, all-in) must match the replay', () => {
    const wrong = sample.replace('Meine Karten: 6♥ 3♦\nmxh: Call 20', 'Meine Karten: 6♥ 3♦\nmxh: Call 259')
    expect(wrong).not.toBe(sample)
    const h = parsePokerThText(wrong, now).hands.find((x) => x.number === 2)!
    expect(h.hand).toBeUndefined()
    expect(h.problems).toEqual(['Aktion 1 (mxh: call 259): nachgerechnet stehen danach 20 im Pot dieser Straße.'])
  })
})
