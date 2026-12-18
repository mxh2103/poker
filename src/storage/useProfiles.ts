import { useCallback, useEffect, useState } from 'react'
import { recordAnswer } from '../domain/learning'
import type { AnswerRecord, Profile } from '../domain/profile'
import * as store from './profiles'

export interface ProfilesState {
  loading: boolean
  profiles: Profile[]
  active?: Profile
  error?: string
  create: (name: string, color?: string) => Promise<void>
  select: (id: string) => Promise<void>
  remove: (id: string) => Promise<void>
  importJson: (json: string) => Promise<store.ImportResult>
  resetAll: () => Promise<void>
  /** Saves one answer to a profile's progress (also used for the second person in Duo). */
  record: (profileId: string, record: AnswerRecord) => Promise<void>
  clearError: () => void
}

export function useProfiles(): ProfilesState {
  const [loading, setLoading] = useState(true)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeId, setActiveId] = useState<string>()
  const [error, setError] = useState<string>()

  const refresh = useCallback(async () => {
    const [list, active] = await Promise.all([store.listProfiles(), store.getActiveProfileId()])
    setProfiles(list)
    setActiveId(list.some((p) => p.id === active) ? active : undefined)
    setLoading(false)
  }, [])

  useEffect(() => {
    // Initial load from IndexedDB (external system); state is set after the async read.
    // oxlint-disable-next-line react/set-state-in-effect
    refresh().catch((e: unknown) => {
      setError(`Lokaler Speicher nicht verfügbar: ${String(e)}`)
      setLoading(false)
    })
  }, [refresh])

  const guard = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      setError(undefined)
      try {
        return await fn()
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
        throw e
      } finally {
        await refresh()
      }
    },
    [refresh],
  )

  return {
    loading,
    profiles,
    active: profiles.find((p) => p.id === activeId),
    error,
    create: (name, color) =>
      guard(async () => {
        const p = await store.createProfile(name, color)
        await store.setActiveProfileId(p.id)
      }).catch(() => {}),
    select: (id) => guard(() => store.setActiveProfileId(id)),
    remove: (id) => guard(() => store.deleteProfile(id)),
    importJson: (json) => guard(() => store.importProfile(json)),
    resetAll: () => guard(() => store.resetAll()),
    record: (profileId, rec) =>
      guard(async () => {
        await store.updateProfile(profileId, (p) => recordAnswer(p, rec))
      }),
    clearError: () => setError(undefined),
  }
}
