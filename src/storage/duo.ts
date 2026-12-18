import { del, get, set } from 'idb-keyval'
import type { DuoState } from '../domain/duo'
import { getGenerator } from '../domain/exercises'
import { db } from './profiles'

/** The running Duo session (private data – only the private window reads this). */
const KEY = 'duo:current'

function isDuoState(v: unknown): v is DuoState {
  const s = v as DuoState | undefined
  return !!s && typeof s.id === 'string' && Array.isArray(s.players) && s.players.length === 2 && Array.isArray(s.items) && s.items.every((i) => !!getGenerator(i?.ref?.gen))
}

export async function loadDuo(): Promise<DuoState | undefined> {
  const v = await get<unknown>(KEY, db())
  return isDuoState(v) ? v : undefined
}

export async function saveDuo(s: DuoState): Promise<void> {
  await set(KEY, s, db())
}

export async function clearDuo(): Promise<void> {
  await del(KEY, db())
}
