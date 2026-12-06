---
ticket: 3
title: Neu beginnen räumt alles weg, Dateifehler werden gemeldet
status: open
created: 2026-12-06
type: AFK
size: S
branch: "fix(client): #03 neu beginnen raeumt alles weg, dateifehler werden gemeldet"
blocked_by: []
---

# Ticket 03: Neu beginnen räumt alles weg, Dateifehler werden gemeldet

## Parent
`docs/open/launch-haertung/README.md`

## What to build
Drei kleine Fehler in `public/app.js`, jeder zuerst als fehlschlagender E2E-Test reproduziert:

1. „Neu beginnen“ leert `#messages`, aber nicht `#printSheet`.
   Der vollständige Überblick der vorigen Person bleibt im (versteckten) DOM und würde beim nächsten Drucken ohne neuen Überblick wieder erscheinen; auf einem geteilten Rechner ist das ein Datenschutzproblem.
   Der Reset leert `#printSheet` und setzt alles zurück, was den Druck-Knopf aktiv hält.
2. Das Einlesen einer Datei (`FileReader`) hat keinen Fehlerpfad: Schlägt es fehl, gibt es eine unbehandelte Ablehnung, keine Meldung, und das Dateifeld wird nicht zurückgesetzt.
   Die Person bekommt eine deutsche Meldung mit Dateinamen, die übrigen Dateien werden weiter eingelesen, das Feld wird zurückgesetzt, und Senden bleibt möglich.
3. Quellen-Links setzen `a.href = src.url` ohne Prüfung des Schemas.
   Nur `http:` und `https:` werden verlinkt; alles andere erscheint als reiner Text.

## Files in scope
| File | Change |
|---|---|
| `public/app.js` | Reset, Dateifehler, Schema-Prüfung |
| `tests/e2e/client-hygiene.spec.mjs` | neue Tests |
| `tests/e2e/mock-anthropic.mjs` | nur falls nötig: Schalter für eine Quelle mit anderem Schema |

## Acceptance criteria
- [ ] Nach „Neu beginnen“ ist `#printSheet` leer, und der Text des vorigen Überblicks steht nirgends mehr im DOM.
- [ ] Ein fehlschlagendes Einlesen zeigt eine deutsche Meldung mit Dateinamen; danach lässt sich eine andere Datei anhängen und senden.
- [ ] Eine Quelle mit `javascript:`-Adresse wird nicht als Link ausgegeben.
- [ ] Jeder der drei Tests schlug vor der Korrektur fehl.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** Tests rot vor, grün nach der Korrektur; komplette Suite zweimal grün.
- **Human:** keine.

## Blocked by
None.
