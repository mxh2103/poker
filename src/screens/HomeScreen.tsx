import type { Profile } from '../domain/profile'
import { de } from '../i18n/de'

type ModuleKey = keyof typeof de.home.modules
const MODULES: { key: ModuleKey; status: 'soon' | 'experimental' }[] = [
  { key: 'academy', status: 'soon' },
  { key: 'decisions', status: 'soon' },
  { key: 'duo', status: 'soon' },
  { key: 'review', status: 'experimental' },
]

export function HomeScreen({ profile, onCardLab }: { profile: Profile; onCardLab: () => void }) {
  return (
    <section className="panel">
      <h1>{de.home.greeting(profile.name)}</h1>
      <p className="muted">{de.home.intro}</p>
      <div className="module-grid">
        {MODULES.map(({ key, status }) => (
          <article key={key} className="module" aria-disabled="true">
            <h2>{de.home.modules[key].title}</h2>
            <p>{de.home.modules[key].text}</p>
            <span className="badge">{status === 'soon' ? de.home.comingSoon : de.home.experimental}</span>
          </article>
        ))}
      </div>
      <button type="button" className="btn btn--primary" onClick={onCardLab}>
        {de.home.cardLab}
      </button>
    </section>
  )
}
