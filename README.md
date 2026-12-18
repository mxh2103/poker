# Fold & Feierabend – Poker Trainer

Lokale, deutschsprachige Lern-App für Texas Hold’em: allein oder zu zweit am Beamer, mit Spielgeld, ohne Konto und ohne Cloud. Grundsatz: **erst selbst denken, dann Feedback.**

Plan, Datenmodell und offene Annahmen: [docs/PLAN.md](docs/PLAN.md).

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: Evaluator, Mathe, Übungen, Lernlogik, UI-Leak-Tests, Speicher
npm run typecheck
npm run lint
npm run build
```

## Stand

- ✅ App-Shell, zwei (oder mehr) lokale Profile mit Persistenz, Export/Import/Reset
- ✅ Kartenkomponenten, reproduzierbares 52er-Deck per Seed
- ✅ Hand-Evaluator (gegen `pokersolver` validiert) und Wahrscheinlichkeits-/Pot-Odds-Modul
- ✅ Quiz-Datenschema: Lösung nur über eine verbindlich abgegebene Antwort
- ✅ Academy (alle 14 Tagesthemen), Decision Trainer (11 Situationen), Tagestraining mit Wiederholung, Pause/Fortsetzen und Rückblick
- ✅ Duo am Beamer: privates Laptop-Fenster + öffentliches Beamer-Fenster, Übergabe, Diskussion, getrennte Fortschritte, Fallback für gespiegelten Beamer
- ✅ Session Review mit manueller Handeingabe, Nachspielen vor der eigenen Entscheidung und Übungen aus markierten Fehlern
- 🧪 PokerTH-`.pdb`-Import: experimentell, prüft nur das Dateiformat – wartet auf echte Exportdateien
