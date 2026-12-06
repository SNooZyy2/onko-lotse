---
ticket: 6
title: "Betrieb hinter einem Proxy: Healthcheck, sauberes Beenden, Verbindung halten"
status: open
created: 2026-12-06
type: AFK
size: M
branch: "feat(server): #06 healthcheck, sauberes beenden, verbindung halten"
blocked_by: [04]
---

# Ticket 06: Betrieb hinter einem Proxy: Healthcheck, sauberes Beenden, Verbindung halten

## Parent
`docs/open/launch-haertung/README.md`

## What to build
Vier Dinge, die ein Hosting hinter einem Reverse-Proxy braucht:

1. **`TRUST_PROXY`:** `app.set('trust proxy', 1)` ist fest verdrahtet.
   Stimmt die Zahl der Proxys nicht, sieht das Rate-Limit entweder alle Besucher als eine Adresse oder lässt sich über `X-Forwarded-For` umgehen.
   Neue Umgebungsvariable `TRUST_PROXY` (Zahl der Proxys, Standard 1, `0` = aus), in `.env.example` mit einem Satz erklärt; ungültige Werte beenden den Start mit einer deutschen Meldung.
2. **`GET /healthz`:** antwortet `200 {"status":"ok"}` ohne Rate-Limit, ohne Zugangscode und ohne Aufruf des Anbieters; `Dockerfile` bekommt ein `HEALTHCHECK` darauf (mit Node, ohne zusätzliche Pakete).
3. **Sauberes Beenden:** Bei `SIGTERM`/`SIGINT` nimmt der Server keine neuen Verbindungen an, laufende Antworten dürfen bis zu 25 Sekunden zu Ende streamen, danach endet der Prozess mit Code 0.
4. **Verbindung halten:** Während das Modell nachdenkt oder recherchiert, fließt lange nichts durch den SSE-Strom, und Proxys trennen stille Verbindungen oft nach 30 bis 60 Sekunden.
   Der Server schickt alle 15 Sekunden eine SSE-Kommentarzeile (`: ping`), solange die Antwort läuft; der Client ignoriert sie (im Test belegt).

Zuerst jeweils als Test: Der Nachbau bekommt einen Schalter für eine verzögerte Antwort; für den Ping-Abstand im Test eine Umgebungsvariable `SSE_PING_MS` (Standard 15000) verwenden.
`CLAUDE.md`, `README.md` und `.env.example` nachziehen.

## Files in scope
| File | Change |
|---|---|
| `server.js` | `TRUST_PROXY`, `/healthz`, Signale, Ping |
| `Dockerfile` | `HEALTHCHECK` |
| `.env.example` | `TRUST_PROXY`, `SSE_PING_MS` |
| `tests/e2e/betrieb.spec.mjs` | neue Tests |
| `tests/e2e/mock-anthropic.mjs` | Schalter für verzögerte Antwort |
| `tests/e2e/playwright.config.mjs` | `SSE_PING_MS` für den Testserver |
| `CLAUDE.md` | Betrieb dokumentiert |
| `README.md` | Betrieb dokumentiert |

## Acceptance criteria
- [ ] `/healthz` antwortet 200 mit JSON, auch wenn ein Zugangscode gesetzt ist, und zählt nicht ins Rate-Limit.
- [ ] Bei verzögerter Antwort des Nachbaus enthält der rohe SSE-Strom mindestens eine Kommentarzeile vor dem ersten `text`-Ereignis, und der Browser zeigt die Antwort unverändert.
- [ ] Ein eigener Test startet `server.js` als Kindprozess, schickt während einer laufenden Antwort `SIGTERM` und belegt: Antwort endet vollständig mit `done`, Prozess endet mit Code 0.
- [ ] `TRUST_PROXY=abc` beendet den Start mit Code 1 und deutscher Meldung.
- [ ] `docker build` ist nicht Teil des Gates; die `HEALTHCHECK`-Zeile ist syntaktisch geprüft, soweit Docker lokal vorhanden ist, sonst im PR als ungeprüft benannt.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** Tests rot vor, grün nach der Änderung; komplette Suite zweimal grün.
- **Human:** Beim ersten echten Hosting prüfen, dass `TRUST_PROXY` zur Zahl der Proxys passt.

## Blocked by
Ticket 04 (ändert dieselben Stellen in `server.js`).
