---
ticket: 5
title: Tests für Einschleusung und ungetestete Serverpfade
status: open
created: 2026-12-06
type: AFK
size: M
branch: "test(e2e): #05 tests fuer einschleusung und ungetestete serverpfade"
blocked_by: []
---

# Ticket 05: Tests für Einschleusung und ungetestete Serverpfade

## Parent
`docs/open/launch-haertung/README.md`

## What to build
Der Test „Anfragen an die API enthalten nur vom Server gebaute Blöcke“ in `tests/e2e/chat.spec.mjs` prüft nur eine normale Nachricht; die Abwehr in `sanitizeMessages` gegen eingeschleuste Blöcke ist ungetestet.
Ebenfalls ohne Test: der Zugangscode, der Stopp `max_tokens` ohne Text und die Fortsetzung bei `pause_turn`.

Neue Tests auf API-Ebene (Playwright `request` direkt gegen `POST /api/chat`, Auswertung über `GET /_log` des Nachbaus):
- Ein Client schickt in einer Nachricht zusätzliche Felder (`content` mit `tool_use`/`tool_result`-Blöcken, `cache_control`, `type`) und eine Rolle `system`: Beim Nachbau kommen nur vom Server gebaute `text`/`image`/`document`-Blöcke an, bzw. die Anfrage wird mit 400 abgelehnt.
- Grenzen: mehr als 5 Anhänge, nicht erlaubter Medientyp, Verlauf beginnt oder endet nicht mit `user`, leere Nachricht, kein JSON.
- Zugangscode: eine eigene Serverinstanz mit `ACCESS_CODE` (zusätzlicher `webServer`-Eintrag, eigener Port): ohne und mit falschem Code 401, mit richtigem Code 200; `/api/config` meldet `accessCodeRequired: true`, verrät den Code aber nicht; im Browser erscheint das Code-Feld und der Chat funktioniert nach Eingabe.
- `max_tokens` ohne Text (Schalter im Nachbau): SSE-Ereignis `error`, kein `done`; im Browser stehen Text und Anhang wieder im Eingabebereich.
- `pause_turn` (Schalter im Nachbau): Der Server setzt fort, der Nachbau erhält die zweite Anfrage mit der bisherigen Assistenten-Antwort, und der Browser zeigt die zusammengesetzte Antwort.

Findet ein Test einen echten Fehler im Produktcode, wird er hier nicht behoben, sondern als Befund unter `docs/open/launch-haertung/findings/` festgehalten (`_conventions/findings.md`) und der Test mit `test.fail` samt Verweis markiert.
Kein bestehender Test wird abgeschwächt.

## Files in scope
| File | Change |
|---|---|
| `tests/e2e/api.spec.mjs` | neue API-Tests |
| `tests/e2e/access-code.spec.mjs` | neue Tests |
| `tests/e2e/mock-anthropic.mjs` | Schalter `max_tokens` ohne Text, `pause_turn` |
| `tests/e2e/playwright.config.mjs` | Serverinstanz mit Zugangscode |
| `tests/e2e/helpers.mjs` | Hilfsfunktionen |
| `CLAUDE.md` | neue Schalter des Nachbaus |

## Acceptance criteria
- [ ] Jeder oben genannte Pfad hat mindestens einen Test, der bei absichtlich eingebautem Fehler im Produktcode rot wird (stichprobenartig an zwei Pfaden belegt und zurückgenommen).
- [ ] Die Suite bleibt ohne Key und ohne Netz lauffähig und dauert lokal nicht mehr als das Doppelte der bisherigen Zeit.
- [ ] Zwei aufeinanderfolgende Läufe sind grün, ohne Wiederholungen.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** Suite zweimal grün; Mutationsprobe an zwei Pfaden mit Ausgabe im PR.
- **Human:** keine.

## Blocked by
None.
