import { createDeck, type Card } from './cards'

/**
 * Deterministic, seedable PRNG (mulberry32). Same seed → same sequence,
 * so generated exercises are reproducible and can be re-created from a stored seed.
 */
export type Rng = () => number

export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fresh random seed for a new exercise (not for anything security-relevant). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff)
}

export function randomInt(rng: Rng, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive)
}

/** Fisher–Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** A shuffled 52-card deck you draw from without replacement. */
export class Deck {
  private cards: Card[]

  constructor(seed: number) {
    this.cards = shuffle(createDeck(), createRng(seed))
  }

  get remaining(): number {
    return this.cards.length
  }

  draw(count = 1): Card[] {
    if (count > this.cards.length) {
      throw new Error(`Nicht genug Karten im Deck (${this.cards.length} übrig, ${count} verlangt)`)
    }
    return this.cards.splice(0, count)
  }
}
