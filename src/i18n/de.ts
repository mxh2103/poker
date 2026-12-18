import type { Confidence, PokerAction, TopicId, Verdict } from '../domain/quiz'
import type { Rank, Suit } from '../domain/cards'
import { HandCategory } from '../domain/evaluator'

/**
 * German UI copy. All user-facing strings live in a dictionary like this so a
 * second language can be added later without touching components.
 */
export const de = {
  appName: 'Fold & Feierabend',
  tagline: 'Texas Hold’em lernen – in Ruhe, zu zweit oder allein.',
  profiles: {
    title: 'Wer trainiert?',
    empty: 'Noch keine Profile. Legt euch zwei an – eins pro Person.',
    newLabel: 'Neues Profil',
    namePlaceholder: 'Name',
    create: 'Anlegen',
    switch: 'Profil wechseln',
    active: 'Aktiv',
  },
  home: {
    greeting: (name: string) => `Hallo ${name}!`,
    intro: 'Heute 30 Minuten? Kein Timer, keine Streaks – einfach in deinem Tempo.',
    comingSoon: 'Kommt im nächsten Schritt',
    experimental: 'Experimentell',
    modules: {
      academy: { title: 'Poker Academy', text: 'Handrangfolge, Ablauf, Outs, Pot Odds – Grundlagen mit Übungen.' },
      decisions: { title: 'Decision Trainer', text: 'Konkrete Spielsituationen am Vierertisch: Was tust du, und warum?' },
      duo: { title: 'Duo am Beamer', text: 'Beide antworten privat, dann wird gemeinsam diskutiert und aufgelöst.' },
      review: { title: 'Session Review', text: 'Eigene Hände eintragen und an deinen Entscheidungen neu entscheiden. PokerTH-Import noch experimentell.' },
    },
    cardLab: 'Kartenvorschau',
  },
  cardLab: {
    title: 'Kartenvorschau',
    text: 'Zufällig gemischt aus einem echten 52er-Deck – reproduzierbar über den Seed. Bewertet wird hier nichts.',
    hole: 'Deine Karten (Hole Cards)',
    board: 'Board (Flop, Turn, River)',
    shuffle: 'Neu mischen',
    seed: 'Seed',
  },
  settings: {
    title: 'Daten & Einstellungen',
    local: 'Alles bleibt auf diesem Gerät. Kein Konto, keine Cloud.',
    export: 'Profil exportieren',
    import: 'Profil importieren',
    imported: (name: string) => `„${name}“ importiert.`,
    importedCopy: (name: string) => `Profil existierte schon mit anderem Stand – als „${name}“ hinzugefügt.`,
    duplicate: (name: string) => `„${name}“ ist schon genau so vorhanden. Nichts geändert.`,
    deleteProfile: 'Dieses Profil löschen',
    reset: 'Alle Daten zurücksetzen',
    confirmDelete: (name: string) => `Wirklich „${name}“ mit allem Lernfortschritt löschen?`,
    confirmReset: 'Wirklich alle Profile und Fortschritte auf diesem Gerät löschen?',
    yes: 'Ja, löschen',
    no: 'Abbrechen',
  },
  nav: { home: 'Start', settings: 'Daten', back: 'Zurück' },
} as const

export const SUIT_NAMES: Record<Suit, string> = { s: 'Pik', h: 'Herz', d: 'Karo', c: 'Kreuz' }
export const SUIT_SYMBOLS: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' }

export const RANK_NAMES: Record<Rank, string> = {
  2: 'Zwei', 3: 'Drei', 4: 'Vier', 5: 'Fünf', 6: 'Sechs', 7: 'Sieben', 8: 'Acht', 9: 'Neun',
  10: 'Zehn', 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass',
}

/** Displayed rank: English poker letters (J/Q/K/A) are what the tables use; 10 instead of T. */
export const RANK_LABELS: Record<Rank, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A',
}

/** English term + German explanation, per the brief. */
export const HAND_NAMES: Record<HandCategory, { en: string; de: string }> = {
  [HandCategory.HighCard]: { en: 'High Card', de: 'Höchste Karte' },
  [HandCategory.OnePair]: { en: 'One Pair', de: 'Ein Paar' },
  [HandCategory.TwoPair]: { en: 'Two Pair', de: 'Zwei Paare' },
  [HandCategory.ThreeOfAKind]: { en: 'Three of a Kind', de: 'Drilling' },
  [HandCategory.Straight]: { en: 'Straight', de: 'Straße' },
  [HandCategory.Flush]: { en: 'Flush', de: 'Fünf Karten einer Farbe' },
  [HandCategory.FullHouse]: { en: 'Full House', de: 'Drilling plus Paar' },
  [HandCategory.FourOfAKind]: { en: 'Four of a Kind', de: 'Vierling' },
  [HandCategory.StraightFlush]: { en: 'Straight Flush', de: 'Straße in einer Farbe' },
}

export function cardName(rank: Rank, suit: Suit): string {
  return `${SUIT_NAMES[suit]} ${RANK_NAMES[rank]}`
}


/** Daily-plan topics (section 5 of the requirements), in German. */
export const TOPIC_LABELS: Record<TopicId, string> = {
  spielablauf: 'Spielablauf',
  handrangfolge: 'Handrangfolge',
  starthaende: 'Starthände',
  position: 'Position',
  aktionen: 'Aktionen',
  board: 'Board lesen',
  outs: 'Outs',
  wahrscheinlichkeiten: 'Wahrscheinlichkeiten',
  'pot-odds': 'Pot Odds',
  gegner: 'Gegner einschätzen',
  'value-bluff': 'Value Bet & Bluff',
  fehler: 'Typische Fehler',
  generalprobe: 'Generalprobe (alles gemischt)',
  wiederholung: 'Wiederholung',
}

/** English action + German explanation. */
export const ACTION_LABELS: Record<PokerAction, { en: string; de: string }> = {
  fold: { en: 'Fold', de: 'aussteigen' },
  check: { en: 'Check', de: 'schieben, nichts setzen' },
  call: { en: 'Call', de: 'mitgehen' },
  bet: { en: 'Bet', de: 'setzen' },
  raise: { en: 'Raise', de: 'erhöhen' },
  'all-in': { en: 'All-in', de: 'alle Chips' },
}

export const VERDICT_LABELS: Record<Verdict, string> = {
  correct: 'Richtig',
  incorrect: 'Nicht richtig',
  defensible: 'Vertretbar',
  questionable: 'Fragwürdig',
}

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  geraten: 'geraten',
  'eher-sicher': 'eher sicher',
  sicher: 'sicher',
}

export const train = {
  lock: 'Antwort festlegen',
  lockHelp: 'Erst festlegen, dann gibt’s Feedback. Danach lässt sich die Antwort nicht mehr ändern.',
  confidence: 'Wie sicher bist du? (optional)',
  rationale: 'Warum? (optional, nur für dich)',
  rationaleRequired: 'Warum? Ein Satz reicht. (optional)',
  wrongFirst: 'Noch nicht ganz.',
  questionableFirst: 'Das ist hier eher fragwürdig.',
  showHint: 'Denkanstoß zeigen',
  retry: 'Zweiter Versuch',
  giveUp: 'Auflösung zeigen',
  next: 'Weiter',
  finish: 'Zum Rückblick',
  pause: 'Pause – später weitermachen',
  yourAnswer: 'Deine Antwort',
  firstAnswer: 'Erster Versuch',
  accepted: (n: number) => (n > 1 ? 'Vertretbare Antworten' : 'Lösung'),
  why: 'Warum',
  math: 'Rechenweg',
  assumptions: 'Annahmen',
  alternatives: 'Andere Möglichkeiten',
  takeaway: 'Merksatz',
  strategyNote: 'Strategiefrage: Es gibt nicht die eine „optimale“ Lösung. Bewertet wird, ob deine Entscheidung mit den sichtbaren Infos vertretbar ist.',
  amount: 'Auf wie viel? (optional)',
  amountHelp: 'Gesamtbetrag vor dir auf dieser Straße („raise to“).',
  numericLabel: 'Deine Zahl',
  orderUp: 'nach oben',
  orderDown: 'nach unten',
  picked: (n: number, of: number) => `${n} von ${of} gewählt`,
  progress: (i: number, n: number) => `Aufgabe ${i} von ${n}`,
  blocks: { review: 'Kurz-Wiederholung', new: 'Neues Thema', decisions: 'Entscheidungen' } as const,
  summary: {
    title: 'Rückblick',
    score: (ok: number, n: number) => `${ok} von ${n} im ersten Versuch richtig bzw. vertretbar.`,
    scoreNote: 'Die Zahl ist nur ein Hinweis – wichtiger ist, was du jetzt besser verstehst.',
    gaps: 'Wissenslücken von heute',
    noGaps: 'Heute keine Lücken im ersten Versuch. Stark!',
    review: 'Kommt bald zur Wiederholung',
    next: 'Konkrete nächste Übung',
    nextRepeat: (title: string) => `„${title}“ nochmal mit neuen Karten`,
    nextTopic: (topic: string) => `Neues Thema: ${topic}`,
    startNext: 'Jetzt starten',
    home: 'Zur Startseite',
    pokerth: 'Lust auf echtes Spiel? Eine Runde PokerTH gegen drei Bots passt gut zum Abschluss.',
  },
  table: {
    pot: 'Pot',
    toCall: 'Zu zahlen',
    stack: 'Stack',
    bet: 'Einsatz',
    folded: 'gefoldet',
    you: 'Du',
    blinds: (s: number, b: number) => `Blinds ${s}/${b}`,
    streets: { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' },
    history: 'Bisher',
  },
} as const

export const duo = {
  title: 'Duo am Beamer',
  progress: (i: number, n: number) => `Frage ${Math.min(i, n)} von ${n}`,
  status: { waiting: 'wartet', answering: 'antwortet …', locked: 'hat festgelegt ✓' } as const,
  agree: 'Ihr seid euch einig. Trotzdem: Erklärt euch kurz gegenseitig, warum – dann auflösen.',
  disagree: 'Ihr seid unterschiedlicher Meinung! Diskutiert zuerst – die Lösung kommt erst danach.',
  revisedLabel: 'Nach der Diskussion',
  solution: 'Lösung',
  projector: {
    waiting: 'Verbunden. Die Frage erscheint hier, sobald es losgeht.',
    notConnected: 'Noch nicht verbunden. Starte „Duo am Beamer“ im Laptop-Fenster.',
    tip: 'Tipp: Dieses Fenster auf den Beamer ziehen und mit F11 (Mac: ⌃⌘F) auf Vollbild schalten.',
    handover: 'Übergabe … gleich antwortet die nächste Person privat am Laptop.',
    answering: (name: string) => `${name} antwortet privat am Laptop. Bitte nicht hinschauen.`,
    finished: 'Geschafft! Die Auswertung steht im Laptop-Fenster.',
  },
} as const
