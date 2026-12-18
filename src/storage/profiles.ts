import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval'
import { isProfile, newProfile, type Profile } from '../domain/profile'

/**
 * Local-first persistence in IndexedDB. No network, no account.
 * Each profile is stored under its own key so two learners never share state.
 */

const PROFILE_PREFIX = 'profile:'
const ACTIVE_KEY = 'meta:activeProfileId'
export const EXPORT_FORMAT = 'fold-und-feierabend/profile'
export const EXPORT_VERSION = 1

let store: UseStore | undefined
/** The app's single key-value store (profiles, settings, paused sessions). */
export function db(): UseStore {
  store ??= createStore('fold-und-feierabend', 'kv')
  return store
}

/** For tests: use a fresh database. */
export function useStoreForTesting(dbName: string): void {
  store = createStore(dbName, 'kv')
}

export async function listProfiles(): Promise<Profile[]> {
  const all = await entries<string, unknown>(db())
  return all
    .filter(([key, value]) => String(key).startsWith(PROFILE_PREFIX) && isProfile(value))
    .map(([, value]) => value as Profile)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function getProfile(id: string): Promise<Profile | undefined> {
  const value = await get<unknown>(PROFILE_PREFIX + id, db())
  return isProfile(value) ? value : undefined
}

export async function saveProfile(profile: Profile): Promise<void> {
  await set(PROFILE_PREFIX + profile.id, { ...profile, updatedAt: new Date().toISOString() }, db())
}

export async function createProfile(name: string, color?: string): Promise<Profile> {
  const existing = await listProfiles()
  if (existing.some((p) => p.name.toLocaleLowerCase('de') === name.trim().toLocaleLowerCase('de'))) {
    throw new Error(`Es gibt schon ein Profil „${name.trim()}“`)
  }
  const profile = newProfile(name, color)
  await set(PROFILE_PREFIX + profile.id, profile, db())
  return profile
}

export async function deleteProfile(id: string): Promise<void> {
  await del(PROFILE_PREFIX + id, db())
  // Paused sessions and entered hands belong to the profile, so they go with it.
  const sessionKeys = (await entries(db()))
    .map(([k]) => String(k))
    .filter((k) => (k.startsWith('session:') && k.endsWith(`:${id}`)) || k === `hands:${id}`)
  await Promise.all(sessionKeys.map((k) => del(k, db())))
  if ((await getActiveProfileId()) === id) await del(ACTIVE_KEY, db())
}

export async function getActiveProfileId(): Promise<string | undefined> {
  return get<string>(ACTIVE_KEY, db())
}

export async function setActiveProfileId(id: string): Promise<void> {
  await set(ACTIVE_KEY, id, db())
}

/** Deletes every profile and setting on this device. Callers must confirm first. */
export async function resetAll(): Promise<void> {
  const keys = (await entries(db())).map(([key]) => key)
  await Promise.all(keys.map((key) => del(key, db())))
}

export interface ProfileExport {
  format: typeof EXPORT_FORMAT
  version: typeof EXPORT_VERSION
  exportedAt: string
  profile: Profile
}

export function exportProfile(profile: Profile): string {
  const data: ProfileExport = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    profile,
  }
  return JSON.stringify(data, null, 2)
}

export type ImportResult =
  | { status: 'imported'; profile: Profile }
  | { status: 'imported-as-copy'; profile: Profile }
  | { status: 'duplicate'; profile: Profile }

const MAX_IMPORT_BYTES = 5 * 1024 * 1024

/**
 * Imports a profile export. Never overwrites an existing profile:
 * an identical one is reported as duplicate, a diverged one is added as a copy.
 */
export async function importProfile(json: string): Promise<ImportResult> {
  if (json.length > MAX_IMPORT_BYTES) throw new Error('Datei ist zu groß für einen Profil-Export')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('Datei ist kein gültiges JSON')
  }
  const data = parsed as Partial<ProfileExport>
  if (data?.format !== EXPORT_FORMAT || data.version !== EXPORT_VERSION || !isProfile(data.profile)) {
    throw new Error('Datei ist kein Profil-Export dieser App (oder eine unbekannte Version)')
  }
  const incoming = data.profile
  const existing = await getProfile(incoming.id)
  if (existing && JSON.stringify(existing.progress) === JSON.stringify(incoming.progress)) {
    return { status: 'duplicate', profile: existing }
  }
  if (existing) {
    const copy: Profile = { ...incoming, id: crypto.randomUUID(), name: `${incoming.name.slice(0, 22)} (Import)` }
    await set(PROFILE_PREFIX + copy.id, copy, db())
    return { status: 'imported-as-copy', profile: copy }
  }
  await set(PROFILE_PREFIX + incoming.id, incoming, db())
  return { status: 'imported', profile: incoming }
}

// Serialise read-modify-write updates so two quick answers never overwrite each other.
let updateQueue: Promise<unknown> = Promise.resolve()

/** Applies `change` to the stored profile and saves it. Returns the new profile. */
export function updateProfile(id: string, change: (p: Profile) => Profile): Promise<Profile> {
  const run = updateQueue.then(async () => {
    const current = await getProfile(id)
    if (!current) throw new Error('Profil nicht gefunden')
    const next = { ...change(current), updatedAt: new Date().toISOString() }
    await set(PROFILE_PREFIX + id, next, db())
    return next
  })
  updateQueue = run.catch(() => {})
  return run
}
