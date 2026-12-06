# Launch-Härtung

Befunde aus dem unabhängigen Review von PR #1 und die dort als offen genannten Punkte, als einzeln lieferbare Tickets.
Ziel ist ein Chat, der vor einer öffentlichen Freischaltung keine Inhalte still verliert, keine Daten an Dritte abfließen lässt und hinter einem Hosting-Proxy stabil läuft.
Alle Tests laufen gegen den Nachbau der Anthropic-API in `tests/e2e/`; kein Ticket ruft einen bezahlten Dienst auf.

**Execution mode:** Merge-gated — see `docs/CLAUDE.md`.

## Tickets

<!-- TICKETS:START -->
| # | Title | Status | Blocked by |
|---|---|---|---|
| 01 | Gate fährt die E2E-Tests | 🟢 open | — |
| 02 | Texte werden nie still gekürzt | 🟢 open | — |
| 03 | Neu beginnen räumt alles weg, Dateifehler werden gemeldet | 🟢 open | — |
| 04 | Content-Security-Policy, keine fremden Bilder | 🟢 open (waiting) | 02, 03 |
| 05 | Tests für Einschleusung und ungetestete Serverpfade | 🟢 open | — |
| 06 | Betrieb hinter einem Proxy: Healthcheck, sauberes Beenden, Verbindung halten | 🟢 open (waiting) | 04 |
| 07 | Zugangscode zeitkonstant vergleichen | 🟢 open (waiting) | 05, 06 |
<!-- TICKETS:END -->

## Links

- PR #1 „Robustheit des Chats und neues Frontend“ (Abschnitt „Offen“) und dessen Review.
- `README.md` › „Vor einer öffentlichen Freischaltung“.
