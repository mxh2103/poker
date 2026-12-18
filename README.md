# Fold & Feierabend – Poker Trainer

Lokale, deutschsprachige Lern-App für Texas Hold’em: allein oder zu zweit am Beamer, mit Spielgeld, ohne Konto und ohne Cloud. Grundsatz: **erst selbst denken, dann Feedback.**

Plan, Datenmodell und offene Annahmen: [docs/PLAN.md](docs/PLAN.md).

## Lokal starten (Mac)

Voraussetzung: **Node.js 22.12 oder neuer** (prüfen mit `node -v`; installieren z. B. mit `brew install node` oder von nodejs.org) und git.

```bash
git clone https://github.com/mxh2103/poker.git
cd poker
npm install
npm run dev
```

Dann im Browser **http://localhost:5173** öffnen. Beenden mit ⌃C im Terminal.

Für den Spieleabend lieber die fertige Version (schneller, funktioniert danach auch offline):

```bash
npm run build
npm run preview    # http://localhost:4173
```

Später aktualisieren: im Ordner `git pull` und `npm install`; für die fertige Version danach auch `npm run build`, dann `npm run preview` neu starten (sonst läuft weiter die alte Version). Die Daten (Profile, Fortschritt, Hände) liegen im Browser und bleiben erhalten – solange dieselbe Adresse (Port) und derselbe Browser benutzt werden.

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: Evaluator, Mathe, Übungen, Lernlogik, UI-Leak-Tests, Speicher
npm run typecheck
npm run lint
npm run build
```

## Benutzen

```bash
npm install
npm run build      # fertige App in dist/ (relative Pfade, läuft in jedem Ordner/Static-Host)
npm run preview    # http://localhost:4173 – oder dist/ auf einen beliebigen Static-Host legen
```

Nach dem ersten Aufruf funktioniert die App offline (Service Worker) und lässt sich im Browser „installieren“ bzw. zum Home-Bildschirm hinzufügen. Alle Daten bleiben im Browser dieses Geräts; mit „Daten → Profil exportieren“ lassen sie sich sichern.

**Duo am Beamer:** Laptop mit Beamer als *erweitertem* Bildschirm verbinden → „Duo am Beamer“ → „Beamer-Fenster öffnen“ → Fenster auf den Beamer ziehen, Vollbild (F11, Mac ⌃⌘F). Eingaben passieren nur im Laptop-Fenster. Bei gespiegeltem Bildschirm in der Einrichtung „Gespiegelt“ wählen.

## Stand

- ✅ App-Shell, zwei (oder mehr) lokale Profile mit Persistenz, Export/Import/Reset
- ✅ Kartenkomponenten, reproduzierbares 52er-Deck per Seed
- ✅ Hand-Evaluator (gegen `pokersolver` validiert) und Wahrscheinlichkeits-/Pot-Odds-Modul
- ✅ Quiz-Datenschema: Lösung nur über eine verbindlich abgegebene Antwort
- ✅ Academy (alle 14 Tagesthemen), Decision Trainer (11 Situationen), Tagestraining mit Wiederholung, Pause/Fortsetzen und Rückblick
- ✅ Duo am Beamer: privates Laptop-Fenster + öffentliches Beamer-Fenster, Übergabe, Diskussion, getrennte Fortschritte, Fallback für gespiegelten Beamer
- ✅ Session Review mit manueller Handeingabe, Nachspielen vor der eigenen Entscheidung und Übungen aus markierten Fehlern
- ✅ Offline-fähig (Service Worker), Tastaturbedienung, Kontraste geprüft (axe, WCAG AA)
- PokerTH-Protokoll-Import (Beta): Text-Export des Webclients einfügen; jede Hand wird nachgespielt und gegen die Pots im Protokoll geprüft. Stacks stehen nicht drin und werden als „?“ gezeigt.
