import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { planSession, recordAnswer } from '../domain/learning'
import { newProfile } from '../domain/profile'
import { createProfile, deleteProfile, getProfile, resetAll, updateProfile, useStoreForTesting } from './profiles'
import { clearSession, loadSession, saveSession } from './sessions'

let n = 0
beforeEach(() => useStoreForTesting(`sessions-${++n}`))

describe('paused sessions and progress survive a reload', () => {
  it('restores a paused session after re-opening the database', async () => {
    const p = await createProfile('Anna')
    const plan = planSession(newProfile('x'))
    await saveSession(p.id, { plan, results: [{ questionId: 'q', gen: 'compare-hands', topic: 'handrangfolge', firstVerdict: 'correct', finalVerdict: 'correct', attempts: 1 }] })
    useStoreForTesting(`sessions-${n}`) // "reload"
    const loaded = await loadSession(p.id)
    expect(loaded?.plan.items).toEqual(plan.items)
    expect(loaded?.results).toHaveLength(1)
    await clearSession(p.id)
    expect(await loadSession(p.id)).toBeUndefined()
  })

  it('stores progress per profile, and deleting or resetting removes the session too', async () => {
    const anna = await createProfile('Anna')
    const ben = await createProfile('Ben')
    await updateProfile(anna.id, (p) => recordAnswer(p, { questionId: 'compare-hands:1', topic: 'handrangfolge', attempt: 1, verdict: 'incorrect', answeredAt: new Date().toISOString(), mode: 'solo' }))
    useStoreForTesting(`sessions-${n}`)
    expect((await getProfile(anna.id))?.progress.history).toHaveLength(1)
    expect((await getProfile(ben.id))?.progress.history).toHaveLength(0)

    await saveSession(anna.id, { plan: planSession(anna), results: [] })
    await deleteProfile(anna.id)
    expect(await loadSession(anna.id)).toBeUndefined()

    await saveSession(ben.id, { plan: planSession(ben), results: [] })
    await resetAll()
    expect(await loadSession(ben.id)).toBeUndefined()
  })

  it('ignores a stored session that references unknown exercises', async () => {
    const p = await createProfile('Anna')
    const plan = planSession(p)
    await saveSession(p.id, { plan: { ...plan, items: [{ ref: { gen: 'gibts-nicht', seed: 1 }, block: 'new' }] }, results: [] })
    expect(await loadSession(p.id)).toBeUndefined()
  })
})
