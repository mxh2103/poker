import { useState, type CSSProperties, type FormEvent } from 'react'
import { PROFILE_COLORS } from '../domain/profile'
import { de } from '../i18n/de'
import type { ProfilesState } from '../storage/useProfiles'

export function ProfileScreen({ state, onDone }: { state: ProfilesState; onDone: () => void }) {
  const [name, setName] = useState('')
  const nextColor = PROFILE_COLORS[state.profiles.length % PROFILE_COLORS.length]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await state.create(name, nextColor)
    setName('')
  }

  return (
    <section className="panel">
      <h1>{de.profiles.title}</h1>
      {state.profiles.length === 0 && <p className="muted">{de.profiles.empty}</p>}
      <ul className="profile-list">
        {state.profiles.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`profile-chip ${state.active?.id === p.id ? 'profile-chip--active' : ''}`}
              style={{ '--accent': p.color } as CSSProperties}
              onClick={async () => {
                await state.select(p.id)
                onDone()
              }}
            >
              <span className="profile-chip__dot" aria-hidden="true" />
              {p.name}
              {state.active?.id === p.id && <span className="badge">{de.profiles.active}</span>}
            </button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={submit}>
        <label className="sr-only" htmlFor="new-profile">
          {de.profiles.newLabel}
        </label>
        <input
          id="new-profile"
          value={name}
          maxLength={30}
          placeholder={de.profiles.namePlaceholder}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn--primary" disabled={!name.trim()}>
          {de.profiles.create}
        </button>
      </form>
    </section>
  )
}
