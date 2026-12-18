// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { makePlan } from '../domain/learning'
import { newProfile } from '../domain/profile'
import { useStoreForTesting } from '../storage/profiles'
import { loadSession, saveSession } from '../storage/sessions'
import { TrainingScreen } from './TrainingScreen'

afterEach(cleanup)

describe('TrainingScreen checkpoint', () => {
  it('counts an exercise as done as soon as it is locked, so pausing before "Weiter" cannot replay it', async () => {
    useStoreForTesting('training-checkpoint')
    const profile = newProfile('Anna')
    const plan = makePlan('academy', 'aktionen', [
      { gen: 'rules-aktionen', seed: 1 },
      { gen: 'rules-aktionen', seed: 2 },
    ])
    await saveSession(profile.id, { plan, results: [] })
    render(<TrainingScreen profile={profile} initial={{ plan, results: [] }} onRecord={() => {}} onExit={() => {}} onStart={() => {}} />)
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.click(screen.getByRole('button', { name: 'Antwort festlegen' }))
    // No click on "Weiter": the checkpoint must already include the answered exercise.
    await waitFor(async () => expect((await loadSession(profile.id))?.results).toHaveLength(1))
  })
})
