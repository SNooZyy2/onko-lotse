---
ticket: 2
title: Texte werden nie still gekürzt
status: open
created: 2026-12-06
type: AFK
size: M
branch: "fix(server): #02 texte werden nie still gekuerzt"
blocked_by: []
---

# Ticket 02: Texte werden nie still gekürzt

## Parent
`docs/open/launch-haertung/README.md`

## What to build
`sanitizeMessages` in `server.js` schneidet jeden Text mit `m.text.slice(0, MAX_TEXT_CHARS)` auf 20000 Zeichen ab, für beide Rollen und ohne Meldung.
Eine Antwort darf bis `MAX_TOKENS` (Standard 8000 Tokens, etwa 24000 bis 30000 Zeichen) lang sein.
Folge: Ein langer Überblick wird im zurückgeschickten Verlauf abgeschnitten, und die nächste Aktualisierung baut auf einem verstümmelten Stand auf; ein eingefügter früherer Überblick der Person wird ebenso still gekürzt.

Zuerst den Fehler als fehlschlagenden E2E-Test reproduzieren (Nachbau der API gibt über `GET /_log` aus, was er erhalten hat).

Dann:
- Nutzertext: Grenze `MAX_TEXT_CHARS` auf 60000 anheben; ein längerer Text wird mit `ClientError` (413, Code `text_too_long`, deutsche Meldung mit der Grenze) abgelehnt, nie gekürzt.
- Antworttext im Verlauf: eigene Missbrauchsgrenze `MAX_ASSISTANT_TEXT_CHARS` von 200000; darüber `invalid`, darunter unverändert durchgereicht.
- `/api/config` liefert `limits.maxTextChars`; `public/app.js` prüft vor dem Senden dagegen und zeigt die Meldung an, ohne den getippten Text zu verwerfen.
- `CLAUDE.md` (Abschnitt `sanitizeMessages`) auf die neuen Grenzen bringen.

Außerdem im selben Zug die Fehlerprotokollierung im `catch` der Chat-Route auf Status und Fehlertyp beschränken: `err.message` wird nicht mehr geloggt (stattdessen `err.name`), damit die Datenschutz-Invariante „nur Status und Typ“ wörtlich gilt.

## Files in scope
| File | Change |
|---|---|
| `server.js` | Grenzen, Ablehnung statt Kürzung, `limits.maxTextChars`, Logging |
| `public/app.js` | Prüfung vor dem Senden, Meldung |
| `tests/e2e/textlimit.spec.mjs` | neue Tests |
| `CLAUDE.md` | Grenzen dokumentiert |

## Acceptance criteria
- [ ] Ein Test, der vor der Korrektur fehlschlägt, belegt: Eine Antwort mit mehr als 20000 Zeichen kommt in der Folgeanfrage vollständig beim API-Nachbau an.
- [ ] Ein Nutzertext über der Grenze wird mit 413 und Code `text_too_long` abgelehnt; im Browser erscheint die deutsche Meldung, und der getippte Text steht weiter im Eingabefeld.
- [ ] Ein Nutzertext mit 30000 Zeichen kommt vollständig an.
- [ ] `/api/config` enthält `limits.maxTextChars`.
- [ ] Im `catch` der Chat-Route wird kein `err.message` mehr geloggt.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** neuer Test rot vor, grün nach der Korrektur; komplette Suite zweimal grün.
- **Human:** keine.

## Blocked by
None.
