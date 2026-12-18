import type { CSSProperties } from 'react'
import { useState } from 'react'
import { de } from './i18n/de'
import { CardLabScreen } from './screens/CardLabScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { useProfiles } from './storage/useProfiles'

type Screen = 'home' | 'profiles' | 'cards' | 'settings'

export default function App() {
  const profiles = useProfiles()
  const [screen, setScreen] = useState<Screen>('home')
  const active = profiles.active
  // Without an active profile there is only one sensible place to be.
  const current: Screen = !active && screen !== 'settings' ? 'profiles' : screen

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
        ) : (
          active && <HomeScreen profile={active} onCardLab={() => setScreen('cards')} />
        )}
        {current !== 'home' && active && (
          <button type="button" className="btn btn--ghost back" onClick={() => setScreen('home')}>
            ← {de.nav.back}
          </button>
        )}
      </main>
      <footer className="footer muted">{de.tagline} Spielgeld only – kein Echtgeld.</footer>
    </div>
  )
}
