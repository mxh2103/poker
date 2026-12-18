import type { Confidence } from '../domain/quiz'
import { CONFIDENCE_LABELS, train } from '../i18n/de'

const LEVELS: Confidence[] = ['geraten', 'eher-sicher', 'sicher']

export function ConfidencePicker({ value, onChange }: { value?: Confidence; onChange: (c?: Confidence) => void }) {
  return (
    <fieldset className="confidence">
      <legend>{train.confidence}</legend>
      {LEVELS.map((c) => (
        <button key={c} type="button" aria-pressed={value === c} className={`chip ${value === c ? 'chip--on' : ''}`} onClick={() => onChange(value === c ? undefined : c)}>
          {CONFIDENCE_LABELS[c]}
        </button>
      ))}
    </fieldset>
  )
}
