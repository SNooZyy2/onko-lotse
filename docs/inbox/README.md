# Inbox — parked leads

Generated index of every lead parked under `docs/inbox/`.
A **lead** is an observation worth keeping that is not yet worth scheduling.
It has **not entered the lifecycle**, so it carries no `status`, no ticket number, and no row on the open board: the inbox sits *before* `open/ ↔ done/`, it is not a third bucket beside them.
A lead leaves in exactly two ways, and both delete the file — **promoted** (`/to-spec` researches it into a feature, a loose item, or a ticket, and that artifact backlinks the lead) or **dropped** (reason in the commit message).

## Where the staleness signal is — it is not in this table

This table is a **register of what is parked**, not a report on it: every column is a function of the lead file itself.
Age and staleness are **live**, printed on demand:

```bash
npm run plan:status -- --inbox     # age + signal per lead; writes nothing
```

The conductor prints the same report on every board read, and `/to-spec` acts on it when it researches a lead.

They are deliberately not committed here.
Their inputs are the repo's commit history and the histories of each lead's **cited** files — none of which is a file whose change regenerates this table.
A value like that, written into a file `plan:status -- --check` byte-compares, goes stale on its own and turns CI red with nobody having edited anything.
So the rule is: **a committed table renders only what its own files determine.**

What the live signal says, and on what basis: *possibly stale* is **evidence** — a path under the lead's `cites` changed after it was parked, or vanished outright.
*Re-verify before use* is only a **clock** — the lead carries no citations and has sat past the threshold (`inboxStaleDays`, default 30).
Evidence always wins, so an old lead whose cited files never moved stays *fresh*.
"After it was parked" is compared as commit **instants** whenever git can corroborate the authored `parked` date, so a file changed earlier on the parking day is not evidence against an observation made later that day.

Regenerate with `npm run plan:status`; never hand-edit between the markers.

<!-- INBOX:START -->
| Lead | Parked | Cites | Source |
|---|---|---|---|
| [Barrierefreiheit der neuen Oberfläche ist nicht automatisch geprüft](./barrierefreiheit-ungeprueft.md) | 2026-12-06 | 2 | Beobachtung beim Planen nach PR 1 |
| [Planungswerkzeug im Repo ist älter als das installierte Plugin](./planungswerkzeug-veraltet.md) | 2026-12-06 | 3 | Ausgabe von npm run plan:doctor am 2026-12-06 |
| [Skill nennt WebFetch, die Webseite bietet nur die Websuche](./skill-nennt-webfetch.md) | 2026-12-06 | 2 | PR 1, Abschnitt Offen |
<!-- INBOX:END -->
