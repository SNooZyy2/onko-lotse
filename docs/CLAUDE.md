# `docs/` — the planning convention (the rule)

This file auto-loads for any agent working under `docs/`.
It is the **single source of truth** for how work is planned and tracked in this repo; root `CLAUDE.md` points here.
New items are expected to conform by construction — the generator exits non-zero when they do not, and every rule below is one it enforces.

**Detail lives next door, in `docs/_conventions/`.** This file carries what applies while you author; open a reference when its subject is what you are doing:

| Read | When |
|---|---|
| `_conventions/inbox.md` | authoring, reading or researching a **lead** — the closed schema and the staleness signal |
| `_conventions/findings.md` | recording, reading or moving a **finding** — the layout, the closed schema, the redeem values, and the old shapes still read |
| `_conventions/generator.md` | changing what `plan:status` renders, adding a generated column, or diagnosing a validation failure |
| `_conventions/execution.md` | picking an execution mode, launching a **wave**, or writing a path pattern |
| `_conventions/review-policy.md` | deciding **how much review** a change must receive — the sensitivity classes, the per-class floor, the exits, mid-run reclassification |
| `_conventions/ticket-size.md` | writing a ticket's **`size`**, or judging whether a ticket is too big to run — the scale, its marks, work areas, the opt-in switch |
| `_conventions/verification.md` | stating a PR's **verdict**, writing or maintaining a verification recipe, recording **evidence**, or configuring the `verification` block |

## TL;DR

- **Lifecycle is the top folder:** `open/` is the live working set, `done/` is the archive, `deferred/` is scoped work deliberately not scheduled.
- **`inbox/` is *before* the lifecycle, not a fourth bucket:** it holds **leads** — observations parked for research, never schedulable.
- **Grouping is optional nesting:** a subdirectory under a bucket is a **feature** of numbered tickets; a loose `*.md` directly under a bucket is a **standalone item**.
- Each ticket is `NN-slug.md` with **YAML frontmatter** carrying all structured metadata; the prose below it is the spec.
- `status` in frontmatter is the **single source of truth** — there is no per-ticket folder move.
- The whole item moves `open/ → done/` **once**, when every ticket in it is terminal — and `open/ → deferred/` (and back) the same whole-item way.
- README boards and dashboards are **generated** (`npm run plan:status`) — never hand-edited.
- To start: copy a skeleton from `_templates/`.

## Folder layout

```
docs/
  CLAUDE.md              # this rule
  _conventions/          # reference detail this file points at
  _templates/
    _note.md             # skeleton for a loose (standalone) item
    _lead.md             # skeleton for a lead (a parked, unscoped observation)
    _finding.md          # skeleton for a finding (noticed out of scope while executing a ticket)
    feature/README.md    # skeleton for a multi-ticket feature
    feature/_ticket.md   # skeleton for one ticket
    feature/design/PRD.md # skeleton for the feature's PRD
  inbox/                 # BEFORE the lifecycle — parked leads, not a bucket
    README.md            # generated index of leads
    <lead>.md            # a lead; flat, no status, no ticket number
  open/                  # live working set
    README.md            # generated board of ACTIVE items
    <feature>/README.md  # generated per-feature dashboard
    <feature>/NN-slug.md # tickets; status in frontmatter
    <feature>/findings/  # findings, one file each; findings/done/ is their archive
    <feature>/evidence/NN/ # ticket NN's committed verification evidence (_conventions/verification.md)
    <loose>.md           # standalone item — no ticket number required
  deferred/              # scoped, decided "not now" — on the lifecycle axis, never scheduled
    README.md            # generated register of parked items
    <feature>/           # an ordinary item whose tickets carry `status: deferred`
    <loose>.md
  done/                  # archive
    README.md            # generated archive index
    <feature>/           # finished feature, flat (NO inner done/)
    <loose>.md
```

Anything prefixed `_` — folders **and** `*.md` files — is ignored by the generator (that is how `_templates/` and `_conventions/` stay out of the boards).

### Two independent axes

Lifecycle and grouping are **orthogonal**.
Lifecycle is *only* the top folder (`open/`, `deferred/`, `done/`).
Grouping is *only* whether an item is a folder (a feature) or a loose file (a standalone note).
A feature under `open/` is flat: all its tickets sit directly in `open/<feature>/` as `NN-slug.md`, regardless of each ticket's status.
There is no inner `open/` or `done/` folder inside a feature — that per-ticket move is gone.

`deferred/` **is** on the lifecycle axis.
Say that plainly, because it and `inbox/` arrived together and will otherwise be read as the same kind of thing: a deferred item has entered the lifecycle, carries a `status`, and moves as a whole item exactly as an archived one does — it is simply not scheduled.

`inbox/` is on **neither** axis.
It sits beside the three buckets on disk, which invites the wrong reading, so state it plainly: **the lifecycle is `open ↔ deferred ↔ done`, and the inbox is before all of it.**
Nothing in `inbox/` has entered the lifecycle yet, so nothing in it has a `status` to move.

## Item kinds

**Feature (a subdirectory).**
Holds flat `NN-slug.md` tickets plus its own `README.md` dashboard.
Keeps ticket numbering, `blocked_by` dependencies, and wave/overlap eligibility.
Only the `NN-slug.md` files directly inside it are tickets; any other file it carries (e.g. `design/PRD.md`) is left untouched by the generator.

**Its findings folder (`<feature>/findings/`).**
What an executor noticed out of scope while working a ticket is recorded there as one file per finding, named after that ticket (`NN-slug.md`), with `findings/done/` as the archive.
A finding has a closed frontmatter schema the generator enforces — `title`, `origin`, `found`, `redeem`, a non-empty `cites`, and `receiver` only with `redeem: ticket` — and the feature is the folder, never a field.
The folder is `findings/`, never `deferred/`, so one word does not mean two things; it is not a ticket source, and no tool counts its files as tickets.
A finding on a loose item has no folder to live in: it is a lead with a non-empty `cites`.
The old shapes — the bold-line head, and the append-only `deferred-items.md` this replaces — are read with a warning, never rejected.
Schema, redeem values and exit criterion: `_conventions/findings.md`.

**Loose item (a standalone `*.md`).**
A single file directly under a bucket (`open/`, `deferred/`, `done/`) for a one-off note or task that does not warrant a folder.
No `ticket:` number is required and `blocked_by` is meaningless.
Its lifecycle is the bucket it lives in; if it also carries a `status`, that status must agree with the bucket.

**Deferred item (a feature or a loose note under `deferred/`).**
Not a fourth kind — it is a feature or a loose item in the ordinary format, sitting in the parked bucket with `status: deferred` on its non-terminal tickets.
Nothing about the ticket format changes: acceptance criteria, files in scope and `branch:` all stay, because the item **is** scoped — that is what distinguishes it from a lead.
It is worth being precise about that distinction, since the two are the only places work waits:

| | Lead (`inbox/`) | Deferred item (`deferred/`) |
|---|---|---|
| Scoped? | No — that is why it is parked | Yes — fully researched, acceptance criteria and all |
| Has a `status`? | No; it is pre-lifecycle | Yes: `deferred` |
| Format | Closed minimal schema, ticket fields **rejected** | The ordinary ticket format, unchanged |
| Next step | Research (`/to-spec`) | A scheduling decision |
| Why it waits | Nobody knows how big it is | Somebody decided not now |

A deferred ticket should carry a `cites:` list of the repo-relative paths its claims rest on — **recommended, never required**, and accepted on any ticket in any bucket.
Without it the only staleness signal a parked ticket can ever get is its own age, which is the weakest one there is.
The bucket's invariants, its three moves and its live report are below; the signal's vocabulary is `_conventions/inbox.md`, shared verbatim.

**Lead (a flat `*.md` under `inbox/`).**
An observation worth keeping that is not yet worth scheduling — the third kind, and the only one outside the lifecycle.
A lead has no `status`, no ticket number, no branch, no dependencies, and no place on the open board, because none of those are known until someone researches it.
Those five keys are **forbidden**, not merely optional: a lead carrying one fails validation by name, because if it is scoped enough to name a branch it belongs in `open/`.
Leads are flat files only: grouping is a scoping decision, and a lead is by definition unscoped.
A lead is never proposed as ready work, never waved, never dispatched — **visible, never schedulable** — and leaves the inbox only by being promoted via `/to-spec` or dropped.
Format, the staleness signal and the two exits: `_conventions/inbox.md`.

## Ticket format

Frontmatter first, then the human heading and the spec body:

```yaml
---
ticket: 04                                   # integer; zero-padded in the filename (04-slug.md)
title: csv report export                     # short, no ticket number
status: open                                 # see status model below
created: 2026-06-22                          # date authored, static (backfill = first git-commit date)
type: AFK                                    # AFK = agent-executable · HUMAN = needs a person
size: M                                      # S | M | L estimate, written before execution; L splits first (_conventions/ticket-size.md)
branch: "feat(csv): #04 csv report export"   # branch/commit naming
blocked_by: [03]                             # ticket numbers this depends on; [] if none
---
```

```
# Ticket 04: csv report export

## Parent
## What to build
## Files in scope
## Acceptance criteria
### Runtime acceptance criteria   (the ones that need the running app)
## Validation        (AI-validatable vs Human-validatable)
## Blocked by
```

Keep the `# Ticket NN:` heading for humans even though `ticket`/`title` are in frontmatter.
*Runtime acceptance criteria* is a `###` subsection of *Acceptance criteria*, so its boxes count toward the size marks like every other criterion; what drives them and what verdict they yield: `_conventions/verification.md`.
`branch`, `type`, and `blocked_by` live **only** in frontmatter — not as bold-line prose.
`size` is the ticket's size estimate, `S`, `M` or `L`: an `L` is never ready and is split before it runs, and the field is mandatory only where the repo switched the axis on.
What each value means, the marks behind it and the switch: `_conventions/ticket-size.md`.
There is no `updated:` key: the generator derives it from git and shows it only on the live surfaces (`plan:status -- --json`, `-- --deferred`), never in a committed table (`_conventions/generator.md` → *Dates*).
Start from `_templates/feature/_ticket.md`.

## Status model

`status` is the single source of truth for a ticket's state.
It is one of six values, and each carries **two** independent properties:

| `status` | Icon | Terminal? | Schedulable? | Meaning |
|----------|------|-----------|--------------|---------|
| `open` | 🟢 | no | yes | not started |
| `in-progress` | 🟡 | no | yes | being worked |
| `blocked` | 🔴 | no | yes, once `blocked_by` clears | waiting on `blocked_by` (must be non-empty) |
| `deferred` | 🔵 | no | **no** | scoped, and deliberately not now — lives in `deferred/` |
| `done` | ✅ | yes | — | completed / merged |
| `dropped` | ⚪ | yes | — | wontfix / duplicate / superseded (add a one-line `reason:` if useful) |

`deferred` is the first status that is non-terminal **and** not schedulable, so both columns exist rather than one.
Everything written before it read "non-terminal" as "eligible work", because until then the two coincided; they no longer do.
A `deferred` ticket is never a candidate, never wave material, never dispatched — candidate discovery and `plan:overlap` scan `open/` and the schedulable statuses only.

**Derived readiness — what the boards show for `open`, which is not a seventh status.**
The generator splits every `open` ticket three ways, from its `blocked_by` and `size`, on every run:

- **ready** — every `blocked_by` id is `done` or `dropped` (a dropped blocker will never land, so it counts as met), and the ticket is not `L`;
- **waiting** — at least one `blocked_by` id is not terminal; this wins over size;
- **to split** — every blocker is met, but the ticket is `size: L` (`_conventions/ticket-size.md`).

A feature's board row counts those three in place of one `open` (`4 ready · 3 waiting · 1 done`), and its dashboard marks a non-ready open row `🟢 open (waiting)` or `🟢 open (to split)`; every other status keeps its own count and cell.
None of the three is stored: there is no frontmatter field for it, because a stored flag goes stale the moment a blocker flips, and `status: waiting` is rejected like any unknown status.
**`blocked` and `waiting` are not duplicates.**
`blocked` is a status a human sets explicitly, and the generator still requires it to name a same-feature blocker in `blocked_by`.
`waiting` is derived by the generator for a ticket left `open` whose `blocked_by` is not yet met; nobody writes it, and it clears by itself when the blocker finishes.
So when a ticket simply depends on an earlier one, leave it `open` with that id in `blocked_by` and let the board show it as waiting.
Loose items carry no `blocked_by`, so they are never waiting, and `done/` items are all terminal, so the archive index is unaffected.
The rule is the generator's `isReady` predicate, the same one the conductor's candidate filter reads through `plan:status -- --json` (`_conventions/generator.md` → *Live surfaces*).

Per-ticket invariants the generator enforces (**non-zero exit** on any violation):

- every required frontmatter field is present;
- `status` is one of the six recognized values;
- `status: blocked` requires a non-empty `blocked_by`;
- every id in `blocked_by` resolves to a ticket in the same feature;
- with a `verification` block that is not a legacy block (`_conventions/verification.md` › *The `verification` block*), a schedulable `AFK` ticket in `open/`, created on or after `criteriaRequiredFrom`, whose files in scope match `runtimePaths`, carries `### Runtime acceptance criteria` in one of its two legal shapes (`_conventions/verification.md` › *Who runs it, and when*; the rule's detail: `_conventions/generator.md` → *Runtime acceptance criteria*);
- the ticket **body** carries no tool-call residue — a file truncated mid-transcript reads as authoritative and nothing else notices (`_conventions/generator.md` → *Tool-call residue*; the same rule covers loose items and leads).

**Item-level lifecycle invariant (the folder move happens once, per whole item):**

- a **`done/`** item may contain **only terminal** tickets — a non-terminal (`open`/`in-progress`/`blocked`) ticket inside a `done/` feature is an error;
- an **`open/`** item **must** contain at least one schedulable ticket — an `open/` feature whose every ticket is terminal is an error, it should have been archived;
- a **`deferred/`** item **must** contain at least one `deferred` ticket — otherwise it is not deferred, and belongs in `open/` or `done/`;
- a **`deferred/`** item may contain **no** `open` / `in-progress` / `blocked` ticket — active work is not deferred work;
- `done` / `dropped` tickets **are** allowed alongside deferred ones: a feature half-built and then parked is a real and expected shape;
- symmetrically, a **`deferred`** ticket may not sit in `open/` or `done/` — status and bucket cannot disagree.

So flipping a ticket to `done` does **not** move any file.
Only when the last non-terminal ticket in a feature becomes terminal does the **whole feature** move `open/<feature>/ → done/<feature>/` (a loose note moves the same way).
The generator (`plan:status --check`) is the backstop for both directions.

**Deferring, reviving, and finishing a parked item — the same whole-item move, three directions:**

- **`open/ → deferred/`** when the decision is *not now*: `git mv` the whole item and flip every non-terminal ticket to `deferred` in the same change;
- **`deferred/ → open/`** on revival: `git mv` it back and flip those tickets to `open`;
- **`deferred/ → done/`** when the item is finished or formally abandoned, once every ticket is terminal.

Each direction is one change, never a per-ticket drip, and `plan:status --check` is the backstop for all three exactly as it is for `open/ ↔ done/`.

## Adding work

**A feature.**

1. `cp -r docs/_templates/feature docs/open/<feature>` and rename.
2. Fill the README overview and pick an execution mode (below).
3. Add tickets as `open/<feature>/NN-slug.md` from `_templates/feature/_ticket.md`.
4. `npm run plan:status` to render the dashboards.

**A loose item.**

1. `cp docs/_templates/_note.md docs/open/<slug>.md` and rename.
2. Fill it in and `npm run plan:status`.

When every ticket in a feature (or a loose note) is terminal, `git mv` the whole item into `done/` and regenerate.

**Deferring an item** (it is scoped and correct, and the answer is *not now*).

1. `git mv docs/open/<item> docs/deferred/<item>`.
2. Flip every non-terminal ticket in it to `status: deferred` in the same change.
3. Add or refresh each deferred ticket's `cites:` list — recommended, and the only way it gets a signal stronger than its age.
4. `npm run plan:status` to render the register; `npm run plan:status -- --deferred` to read the live parked/staleness report.

Reviving is the same move backwards, with the tickets flipped to `open`.

**A lead** (you noticed something out of scope and it is not yet worth scheduling).

1. `cp docs/_templates/_lead.md docs/inbox/<slug>.md` and rename.
2. Fill in `title` / `parked` / `source`, list the paths your claims rest on under `cites`, and write the body.
3. `npm run plan:status` to render the inbox index; `npm run plan:status -- --inbox` to read the live staleness report.

Do not give it a status, a number, or a branch — if you can name a branch, it is a ticket, not a lead.

## Tickets & PRs

- **One PR per ticket.** Each ticket gets its own branch and PR.
- Read the ticket before coding — it has the exact files, changes, and acceptance criteria.
- **Branch / commit naming:** the frontmatter `branch:` value. Format `type(scope): #NN description`, where NN = the ticket's number, zero-padded (`#04`) — never a GitHub Issue number.

### Execution modes (pick once per feature, before starting)

- **Merge-gated (default):** one ticket at a time, in `blocked_by` order; the next starts only after merge. Required for a hard-sensitive ticket, which is never waved (`_conventions/review-policy.md`).
- **Stacked (opt-in):** branch ticket N+1 off ticket N's head and merge bottom-up; for mechanical multi-ticket work.
- **Wave (opt-in):** dependency-free tickets with **provably disjoint** Files-in-scope run in parallel worktrees, gated by `npm run plan:overlap -- <feature>`, max 3, integrated by the `merge-coordinator` skill.
- In every mode: an execution run never merges its own PRs.
- **Version files are never in scope.** A plugin repo's version manifests (here `.claude-plugin/plugin.json`, `package.json`, and the release ref in `.claude-plugin/marketplace.json`) are not a ticket's write and never appear in a Files-in-scope table.
  The bump belongs to the **PR that lands on the main branch**: the ticket PR in merge-gated and stacked mode, the one integration PR in wave mode.
  This keeps `plan:overlap` truthful — it compares what tickets write, and a shared bump is not that.

What each mode requires in full — the wave gate, semantic-conflict handling, and the authoritative path-pattern dialect — is in `_conventions/execution.md`.
Read it before launching a wave.

### After completing a ticket

1. **Verify** — every AI-validatable acceptance criterion, plus this repo's validation gate, run as `npm run plan:gate`: it runs the gate the `gate` key of `.claude/automation.config.json` defines, never typed by hand (`npm run plan:doctor` confirms the gate names only scripts `package.json` defines).
2. **Review before PR** — through the executor for the ticket's shape, which owns how much review runs and how: `lean-ticket` for a single code ticket with runtime behavior (`${CLAUDE_PLUGIN_ROOT}/skills/lean-ticket/`), `direct-ticket` for one with none (`${CLAUDE_PLUGIN_ROOT}/skills/direct-ticket/`), and `execute-tickets` for a multi-ticket run that needs a mode (`${CLAUDE_PLUGIN_ROOT}/skills/execute-tickets/`).
   The ticket's class sets the review floor every executor arms first and never undercuts (`_conventions/review-policy.md`).
   Only on an empty floor may an unmistakably trivial change skip review, through `direct-ticket`'s lightweight mode.
3. **Update plan files in the same PR** — set the ticket's `status: done` and tick the acceptance boxes (the file stays in place — do NOT move it per-ticket). If this was the last non-terminal ticket, `git mv` the whole feature `open/<feature>/ → done/<feature>/`. Then run `npm run plan:status` to refresh the boards and dashboards (**don't hand-edit the tables**), plus any directory `CLAUDE.md` whose documented behavior the change alters.
4. **Open the PR** with a Validation section: AI-validatable steps executed with evidence, human-validatable steps listed for the reviewer.
   If the base moved while you worked — the PR shows a conflict, or the branch is behind — refresh it with `npm run plan:sync`, re-run the gate, and push.
   Never hand-resolve a conflict inside a generated table, and never `git fetch` / `rebase` by hand in a worktree (`_conventions/generator.md` → *Concurrent PRs and `plan:sync`*).
5. Close the GitHub Issue *if the ticket has one*. If the repo mirrors tickets to an external tracker, **mirror only after merge**. Never part of an execution run.
