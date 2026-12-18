// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newDuoState, type DuoAnswer } from '../domain/duo'
import { newProfile } from '../domain/profile'
import { CHANNEL_NAME, type DuoMessage } from '../duo/channel'
import { useStoreForTesting } from '../storage/profiles'
import { DuoScreen } from './DuoScreen'

afterEach(cleanup)

const tick = () => act(() => new Promise((r) => setTimeout(r, 20)))

describe('DuoScreen ↔ projector channel', () => {
  it('never broadcasts a private answer before both have locked; a reconnecting projector gets the current state', async () => {
    useStoreForTesting('duo-screen')
    const anna = newProfile('Anna')
    const ben = newProfile('Ben')
    const projector = new BroadcastChannel(CHANNEL_NAME)
    const seen: DuoMessage[] = []
    projector.onmessage = (e) => seen.push(e.data)
    const onRecord = vi.fn(async () => {})
    const initial = newDuoState([anna, ben], [{ gen: 'rules-aktionen', seed: 3 }], 'extended', 'Test')

    render(<DuoScreen profiles={[anna, ben]} initial={initial} onRecord={onRecord} onExit={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ich bin Anna – Frage öffnen' }))
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'GEHEIME-BEGRUENDUNG' } })
    fireEvent.click(screen.getByRole('button', { name: 'Anna: Antwort festlegen' }))
    await tick()

    // B's turn: the laptop shows a neutral handover, the projector got nothing private.
    expect(document.body.textContent).not.toContain('GEHEIME-BEGRUENDUNG')
    expect(JSON.stringify(seen)).not.toContain('GEHEIME-BEGRUENDUNG')
    expect(JSON.stringify(seen)).not.toContain('"answers"')

    // Projector window reloads: it says hello and receives the current (public) state.
    seen.length = 0
    projector.postMessage({ type: 'hello' } satisfies DuoMessage)
    await tick()
    const last = seen.at(-1)
    expect(last?.type).toBe('state')
    expect(last?.type === 'state' && last.state?.players.map((p) => p.status)).toEqual(['locked', 'waiting'])

    fireEvent.click(screen.getByRole('button', { name: 'Ich bin Ben – Frage öffnen' }))
    fireEvent.click(screen.getAllByRole('radio')[1])
    fireEvent.click(screen.getByRole('button', { name: 'Ben: Antwort festlegen' }))
    await tick()
    expect(JSON.stringify(seen)).toContain('GEHEIME-BEGRUENDUNG')

    const reveal = screen.getByRole('button', { name: 'Auflösen' })
    fireEvent.click(reveal)
    fireEvent.click(reveal) // double click must not record twice
    await tick()
    expect(onRecord).toHaveBeenCalledTimes(2)
    // Each person's answer goes to their own profile.
    expect((onRecord.mock.calls as unknown as [string][]).map(([id]) => id).sort()).toEqual([anna.id, ben.id].sort())
    projector.close()
  })

  it('re-records answers when resuming an already revealed exercise (interrupted writes are completed)', async () => {
    useStoreForTesting('duo-screen-resume')
    const anna = newProfile('Anna')
    const ben = newProfile('Ben')
    const ans = (optionId: string) => ({ answer: { kind: 'single-choice' as const, optionId }, lockedAt: '2026-12-18T10:00:00.000Z' })
    const base = newDuoState([anna, ben], [{ gen: 'rules-aktionen', seed: 3 }], 'extended', 'Test')
    const revealed = { ...base, phase: 'revealed' as const, items: [{ ...base.items[0], answers: [ans('a'), ans('b')] as [DuoAnswer, DuoAnswer] }] }
    const onRecord = vi.fn(async () => {})
    render(<DuoScreen profiles={[anna, ben]} initial={revealed} onRecord={onRecord} onExit={() => {}} />)
    await tick()
    expect((onRecord.mock.calls as unknown as [string][]).map(([id]) => id).sort()).toEqual([anna.id, ben.id].sort())
  })

  it('offers to reopen the projector window during a resumed session while it is disconnected', async () => {
    useStoreForTesting('duo-screen-reopen')
    const anna = newProfile('Anna')
    const ben = newProfile('Ben')
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initial = newDuoState([anna, ben], [{ gen: 'rules-aktionen', seed: 3 }], 'extended', 'Test')
    render(<DuoScreen profiles={[anna, ben]} initial={initial} onRecord={async () => {}} onExit={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beamer-Fenster öffnen' }))
    expect(open).toHaveBeenCalledWith(expect.stringContaining('#/beamer'), 'fuf-beamer', expect.any(String))

    // Once a projector says hello, the button goes away.
    const projector = new BroadcastChannel(CHANNEL_NAME)
    projector.postMessage({ type: 'hello' } satisfies DuoMessage)
    await tick()
    expect(screen.queryByRole('button', { name: 'Beamer-Fenster öffnen' })).toBeNull()
    projector.close()
    open.mockRestore()
  })
})
