import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  createProfile,
  deleteProfile,
  exportProfile,
  getActiveProfileId,
  importProfile,
  listProfiles,
  resetAll,
  saveProfile,
  setActiveProfileId,
  useStoreForTesting,
} from './profiles'

let dbCounter = 0
beforeEach(() => {
  useStoreForTesting(`test-${++dbCounter}`)
})

describe('profile persistence', () => {
  it('keeps two separate profiles and the active one across a "reload"', async () => {
    const anna = await createProfile('Anna')
    const ben = await createProfile('Ben')
    await setActiveProfileId(ben.id)

    // Simulate reload: re-open the same database by name
    useStoreForTesting(`test-${dbCounter}`)
    const loaded = await listProfiles()
    expect(loaded.map((p) => p.name)).toEqual(['Anna', 'Ben'])
    expect(await getActiveProfileId()).toBe(ben.id)

    // Progress of one profile does not leak into the other
    await saveProfile({
      ...anna,
      progress: { ...anna.progress, topics: { handrangfolge: { answered: 3, correctFirstTry: 2, lastPracticed: '2026-12-18' } } },
    })
    const [annaAfter, benAfter] = await listProfiles()
    expect(annaAfter.progress.topics.handrangfolge?.answered).toBe(3)
    expect(benAfter.progress.topics).toEqual({})
  })

  it('rejects empty and duplicate names', async () => {
    await createProfile('Anna')
    await expect(createProfile('  ')).rejects.toThrow()
    await expect(createProfile('anna')).rejects.toThrow(/schon/)
  })

  it('deleting the active profile clears the active marker', async () => {
    const p = await createProfile('Anna')
    await setActiveProfileId(p.id)
    await deleteProfile(p.id)
    expect(await getActiveProfileId()).toBeUndefined()
    expect(await listProfiles()).toEqual([])
  })

  it('reset removes everything', async () => {
    await createProfile('Anna')
    await createProfile('Ben')
    await resetAll()
    expect(await listProfiles()).toEqual([])
  })
})

describe('export / import', () => {
  it('round-trips into an empty device', async () => {
    const anna = await createProfile('Anna')
    const json = exportProfile(anna)
    await resetAll()
    const result = await importProfile(json)
    expect(result.status).toBe('imported')
    expect((await listProfiles())[0].id).toBe(anna.id)
  })

  it('detects duplicates and never overwrites a diverged profile', async () => {
    const anna = await createProfile('Anna')
    const json = exportProfile(anna)
    expect((await importProfile(json)).status).toBe('duplicate')

    await saveProfile({ ...anna, progress: { ...anna.progress, topics: { outs: { answered: 1, correctFirstTry: 1, lastPracticed: 'x' } } } })
    const result = await importProfile(json)
    expect(result.status).toBe('imported-as-copy')
    const all = await listProfiles()
    expect(all).toHaveLength(2)
    expect(all.find((p) => p.id === anna.id)?.progress.topics.outs?.answered).toBe(1)
  })

  it('rejects files that are not profile exports', async () => {
    await expect(importProfile('nope')).rejects.toThrow(/JSON/)
    await expect(importProfile('{"format":"other"}')).rejects.toThrow(/Profil-Export/)
    await expect(
      importProfile(JSON.stringify({ format: 'fold-und-feierabend/profile', version: 1, profile: { id: 1 } })),
    ).rejects.toThrow()
  })
})
