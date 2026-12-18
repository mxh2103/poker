import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnswerInput } from '../components/AnswerInput'
import { ConfidencePicker } from '../components/ConfidencePicker'
import { FeedbackView, SolutionDetails } from '../components/FeedbackView'
import { formatAnswer, initialAnswer } from '../components/format'
import { PromptView } from '../components/PromptView'
import {
  currentItem,
  duoResults,
  feedbackFor,
  lockAnswer,
  newDuoState,
  nextItem,
  revealSolution,
  reviseAnswer,
  sameDecision,
  startAnswer,
  toPublicState,
  type DisplayMode,
  type DuoAnswer,
  type DuoState,
} from '../domain/duo'
import { createQuestion, parseQuestionId } from '../domain/exercises'
import { decisionDrill, topicDrill } from '../domain/learning'
import type { AnswerRecord, Profile } from '../domain/profile'
import { TOPICS, type AnswerValue, type Confidence, type Question, type TopicId } from '../domain/quiz'
import { openDuoChannel } from '../duo/channel'
import { CONFIDENCE_LABELS, duo, TOPIC_LABELS, train } from '../i18n/de'
import { clearDuo, saveDuo } from '../storage/duo'

interface Props {
  profiles: Profile[]
  initial?: DuoState
  onRecord: (profileId: string, record: AnswerRecord) => Promise<void>
  onExit: () => void
}

/** Private Duo window (the laptop). The projector window only gets toPublicState(). */
export function DuoScreen({ profiles, initial, onRecord, onExit }: Props) {
  const [state, setState] = useState<DuoState | undefined>(initial)
  const [projectorConnected, setProjectorConnected] = useState(false)
  const item = state ? currentItem(state) : undefined
  const question = useMemo(() => (item ? createQuestion(item.ref) : undefined), [item])

  // Keep the latest public state for projector windows that (re)connect.
  const publicState = useMemo(() => (state ? toPublicState(state, question) : null), [state, question])
  const publicRef = useRef<ReturnType<typeof toPublicState> | null>(null)
  const channel = useRef<ReturnType<typeof openDuoChannel>>(undefined)
  const revealedIndex = useRef<number>(undefined)

  useEffect(() => {
    const ch = openDuoChannel((m) => {
      if (m.type === 'hello') {
        setProjectorConnected(true)
        ch.post({ type: 'state', state: publicRef.current })
      } else if (m.type === 'bye' && m.from === 'public') setProjectorConnected(false)
    })
    channel.current = ch
    const bye = () => ch.post({ type: 'bye', from: 'private' })
    window.addEventListener('pagehide', bye)
    return () => {
      window.removeEventListener('pagehide', bye)
      bye()
      ch.close()
    }
  }, [])

  useEffect(() => {
    publicRef.current = publicState
    channel.current?.post({ type: 'state', state: publicState })
  }, [publicState])

  // Record whenever an exercise is (or, after a reload, still is) revealed. Recording is
  // idempotent, so replaying it on resume completes writes a closed window interrupted.
  const revealedKey = state?.phase === 'revealed' && !state.finished ? `${state.id}:${state.index}` : undefined
  useEffect(() => {
    if (!revealedKey || !state || !question) return
    recordBoth(state, question, onRecord).catch(() => {})
    // Only once per revealed exercise (and once again after a reload).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [revealedKey])

  function update(next: DuoState) {
    setState(next)
    ;(next.finished ? clearDuo() : saveDuo(next)).catch(() => {})
  }

  if (!state) {
    return <DuoSetup profiles={profiles} projectorConnected={projectorConnected} onStart={update} />
  }

  if (state.finished || !item || !question) {
    const results = duoResults(state, createQuestion)
    return (
      <section className="panel">
        <h1>{duo.title}: geschafft!</h1>
        <ul>
          {results.map((r) => (
            <li key={r.name}>{duoText.result(r.name, r.firstTryOk, r.answered)}</li>
          ))}
        </ul>
        <p className="muted">{duoText.separateProgress}</p>
        <button type="button" className="btn btn--primary" onClick={onExit}>
          {train.summary.home}
        </button>
      </section>
    )
  }

  const player = state.players[state.turn]
  const other = state.players[1 - state.turn]
  const mirrored = state.mode === 'mirrored'

  return (
    <section className="panel duo">
      <header className="training-head">
        <span className="badge">{state.title}</span>
        <span className="muted">{duo.progress(state.index + 1, state.items.length)}</span>
        {state.mode === 'extended' && <span className={`badge ${projectorConnected ? '' : 'badge--warn'}`}>{projectorConnected ? duoText.projectorOn : duoText.projectorOff}</span>}
        {state.mode === 'extended' && !projectorConnected && <OpenProjectorButton small />}
      </header>

      {state.phase === 'handover' && (
        <Handover
          key={`${state.index}-${state.turn}`}
          name={player.name}
          color={player.color}
          other={other.name}
          mirrored={mirrored}
          firstAnswered={!!item.answers[1 - state.turn]}
          onGo={() => update(startAnswer(state))}
        />
      )}

      {state.phase === 'answer' && (
        <PrivateAnswer
          key={`${state.index}-${state.turn}`}
          question={question}
          name={player.name}
          color={player.color}
          onLock={(a) => update(lockAnswer(state, a))}
        />
      )}

      {(state.phase === 'compare' || state.phase === 'revealed') && (
        <Compare
          state={state}
          question={question}
          onRevise={(p, a) => update(reviseAnswer(state, p, a))}
          onReveal={() => {
            // Guard against double clicks: one reveal per exercise (recording is idempotent as well).
            if (revealedIndex.current === state.index) return
            revealedIndex.current = state.index
            update(revealSolution(state))
          }}
          onNext={() => update(nextItem(state))}
        />
      )}

      <button type="button" className="btn btn--ghost" onClick={onExit}>
        {train.pause}
      </button>
    </section>
  )
}

/** Saves each person's original answer (attempt 1) and optional revision (attempt 2) to their own profile. */
async function recordBoth(state: DuoState, question: Question, onRecord: Props['onRecord']) {
  const item = currentItem(state)!
  const gen = parseQuestionId(question.prompt.id)?.gen
  for (const p of [0, 1] as const) {
    for (const which of ['answers', 'revised'] as const) {
      const a = item[which][p]
      const fb = feedbackFor(question, state, p, which)
      if (!a || !fb) continue
      const ok = fb.verdict === 'correct' || fb.verdict === 'defensible'
      await onRecord(state.players[p].profileId, {
        questionId: question.prompt.id,
        topic: question.prompt.topic,
        seed: question.prompt.seed,
        attempt: which === 'answers' ? 1 : 2,
        verdict: fb.verdict,
        confidence: a.confidence,
        mistakeTag: ok ? undefined : gen,
        answeredAt: a.lockedAt,
        mode: 'duo',
      })
    }
  }
}

const duoText = {
  setupTitle: 'Duo einrichten',
  who: 'Wer spielt mit?',
  needTwo: 'Für Duo braucht ihr zwei Profile. Legt unter „Profil wechseln“ ein zweites an.',
  what: 'Was übt ihr?',
  decisions: 'Entscheidungen am Tisch (gemischt)',
  display: 'Wie ist der Beamer angeschlossen?',
  extended: 'Erweiterter Bildschirm (empfohlen)',
  extendedHelp: 'Der Beamer ist ein zweiter Bildschirm. Öffne das Beamer-Fenster, zieh es auf den Beamer und schalte es auf Vollbild. Eure Eingaben bleiben auf dem Laptop.',
  mirrored: 'Gespiegelt (Beamer zeigt dasselbe wie der Laptop)',
  mirroredHelp:
    'Dann sieht jeder alles, was auf dem Laptop passiert. Vor jeder privaten Antwort müsst ihr den Beamer kurz ausblenden (Blank/Mute an der Fernbedienung oder Kabel ziehen) und die andere Person schaut weg. Ein Verdecken nur am Bildschirm schützt nicht.',
  openProjector: 'Beamer-Fenster öffnen',
  projectorOn: 'Beamer verbunden',
  projectorOff: 'Beamer-Fenster nicht verbunden',
  start: 'Duo starten',
  handover: (name: string) => `Übergabe an ${name}`,
  handoverText: (name: string, other: string) => `Gib den Laptop an ${name}. ${other} schaut nicht auf den Laptop.`,
  firstDone: (other: string) => `${other} hat schon festgelegt – die Antwort bleibt verborgen, bis ihr beide fertig seid.`,
  mirroredCheck: (other: string) => `Beamer ist ausgeblendet und ${other} schaut weg.`,
  go: (name: string) => `Ich bin ${name} – Frage öffnen`,
  privateNote: 'Nur du siehst diese Eingabe. Auf dem Beamer steht nur „antwortet …“.',
  rationale: 'Warum? (optional – wird gezeigt, wenn ihr beide festgelegt habt)',
  lock: (name: string) => `${name}: Antwort festlegen`,
  both: 'Eure Antworten',
  mirroredBack: 'Ihr habt beide festgelegt – den Beamer könnt ihr jetzt wieder einschalten.',
  revise: (name: string) => `${name}: Nach der Diskussion umentscheiden`,
  reviseLock: 'Neue Entscheidung festlegen',
  cancel: 'Abbrechen',
  reveal: 'Auflösen',
  next: 'Nächste Frage',
  result: (name: string, ok: number, n: number) => `${name}: ${ok} von ${n} im ersten Versuch richtig bzw. vertretbar.`,
  separateProgress: 'Jede Antwort wurde im eigenen Profil gespeichert – Fehler kommen in eurem jeweiligen Solo-Training wieder.',
}

function openProjectorWindow() {
  window.open(`${window.location.pathname}#/beamer`, 'fuf-beamer', 'popup,width=1280,height=720')
}

function OpenProjectorButton({ small = false }: { small?: boolean }) {
  return (
    <button type="button" className={small ? 'btn btn--small' : 'btn'} onClick={openProjectorWindow}>
      {duoText.openProjector}
    </button>
  )
}

function DuoSetup({ profiles, projectorConnected, onStart }: { profiles: Profile[]; projectorConnected: boolean; onStart: (s: DuoState) => void }) {
  const [a, setA] = useState(profiles[0]?.id)
  const [b, setB] = useState(profiles[1]?.id)
  const [content, setContent] = useState<TopicId | 'decisions'>('decisions')
  const [mode, setMode] = useState<DisplayMode>('extended')
  const pa = profiles.find((p) => p.id === a)
  const pb = profiles.find((p) => p.id === b)

  if (profiles.length < 2) return <section className="panel"><h1>{duo.title}</h1><p>{duoText.needTwo}</p></section>

  function start() {
    if (!pa || !pb || pa.id === pb.id) return
    const refs = content === 'decisions' ? decisionDrill(pa, 5) : topicDrill(content, 5)
    const title = content === 'decisions' ? duoText.decisions : TOPIC_LABELS[content]
    onStart(newDuoState([pa, pb], refs, mode, title))
  }

  return (
    <section className="panel">
      <h1>{duoText.setupTitle}</h1>
      <fieldset className="setup">
        <legend>{duoText.who}</legend>
        <div className="row">
          <select value={a} onChange={(e) => setA(e.target.value)} aria-label="Person A">
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span>&amp;</span>
          <select value={b} onChange={(e) => setB(e.target.value)} aria-label="Person B">
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <fieldset className="setup">
        <legend>{duoText.what}</legend>
        <select value={content} onChange={(e) => setContent(e.target.value as TopicId | 'decisions')} aria-label={duoText.what}>
          <option value="decisions">{duoText.decisions}</option>
          {TOPICS.map((t) => (
            <option key={t} value={t}>
              {TOPIC_LABELS[t]}
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset className="setup">
        <legend>{duoText.display}</legend>
        <label className="radio">
          <input type="radio" name="mode" checked={mode === 'extended'} onChange={() => setMode('extended')} /> {duoText.extended}
        </label>
        <label className="radio">
          <input type="radio" name="mode" checked={mode === 'mirrored'} onChange={() => setMode('mirrored')} /> {duoText.mirrored}
        </label>
        <p className="muted small">{mode === 'extended' ? duoText.extendedHelp : duoText.mirroredHelp}</p>
        {mode === 'extended' && (
          <div className="row">
            <OpenProjectorButton />
            <span className={`badge ${projectorConnected ? '' : 'badge--warn'}`}>{projectorConnected ? duoText.projectorOn : duoText.projectorOff}</span>
          </div>
        )}
      </fieldset>
      {pa?.id === pb?.id && <p className="error">Bitte zwei verschiedene Personen wählen.</p>}
      <button type="button" className="btn btn--primary" disabled={!pa || !pb || pa.id === pb.id} onClick={start}>
        {duoText.start}
      </button>
    </section>
  )
}

function Handover({ name, color, other, mirrored, firstAnswered, onGo }: { name: string; color: string; other: string; mirrored: boolean; firstAnswered: boolean; onGo: () => void }) {
  const [blanked, setBlanked] = useState(false)
  return (
    <div className="handover" style={{ '--accent': color } as CSSProperties}>
      <h1>{duoText.handover(name)}</h1>
      <p>{duoText.handoverText(name, other)}</p>
      {firstAnswered && <p className="muted">{duoText.firstDone(other)}</p>}
      {mirrored && (
        <label className="radio">
          <input type="checkbox" checked={blanked} onChange={(e) => setBlanked(e.target.checked)} /> {duoText.mirroredCheck(other)}
        </label>
      )}
      <button type="button" className="btn btn--primary" disabled={mirrored && !blanked} onClick={onGo}>
        {duoText.go(name)}
      </button>
    </div>
  )
}

function PrivateAnswer({ question, name, color, onLock }: { question: Question; name: string; color: string; onLock: (a: DuoAnswer) => void }) {
  const [value, setValue] = useState<AnswerValue | undefined>(() => initialAnswer(question.prompt))
  const [confidence, setConfidence] = useState<Confidence>()
  const [rationale, setRationale] = useState('')
  return (
    <form
      className="question private"
      style={{ '--accent': color } as CSSProperties}
      onSubmit={(e) => {
        e.preventDefault()
        if (value) onLock({ answer: value, confidence, rationale: rationale.trim() || undefined, lockedAt: new Date().toISOString() })
      }}
    >
      <p className="private__who">
        <span className="profile-chip__dot" aria-hidden="true" /> {name} · <span className="muted small">{duoText.privateNote}</span>
      </p>
      <PromptView prompt={question.prompt} />
      <AnswerInput prompt={question.prompt} value={value} onChange={setValue} />
      <ConfidencePicker value={confidence} onChange={setConfidence} />
      <label className="stack wide">
        <span>{duoText.rationale}</span>
        <textarea rows={2} value={rationale} maxLength={500} onChange={(e) => setRationale(e.target.value)} />
      </label>
      <button type="submit" className="btn btn--primary" disabled={!value}>
        {duoText.lock(name)}
      </button>
    </form>
  )
}

function Compare({ state, question, onRevise, onReveal, onNext }: { state: DuoState; question: Question; onRevise: (p: 0 | 1, a: DuoAnswer) => void; onReveal: () => void; onNext: () => void }) {
  const item = currentItem(state)!
  const [revising, setRevising] = useState<0 | 1>()
  const [value, setValue] = useState<AnswerValue>()
  const revealed = state.phase === 'revealed'
  const agree = sameDecision(item.answers[0]!.answer, item.answers[1]!.answer)
  const { prompt } = question

  return (
    <div className="question">
      {state.mode === 'mirrored' && !revealed && <p className="note">{duoText.mirroredBack}</p>}
      <PromptView prompt={prompt} />
      {!revealed && (
        <>
          <h2>{duoText.both}</h2>
          <div className="duo-answers">
            {([0, 1] as const).map((p) => {
              const a = item.answers[p]!
              return (
                <div key={p} className="duo-answer" style={{ '--accent': state.players[p].color } as CSSProperties}>
                  <h3>{state.players[p].name}</h3>
                  <p className="duo-answer__value">{formatAnswer(prompt, a.answer)}</p>
                  {a.confidence && <p className="muted">({CONFIDENCE_LABELS[a.confidence]})</p>}
                  {a.rationale && <p>„{a.rationale}“</p>}
                  {item.revised[p] && (
                    <p>
                      {duo.revisedLabel}: <strong>{formatAnswer(prompt, item.revised[p]!.answer)}</strong>
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          <p className="note">{agree ? duo.agree : duo.disagree}</p>
          {revising === undefined ? (
            <div className="row">
              {([0, 1] as const).map((p) => (
                <button key={p} type="button" className="btn" onClick={() => { setRevising(p); setValue(initialAnswer(prompt)) }}>
                  {duoText.revise(state.players[p].name)}
                </button>
              ))}
              <button type="button" className="btn btn--primary" onClick={onReveal}>
                {duoText.reveal}
              </button>
            </div>
          ) : (
            <div className="stack revise">
              <h3>{duoText.revise(state.players[revising].name)}</h3>
              <AnswerInput key={revising} prompt={prompt} value={value} onChange={setValue} />
              <div className="row">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!value}
                  onClick={() => {
                    onRevise(revising, { answer: value!, lockedAt: new Date().toISOString() })
                    setRevising(undefined)
                  }}
                >
                  {duoText.reviseLock}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setRevising(undefined)}>
                  {duoText.cancel}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {revealed && (
        <>
          {([0, 1] as const).map((p) => {
            const first = feedbackFor(question, state, p, 'answers')!
            const second = feedbackFor(question, state, p, 'revised')
            const lock = (a: DuoAnswer, attempt: 1 | 2) => ({ questionId: prompt.id, profileId: state.players[p].profileId, answer: a.answer, confidence: a.confidence, attempt, lockedAt: a.lockedAt })
            return (
              <FeedbackView
                key={p}
                compact
                who={state.players[p].name}
                prompt={prompt}
                first={{ locked: lock(item.answers[p]!, 1), feedback: first }}
                second={second && item.revised[p] ? { locked: lock(item.revised[p]!, 2), feedback: second } : undefined}
              />
            )
          })}
          <section className="feedback">
            {prompt.grading === 'strategy' && <p className="muted small">{train.strategyNote}</p>}
            <SolutionDetails solution={question.solution} />
          </section>
          <button type="button" className="btn btn--primary" onClick={onNext} autoFocus>
            {duoText.next}
          </button>
        </>
      )}
    </div>
  )
}
