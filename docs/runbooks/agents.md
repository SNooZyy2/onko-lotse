# Runbook: the four agents — code-review, debugger, security-audit, ticket-executor

**Purpose:** what each of the plugin's four subagents is *for*, the discipline each one
encodes, and when to reach for it.
Three are standalone analysis agents you (or a pipeline) dispatch on demand; the fourth,
`ticket-executor`, is the per-worktree execution unit a wave dispatches — its surrounding flow
is in **[ticket-pipeline.md](./ticket-pipeline.md)** and
**[parallel-ticket-execution.md](./parallel-ticket-execution.md)**.

Agents are invoked via the Agent tool (or by a skill that dispatches them). Their whole value
is a **built-in bias against the easy, wrong answer** — each is prompted to resist a specific
failure mode of a naive reviewer.

## At a glance

| Agent | Model | Discipline | Reach for it when |
|---|---|---|---|
| **code-review** | sonnet | Read code **before** claims — detect contradictions | reviewing a PR/diff, validating an implementation. Also `/lean-ticket`'s Stage-2 reviewer and `/direct-ticket`'s single reviewer. |
| **debugger** | sonnet | ≥3 hypotheses **before** testing — eliminate systematically | a failure, flake, or incident where the cause isn't obvious |
| **security-audit** | opus | Assume bypass until enforcement is proven | it is the `security-audit` **floor station**: the hard class's floor arms it inside whichever executor runs the ticket, before that ticket's PR. Reach for it by hand on RLS/auth/API/tenant-boundary code |
| **ticket-executor** | opus | One ticket → one worktree → one PR; run the mode the wave handed it | dispatched **by a wave and by nothing else**. Its mode table names the three *shapes* of a unit of work, never a class; the class travels down beside the mode as advice — a single ticket outside a wave uses no executor agent at all |

**The `Model` column is load-bearing, and a caller must not override it.**
The Agent tool's `model` parameter wins over an agent definition's `model:` frontmatter, so a
blanket `model: "opus"` at dispatch flattens this table and pays Opus rates for review work
Sonnet does just as well. A consumer repo measured this in August 2026: 81 % of its token spend
sat in subagents, all of them forced to Opus by one line in its `CLAUDE.md`. The inverse switch
is the same mistake mirrored — `CLAUDE_CODE_SUBAGENT_MODEL=sonnet` would drag `security-audit`
down with everything else. Dispatch these four agents with **no** `model` parameter and let the
frontmatter decide. `ticket-executor` is on opus deliberately: on the `/direct-ticket` modes it
implements the change in its own context, so it is an implementer, not just a router.

> Portability caveat: each agent ends with a **Project Context** section written for the
> VisionHub origin (Next.js + Supabase, RLS, `active_tenant_id`, credits in `/api/chat`).
> Treat those as *examples of the kind of context to supply*, not as facts about your repo —
> localize them to your own stack. (The `plugin-hardening` track made the workflow skills and the
> merge-coordinator core config-driven; these per-agent Project Context blocks are still illustrative
> and localized by hand.)

## code-review — the contradiction detector

**The core rule:** always **examine the code first**, form an independent understanding of
what it does, and *only then* read the PR description, commit messages, or comments — so the
claims can't bias the reading.
It then documents **discrepancies** between what it observed and what was claimed.

It systematically checks six dimensions: code vs comments, code vs function name, tests vs
implementation (could the tests pass even if the feature is broken?), types vs runtime, commit
message vs diff, and docs vs behavior.
Output is a structured report ending in a verdict: `CLEAN` / `CONTRADICTIONS FOUND` /
`NEEDS DEEPER INVESTIGATION`.

This is exactly why `/lean-ticket` uses it as the **Stage-2 adversarial reviewer**: it is
handed the diff and the ticket, *not* the implementer's report, and verifies from the code up.

## debugger — hypothesis-driven investigation

**The core rule:** never chase the first guess.
Map the possibility space first — generate **at least three plausible explanations before
testing any** — then rank by simplicity/likelihood and eliminate each with the smallest
possible experiment.

The protocol is **observe → hypothesize → rank → eliminate → verify**, and verification is
against the **source of truth** (the DB, file, or API response actually holds the correct
state), never merely "the error went away".
It explicitly avoids guess-and-check loops, symptom fixes (a try/catch over a null without
understanding *why* it's null), return-value trust, and recency bias.
When the cause is buried in history it reaches for **git forensics** — `git log -p --follow`,
`git log --all --grep`, and `git bisect` to binary-search the breaking commit.

## security-audit — the adversarial auditor

**The core rule:** assume every boundary (auth check, RLS policy, input validation, tenant
isolation) is **bypassable until you have verified the enforcement mechanism yourself**.
It trusts the actual code path, the actual SQL policy, the actual middleware chain — and
explicitly does **not** trust comments, reassuring variable names, happy-path-only tests, or
documentation claims.

It works through adversarial personas — **the Attacker** (entry point → trust boundary →
bypass → escalation) and **the Confused Developer** (which implicit assumption breaks under a
copy-paste refactor?) — against a checklist covering auth/authz, input & data flow, RLS
policies, and tenant boundaries.
Findings are severity-ranked (`CRITICAL`…`LOW`) with a concrete attack path, impact, and
specific fix.

It runs on **opus** because it is the highest-stakes reviewer.
It is the `security-audit` station of the hard class's review **floor**
(**`docs/_conventions/review-policy.md`**), and that floor arms it *inside whichever executor
runs the ticket* — on the final diff, after fixes and before the PR is opened.
A hard-sensitive ticket is therefore never sent to a different executor to reach this station;
the executor it is already in arms it.

## ticket-executor — one ticket, one worktree, one PR

`ticket-executor` is the unit a **wave** dispatches (via the Agent tool with
`isolation: "worktree"`), so it starts in its own git worktree on its own branch and ends at
an opened-but-unmerged PR.

**It exists for the worktree, not for the routing.** A fresh context is worth its price only
when it buys isolation or parallelism, and a wave buys both: each ticket gets its own worktree
and up to three run at once. Outside a wave neither applies, so the conductor loads the
executor skill into its own context and this agent is never dispatched
(**[dispatch-discipline.md](./dispatch-discipline.md)**).

**The mode is handed to it, not re-derived.** The wave already read every candidate ticket to
run its pre-flight gate, so it decides the mode and states it in the dispatch prompt, alongside
the ticket's full text and the conventions brief. The executor treats that as its complete
input and does not re-open files its caller already read. It may re-route only when the mode
was not forced *and* the open files contradict it on shape, and it says so in its report.

**Its mode table names shapes, never classes.** The one table lives in the agent's own
definition (`agents/ticket-executor.md` › *The mode table - shapes only*) and turns on the
shape of the unit of work: work with **no runtime behavior** takes `/direct-ticket` (a single
review pass, or the lightweight path when the change is unmistakably trivial), and **one code
ticket with real runtime behavior** takes `/lean-ticket` whatever its class. The multi-ticket
row is in that table only to name the shape a single-ticket executor is *not*.

**The class travels beside the mode as advice, not as a route.** The wave also hands down the
class it derived and where it got it — the ticket's files-in-scope read against the effective
review policy (the `reviewPolicy` block in `.claude/automation.config.json` plus
**`docs/_conventions/review-policy.md`**; this runbook copies neither). In every mode the
executor passes that class into the loaded skill's optional class slot, where the skill
classifies independently and the more sensitive of the two applies. `/direct-ticket` then
classifies and arms the floor for its class just as `/lean-ticket` does, at 0–2 agents per the
floor (the mapping lives in `lean-ticket` › *Step 0 - Classify and arm*). The executor itself
never arms or skips anything on the strength of the class. And if the diff turns out
hard-sensitive mid-run, the policy's wave rule applies: stop, report `BLOCKED` with the
discovered class, open no PR.

It **delegates every mode** to the corresponding skill via the Skill tool, which loads that
skill's instructions into its own context and starts no new agent. The nesting happens one
layer below: those skills dispatch their own implementer and reviewer subagents from inside the
worktree, which is why its allowlist includes both `Skill` and `Agent` (nesting is confirmed
working).
It obeys strict **worktree discipline**: its base is frozen while sibling agents run, so
`git fetch`/`pull`/`rebase`/`merge main` and `checkout main` are *forbidden* (the
`guard-worktree-main.sh` hook blocks them), while `git push` of its own branch and
`gh pr create` are allowed.
Outside a wave, a ticket branch whose base moved is refreshed with `npm run plan:sync`, which the guard lets through because it moves no shared ref.
The **files-in-scope table is a hard boundary**: out-of-scope improvements are *recorded* as
findings in the feature's `findings/` (a lead in the inbox on a loose item), never done.
The orchestrator owns worktree recycling; the executor never removes its own worktree and
never merges its own PR.

For the surrounding orchestration — freeze-`main`, recycle ordering, the guard's deny table —
see **[parallel-ticket-execution.md](./parallel-ticket-execution.md)** and
**[how-worktrees-work.md](./how-worktrees-work.md)**; for the executor-choice rule itself see
**[ticket-pipeline.md](./ticket-pipeline.md)**.

## Links

- The pipelines these agents serve: [ticket-pipeline.md](./ticket-pipeline.md)
- When a station may spend a whole new context: [dispatch-discipline.md](./dispatch-discipline.md)
- Parallel execution & the worktree guard: [parallel-ticket-execution.md](./parallel-ticket-execution.md)
- Worktree mechanics: [how-worktrees-work.md](./how-worktrees-work.md)
- Agent sources: `agents/code-review.md`, `agents/debugger.md`, `agents/security-audit.md`,
  `agents/ticket-executor.md` (surfaced to a consumer repo under `.claude/agents/`)
