---
ticket: 4
title: Content-Security-Policy, keine fremden Bilder
status: open
created: 2026-12-06
type: AFK
size: M
branch: "feat(security): #04 content-security-policy, keine fremden bilder"
blocked_by: [02, 03]
---

# Ticket 04: Content-Security-Policy, keine fremden Bilder

## Parent
`docs/open/launch-haertung/README.md`

## What to build
Die Antwort des Modells wird als Markdown gerendert; DOMPurify lässt in der Standardeinstellung `<img src="https://…">` zu.
Text, der über ein hochgeladenes Dokument oder ein Suchergebnis eingeschleust wird, kann den Browser so dazu bringen, eine fremde Adresse abzurufen und Gesprächsinhalt in der Adresse mitzuschicken.
Einen CSP-Header gibt es nicht.

Zuerst als fehlschlagenden E2E-Test reproduzieren: Der API-Nachbau liefert eine Antwort mit einem Markdown-Bild auf eine fremde Adresse; der Test fängt Netzwerkanfragen ab und belegt den Abruf.

Dann zwei Schichten:
- `public/app.js`: DOMPurify verbietet Bilder und andere ladende Elemente in Modellausgaben (`FORBID_TAGS` mindestens `img`, `picture`, `source`, `video`, `audio`, `iframe`, `object`, `embed`, `svg`, `style`, `form`; `FORBID_ATTR` mindestens `style`, `srcset`).
- `server.js`: ein `Content-Security-Policy`-Header auf allen Antworten: `default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`.
  Dazu `Permissions-Policy` (Kamera, Mikrofon, Standort aus) und `Cross-Origin-Opener-Policy: same-origin`.
  Läuft irgendetwas auf der Seite nur mit Inline-Skript oder Inline-Stil, wird es in eine Datei verlegt, nicht die Policy aufgeweicht (`'unsafe-inline'` und `'unsafe-eval'` sind ausgeschlossen).

Alle bestehenden Abläufe müssen unter der Policy weiter funktionieren: Chat, Anhänge, Drucken, „Als Text speichern“ (Blob-Download), die Seiten `/datenschutz` und `/impressum`.
`CLAUDE.md` und `README.md` (Liste der Sicherheitsmerkmale) nachziehen.

## Files in scope
| File | Change |
|---|---|
| `server.js` | CSP und weitere Header |
| `public/app.js` | DOMPurify-Konfiguration |
| `public/index.html` | nur falls Inline-Anteile ausgelagert werden müssen |
| `public/style.css` | nur falls Inline-Stile ausgelagert werden müssen |
| `tests/e2e/csp.spec.mjs` | neue Tests |
| `tests/e2e/mock-anthropic.mjs` | Schalter für Antwort mit fremdem Bild |
| `CLAUDE.md` | Header dokumentiert |
| `README.md` | Funktionsliste |

## Acceptance criteria
- [ ] Ein Test, der vor der Korrektur fehlschlägt, belegt: Bei einer Modellantwort mit fremdem Bild verlässt keine Anfrage den eigenen Ursprung, und im DOM steht kein `img`.
- [ ] Jede Antwort des Servers (Startseite, statische Dateien, `/api/config`) trägt den CSP-Header ohne `unsafe-inline` und ohne `unsafe-eval`.
- [ ] Beim Durchlauf aller E2E-Szenarien meldet der Browser keine CSP-Verletzung (Test hört auf `securitypolicyviolation` bzw. Konsolenfehler).
- [ ] Drucken und „Als Text speichern“ funktionieren unter der Policy (bestehende Tests grün).
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** Test rot vor, grün nach der Korrektur; komplette Suite zweimal grün; Header per `curl -I` gegen den Testserver zitiert.
- **Human:** keine.

## Blocked by
Tickets 02 und 03 (beide ändern `server.js` bzw. `public/app.js`).
