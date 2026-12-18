import type { PublicState } from '../domain/duo'

/**
 * Same-computer link between the private window and the projector window.
 * BroadcastChannel never leaves this browser profile – no network involved.
 */
export const CHANNEL_NAME = 'fold-und-feierabend/duo'

export type DuoMessage =
  | { type: 'state'; state: PublicState | null }
  | { type: 'hello' } // projector (re)opened, asks for the current state
  | { type: 'bye'; from: 'private' | 'public' }

export function openDuoChannel(onMessage: (m: DuoMessage) => void): { post: (m: DuoMessage) => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') return { post: () => {}, close: () => {} }
  const ch = new BroadcastChannel(CHANNEL_NAME)
  ch.onmessage = (e: MessageEvent<DuoMessage>) => onMessage(e.data)
  return { post: (m) => ch.postMessage(m), close: () => ch.close() }
}
