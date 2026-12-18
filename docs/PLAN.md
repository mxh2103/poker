# Fold & Feierabend – Plan, Datenmodell, Annahmen

Stand: Schritt 5 „Polish & QA“ (18.12.2026). Grundlage: `Poker-Trainer-Requirements.md` v0.1.

## Plan in kleinen Schritten

| # | Schritt | Inhalt | Status |
|---|---------|--------|--------|
| 1 | Foundation | App-Shell, zwei lokale Profile (IndexedDB), Export/Import/Reset, Kartenkomponenten, Seed-Deck, Hand-Evaluator, Mathe-Modul, Quiz-Schema mit „Lösung erst nach Lock“ | dieser PR |
| 2 | Learning loop | Academy-Drills (Handrangfolge, Vergleich, beste 5 aus 7, Outs, Pot Odds), Decision Trainer mit kuratierten Szenarien, Hinweis + zweiter Versuch, Sicherheit/Begründung, Wiederholung mit neuen Karten, Abschlussansicht | ✅ |
| 3 | Duo | privates Eingabefenster + öffentliches Beamer-Fenster, neutrale Übergabe, Diskussion vor Auflösung, getrennte Fortschritte | ✅ |
| 4 | Session Review | Spike mit echten PokerTH-`.pdb`-Dateien, erst danach Parser; manuelle Handeingabe als Fallback | ✅ manuelle Eingabe; Import des PokerTH-Text-Protokolls (Beta, geprüft an echtem Export) |
| 5 | Polish & QA | Handy + Beamer, Tastatur, Kontraste, Offline-Service-Worker, Regressionstests | ✅ |

## Architektur

- **Vite + React + TypeScript**, reine Browser-App, kein Backend, kein Konto, kein Netzwerk zur Laufzeit.
- `src/domain/` – reine, deterministische Logik ohne UI: `cards`, `rng` (mulberry32 + Fisher-Yates, reproduzierbar per Seed), `evaluator`, `odds`, `quiz`, `profile`. Alles mit Vitest getestet.
- `src/storage/` – IndexedDB über `idb-keyval`; jedes Profil unter eigenem Schlüssel.
- `src/i18n/de.ts` – alle UI-Texte; weitere Sprachen später als zweites Wörterbuch.
- `src/components/`, `src/screens/` – UI.

### Hand-Evaluator

Eigene, bewusst einfache Referenzimplementierung (5-Karten-Bewertung + alle 21 Teilmengen aus 7 Karten). Validiert gegen die unabhängige JS-Bibliothek `pokersolver` (nur als Test-Orakel, nicht im Bundle): 3.000 reproduzierbare Heads-up-Showdowns mit identischer Kategorie und identischen Gewinnern inkl. Split Pots. Geschwindigkeit spielt für einen Trainer keine Rolle; Lesbarkeit schon. PokerKit (Python) bleibt als spätere Referenz für Regelfragen, wird aber nicht eingebunden.

## Learning loop (Schritt 2)

- **Übungen = Generator + Seed** (`src/domain/exercises/`). Eine Übung wird nur als `{ gen, seed }` gespeichert und bei Bedarf deterministisch neu erzeugt; Lösungen werden nie gespeichert. Wiederholung = gleicher Generator, neuer Seed → neue Karten, neue Antwortreihenfolge.
  - Generiert und objektiv geprüft (Evaluator/Mathe-Modul): Hand erkennen, Hände vergleichen (inkl. Split Pot), beste fünf aus sieben, Hände sortieren (Buttons statt Drag-and-drop), Outs zählen (per Enumeration), Trefferwahrscheinlichkeit, Pot Odds, „Lohnt sich der Call?“, Pot-Größe.
  - Kuratiert (`banks.ts`): Regeln und Strategie-Heuristiken je Tagesthema. Strategie wird als „vertretbar/fragwürdig“ bewertet, mehrere Antworten können vertretbar sein.
  - Decision Trainer (`decisions.ts`): 11 kuratierte Situationen am Vierertisch (Position, Value Bet, Draws mit/ohne Preis, unklare Range, unnötiger Call, Ergebnis-Bias). Alle Zahlen werden aus Tisch und Karten berechnet. Pro Seed werden die Farben umbenannt – gleiche Situation, andere Karten.
- **Legale Aktionen** (`table.ts`): Check nur ohne offenen Einsatz, Call wird bei kurzem Stack zu All-in, kein Raise gegen All-in-Gegner, Mindest-Bet/-Raise vereinfacht.
- **Ablauf einer Aufgabe**: antworten → optional Sicherheit (3 Stufen) und Begründung → festlegen → bei Fehler optionaler Denkanstoß + zweiter Versuch → Auflösung mit Warum, Rechenweg, Alternativen, Annahmen, Merksatz.
- **Tagestraining** (`learning.ts`): Kurz-Wiederholung (zuletzt falsch beantwortete Übungstypen + fällige Themen) → neues Thema (nächstes ungeübtes aus dem 14-Tage-Plan) → 3 Entscheidungen → Rückblick mit Wissenslücken, Wiederholungsthemen und konkreter nächster Übung. Kein Timer.
- **Wiederholungsabstände**: falsch im ersten Versuch → sofort wieder fällig; richtig in Folge → 1, 2, 4, 7, 14 Tage.
- **Pause/Fortsetzen**: Der laufende Plan wird nach jeder Aufgabe in IndexedDB gesichert (nur Referenzen und Ergebnisse). Profil löschen bzw. „Alle Daten zurücksetzen“ entfernt ihn mit.
- Keine Änderung am gespeicherten Profilformat (`schemaVersion` bleibt 1); `mistakeTag` enthält den Übungstyp.

## Duo & Beamer (Schritt 3)

- **Zwei Fenster, ein Rechner.** Das Laptop-Fenster (privat) hält den kompletten Duo-Zustand (`src/domain/duo.ts`, gespeichert unter `duo:current`). Das Beamer-Fenster (`#/beamer`) liest weder Profile noch Speicher; es rendert nur, was über `BroadcastChannel` kommt.
- **Grenze öffentlich/privat:** Über den Kanal geht ausschließlich `toPublicState()`. Die Funktion baut jedes Feld einzeln: Vor beiden Locks enthält sie nur Frage, Fortschritt und „wartet / antwortet … / hat festgelegt“. Antworten, Sicherheit und Begründung erst nach dem zweiten Lock, die Lösung erst nach „Auflösen“. Getestet auf Zustands- und auf Kanalebene.
- **Ablauf:** neutrale Übergabe → A antwortet privat → neutrale Übergabe → B antwortet privat → beide Antworten sichtbar, bei Uneinigkeit Aufforderung zur Diskussion (ohne Lösung) → optional je eine zweite Entscheidung (Original bleibt) → Auflösung. Wer zuerst antwortet, wechselt pro Frage.
- **Fortschritt:** Originalantwort = Versuch 1, Umentscheidung = Versuch 2, jeweils im eigenen Profil mit `mode: 'duo'`.
- **Reload/Schließen:** Beamer-Fenster neu geladen → fragt per `hello` den aktuellen öffentlichen Stand ab. Laptop-Fenster geschlossen → Beamer zeigt „nicht verbunden“; das Duo ist gespeichert und lässt sich fortsetzen.
- **Gespiegelter Beamer (Fallback):** Vor jeder privaten Antwort muss bestätigt werden, dass der Beamer ausgeblendet ist und die andere Person wegschaut. Ein reines Verdecken am Bildschirm wird bewusst nicht als Schutz angeboten.

## Session Review (Schritt 4)

- **Manuelle Handeingabe** (`src/domain/handHistory.ts`, `ReviewScreen`): Blinds, eigene Position, Stacks, eigene Karten, Board (unbekannte Karten bleiben „?“), Aktionen der Reihe nach. Jede Aktion wird beim Eintippen mit derselben Regel-Engine wie im Decision Trainer nachgespielt; unmögliche Aktionen (Check gegen Bet, zu kleiner Raise, Aktion nach Fold …) werden mit Schrittnummer gemeldet.
- **Nachspielen:** Die Hand wird bis unmittelbar vor einer eigenen Entscheidung rekonstruiert (Pot, Einsätze, Stacks, sichtbares Board, Verlauf). Spätere Aktionen, die eigene damalige Aktion und das Ergebnis bleiben verborgen, bis neu entschieden wurde.
- **Danach:** heute vs. damals, objektive Fakten (benötigte Equity, Handkategorie, Outs/Trefferchance – nur wenn die Karten bekannt sind), Hinweis „Entscheidung statt Ergebnis bewerten“. Gegnerkarten werden nie geschätzt.
- **Fehlerkategorien → Übungen:** Markierte Kategorien (Pot Odds, Outs, Handstärke, Position, Starthand, Gegner, Ergebnis-Bias) werden als `mistakeTag` mit passendem Übungstyp gespeichert und landen in der nächsten Kurz-Wiederholung. Automatisch vorgeschlagen wird nur ein eindeutiger Fall (Call mit reinem Draw, Trefferchance klar unter dem Preis).
- **Speicher:** `hands:<profileId>`; gleiche Hand ein zweites Mal → „schon gespeichert“, nichts wird überschrieben. Profil löschen/Zurücksetzen entfernt die Hände mit.
- **PokerTH-Protokoll-Import (Beta):** Der PokerTH-Webclient exportiert ein Text-Protokoll („PokerTH — Protokoll“), keine `.pdb`. `src/domain/import/pokerthText.ts` liest es; die Testdatei `__fixtures__/pokerth-protokoll-2026-12-18.txt` ist ein echter Export.
  - **Was drinsteht:** Kopfzeile „Tisch von <Name>“ (= du), pro Hand Blinds, Geber, deine eigenen Karten (auch nach Fold), Aktionen, Straßen mit Board und Pot, Gewinner, Showdown-Karten.
  - **Beträge sind Straßensummen** („Raise 84“ = erhöht *auf* 84; „Call 259“ = steht danach bei 259; „Fold 10“ = Small Blind war schon drin). Belegt durch die Pots im Protokoll.
  - **Was fehlt:** Stacks. Nur ein All-in verrät den ganzen Stack; alle anderen Stacks werden als „?“ angezeigt und intern durch einen großen Platzhalter ersetzt, damit die Regel-Engine arbeiten kann. Nichts wird geschätzt.
  - **Sitze:** aus der Preflop-Reihenfolge (erster Akteur = UTG, dreihändig = Button), gegen den Geber geprüft. Unterstützt: 3 oder 4 Spieler.
  - **Sonderfall:** PokerTH schreibt „All-in“ auch, wenn jemand mit größerem Stack nur ein kleineres All-in mitgeht; das wird als Call gelesen, der Rest geht zurück.
  - **Prüfung:** Jede Hand wird mit derselben Regel-Engine nachgespielt; Pots auf jeder Straße und die Summe der Gewinne müssen exakt stimmen, sonst wird die Hand nicht importiert. Im Beispiel: alle 20 vollständigen Hände stimmen; die abgeschnittene letzte Hand wird erkannt.
  - Gegnerkarten aus dem Showdown werden nicht übernommen. Wiederholter Import legt nichts doppelt an.

## Datenmodell

```ts
Profile {
  schemaVersion: 1, id, name, color, createdAt, updatedAt,
  progress: {
    history: AnswerRecord[]            // append-only; Basis für Fehlerprofil + Wiederholung
    topics: { [TopicId]: TopicStats }  // answered, correctFirstTry, lastPracticed, dueAt
  }
}

AnswerRecord { questionId, topic, seed?, attempt: 1|2, verdict, confidence?, mistakeTag?, answeredAt, mode: 'solo'|'duo' }

Question = { prompt: QuestionPrompt, solution: QuestionSolution }
QuestionPrompt  // öffentlich, darf auch auf den Beamer
  kind: 'single-choice' | 'pick-cards' | 'order' | 'numeric' | 'decision'
  topic, grading: 'objective'|'strategy', text, seed?, visibleCards?, (TableSnapshot bei 'decision')
QuestionSolution // privat bis zum Lock
  accepted: AnswerValue[]  // objektiv: genau eine; Strategie: alle vertretbaren
  tolerance?, hint?, explanation, assumptions?, takeaway?
LockedAnswer { questionId, profileId, answer, confidence?, rationale?, attempt, lockedAt }
reveal(question, lockedAnswer) → { verdict, solution }   // einziger Weg an die Lösung
```

Strategiefragen werden nicht „richtig/falsch“ bewertet, sondern „vertretbar/fragwürdig“, und müssen Annahmen nennen.

Export: JSON `{ format: 'fold-und-feierabend/profile', version: 1, exportedAt, profile }`. Import validiert die Struktur, überschreibt nie: identisch → „schon vorhanden“, abweichend → als Kopie „Name (Import)“.

## Annahmen und offene Punkte

1. **Private Eingabe im Beamer-Modus (Schritt 3).** Geplant: zwei Browserfenster derselben App auf einem Rechner. Das öffentliche Fenster (`/beamer`) liegt auf dem erweiterten Bildschirm, das private bleibt auf dem Laptop. Synchronisation über `BroadcastChannel`; das öffentliche Fenster bekommt nur `QuestionPrompt` und Status („A hat geantwortet“), nie Antwortinhalt, bis beide gelockt haben. Annahme: Euer Beamer kann **erweitert** statt gespiegelt laufen. Bei Spiegelung gibt es nur den schwächeren Fallback „Beamer kurz schwarz + Partner schaut weg“ – CSS-Verdeckung allein ist keine Geheimhaltung. **Bitte prüfen, ob erweiterter Bildschirm bei euch geht.**
2. **PokerTH-Import (Schritt 4).** ✅ Geklärt am 18.12.2026: Der Webclient exportiert ein Text-Protokoll; der Import ist gegen einen echten Export gebaut (siehe Session Review). Offen: Tische mit 2 oder mehr als 4 Spielern – dafür bräuchte es ein Beispielprotokoll.
3. **Profile.** Beliebig viele möglich, ausgelegt auf zwei. Keine PINs: Profile auf einem gemeinsamen Gerät sind nicht vor dem jeweils anderen geschützt.
4. **Offline/PWA.** Beim Build erzeugt ein kleines Vite-Plugin `sw.js` mit der genauen Dateiliste (Cache-first, jede Version neuer Cache). Relative Pfade (`base: './'`), damit die App auch in einem Unterordner läuft.
5. **Pot-Odds-Formel** ist bewusst vereinfacht (ohne künftige Einsätze); das wird im Feedback immer dazugesagt.
6. **Kartenfarben.** Klassisch zweifarbig (rot/schwarz). Ein Vierfarben-Deck für den Beamer wäre lesbarer und ist leicht nachrüstbar.
