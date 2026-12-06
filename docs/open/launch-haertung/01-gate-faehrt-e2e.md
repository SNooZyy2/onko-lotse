---
ticket: 1
title: Gate fährt die E2E-Tests
status: open
created: 2026-12-06
type: AFK
size: S
branch: "chore(gate): #01 gate faehrt die e2e-tests"
blocked_by: []
---

# Ticket 01: Gate fährt die E2E-Tests

## Parent
`docs/open/launch-haertung/README.md`

## What to build
Das Produkt-Gate in `.claude/automation.config.json` ist ein Platzhalter (`true`).
Seit PR #1 gibt es eine E2E-Suite (`npm run test:e2e`, Playwright gegen den Nachbau der Anthropic-API, ohne Key und ohne Kosten).
`gate.product` wird auf `npm run test:e2e` gesetzt und die `$gate-note` entsprechend berichtigt, damit jedes Ticket vor dem PR die Suite bestehen muss.
`CLAUDE.md` nennt das Gate unter „Commands“ (`npm run plan:gate`).

## Files in scope
| File | Change |
|---|---|
| `.claude/automation.config.json` | `gate.product` auf `npm run test:e2e`, Notiz berichtigt |
| `CLAUDE.md` | `npm run plan:gate` unter Commands nennen |

## Acceptance criteria
- [ ] `gate.product` ist `npm run test:e2e`; die Notiz behauptet nicht mehr, es gebe keine Tests.
- [ ] `npm run plan:doctor` meldet keinen Fehler zum Gate.
- [ ] `npm run plan:gate` fährt Planungsprüfungen und die komplette E2E-Suite und endet grün.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** `npm run plan:gate` ausführen, Ausgabe mit Testanzahl im PR zitieren.
- **Human:** keine.

## Blocked by
None.
