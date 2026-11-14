# Deferred — parked items

Generated register of every item parked under `docs/deferred/`.
A **deferred item** is work that was fully scoped and then deliberately not scheduled: it has acceptance criteria, files in scope and a branch name, and somebody decided *not now*.
Its tickets carry `status: deferred` — **non-terminal**, because the work is not finished, and **not schedulable**, because nobody may pick it up.

This is a different thing from a **lead** (`docs/inbox/`), and the two must not blur.
A lead waits because nobody knows how big it is, carries no `status`, and leaves only by being researched (`/to-spec`).
A deferred item waits because somebody decided, carries the ordinary ticket format unchanged, and leaves only by a scheduling decision.
`deferred/` is on the **lifecycle axis**, beside `open/` and `done/`; `inbox/` is before that axis entirely.

An item moves here whole, exactly as it moves to `done/`, and it leaves the same way:

- **`open/ → deferred/`** when the decision is *not now* — every non-terminal ticket flips to `deferred` in the same change;
- **`deferred/ → open/`** on revival — they flip back to `open`;
- **`deferred/ → done/`** when the item is finished or formally abandoned, once every ticket is terminal.

`npm run plan:status -- --check` is the backstop for all three, the way it already is for `open/ ↔ done/`.
A `deferred/` item must hold at least one `deferred` ticket and no `open` / `in-progress` / `blocked` one, and a `deferred` ticket may not sit in `open/` or `done/` — status and bucket cannot disagree.
`done` and `dropped` tickets may sit alongside the parked ones, because a feature half-built and then parked is a real and expected shape.

## Where the staleness signal is — it is not in this table

This table is a **register of what is parked**, not a report on it: every column is a function of the item's own ticket files.
The parked date, age and staleness are **live**, printed on demand:

```bash
npm run plan:status -- --deferred   # parked date + age + signal per deferred ticket; writes nothing
```

The conductor prints the same report on every board read.

They are deliberately not committed here.
Their inputs are the wall clock and the histories of each ticket's **cited** files — none of which is a file whose change regenerates this table.
A value like that, written into a file `plan:status -- --check` byte-compares, goes stale on its own and turns CI red with nobody having edited anything.
So the rule is: **a committed table renders only what its own files determine.**
`Last updated` left this table for the same reason: a commit date is not determined by the ticket file's content, since a squash merge or a rebase rewrites it.

The signal itself is the inbox's, unchanged — one classifier, one threshold (`inboxStaleDays`, default 30), one vocabulary, so a reader learns it once.
*possibly stale* is **evidence** — a path under the ticket's `cites` changed after it was deferred, or vanished outright.
*re-verify before use* is only a **clock** — the ticket carries no citations and has sat past the threshold.
A deferred ticket carries no `parked:` field and should not grow one: the date is derived from git, as the date its status last became `deferred`, and the report marks it `~` and names `updated` as its source whenever no commit could corroborate that.

Give a deferred ticket a `cites:` list of the repo-relative paths its claims rest on.
It is **recommended, never required** — but without it the only signal the ticket can ever get is its own age, which is the weakest one there is.

Regenerate with `npm run plan:status`; never hand-edit between the markers.

<!-- TICKETS:START -->
_No items deferred._
<!-- TICKETS:END -->
