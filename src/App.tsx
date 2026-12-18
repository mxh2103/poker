import type { CSSProperties } from 'react'
import { useEffect, useState } from 'react'
import type { DuoState } from './domain/duo'
import { planSession, type SessionPlan, type SessionState } from './domain/learning'
import { de } from './i18n/de'
import { AcademyScreen } from './screens/AcademyScreen'
import { CardLabScreen } from './screens/CardLabScreen'
import { DecisionsScreen } from './screens/DecisionsScreen'
import { DuoScreen } from './screens/DuoScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { TrainingScreen } from './screens/TrainingScreen'
import { loadDuo } from './storage/duo'
import { loadSession, saveSession } from './storage/sessions'
import { useProfiles } from './storage/useProfiles'

type Screen = 'home' | 'profiles' | 'cards' | 'settings' | 'academy' | 'decisions' | 'training' | 'duo' | 'review'

export default function App() {
  const profiles = useProfiles()
  const [screen, setScreen] = useState<Screen>('home')
  const [training, setTraining] = useState<SessionState>()
  const [saved, setSaved] = useState<{ profileId: string; state?: SessionState }>()
  const [savedDuo, setSavedDuo] = useState<DuoState>()
  const active = profiles.active
  // Without an active profile there is only one sensible place to be.
  const current: Screen = !active && screen !== 'settings' ? 'profiles' : screen

  const activeId = active?.id
  useEffect(() => {
    if (!activeId || screen !== 'home') return
    let cancelled = false
    loadSession(activeId)
      .then((state) => !cancelled && setSaved({ profileId: activeId, state }))
      .catch(() => {})
    loadDuo()
      .then((d) => !cancelled && setSavedDuo(d))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeId, screen])

  function start(plan: SessionPlan) {
    if (!active) return
    const state: SessionState = { plan, results: [] }
    saveSession(active.id, state).catch(() => {})
    setTraining(state)
    setScreen('training')
  }

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setScreen('home')}>
          <span aria-hidden="true">♣</span> {de.appName}
        </button>
        <nav className="topbar__nav" aria-label="Navigation">
          {active && (
            <button
              type="button"
              className="profile-chip profile-chip--small"
              style={{ '--accent': active.color } as CSSProperties}
              onClick={() => setScreen('profiles')}
              aria-label={`${de.profiles.switch} (aktiv: ${active.name})`}
            >
              <span className="profile-chip__dot" aria-hidden="true" />
              {active.name}
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => setScreen('settings')}>
            {de.nav.settings}
          </button>
        </nav>
      </header>

      <main className="content">
        {profiles.error && (
          <p className="error" role="alert">
            {profiles.error}{' '}
            <button type="button" className="btn btn--ghost" onClick={profiles.clearError}>
              OK
            </button>
          </p>
        )}
        {profiles.loading ? (
          <p className="muted">…</p>
        ) : current === 'profiles' ? (
          <ProfileScreen state={profiles} onDone={() => setScreen('home')} />
        ) : current === 'settings' ? (
          <SettingsScreen state={profiles} />
        ) : current === 'cards' ? (
          <CardLabScreen />
        ) : !active ? null : current === 'academy' ? (
          <AcademyScreen profile={active} onStart={start} />
        ) : current === 'decisions' ? (
          <DecisionsScreen profile={active} onStart={start} />
        ) : current === 'duo' ? (
          <DuoScreen
            profiles={profiles.profiles}
            initial={savedDuo && savedDuo.players.every((pl) => profiles.profiles.some((p) => p.id === pl.profileId)) ? savedDuo : undefined}
            onRecord={(id, r) => profiles.record(id, r).catch(() => {})}
            onExit={() => setScreen('home')}
          />
        ) : current === 'review' ? (
          <ReviewScreen profile={active} onRecord={(r) => profiles.record(active.id, r).catch(() => {})} />
        ) : current === 'training' && training ? (
          <TrainingScreen
            key={training.plan.id}
            profile={active}
            initial={training}
            onRecord={(r) => {
              profiles.record(active.id, r).catch(() => {})
            }}
            onExit={() => setScreen('home')}
            onStart={start}
          />
        ) : (
          <HomeScreen
            profile={active}
            saved={saved?.profileId === active.id ? saved.state : undefined}
            onDaily={() => start(planSession(active))}
            onResume={() => {
              if (saved?.state) {
                setTraining(saved.state)
                setScreen('training')
              }
            }}
            onAcademy={() => setScreen('academy')}
            onDecisions={() => setScreen('decisions')}
            onDuo={() => setScreen('duo')}
            onReview={() => setScreen('review')}
            duoPaused={!!savedDuo}
            onCardLab={() => setScreen('cards')}
          />
        )}
        {current !== 'home' && current !== 'training' && current !== 'duo' && active && (
          <button type="button" className="btn btn--ghost back" onClick={() => setScreen('home')}>
            ← {de.nav.back}
          </button>
        )}
      </main>
      <footer className="footer muted">{de.tagline} Spielgeld only – kein Echtgeld.</footer>
    </div>
  )
}
