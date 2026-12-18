import type { Grading, Question, TopicId } from '../quiz'
import { questionId, type Generator } from './types'
import { createRng, shuffle } from './util'

/**
 * Curated multiple-choice questions for rules and strategy heuristics.
 * A seed picks one item and shuffles the answer order, so a repetition shows a
 * different item or at least different answer positions.
 *
 * Append new items at the end: existing seeds keep pointing at the same item.
 */
interface BankItem {
  text: string
  options: { id: string; label: string }[]
  /** Objective: exactly one id. Strategy: every defensible id. */
  accepted: string[]
  hint?: string
  explanation: string
  assumptions?: string[]
  takeaway?: string
  /** Keep the option order (e.g. for yes/no or a natural sequence). */
  fixedOrder?: boolean
}

interface Bank {
  id: string
  topic: TopicId
  title: string
  grading: Grading
  items: BankItem[]
}

const yesNo = [
  { id: 'ja', label: 'Ja' },
  { id: 'nein', label: 'Nein' },
]

const BANKS: Bank[] = [
  {
    id: 'rules-ablauf',
    topic: 'spielablauf',
    title: 'Spielablauf',
    grading: 'objective',
    items: [
      {
        text: 'In welcher Reihenfolge werden die Gemeinschaftskarten aufgedeckt?',
        options: [
          { id: 'a', label: 'Flop (3 Karten), Turn (1), River (1)' },
          { id: 'b', label: 'Turn (1), Flop (3), River (1)' },
          { id: 'c', label: 'Flop (2), Turn (2), River (1)' },
          { id: 'd', label: 'Alle fünf auf einmal nach dem Preflop' },
        ],
        accepted: ['a'],
        explanation: 'Nach der ersten Setzrunde (Preflop) kommt der Flop mit drei Karten, dann Turn und River mit je einer Karte. Nach jeder Straße gibt es eine Setzrunde.',
        takeaway: 'Preflop → Flop (3) → Turn (1) → River (1) → Showdown.',
      },
      {
        text: 'Wer muss vor dem Austeilen Blinds setzen?',
        options: [
          { id: 'a', label: 'Die zwei Spieler links vom Button: Small Blind und Big Blind' },
          { id: 'b', label: 'Der Button und der Spieler rechts davon' },
          { id: 'c', label: 'Alle Spieler gleich viel' },
          { id: 'd', label: 'Nur der Spieler, der die letzte Hand gewonnen hat' },
        ],
        accepted: ['a'],
        explanation: 'Links vom Dealer-Button sitzt der Small Blind, links davon der Big Blind. Die Blinds sorgen dafür, dass in jeder Hand schon etwas im Pot liegt. (Beim Heads-up, also nur zu zweit, ist der Button gleichzeitig Small Blind.)',
        takeaway: 'Button → links Small Blind → links Big Blind. Der Button wandert jede Hand eins weiter.',
      },
      {
        text: 'Wer handelt am Vierertisch preflop als Erster?',
        options: [
          { id: 'utg', label: 'UTG – der Spieler links vom Big Blind' },
          { id: 'sb', label: 'Der Small Blind' },
          { id: 'bb', label: 'Der Big Blind' },
          { id: 'btn', label: 'Der Button' },
        ],
        accepted: ['utg'],
        explanation: 'Preflop beginnt der Spieler links vom Big Blind („Under the Gun“). Am Vierertisch ist das der Spieler rechts vom Button. Die Blinds handeln preflop zuletzt, weil sie schon gesetzt haben.',
        takeaway: 'Preflop: UTG zuerst, Big Blind zuletzt.',
      },
      {
        text: 'Wer handelt nach dem Flop als Erster?',
        options: [
          { id: 'sb', label: 'Der erste noch aktive Spieler links vom Button (meist Small Blind)' },
          { id: 'utg', label: 'Immer UTG' },
          { id: 'btn', label: 'Der Button' },
          { id: 'raiser', label: 'Wer preflop erhöht hat' },
        ],
        accepted: ['sb'],
        explanation: 'Ab dem Flop beginnt der erste noch aktive Spieler links vom Button. Der Button handelt dann als Letzter – das ist sein großer Vorteil.',
        takeaway: 'Ab dem Flop: links vom Button zuerst, Button zuletzt.',
      },
      {
        text: 'Wann kommt es zum Showdown?',
        options: [
          { id: 'a', label: 'Wenn nach der letzten Setzrunde am River noch mindestens zwei Spieler dabei sind' },
          { id: 'b', label: 'Nach jedem Flop' },
          { id: 'c', label: 'Nur wenn jemand All-in ist' },
          { id: 'd', label: 'Immer, auch wenn alle anderen gefoldet haben' },
        ],
        accepted: ['a'],
        explanation: 'Foldet bis auf einen alle, gewinnt dieser den Pot ohne Showdown und muss seine Karten nicht zeigen. Sonst werden nach der River-Setzrunde die Karten aufgedeckt.',
        takeaway: 'Showdown nur, wenn nach dem River mehr als ein Spieler übrig ist.',
      },
      {
        text: 'Du hast 2 Hole Cards, auf dem Board liegen 5 Karten. Wie viele deiner eigenen Karten musst du für deine Hand mindestens benutzen?',
        options: [
          { id: '0', label: 'Keine – auch nur die fünf Boardkarten sind erlaubt' },
          { id: '1', label: 'Mindestens eine' },
          { id: '2', label: 'Genau zwei' },
        ],
        accepted: ['0'],
        fixedOrder: true,
        explanation: 'Beim Texas Hold’em bildest du die besten fünf aus sieben Karten, egal wie viele eigene dabei sind. Ist das Board selbst am stärksten, „spielt das Board“ – dann ist es oft ein Split Pot.',
        takeaway: 'Beste fünf aus sieben – 0, 1 oder 2 eigene Karten.',
      },
    ],
  },
  {
    id: 'rules-aktionen',
    topic: 'aktionen',
    title: 'Aktionen',
    grading: 'objective',
    items: [
      {
        text: 'Vor dir hat niemand gesetzt. Welche Aktionen hast du?',
        options: [
          { id: 'a', label: 'Check oder Bet (oder All-in)' },
          { id: 'b', label: 'Call oder Raise' },
          { id: 'c', label: 'Nur Fold oder Call' },
          { id: 'd', label: 'Nur Check' },
        ],
        accepted: ['a'],
        explanation: 'Ohne offenen Einsatz kannst du schieben (Check) oder selbst setzen (Bet). Fold ginge auch, ist aber unnötig – Checken kostet nichts.',
        takeaway: 'Nichts zu bezahlen → Check ist gratis. Nie ohne Grund folden.',
      },
      {
        text: 'Ein Gegner hat gesetzt. Darfst du checken?',
        options: yesNo,
        accepted: ['nein'],
        fixedOrder: true,
        explanation: 'Sobald ein Einsatz offen ist, musst du ihn bezahlen (Call), erhöhen (Raise) oder aussteigen (Fold). Check geht nur, wenn nichts zu bezahlen ist.',
        takeaway: 'Offener Einsatz → Fold, Call oder Raise.',
      },
      {
        text: 'Was bedeutet „All-in“?',
        options: [
          { id: 'a', label: 'Du setzt alle deine Chips. Mehr kann man dich nicht zahlen lassen.' },
          { id: 'b', label: 'Alle Spieler müssen mitgehen' },
          { id: 'c', label: 'Du gewinnst automatisch den Pot' },
          { id: 'd', label: 'Du darfst eine Karte tauschen' },
        ],
        accepted: ['a'],
        explanation: 'All-in heißt: alle Chips in die Mitte. Hat ein Gegner mehr, kann er nur so viel von dir gewinnen, wie du gesetzt hast; der Rest geht in einen Side Pot.',
        takeaway: 'All-in = alles, was du vor dir hast.',
      },
      {
        text: 'Big Blind ist 2. UTG erhöht auf 6. Was ist der kleinste erlaubte Re-Raise?',
        options: [
          { id: '10', label: 'Auf 10' },
          { id: '8', label: 'Auf 8' },
          { id: '12', label: 'Auf 12' },
          { id: '7', label: 'Auf 7' },
        ],
        accepted: ['10'],
        hint: 'Ein Raise muss mindestens so groß sein wie die letzte Erhöhung. Um wie viel hat UTG erhöht?',
        explanation: 'UTG hat von 2 auf 6 erhöht, also um 4. Ein Re-Raise muss mindestens nochmal um 4 erhöhen: 6 + 4 = 10.',
        takeaway: 'Mindest-Raise = aktueller Einsatz + letzte Erhöhung.',
      },
      {
        text: 'Du bist Big Blind (2). Alle callen nur die 2. Was kannst du tun?',
        options: [
          { id: 'a', label: 'Checken oder erhöhen' },
          { id: 'b', label: 'Nur callen' },
          { id: 'c', label: 'Du musst folden' },
          { id: 'd', label: 'Nichts – der Flop kommt sofort' },
        ],
        accepted: ['a'],
        explanation: 'Der Big Blind hat schon voll gesetzt. Wenn niemand erhöht hat, darf er checken („Option“) oder selbst erhöhen.',
        takeaway: 'Big Blind ohne Raise vor ihm: Check ist gratis.',
      },
    ],
  },
  {
    id: 'rules-starthaende',
    topic: 'starthaende',
    title: 'Starthände',
    grading: 'strategy',
    items: [
      {
        text: 'Welche Starthand ist im Allgemeinen am stärksten?',
        options: [
          { id: 'kq', label: 'K♠ Q♠ (König-Dame gleichfarbig)' },
          { id: 'a7', label: 'A♥ 7♣ (Ass-Sieben ungleichfarbig)' },
          { id: '88', label: '8♦ 8♣ (Achterpaar)' },
          { id: '45', label: '4♥ 5♥ (Vier-Fünf gleichfarbig)' },
        ],
        accepted: ['88', 'kq'],
        explanation: 'Mittlere Paare und starke gleichfarbige Broadways (K-Q, A-J …) gehören beide zu den guten Händen; je nach Gegnerzahl liegt mal das eine, mal das andere vorne. A-7 ungleichfarbig verliert oft gegen bessere Asse (Kicker!), 4-5 braucht viel Glück am Flop.',
        assumptions: ['Allgemeine Faustregel für einen Vierertisch, ohne Wissen über die Gegner.'],
        takeaway: 'Paare und hohe Karten, die zusammenpassen, sind gut. Ein Ass mit schwachem Kicker ist schwächer, als es aussieht.',
      },
      {
        text: 'Warum ist A-2 ungleichfarbig schwächer, als es aussieht?',
        options: [
          { id: 'kicker', label: 'Triffst du ein Ass, hat ein Gegner mit Ass oft den besseren Kicker' },
          { id: 'farbe', label: 'Weil Asse nur zusammen mit Königen gut sind' },
          { id: 'regel', label: 'Weil A-2 keine Straße bilden kann' },
        ],
        accepted: ['kicker'],
        explanation: 'Wer mit A-2 ein Ass trifft, hat ein Paar Asse mit dem schlechtestmöglichen Kicker. Gegen A-K, A-Q, A-10 … verlierst du dann viele Chips. (A-2 kann übrigens eine Straße A-2-3-4-5 bilden.)',
        takeaway: 'Ein Ass allein macht keine starke Hand – auf den Kicker kommt es an.',
      },
      {
        text: 'Was ist an „suited“ (gleichfarbigen) Starthänden besser?',
        options: [
          { id: 'flush', label: 'Sie können einen Flush bilden – das bringt ein paar Prozent mehr Equity' },
          { id: 'doppelt', label: 'Sie zählen beim Showdown doppelt' },
          { id: 'immer', label: 'Sie sind immer spielbar' },
        ],
        accepted: ['flush'],
        explanation: 'Gleichfarbige Karten haben zusätzlich Flush-Chancen. Der Vorteil ist real, aber klein (wenige Prozentpunkte). Schwache Hände werden dadurch nicht automatisch spielbar.',
        takeaway: 'Suited ist ein kleiner Bonus, kein Grund, jede Hand zu spielen.',
      },
      {
        text: 'Du bist UTG am Vierertisch mit 9♣ 4♦. Was ist eine sinnvolle Aktion?',
        options: [
          { id: 'fold', label: 'Fold' },
          { id: 'call', label: 'Call (Limp)' },
          { id: 'raise', label: 'Raise' },
        ],
        accepted: ['fold'],
        fixedOrder: true,
        explanation: 'Unverbundene, ungleichfarbige, niedrige Karten machen selten eine Hand, die einen großen Pot gewinnt. Als Erster ohne Positionsvorteil ist Fold die einfache, gute Wahl.',
        assumptions: ['Normale, nicht extrem passive Gegner; keine besondere Tischdynamik.'],
        takeaway: 'Schwache Hände früh wegwerfen spart die meisten Chips.',
      },
    ],
  },
  {
    id: 'rules-position',
    topic: 'position',
    title: 'Position',
    grading: 'strategy',
    items: [
      {
        text: 'Warum gilt der Button als beste Position?',
        options: [
          { id: 'last', label: 'Er handelt ab dem Flop als Letzter und sieht vorher, was die anderen tun' },
          { id: 'cards', label: 'Er bekommt bessere Karten' },
          { id: 'blind', label: 'Er muss die größten Blinds zahlen' },
        ],
        accepted: ['last'],
        explanation: 'Wer zuletzt handelt, hat mehr Informationen: Er weiß, ob die anderen gecheckt oder gesetzt haben, und kann den Pot kontrollieren.',
        takeaway: 'Position = Information. Spät handeln ist ein Vorteil.',
      },
      {
        text: 'Mit welcher Position solltest du preflop die meisten Hände spielen (wenn vor dir alle folden)?',
        options: [
          { id: 'btn', label: 'Button' },
          { id: 'utg', label: 'UTG' },
          { id: 'sb', label: 'Small Blind' },
        ],
        accepted: ['btn'],
        explanation: 'Am Button sind nur noch die zwei Blinds hinter dir, und du hast nach dem Flop Position. Darum kannst du dort deutlich mehr Hände spielen als UTG, wo noch drei Spieler nach dir kommen.',
        assumptions: ['Faustregel für Vierertische; die genaue Breite hängt von den Gegnern ab.'],
        takeaway: 'Früh: eng spielen. Spät: breiter spielen.',
      },
      {
        text: 'Du bist Small Blind und alle haben gefoldet. Was ist dein größter Nachteil gegen den Big Blind?',
        options: [
          { id: 'oop', label: 'Du musst nach dem Flop zuerst handeln (keine Position)' },
          { id: 'cards', label: 'Du darfst nicht erhöhen' },
          { id: 'none', label: 'Es gibt keinen Nachteil' },
        ],
        accepted: ['oop'],
        explanation: 'Der Small Blind handelt ab dem Flop vor dem Big Blind. Ohne Position („out of position“) ist es schwerer, Hände gut zu spielen.',
        takeaway: 'Out of position lieber kleinere Pots spielen.',
      },
      {
        text: 'Wie viele Spieler handeln preflop nach UTG am Vierertisch?',
        options: [
          { id: '3', label: 'Drei (Button, Small Blind, Big Blind)' },
          { id: '2', label: 'Zwei' },
          { id: '1', label: 'Einer' },
        ],
        accepted: ['3'],
        explanation: 'Nach UTG kommen Button, Small Blind und Big Blind. Jeder davon kann eine starke Hand haben – darum spielt UTG nur gute Hände.',
        takeaway: 'Je mehr Spieler noch hinter dir sitzen, desto stärker sollte deine Hand sein.',
      },
    ],
  },
  {
    id: 'rules-board',
    topic: 'board',
    title: 'Board lesen',
    grading: 'objective',
    items: [
      {
        text: 'Auf dem Board liegen vier Herz. Du hast A♥ und eine Kreuz-Karte. Hast du einen Flush?',
        options: yesNo,
        accepted: ['ja'],
        fixedOrder: true,
        explanation: 'Vier Herz vom Board plus dein A♥ ergeben fünf Herz – sogar den höchstmöglichen Flush („Nut Flush“).',
        takeaway: 'Vier einer Farbe auf dem Board: Jeder mit einer Karte dieser Farbe hat einen Flush.',
      },
      {
        text: 'Board: K♠ K♦ 7♣ 7♥ 2♠. Du hast Q♣ J♦, dein Gegner A♣ 3♦. Wer gewinnt?',
        options: [
          { id: 'opp', label: 'Der Gegner (Ass-Kicker)' },
          { id: 'me', label: 'Du (Dame-Bube)' },
          { id: 'split', label: 'Split Pot' },
        ],
        accepted: ['opp'],
        hint: 'Beide spielen die zwei Paare vom Board. Was ist jeweils die fünfte Karte?',
        explanation: 'Beide haben K-K-7-7 vom Board. Die fünfte Karte entscheidet: Ass beim Gegner schlägt deine Dame.',
        takeaway: 'Bei Paaren auf dem Board entscheidet oft der Kicker.',
      },
      {
        text: 'Board: 5♣ 6♦ 7♥ 8♠ 9♣. Du hast A♠ A♦, dein Gegner 2♣ 3♥. Wer gewinnt?',
        options: [
          { id: 'split', label: 'Split Pot – das Board ist eine Straße und keiner hat etwas Besseres' },
          { id: 'me', label: 'Du mit den Assen' },
          { id: 'opp', label: 'Der Gegner' },
        ],
        accepted: ['split'],
        explanation: 'Das Board zeigt 5-6-7-8-9, eine Straße. Dein Ass-Paar ist schwächer, also spielst du das Board. Der Gegner auch. Niemand hat 10 (für eine höhere Straße) → Split Pot.',
        takeaway: 'Spielt das Board, teilen alle, die nichts Besseres haben.',
      },
      {
        text: 'Board: Q♥ J♥ 10♠ 4♣ 2♦. Welche Hole Cards ergeben die beste mögliche Hand (die „Nuts“)?',
        options: [
          { id: 'ak', label: 'A-K (Straße bis zum Ass)' },
          { id: 'qq', label: 'Q-Q (Drilling Damen)' },
          { id: 'k9', label: 'K-9 (Straße bis zum König)' },
          { id: 'aa', label: 'A-A' },
        ],
        accepted: ['ak'],
        explanation: 'Kein Paar auf dem Board und keine drei Karten einer Farbe → kein Full House, kein Flush möglich. Die beste Hand ist die höchste Straße: A-K-Q-J-10.',
        takeaway: 'Nuts finden: Erst prüfen, ob Paar oder Farbe auf dem Board liegt. Wenn nicht, ist die beste Straße das Maximum.',
      },
    ],
  },
  {
    id: 'strategy-gegner',
    topic: 'gegner',
    title: 'Gegner einschätzen',
    grading: 'strategy',
    items: [
      {
        text: 'Ein Gegner hat die letzten zehn Hände nie erhöht, sondern nur gecallt. Jetzt erhöht er am River groß. Was ist am wahrscheinlichsten?',
        options: [
          { id: 'strong', label: 'Er hat eine starke Hand' },
          { id: 'bluff', label: 'Er blufft' },
          { id: 'random', label: 'Das sagt gar nichts aus' },
        ],
        accepted: ['strong'],
        explanation: 'Passive Spieler setzen selten groß ohne starke Hand. Gegen solche Spieler ist Fold mit mittelstarken Händen oft richtig.',
        assumptions: ['Zehn Hände sind wenig Information – es ist eine Tendenz, kein Beweis.'],
        takeaway: 'Wenn ein passiver Spieler plötzlich aggressiv wird, glaub ihm.',
      },
      {
        text: 'Was ist eine „Range“?',
        options: [
          { id: 'range', label: 'Alle Hände, die ein Gegner in dieser Situation plausibel haben kann' },
          { id: 'one', label: 'Die eine Hand, die der Gegner genau hat' },
          { id: 'stack', label: 'Wie viele Chips ein Gegner hat' },
        ],
        accepted: ['range'],
        explanation: 'Du kennst die Karten des Gegners nie. Statt eine Hand zu raten, denkst du in Bereichen: „Er erhöht UTG – also eher Paare und hohe Karten.“',
        takeaway: 'Denk in Ranges, nicht in einer einzigen Hand.',
      },
      {
        text: 'Gegen einen Spieler, der fast jede Hand bis zum Showdown mitgeht („Calling Station“): Was solltest du eher tun?',
        options: [
          { id: 'value', label: 'Mit guten Händen setzen, kaum bluffen' },
          { id: 'bluff', label: 'Viel bluffen' },
          { id: 'check', label: 'Immer nur checken' },
        ],
        accepted: ['value'],
        explanation: 'Wer nie foldet, lässt sich nicht wegbluffen – zahlt aber deine Value Bets aus.',
        takeaway: 'Gegen Calling Stations: Value Bets ja, Bluffs nein.',
      },
    ],
  },
  {
    id: 'strategy-value-bluff',
    topic: 'value-bluff',
    title: 'Value Bet und Bluff',
    grading: 'strategy',
    items: [
      {
        text: 'Was ist eine „Value Bet“?',
        options: [
          { id: 'value', label: 'Ein Einsatz mit einer Hand, die meistens besser ist als das, womit der Gegner callt' },
          { id: 'big', label: 'Jeder große Einsatz' },
          { id: 'bluff', label: 'Ein Einsatz mit einer schwachen Hand, damit der Gegner foldet' },
        ],
        accepted: ['value'],
        explanation: 'Value Bet: Du willst gecallt werden, weil du vorne liegst. Bluff: Du willst, dass bessere Hände folden.',
        takeaway: 'Value: „Bitte callen.“ Bluff: „Bitte folden.“',
      },
      {
        text: 'River, du hast das höchste Paar mit gutem Kicker. Der Gegner hat bisher nur gecheckt und gecallt. Setzen oder checken?',
        options: [
          { id: 'bet', label: 'Setzen (Value Bet), etwa halber Pot' },
          { id: 'check', label: 'Checken' },
          { id: 'allin', label: 'All-in' },
        ],
        accepted: ['bet'],
        explanation: 'Viele schwächere Hände (kleinere Paare) callen einen mittleren Einsatz. Checkst du, gewinnst du davon nichts. All-in würde vor allem bessere Hände callen lassen.',
        assumptions: ['Kein gefährliches Board (kein Flush/keine Straße naheliegend).', 'Der Gegner callt auch mit schwächeren Paaren.'],
        takeaway: 'Gute, nicht unschlagbare Hand am River → mittlere Value Bet.',
      },
      {
        text: 'Wann ist ein Bluff am ehesten sinnvoll?',
        options: [
          { id: 'story', label: 'Wenn deine Aktionen eine starke Hand glaubhaft machen und der Gegner folden kann' },
          { id: 'many', label: 'Gegen drei Gegner gleichzeitig' },
          { id: 'station', label: 'Gegen jemanden, der nie foldet' },
        ],
        accepted: ['story'],
        explanation: 'Ein Bluff funktioniert nur, wenn jemand folden kann und deine Geschichte stimmt. Gegen viele Gegner oder Calling Stations klappt das selten.',
        takeaway: 'Bluffen: wenige Gegner, glaubwürdige Geschichte, Gegner kann folden.',
      },
    ],
  },
  {
    id: 'strategy-fehler',
    topic: 'fehler',
    title: 'Typische Fehler',
    grading: 'strategy',
    items: [
      {
        text: 'Du callst mit einem Flush-Draw zu einem fairen Preis und verlierst, weil der Flush nicht kommt. War der Call ein Fehler?',
        options: [
          { id: 'no', label: 'Nein – die Entscheidung war gut, das Ergebnis war Pech' },
          { id: 'yes', label: 'Ja – verloren ist verloren' },
        ],
        accepted: ['no'],
        fixedOrder: true,
        explanation: 'Entscheidungsqualität und Ergebnis sind verschiedene Dinge. Ein Call mit den richtigen Pot Odds gewinnt langfristig, auch wenn er einzelne Male verliert. Das nennt man „Ergebnis-Bias“, wenn man das verwechselt.',
        takeaway: 'Bewerte Entscheidungen, nicht Ergebnisse.',
      },
      {
        text: 'Du hast schon 40 Chips in den Pot gesteckt. Jetzt bist du sicher, hinten zu liegen. Sollst du „weil schon so viel drin ist“ callen?',
        options: [
          { id: 'no', label: 'Nein – was im Pot ist, gehört dir nicht mehr. Nur der nächste Call zählt.' },
          { id: 'yes', label: 'Ja – sonst war alles umsonst' },
        ],
        accepted: ['no'],
        fixedOrder: true,
        explanation: 'Chips im Pot sind weg („versunkene Kosten“). Entscheidend ist nur: Lohnt sich der nächste Call mit den Pot Odds und deiner echten Gewinnchance?',
        takeaway: 'Gesetzte Chips sind nicht mehr deine.',
      },
      {
        text: 'Welcher Anfängerfehler kostet erfahrungsgemäß am meisten Chips?',
        options: [
          { id: 'toomany', label: 'Zu viele schwache Hände spielen und zu oft callen' },
          { id: 'fold', label: 'Zu oft folden' },
          { id: 'raise', label: 'Mit Assen erhöhen' },
        ],
        accepted: ['toomany'],
        explanation: 'Typisch ist, zu viele Hände zu spielen und dann „mal sehen“ zu callen. Strenge Starthandauswahl und aktive Entscheidungen (setzen oder folden) helfen.',
        assumptions: ['Allgemeine Erfahrung aus Anfängerrunden, keine harte Statistik.'],
        takeaway: 'Weniger Hände, dafür entschlossen spielen.',
      },
    ],
  },
]

function bankGenerator(bank: Bank): Generator {
  return {
    id: bank.id,
    topic: bank.topic,
    module: 'academy',
    title: bank.title,
    create(seed): Question {
      const rng = createRng(seed)
      const item = bank.items[Math.floor(rng() * bank.items.length)]
      const options = item.fixedOrder ? item.options : shuffle(item.options, rng)
      return {
        prompt: {
          id: questionId({ gen: bank.id, seed }),
          topic: bank.topic,
          grading: bank.grading,
          kind: 'single-choice',
          seed,
          text: item.text,
          options,
        },
        solution: {
          accepted: item.accepted.map((optionId) => ({ kind: 'single-choice', optionId })),
          hint: item.hint,
          explanation: item.explanation,
          assumptions: item.assumptions,
          takeaway: item.takeaway,
        },
      }
    },
  }
}

export const bankGenerators: Generator[] = BANKS.map(bankGenerator)
/** For tests: every curated item, so content can be checked for consistency. */
export const bankItemsForTesting = BANKS
