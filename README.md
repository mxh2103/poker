# Fold & Feierabend – Poker Trainer

Lokale, deutschsprachige Lern-App für Texas Hold’em: allein oder zu zweit am Beamer, mit Spielgeld, ohne Konto und ohne Cloud. Grundsatz: **erst selbst denken, dann Feedback.**

Plan, Datenmodell und offene Annahmen: [docs/PLAN.md](docs/PLAN.md).

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: Evaluator, Mathe, Quiz-Schema, Profil-Speicher
npm run typecheck
npm run lint
npm run build
```

## Stand

- ✅ App-Shell, zwei (oder mehr) lokale Profile mit Persistenz, Export/Import/Reset
- ✅ Kartenkomponenten, reproduzierbares 52er-Deck per Seed
- ✅ Hand-Evaluator (gegen `pokersolver` validiert) und Wahrscheinlichkeits-/Pot-Odds-Modul
- ✅ Quiz-Datenschema: Lösung nur über eine verbindlich abgegebene Antwort
- ⏳ Academy, Decision Trainer, Duo, Session Review (PokerTH-Import experimentell, wartet auf echte Exportdateien)
