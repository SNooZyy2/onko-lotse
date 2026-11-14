---
ticket: 1
title: <short title, no ticket number>
status: open
created: <YYYY-MM-DD>
type: AFK
size: <S | M | L>
branch: "type(scope): #01 <short description>"
blocked_by: []
---

# Ticket 01: <title>

## Parent
`docs/open/<feature>/README.md`

## What to build
<What this ticket delivers, in enough detail that an implementer needs nothing else.>

## Files in scope
| File | Change |
|---|---|
| `path/to/file` | <what changes> |

## Acceptance criteria
- [ ] <observable, checkable outcome>
- [ ] The configured validation gate passes: the `gate` command in `.claude/automation.config.json`.

### Runtime acceptance criteria
<!--
The criteria that need the running app, driven through the repo's verification recipe.
It takes one of the two legal shapes in `_conventions/verification.md` › Who runs it, and when: one or more checkbox criteria like the placeholder below, or, when the ticket has nothing to drive, only the line with the fixed token `Nothing to drive:` and a reason.
-->
- [ ] <observable outcome on the running app: the action, and the end state it must reach>

## Validation
- **AI:** <steps Claude can verify autonomously, with evidence>
- **Human:** <steps that need a person — visual/UX/browser checks>

## Blocked by
<None, or the ticket(s) named in `blocked_by`.>
