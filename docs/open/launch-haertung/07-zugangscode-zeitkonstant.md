---
ticket: 7
title: Zugangscode zeitkonstant vergleichen
status: open
created: 2026-12-06
type: AFK
size: S
branch: "fix(auth): #07 zugangscode zeitkonstant vergleichen"
blocked_by: [05, 06]
---

# Ticket 07: Zugangscode zeitkonstant vergleichen

## Parent
`docs/open/launch-haertung/README.md`

## What to build
`checkAccess` in `server.js` vergleicht den Zugangscode mit `!==`.
Der Vergleich wird auf `crypto.timingSafeEqual` über SHA-256-Hashes beider Werte umgestellt (gleiche Länge, kein Längen-Leck).
Das Rate-Limit läuft bereits vor der Prüfung; das bleibt so.

**Review-Klasse: hard-sensitive** (Kategorie `auth`, `docs/_conventions/review-policy.md`).
Der PR bekommt die Station `security-audit` und wird nicht automatisch gemergt; ein Mensch gibt ihn frei.

## Files in scope
| File | Change |
|---|---|
| `server.js` | `checkAccess` |
| `tests/e2e/access-code.spec.mjs` | Fälle: Code mit anderer Länge, leerer Header, Umlaute im Code |

## Acceptance criteria
- [ ] Der Vergleich nutzt `crypto.timingSafeEqual`; kein direkter Zeichenkettenvergleich des Codes bleibt übrig.
- [ ] Die Tests aus Ticket 05 zum Zugangscode bleiben grün; die neuen Fälle sind grün.
- [ ] Bericht der Station `security-audit` liegt im PR.
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

## Validation
- **AI:** Suite grün, Audit-Bericht.
- **Human:** Freigabe und Merge des PR.

## Blocked by
Tickets 05 (Tests zum Zugangscode) und 06 (ändert `server.js`).
