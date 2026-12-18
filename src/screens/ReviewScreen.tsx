import { useEffect, useMemo, useState } from 'react'
import { AnswerInput } from '../components/AnswerInput'
import { CardPicker } from '../components/CardPicker'
import { ConfidencePicker } from '../components/ConfidencePicker'
import { formatAnswer } from '../components/format'
import { PromptView } from '../components/PromptView'
import type { Card } from '../domain/cards'
import { cardsText, pct } from '../domain/exercises/text'
import {
  actingOrder,
  decisionPoint,
  emptyHand,
  handProblems,
  heroDecisionPoints,
  MISTAKE_CATEGORIES,
  reviewFacts,
  SEATS,
  STREETS,
  suggestedMistakes,
  type HandAction,
  type ManualHand,
  type MistakeCategory,
  type Position,
  type Street,
} from '../domain/handHistory'
import type { AnswerRecord, Profile } from '../domain/profile'
import type { AnswerValue, Confidence, PokerAction, QuestionPrompt } from '../domain/quiz'
import { legalActions as legalFor } from '../domain/table'
import { ACTION_LABELS, HAND_NAMES, train } from '../i18n/de'
import { deleteHand, listHands, saveHand } from '../storage/hands'
import { ConfirmButton } from '../components/ConfirmButton'

interface Props {
  profile: Profile
  onRecord: (record: AnswerRecord) => Promise<void>
}

type View = { name: 'list' } | { name: 'edit'; hand: ManualHand } | { name: 'points'; hand: ManualHand } | { name: 'review'; hand: ManualHand; index: number }

const STREET_LABEL: Record<Street, string> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }
const ALL_ACTIONS: PokerAction[] = ['fold', 'check', 'call', 'bet', 'raise', 'all-in']

/** Session Review: enter a hand by hand, replay it up to one of your decisions, decide again. */
export function ReviewScreen({ profile, onRecord }: Props) {
  const [view, setView] = useState<View>({ name: 'list' })
  const [hands, setHands] = useState<ManualHand[]>([])
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    if (view.name !== 'list') return
    let cancelled = false
    listHands(profile.id)
      .then((h) => !cancelled && setHands(h))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [profile.id, view.name])

  if (view.name === 'edit') {
    return (
      <HandEditor
        initial={view.hand}
        onCancel={() => setView({ name: 'list' })}
        onSave={async (hand) => {
          const r = await saveHand(profile.id, hand)
          if (r.status === 'duplicate') {
            setMessage('Diese Hand ist schon genau so gespeichert. Nichts doppelt angelegt.')
            setView({ name: 'list' })
          } else {
            setMessage(undefined)
            setView({ name: 'points', hand })
          }
        }}
      />
    )
  }
  if (view.name === 'points') {
    return <PointPicker hand={view.hand} onPick={(index) => setView({ name: 'review', hand: view.hand, index })} onBack={() => setView({ name: 'list' })} />
  }
  if (view.name === 'review') {
    return <HandReview key={`${view.hand.id}-${view.index}`} hand={view.hand} index={view.index} onRecord={onRecord} onDone={() => setView({ name: 'points', hand: view.hand })} />
  }

  return (
    <section className="panel">
      <h1>Session Review</h1>
      <p className="muted">
        Trag eine Hand aus deiner letzten PokerTH-Runde ein (oder vom Küchentisch). Dann spielst du sie bis kurz vor einer deiner Entscheidungen nach und
        entscheidest neu – ohne zu sehen, was du damals getan hast und wie es ausging.
      </p>
      {message && <p className="note">{message}</p>}
      <button type="button" className="btn btn--primary" onClick={() => setView({ name: 'edit', hand: emptyHand() })}>
        Neue Hand eingeben
      </button>
      {hands.length > 0 && (
        <>
          <h2 className="spaced">Deine Hände</h2>
          <ul className="hand-list">
            {hands.map((h) => (
              <li key={h.id}>
                <strong>{cardsText(h.hole)}</strong>
                <span className="muted">
                  {h.hero} · {new Date(h.createdAt).toLocaleDateString('de-DE')} · {heroDecisionPoints(h).length} eigene Entscheidungen
                </span>
                <button type="button" className="btn btn--small" onClick={() => setView({ name: 'points', hand: h })}>
                  Nachspielen
                </button>
                <button type="button" className="btn btn--small btn--ghost" onClick={() => setView({ name: 'edit', hand: h })}>
                  Bearbeiten
                </button>
                <ConfirmButton
                  label="Löschen"
                  question="Diese Hand wirklich löschen?"
                  onConfirm={() => {
                    deleteHand(profile.id, h.id)
                      .then(() => listHands(profile.id))
                      .then(setHands)
                      .catch(() => {})
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      <PokerThSpike />
    </section>
  )
}

function HandEditor({ initial, onSave, onCancel }: { initial: ManualHand; onSave: (h: ManualHand) => void; onCancel: () => void }) {
  const [hand, setHand] = useState(initial)
  const problems = useMemo(() => handProblems(hand), [hand])
  const knownBoard = hand.board.filter((c): c is Card => c !== null)
  const patch = (p: Partial<ManualHand>) => setHand({ ...hand, ...p })
  const setAction = (i: number, a: Partial<HandAction>) => patch({ actions: hand.actions.map((x, j) => (j === i ? { ...x, ...a } : x)) })

  function addAction() {
    const last = hand.actions.at(-1)
    const street = last?.street ?? 'preflop'
    const order = actingOrder(street)
    const position = last ? order[(order.indexOf(last.position) + 1) % order.length] : order[0]
    patch({ actions: [...hand.actions, { street, position, action: 'fold' }] })
  }

  return (
    <section className="panel">
      <h1>Hand eingeben</h1>
      <p className="muted small">Nur eintragen, was du wirklich weißt. Unbekannte Karten bleiben „?“ – es wird nichts dazuerfunden.</p>
      <fieldset className="setup">
        <legend>Tisch</legend>
        <div className="row">
          <label>
            Blinds{' '}
            <input inputMode="numeric" value={hand.blinds.small} onChange={(e) => patch({ blinds: { ...hand.blinds, small: Number(e.target.value) || 0 } })} aria-label="Small Blind" style={{ width: '4em' }} />
            /
            <input inputMode="numeric" value={hand.blinds.big} onChange={(e) => patch({ blinds: { ...hand.blinds, big: Number(e.target.value) || 0 } })} aria-label="Big Blind" style={{ width: '4em' }} />
          </label>
          <label>
            Deine Position{' '}
            <select value={hand.hero} onChange={(e) => patch({ hero: e.target.value as Position })}>
              {SEATS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="row">
          {SEATS.map((p) => (
            <label key={p}>
              Stack {p}{' '}
              <input inputMode="numeric" value={hand.stacks[p]} onChange={(e) => patch({ stacks: { ...hand.stacks, [p]: Number(e.target.value) || 0 } })} style={{ width: '5em' }} />
            </label>
          ))}
        </div>
      </fieldset>
      <CardPicker
        label="Deine Karten"
        slots={[hand.hole[0] ?? null, hand.hole[1] ?? null]}
        used={knownBoard}
        onChange={(s) => patch({ hole: s.filter((c): c is Card => c !== null) })}
      />
      <CardPicker label="Board (Flop, Turn, River)" slots={hand.board} used={hand.hole} optional onChange={(board) => patch({ board })} />

      <fieldset className="setup">
        <legend>Aktionen in Reihenfolge</legend>
        <p className="muted small">Blinds werden automatisch gesetzt. Beträge bei Bet/Raise: Gesamtbetrag auf dieser Straße („auf 6“).</p>
        {hand.actions.map((a, i) => (
          <div key={i} className={`action-row ${a.position === hand.hero ? 'action-row--hero' : ''}`}>
            <span className="muted">{i + 1}.</span>
            <select value={a.street} onChange={(e) => setAction(i, { street: e.target.value as Street })} aria-label={`Aktion ${i + 1} Straße`}>
              {STREETS.map((s) => (
                <option key={s} value={s}>
                  {STREET_LABEL[s]}
                </option>
              ))}
            </select>
            <select value={a.position} onChange={(e) => setAction(i, { position: e.target.value as Position })} aria-label={`Aktion ${i + 1} Spieler`}>
              {SEATS.map((p) => (
                <option key={p} value={p}>
                  {p}
                  {p === hand.hero ? ' (du)' : ''}
                </option>
              ))}
            </select>
            <select value={a.action} onChange={(e) => setAction(i, { action: e.target.value as PokerAction })} aria-label={`Aktion ${i + 1}`}>
              {ALL_ACTIONS.map((x) => (
                <option key={x} value={x}>
                  {ACTION_LABELS[x].en}
                </option>
              ))}
            </select>
            {(a.action === 'bet' || a.action === 'raise') && (
              <input inputMode="numeric" value={a.amount ?? ''} placeholder="auf …" onChange={(e) => setAction(i, { amount: e.target.value === '' ? undefined : Number(e.target.value) })} aria-label={`Aktion ${i + 1} Betrag`} />
            )}
            <button type="button" className="btn btn--small btn--ghost" aria-label={`Aktion ${i + 1} entfernen`} onClick={() => patch({ actions: hand.actions.filter((_, j) => j !== i) })}>
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="btn btn--small" onClick={addAction}>
          + Aktion
        </button>
      </fieldset>
      <label className="stack wide">
        <span>Notiz (optional)</span>
        <textarea rows={2} maxLength={500} value={hand.note ?? ''} onChange={(e) => patch({ note: e.target.value || undefined })} />
      </label>
      {problems.length > 0 && (
        <ul className="error" aria-live="polite">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={problems.length > 0} onClick={() => onSave(hand)}>
          Speichern und nachspielen
        </button>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </section>
  )
}

function PointPicker({ hand, onPick, onBack }: { hand: ManualHand; onPick: (i: number) => void; onBack: () => void }) {
  const points = heroDecisionPoints(hand)
  return (
    <section className="panel">
      <h1>Welche Entscheidung willst du nachspielen?</h1>
      <p className="muted">Deine tatsächliche Aktion bleibt verborgen, bis du neu entschieden hast.</p>
      <ul className="topic-list">
        {points.map((i, n) => (
          <li key={i}>
            <button type="button" className="topic" onClick={() => onPick(i)}>
              <span className="topic__day">Entscheidung {n + 1}</span>
              <span className="topic__name">{STREET_LABEL[hand.actions[i].street]}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn--ghost spaced" onClick={onBack}>
        ← Zur Liste
      </button>
    </section>
  )
}

function HandReview({ hand, index, onRecord, onDone }: { hand: ManualHand; index: number; onRecord: Props['onRecord']; onDone: () => void }) {
  const point = useMemo(() => decisionPoint(hand, index), [hand, index])
  const facts = useMemo(() => reviewFacts(point), [point])
  const [value, setValue] = useState<AnswerValue>()
  const [confidence, setConfidence] = useState<Confidence>()
  const [rationale, setRationale] = useState('')
  const [locked, setLocked] = useState(false)
  const [tags, setTags] = useState<MistakeCategory[]>(() => suggestedMistakes(point, facts))
  const [saved, setSaved] = useState(false)

  const known = point.board.filter((c): c is Card => c !== null)
  // Legal actions come from the same engine as in the Decision Trainer.
  const decisionPrompt: QuestionPrompt = {
    id: `review:${hand.id}:${index}`,
    topic: 'fehler',
    grading: 'strategy',
    kind: 'decision',
    text:
      'Du bist wieder an dieser Stelle. Was tust du? Warum?' +
      (known.length < point.board.length ? ' (Einige Boardkarten sind unbekannt und werden nicht geraten.)' : ''),
    visibleCards: { hole: point.hole, board: known },
    legalActions: legalFor(point.table),
    table: point.table,
  }
  const actualValue: AnswerValue = { kind: 'decision', action: point.actual.action, amount: point.actual.amount }

  async function save() {
    for (const t of tags) {
      const m = MISTAKE_CATEGORIES[t]
      await onRecord({
        questionId: `review:${hand.id}:${index}`,
        topic: m.topic,
        attempt: 1,
        verdict: 'questionable',
        confidence,
        mistakeTag: m.gen,
        answeredAt: new Date().toISOString(),
        mode: 'solo',
      })
    }
    setSaved(true)
  }

  return (
    <section className="panel question">
      <PromptView prompt={decisionPrompt} />
      {!locked ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (value) setLocked(true)
          }}
        >
          <AnswerInput prompt={decisionPrompt} value={value} onChange={setValue} />
          <ConfidencePicker value={confidence} onChange={setConfidence} />
          <label className="stack wide">
            <span>{train.rationale}</span>
            <textarea rows={2} maxLength={500} value={rationale} onChange={(e) => setRationale(e.target.value)} />
          </label>
          <button type="submit" className="btn btn--primary" disabled={!value}>
            {train.lock}
          </button>
        </form>
      ) : (
        <section className="feedback">
          <dl className="feedback__answers">
            <dt>Heute</dt>
            <dd>{formatAnswer(decisionPrompt, value!)}</dd>
            <dt>Damals</dt>
            <dd>{formatAnswer(decisionPrompt, actualValue)}</dd>
          </dl>
          <p>
            {value?.kind === 'decision' && value.action === point.actual.action
              ? 'Gleiche Entscheidung wie damals.'
              : 'Du entscheidest heute anders als damals. Was hat sich an deiner Sicht geändert?'}
          </p>
          <h3>Was die sichtbaren Infos hergeben</h3>
          <dl className="facts">
            <dt>Pot / zu zahlen</dt>
            <dd>
              {point.table.pot} / {point.table.toCall}
            </dd>
            {facts.needed !== undefined && (
              <>
                <dt>Benötigte Equity</dt>
                <dd>
                  {point.table.toCall} / ({point.winnablePot} + {point.table.toCall}) ≈ {pct(facts.needed)} (vereinfacht, ohne spätere Einsätze)
                  {point.winnablePot < point.table.pot && ` – nur ${point.winnablePot} des Pots kannst du gewinnen, der Rest übersteigt deinen Stack`}
                </dd>
              </>
            )}
            {facts.category !== undefined && (
              <>
                <dt>Deine Hand</dt>
                <dd>
                  {HAND_NAMES[facts.category].en} ({HAND_NAMES[facts.category].de})
                </dd>
              </>
            )}
            {facts.outs !== undefined && facts.hit !== undefined && (
              <>
                <dt>Outs (Straße/Flush)</dt>
                <dd>
                  {facts.outs} → bis zum River ≈ {pct(facts.hit)}
                </dd>
              </>
            )}
            <dt>Gegnerkarten</dt>
            <dd>unbekannt – werden nicht geschätzt</dd>
            {facts.unknownBoard && (
              <>
                <dt>Board</dt>
                <dd>teilweise unbekannt – Handstärke und Outs lassen sich nicht berechnen</dd>
              </>
            )}
          </dl>
          {facts.needed !== undefined && facts.hit !== undefined && (
            <p>
              {facts.hit > facts.needed
                ? 'Rein rechnerisch deckt deine Trefferchance den Preis (wenn ein Treffer sicher gewinnt).'
                : 'Rein rechnerisch ist der Preis höher als deine Trefferchance (wenn du ohne Treffer verlierst).'}{' '}
              Was der Gegner wirklich hatte, weißt du nicht – bewerte die Entscheidung, nicht das Ergebnis.
            </p>
          )}
          <h3>Woran lag es? (optional)</h3>
          <p className="muted small">Was du hier markierst, kommt morgen als Übung mit neuen Karten in deine Kurz-Wiederholung.</p>
          <div className="confidence">
            {(Object.keys(MISTAKE_CATEGORIES) as MistakeCategory[]).map((t) => (
              <button key={t} type="button" aria-pressed={tags.includes(t)} className={`chip ${tags.includes(t) ? 'chip--on' : ''}`} disabled={saved} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>
                {MISTAKE_CATEGORIES[t].label}
              </button>
            ))}
          </div>
          {suggestedMistakes(point, facts).length > 0 && <p className="muted small">Vorgeschlagen, weil du mit einem reinen Draw zu einem hohen Preis gecallt hast.</p>}
          <div className="row">
            {!saved ? (
              <button type="button" className="btn btn--primary" onClick={() => save().catch(() => {})}>
                {tags.length ? 'Speichern' : 'Ohne Markierung weiter'}
              </button>
            ) : (
              <span className="note">{tags.length ? 'Gespeichert – kommt in deine Wiederholung.' : 'Okay.'}</span>
            )}
            <button type="button" className="btn" onClick={onDone}>
              Andere Entscheidung dieser Hand
            </button>
          </div>
        </section>
      )}
    </section>
  )
}


const MAX_PDB_BYTES = 50 * 1024 * 1024

/**
 * PokerTH import – deliberately only a spike. Until a real export has been inspected,
 * the file is only checked locally for the SQLite header; nothing is parsed or imported.
 */
function PokerThSpike() {
  const [result, setResult] = useState<string>()
  return (
    <section className="experimental">
      <h2>
        PokerTH-Import <span className="badge badge--warn">Experimentell</span>
      </h2>
      <p className="small">
        PokerTH kann Spiele als <code>.pdb</code> exportieren. Wie diese Datei genau aufgebaut ist (und ob z. B. deine Karten nach einem Fold drinstehen), ist
        noch nicht an einer echten Datei geprüft. Darum wird hier noch nichts importiert: Die App schaut nur lokal nach, ob es eine SQLite-Datei ist. Bis dahin:
        Hände oben von Hand eintragen.
      </p>
      <label className="btn">
        .pdb-Datei prüfen
        <input
          type="file"
          accept=".pdb"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            if (f.size > MAX_PDB_BYTES) return setResult(`„${f.name}“ ist größer als 50 MB – zu groß für einen Spiel-Export.`)
            const head = new Uint8Array(await f.slice(0, 16).arrayBuffer())
            const isSqlite = new TextDecoder().decode(head) === 'SQLite format 3\u0000'
            setResult(
              isSqlite
                ? `„${f.name}“ (${Math.round(f.size / 1024)} KB) ist eine SQLite-Datenbank. Der Import ist noch nicht gebaut, weil das Format erst an echten Dateien geprüft werden muss. Es wurde nichts importiert.`
                : `„${f.name}“ sieht nicht wie eine SQLite-Datenbank aus. Es wurde nichts importiert.`,
            )
          }}
        />
      </label>
      {result && <p className="note">{result}</p>}
    </section>
  )
}
