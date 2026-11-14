# Ticket size — the scale

Reference for `docs/CLAUDE.md`.
Read this when you write a ticket's `size`, judge whether a ticket is too big to run, or compare an estimate with what landed.
The convention names the field (`docs/CLAUDE.md` › *Ticket format*); this file states the scale, its marks, work areas, and the switch.
It is the scale's one prose home: skills, runbooks and templates cite it and never restate its numbers.

A ticket carries `size: S | M | L`, an estimate of the work behind it.
Size is the second axis next to the review class: the class decides how much review a ticket gets, the size decides whether it may run yet at all.

## What the scale measures, and what it does not

The scale estimates **reviewability**: whether one reviewer can still read the ticket's diff seriously.
Every mark below is read that way, and the expected diff decides because the diff is what the reviewer reads.
It does **not** predict whether a ticket fits an agent's context: a small diff can take a long, context-heavy run to find, and a large mechanical one can take a short run.
Executability is not estimated here, it is measured: the measured-context line of the PR's review plan (`gecko-dev-automation:lean-ticket` › *The review plan*) records what the ticket's run actually consumed.
That changes nothing about `L`: an `L` is never ready and is split first, whatever a run might have fit.

## The three values

| `size` | Meaning | Consequence |
|---|---|---|
| `S` | small: few acceptance criteria, one work area, a short diff | runs |
| `M` | medium: more criteria, one or two work areas, a diff one reviewer can still read seriously | runs |
| `L` | anything above `M`, or more than two separate work areas | **split first, then run** |

`S` and `M` run identically.
There is no reward for the smaller letter: size never picks the executor or the review depth, and the only consequence of a value is that an `L` does not run.

An `L` is never ready.
The board's one readiness predicate makes it false, exactly as an unresolved blocker does, so candidate discovery, wave selection and the overlap gate exclude an `L` without a rule of their own (`_conventions/generator.md` › *Ticket size*).
The way out of `L` is a Plan move: the ticket goes back to the decomposer and is cut into `S` and `M` slices, and a human decides where the cut falls.
`L` is not a status: the ticket is open, scoped and unblocked, it is only too big to dispatch.

## The marks, read together

Each of `S` and `M` has three marks: a number of acceptance criteria, a number of work areas, and an expected diff in lines.
The marks are indicators read together, not a conjunction that must hold all at once.
When they disagree, the **expected diff decides**.
The criteria count is the cheap signal: it makes the author look at the diff estimate again, it does not overrule it.
A ticket with many narrowly-cut criteria and a small diff is not `L` because of its count.

The numbers for the criteria and diff marks live in the automation config and are never restated outside this file (*Where the numbers live* below).

## Work areas

A **work area** is one coherent region of the codebase that could land on its own: a module and its tests, one script, one skill, one convention document and its template twin.
Two changes are in the same work area when neither makes sense without the other; they are in separate ones when either could be reviewed and merged first.
`S` touches one work area, `M` one or two, and more than two is `L` whatever the other marks say.

The work-area mark is prose only.
Nothing can count work areas mechanically, so no number for it exists in config or anywhere else; the author judges it, and the reviewer of the breakdown checks that judgment.

## When the estimate is written, and that it stays

The estimate is written **before execution**, by whoever authors the ticket.
In practice that is the decomposer, which sets a size on every slice it writes and shows the sizes in the breakdown the human approves; it never writes an `L`, it cuts that slice further first.

The estimate is **never rewritten** afterwards.
Once the ticket has run, its `size` is history: it is not corrected to match what landed.
That is what makes it worth reading back: the executor states the estimate next to the actual diff in the PR's review plan, and past estimates read against past diffs are how the scale gets recalibrated.
The measured-context lines read against the declared sizes are part of that recalibration too: they show where a size the scale allowed was costly to execute, and they set no number of their own.

## Where the numbers live

The numbers are a property of the codebase, not of the plugin, so they are configuration.
They live in `.claude/automation.config.json` › `ticketSize.marks`, one `criteria` and one `diffLines` per value:

```json
"ticketSize": {
  "enabled": true,
  "marks": {
    "S": { "criteria": 3, "diffLines": 150 },
    "M": { "criteria": 5, "diffLines": 500 }
  }
}
```

Those are the shipped defaults, named here once.
A block that switches the axis on without `marks` gets them.
`L` has no marks of its own: it is everything above `M`.

## The opt-in switch

The axis is opt-in per repo, through `ticketSize.enabled`.
The switch governs exactly one thing: whether the field is **mandatory**.

- With `enabled: true`, a feature ticket with `status: open` or `status: blocked` and no `size` fails validation.
  Those two statuses are what "ahead of execution" means; `in-progress`, `deferred`, `done` and `dropped` tickets are never asked for one, and a loose item never requires the field.
- With the block absent, or `enabled` anything but `true`, a missing `size` is fine everywhere.

The switch never changes what a written value means.
In every repo, opted in or not, a value outside `S`, `M`, `L` is a validation error, and an `L` is not ready.
A lead never carries `size`: it is unscoped by definition, so an estimate has nothing to measure, and a lead carrying `size` fails validation by name (`_conventions/generator.md` › *Ticket size*).

The rules as the generator enforces them are in `_conventions/generator.md` › *Ticket size*.
