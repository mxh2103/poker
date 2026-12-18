import { useState } from 'react'
import { de } from '../i18n/de'

interface Props {
  label: string
  question: string
  onConfirm: () => void
}

/** Two-step destructive action: no accidental data loss, no browser dialogs. */
export function ConfirmButton({ label, question, onConfirm }: Props) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button type="button" className="btn btn--danger-outline" onClick={() => setAsking(true)}>
        {label}
      </button>
    )
  }
  return (
    <div className="confirm" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="confirm__actions">
        <button type="button" className="btn btn--danger" onClick={() => { setAsking(false); onConfirm() }}>
          {de.settings.yes}
        </button>
        <button type="button" className="btn" onClick={() => setAsking(false)} autoFocus>
          {de.settings.no}
        </button>
      </div>
    </div>
  )
}
