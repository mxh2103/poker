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
      review: { title: 'Session Review', text: 'Eigene PokerTH-Hände nachspielen. Wartet auf echte Beispieldateien.' },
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
