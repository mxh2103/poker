import { del, get, set } from 'idb-keyval'
import type { SessionState } from '../domain/learning'
import { getGenerator } from '../domain/exercises'
import { db } from './profiles'

/**
 * A running session is saved after every answer, so it can be paused and
 * resumed at any time. Stored next to the profiles, so „Alle Daten zurücksetzen“ removes them too.
 * Only exercise references (generator + seed) and results
 * are stored – never solutions; questions are re-created deterministically.
 */

const KEY = (profileId: string, slot: string) => `session:${slot}:${profileId}`
function isSessionState(v: unknown): v is SessionState {
  const s = v as SessionState | undefined
  return (
    !!s &&
    typeof s.plan?.id === 'string' &&
    Array.isArray(s.plan.items) &&
    s.plan.items.every((i) => typeof i?.ref?.seed === 'number' && !!getGenerator(i.ref.gen)) &&
    Array.isArray(s.results)
  )
}

export async function loadSession(profileId: string, slot = 'solo'): Promise<SessionState | undefined> {
  const v = await get<unknown>(KEY(profileId, slot), db())
  return isSessionState(v) ? v : undefined
}

export async function saveSession(profileId: string, state: SessionState, slot = 'solo'): Promise<void> {
  await set(KEY(profileId, slot), state, db())
}

export async function clearSession(profileId: string, slot = 'solo'): Promise<void> {
  await del(KEY(profileId, slot), db())
}
