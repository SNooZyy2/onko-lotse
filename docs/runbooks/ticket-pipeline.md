# Runbook: the ticket-execution pipeline — conductor & the three executors

**Purpose:** the map of *how a planning ticket becomes an opened PR* — the front-door
`conductor` skill, the executor-choice decision, and the three executors it routes to
(`/direct-ticket`, `/lean-ticket` and `/execute-tickets`).
This is the "what runs the work" runbook; the "how parallel work stays safe" side lives in
**[parallel-ticket-execution.md](./parallel-ticket-execution.md)**, and the ticket format
itself is owned by **[CLAUDE.md](../CLAUDE.md)**.

> Language note: English, to match `docs/CLAUDE.md` and the other pipeline-facing
> runbooks.

## The stations at a glance

| Station | Invoke | Role |
|---|---|---|
| **conductor** | `/conductor` | Front door: reads the board, pins the phase, routes to plan / execute / land / clean-up. Runs the safe handoffs itself; stops for the human at the merge to `main` and at intent. |
| **direct-ticket** | `/direct-ticket` | The executor for a unit of work with **no runtime behavior** — prose, docs, a skill or agent definition, consequential config, a mechanical refactor: implement in place → classify and arm the floor for the class → one reviewer (with the security section when the floor names it) → the specialist on the final diff when the floor names it → scaled gate → PR carrying the review plan. 0–2 agent dispatches, per the floor. |
| **lean-ticket** | `/lean-ticket` | The executor for **one code ticket with real runtime behavior**, whatever its class: it runs the spine and arms that class's floor around it. |
| **execute-tickets** | `/execute-tickets` | The executor for a **multi-ticket run that needs a mode** — merge-gated, stacked, or a wave. Each of its tickets runs the same spine plus catalog. |
| **ticket-executor** | (agent, dispatched by a wave — and by nothing else) | The wave's **isolation shell**: one ticket, one worktree, one PR. It *runs* the mode the wave handed it by loading that executor skill. See **[agents.md](./agents.md)**. |
| **orchestrate-wave** | `/orchestrate-wave` | Runs a parallel wave of `ticket-executor` agents. Covered in **[parallel-ticket-execution.md](./parallel-ticket-execution.md)**. |

Every station shares one hard invariant: **no executor ever merges its own PR.** They end at
a green, landable PR; the merge to `main` is always the human's call.

## conductor — the front door

`/conductor` is the one door for the whole flow.
It is an **operator**, not just an advisor: it runs the safe, reversible, mechanical handoffs
itself (board scans, `plan:overlap`, invoking the target skill, recycling a worktree whose PR
is already merged, archiving a finished feature) and **stops for the human** at the
consequential gates (the merge to `main`, anything touching a sensitive path, and authoring
intent — *what* to build).

Every invocation is the same three beats:

1. **Read the board** (silent, cheap) — `git worktree list`, `gh pr list`, the planning
   portfolio — and summarize the state in ~2 lines before asking anything.
2. **Pin the phase** — one small question, with the state-implied option marked
   **(Recommended)**. The five phases are *plan / execute / land / clean-up / just show
   status*.
3. **Drill down + hand off** — 1–2 narrow questions, then run the station or hand the gate to
   the human.

It reads `.claude/automation.config.json` at the **start of every invocation** so it never
hard-codes one repo's paths — see **[repo-wiring.md](./repo-wiring.md)** for that config.
Its unique capability is **candidate discovery**: scanning the whole portfolio for AFK-ready
open tickets and *proposing* the safest, largest unit of work, rather than making the human
name tickets.

## Executor choice — route on the unit of work

The three executors split on the **shape** of the unit of work, and on nothing else:

| The unit of work is… | Executor |
|---|---|
| Work with **no runtime behavior**: prose, docs, a skill or agent definition, consequential config, a mechanical refactor | `/direct-ticket` |
| **One code ticket with real runtime behavior**, whatever its class | `/lean-ticket` |
| A **multi-ticket run that needs a mode** — merge-gated, stacked, or a wave | `/execute-tickets` |

Trigger on that shape, not on the work's importance and not on its sensitivity. A row that
named a class would be a defect: how deeply a diff is reviewed is decided *inside* whichever
executor runs it, by the floor its class mandates, and never by sending the ticket to a
different executor. A trivial-looking credit-math tweak is one code ticket and runs in
`/lean-ticket` — it just arms a heavier floor there.

The cost calibration that shaped the spine — what the fixed pipeline spent on a small fix, and
what the spine reaches the same two defenses for — is stated once in `lean-ticket` › *The spine
- a closed list, described once*. Read the numbers there; this runbook carries no copy of them.

The one shape table lives in `agents/ticket-executor.md` › *The mode table - shapes only*, and
`skills/conductor/SKILL.md` › *Executor choice* routes on it. This section describes that
routing; it does not define a second one.

### One layer, not two — how the conductor invokes them

All three are **skills**, and the conductor loads whichever one it picked with the **Skill
tool, in its own context**. It never wraps a single ticket in an Agent call.

The Skill tool costs the skill's text and starts no new agent; the Agent tool costs a whole
fresh context, which then re-reads the ticket, the config, and the runbooks the conductor had
already read. That price is only worth paying for **isolation** or **parallelism** — which is
exactly what a wave buys and a single ticket does not. So `ticket-executor` is dispatched by
`orchestrate-wave` and by nothing else.

The full rule, and the layer diagram it replaced, live in
**[dispatch-discipline.md](./dispatch-discipline.md)**.

### Sensitivity and wave eligibility come from one place

What makes a ticket hard- or soft-sensitive, and whether it may run in a wave, are both
answers of the effective review policy — the `reviewPolicy` block in
`.claude/automation.config.json` plus **`docs/_conventions/review-policy.md`** (its *Wave
eligibility* section derives the wave answer from the class). This runbook defines neither.
The class decides the floor the executor arms and whether the ticket is wave-eligible; it never
decides which executor runs the ticket.

## `/lean-ticket` — the single-code-ticket executor

`/lean-ticket` orchestrates exactly one code ticket with real runtime behavior, whatever the
review policy classifies it as.
The orchestrator never writes product code; it routes context, judges reports, runs the gate,
and opens one PR it never merges.

What it runs is described once in the skill, and this runbook cites it rather than copying it:

- **The spine** — the closed list every code ticket runs, in order and never shortened:
  `lean-ticket` › *The spine - a closed list, described once*.
  In a repo with a `verification` block it includes the verification step: review, gate,
  verification, faithfulness self-check, the recipe run once per tree by the orchestrator
  (`lean-ticket` › *The verification step*); without a block the spine is unchanged.
- **The floor** — the class's mandatory review, read from the effective policy and armed before
  any judgment is exercised, with each floor name mapped to exactly one action:
  `lean-ticket` › *Step 0 - Classify and arm*.
  Both single-ticket executors arm it, `/direct-ticket` as much as `/lean-ticket`, and the
  mapping lives in `lean-ticket` and nowhere else.
- **The catalog** — the stations that may be armed *around* the spine, by a floor entry or by a
  named risk written into the review plan, and by nothing else: `lean-ticket` › *The catalog*.

The load-bearing part is the spine's one independent adversarial review: a fresh `code-review`
agent that is *not* given the implementer's report and verifies everything from the diff — it
reads code before any claims, which is the whole point (see **[agents.md](./agents.md)**).
The security lens adds **no** dispatch; it is a section of that one reviewer's checklist, armed
by the floor or not.

A diff that turns out more sensitive than its ticket claimed does not change executor.
The policy's mid-run reclassification rule applies instead
(**`docs/_conventions/review-policy.md`**): in a single run the executor re-arms the
now-required floor in place, and inside a wave the ticket stops as `BLOCKED` and the
orchestrator is told.

## `/execute-tickets` — the multi-ticket pipeline

`/execute-tickets` is the executor whose unit of work is a **run of several tickets**, and what
it adds is only what that shape adds: the modes below, their per-ticket base handling, and an
optional convention scout whose brief several tickets reuse.
It is a pure **orchestrator**: it never edits code, only dispatches subagents (templates in
`prompts/`), judges their evidence-bearing reports, and gates transitions.

**Mode selection** (once per run; default **merge-gated**):

- **Merge-gated** — execute one ticket, open its PR, STOP. The next ticket starts in a future
  run after merge.
- **Stacked** — ticket N+1 branches off N's head; never stack across a hard-sensitive ticket
  (per the review policy).
- **Wave** — parallel, provably-disjoint tickets only, max 3 concurrent, each pipeline whole
  in its own worktree; integration via the `merge-coordinator` skill. See
  **[parallel-ticket-execution.md](./parallel-ticket-execution.md)**.

**Per ticket, it runs the same spine plus catalog** the single-ticket executor describes —
`lean-ticket` › *The spine - a closed list, described once*, that ticket's class floor armed as
`lean-ticket` › *Step 0 - Classify and arm* maps it, and whatever `lean-ticket` › *The catalog*
allows above the floor against a named risk.
This pipeline has no fixed stage list of its own and carries no copy of those lists: which
stations a ticket gets is that ticket's floor plus that ticket's named risks, so two tickets in
one run may legitimately run at different depths.

What the mode contributes is the **base**: merge-gated branches every ticket from `prBase`,
stacked branches ticket N+1 off ticket N's head, and a wave branches each ticket from `prBase`
inside its own worktree.
The gate stays the orchestrator's single run per ticket
([gate-discipline.md](./gate-discipline.md)), and the convention's after-completion steps travel
in the same PR (frontmatter `status` flip — no per-ticket move — then, only when it is the
feature's last non-terminal ticket, a one-time `git mv` of the whole feature `open/`→`done/`,
plus `npm run plan:status`), which opens with the Validation section split AI- vs
human-validatable.
A single-ticket branch whose base moved is brought up to date with `npm run plan:sync`, never by hand: it merges the base and regenerates the dashboards, so a conflict confined to generated tables does not reach a human ([plan-scripts.md](./plan-scripts.md)).

**Hard checkpoints — stop and ask the human:** the hard class's mandatory floor — which
stations run and where the human is consulted — is defined in
**`docs/_conventions/review-policy.md`**, not here. The pipeline adds its own non-policy
checkpoints: a new dependency, an architectural deviation, or a ticket that looks wrong
against the codebase.

The **fix-attempt limit is 3 per ticket** across all loops; hit it → mark the ticket BLOCKED
and move on. In every mode, **it never merges a PR** — humans merge.

## `/direct-ticket` — the no-pipeline executor

`/direct-ticket` is for a ticket whose diff has **nothing to get wrong at runtime**: prose,
docs, a skill or agent definition, a mechanical refactor, consequential config. It is the only
executor that implements the change **in its caller's own context**, because there is no
executable logic for a specialist implementer to get right.

It has two modes — a **single review pass** (one reviewer) for work with real substance, and a
**lightweight** path (no reviewer) for the unmistakably trivial — and it picks between them
only when its caller did not already hand one down; the signal table for that pick lives in
the skill itself (`skills/direct-ticket/SKILL.md`).
Before either mode it classifies the ticket and arms the floor for its class — the mapping is
`lean-ticket`'s, the classes are the policy home's (**`docs/_conventions/review-policy.md`**) —
and the lightweight path exists only on an empty floor.

The single review pass is: implement → **one** reviewer (`code-review`) against the acceptance
criteria and the repo conventions → at most **one** fix round → the gate, run once by the
orchestrator and scaled to the change → bookkeeping → PR.

The lesson behind it is not "prose needs no review". The 2026-06-29 dogfood ran the *full*
pipeline on two prose deliverables for ~310k tokens and ~68 minutes to surface value one
review would have surfaced (`orchestrate-wave/gotchas.md`, finding 9). Prose needs **one**
review, not eleven agents.

**It escalates rather than guessing:** if, once the files are open, the change turns out to
need code that can be wrong at runtime, it hands off to `/lean-ticket` — a Skill call, so the
hand-off costs the skill's text and no new context.

## Where this connects

- The wave that dispatches `ticket-executor` agents, freeze-`main`, and the gated merge:
  **[parallel-ticket-execution.md](./parallel-ticket-execution.md)**.
- The four agents these pipelines lean on (including `ticket-executor`, the wave's isolation shell):
  **[agents.md](./agents.md)**.
- Skill vs Agent — when a station may spend a whole new context, and why a single ticket never
  earns a wrapper agent: **[dispatch-discipline.md](./dispatch-discipline.md)**.
- The ticket frontmatter, status model, and after-completion steps:
  **[CLAUDE.md](../CLAUDE.md)**.
- The config that keeps every skill repo-agnostic: **[repo-wiring.md](./repo-wiring.md)**.
- The human-facing overview of the whole system: `docs/automation-overview.html`.
