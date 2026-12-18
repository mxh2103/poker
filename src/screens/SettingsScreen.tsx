import { useRef, useState } from 'react'
import { ConfirmButton } from '../components/ConfirmButton'
import { de } from '../i18n/de'
import { exportProfile } from '../storage/profiles'
import type { ProfilesState } from '../storage/useProfiles'

export function SettingsScreen({ state }: { state: ProfilesState }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState<string>()
  const active = state.active

  function download() {
    if (!active) return
    const blob = new Blob([exportProfile(active)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `profil-${active.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function upload(file: File) {
    setNotice(undefined)
    try {
      const result = await state.importJson(await file.text())
      const name = result.profile.name
      setNotice(
        result.status === 'imported'
          ? de.settings.imported(name)
          : result.status === 'imported-as-copy'
            ? de.settings.importedCopy(name)
            : de.settings.duplicate(name),
      )
    } catch {
      /* error is shown via state.error */
    }
  }

  return (
    <section className="panel">
      <h1>{de.settings.title}</h1>
      <p className="muted">{de.settings.local}</p>
      <div className="stack">
        <button type="button" className="btn" onClick={download} disabled={!active}>
          {de.settings.export}
          {active ? ` (${active.name})` : ''}
        </button>
        <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
          {de.settings.import}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
            e.target.value = ''
          }}
        />
        {notice && <p role="status">{notice}</p>}
        {active && (
          <ConfirmButton
            label={`${de.settings.deleteProfile} (${active.name})`}
            question={de.settings.confirmDelete(active.name)}
            onConfirm={() => void state.remove(active.id)}
          />
        )}
        <ConfirmButton label={de.settings.reset} question={de.settings.confirmReset} onConfirm={() => void state.resetAll()} />
      </div>
    </section>
  )
}
