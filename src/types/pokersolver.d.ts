// Minimal typings for the parts of pokersolver used as a test oracle.
declare module 'pokersolver' {
  export class Hand {
    static solve(cards: string[]): Hand
    static winners(hands: Hand[]): Hand[]
    name: string
    rank: number
  }
}
