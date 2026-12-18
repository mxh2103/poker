import { get, set } from 'idb-keyval'
import { handFingerprint, type ManualHand } from '../domain/handHistory'
import { db } from './profiles'

/** Manually entered hands, per profile. Saved under the same store, so reset/delete remove them. */
const KEY = (profileId: string) => `hands:${profileId}`

function isHand(v: unknown): v is ManualHand {
  const h = v as ManualHand | undefined
  return !!h && typeof h.id === 'string' && Array.isArray(h.hole) && Array.isArray(h.board) && h.board.length === 5 && Array.isArray(h.actions)
}

export async function listHands(profileId: string): Promise<ManualHand[]> {
  const v = await get<unknown>(KEY(profileId), db())
  return Array.isArray(v) ? v.filter(isHand) : []
}

export type SaveHandResult = { status: 'saved'; hand: ManualHand } | { status: 'duplicate'; hand: ManualHand }

/** Adds or updates a hand. A hand with identical content under another id is reported as duplicate. */
export async function saveHand(profileId: string, hand: ManualHand): Promise<SaveHandResult> {
  const all = await listHands(profileId)
  const dup = all.find((h) => h.id !== hand.id && handFingerprint(h) === handFingerprint(hand))
  if (dup) return { status: 'duplicate', hand: dup }
  const next = all.some((h) => h.id === hand.id) ? all.map((h) => (h.id === hand.id ? hand : h)) : [...all, hand]
  await set(KEY(profileId), next, db())
  return { status: 'saved', hand }
}

export async function deleteHand(profileId: string, id: string): Promise<void> {
  const all = await listHands(profileId)
  await set(KEY(profileId), all.filter((h) => h.id !== id), db())
}

/** Saves several imported hands at once; hands already stored (same id or same content) are skipped. */
export async function saveImportedHands(profileId: string, hands: ManualHand[]): Promise<{ saved: number; existing: number }> {
  const all = await listHands(profileId)
  const seen = new Set(all.map((h) => h.id))
  const prints = new Set(all.map(handFingerprint))
  const fresh: ManualHand[] = []
  for (const h of hands) {
    const fp = handFingerprint(h)
    if (seen.has(h.id) || prints.has(fp)) continue
    seen.add(h.id)
    prints.add(fp)
    fresh.push(h)
  }
  if (fresh.length) await set(KEY(profileId), [...all, ...fresh], db())
  return { saved: fresh.length, existing: hands.length - fresh.length }
}
