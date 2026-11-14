# Runbook: Parallel ticket execution — the worktree/merge toolchain

**Purpose:** the single map of the tooling that makes running several tickets in parallel
(each in its own git worktree) *safe* — overlap detection, worktree↔PR tracking, locking,
and the gated merge.

For the worktree **mechanics** themselves (`cw` / `cwrm` / `wts`, the `node_modules`
symlink, cleanup) see **[how-worktrees-work.md](./how-worktrees-work.md)**. This runbook
sits one level up: *which* tool to reach for, *when*, and whether it runs on its own.

> Language note: this hub is in English to match `docs/CLAUDE.md`, which links it
> and owns the ticket/execution vocabulary. The deep worktree mechanics it points down to
> (`how-worktrees-work.md`) are in German.

## The toolchain at a glance

| Capability | How you invoke it | Manual or automatic | Reach for it when | Detail |
|---|---|---|---|---|
| **Wave-eligibility / overlap** | `npm run plan:overlap -- <feature>` | **manual** — run as a gate | deciding which tickets may run concurrently | [plan-scripts.md](./plan-scripts.md) · [_conventions/execution.md › Wave](../_conventions/execution.md) |
| **Ticket-branch refresh** | `npm run plan:sync` | **manual** — the single-ticket executors run it | a ticket branch whose base moved: a stale worktree, or a PR that conflicts in generated dashboards | [plan-scripts.md](./plan-scripts.md) |
| **Worktree ↔ ticket ↔ PR links** | `npm run plan:links` | **manual** — on demand | finding stale/orphaned worktrees to clean up | [plan-scripts.md](./plan-scripts.md) · [how-worktrees-work.md §5](./how-worktrees-work.md) |
| **PR verdict check** | `npm run plan:verdict -- --base <ref> --body <file>` | **manual** — the executors run it on the drafted PR body; a repo may also wire it into CI on the opened PR | a PR whose diff touches `runtimePaths` must carry its one verdict line | [plan-scripts.md › Where they sit in the workflow](./plan-scripts.md#where-they-sit-in-the-workflow) · [_conventions/verification.md › The verdicts](../_conventions/verification.md) |
| **Worktree lock + git-guard** | SessionStart / PreToolUse / SessionEnd hooks | **automatic** — always on | (nothing to run — it protects you) | [worktree-lock.md](./worktree-lock.md) |
| **Gated merge-coordinator** | `merge-coordinator` skill (`${CLAUDE_PLUGIN_ROOT}/skills/merge-coordinator/`) | **manual** — run to land a wave (the orchestrator invokes it once the wave drains) | landing a wave: its branches onto `integration/<feature>`, one version bump, the one integration PR | [§ below](#ticket-02--gated-merge-coordinator) |

## The safe sequence

1. **Plan** — `npm run plan:overlap -- <feature>` certifies the candidate tickets touch
   disjoint files. Overlap → serialize them via `blocked_by`, don't wave them.
2. **Launch** — create and push `integration/<feature>` from `main` first (every ticket PR in
   the wave targets it), then one `cw <name>` per disjoint ticket; each gets its own worktree +
   branch, opens its PR against the integration branch, and bumps no version manifest.
3. **Track** — `npm run plan:links` shows every worktree's ticket # + PR state and flags
   stale ones (PR merged/closed) with a ready `cwrm` command.
4. **Protected (automatic)** — the worktree lock acquires on session start; if a second
   live session opens the same worktree it is warned, and its **mutating git commands are
   denied** by the PreToolUse guard. Nothing to invoke — see
   [worktree-lock.md](./worktree-lock.md) for the crash-safety model.
5. **Land** — the `merge-coordinator` skill owns this, once the wave drains. It merges the
   wave's branches in ticket-number order onto the `integration/<feature>` branch, runs the gate
   after each, resolves only mechanical conflicts, **stops for a human** on sensitive or semantic
   conflicts, then bumps the version **once** on the integration branch and opens the **one**
   integration PR `integration/<feature>` → `main`. It never merges to `main` and never merges a
   PR; the human merges the integration PR, and that is the wave's only landing on `main`. See
   [§ below](#ticket-02--gated-merge-coordinator) and
   [_conventions/execution.md › Wave](../_conventions/execution.md).

## Landing: a wave is one integration PR, a single ticket is its own PR

N worktrees are N **independent pipelines** during execution, and each still ends at its own
PR — one branch, one ticket, one PR. What changed with harness-hygiene tickets 08 and 10 is
where those PRs point and how the wave reaches `main`:

- **Merge-gated / stacked (a single ticket at a time):** the ticket PR targets `main`, carries
  its own version bump, and is merged by the human the moment it is green and reviewed. That
  is the continuous, per-PR landing; nothing waits on anything.
- **Wave:** every ticket PR targets **`integration/<feature>`** and carries **no** bump. Once
  the wave drains, the `merge-coordinator` lands the branches onto that integration branch
  behind the gate, bumps the version **once** there, and opens **one** integration PR
  `integration/<feature>` → `main`. The human merges that PR; it is the wave's only landing
  on `main`.

**Why not merge each wave PR to `main` as it goes green?** Because the version bump belongs
to the PR that lands on `main` (`docs/CLAUDE.md` › Execution modes), and a wave of
shipped-surface tickets cannot each carry it: N bumps are N guaranteed collisions on the
two manifests, and N unbumped PRs into `main` are exactly what CI's `version-guard` check rejects
(issue #17). One integration PR, one bump, guarded once — that is Option C of ticket 08, and
`version-guard` waives a PR whose base is `integration/*` for the same reason. See
[_conventions/execution.md › Wave](../_conventions/execution.md).

Worked example — a two-ticket wave off a clean `main`:

- **Orchestrator** → `git branch integration/<feature> main && git push -u origin
  integration/<feature>` → dispatches #1 and #2, each handed `integration/<feature>` as
  its PR base.
- **#1 done** → PR #1 opened against `integration/<feature>`, no bump. `version-guard`
  waives it.
- **#2 done** → PR #2 opened against `integration/<feature>`, no bump. Waived too.
- **Wave drained** → `merge-coordinator` merges #1 then #2 onto `integration/<feature>`,
  gate green after each, bumps `plugin.json` + `package.json` once, pushes the integration
  branch — at which point GitHub already marks PR #1 and PR #2 merged, because the branch
  they targeted now contains their heads — and opens the integration PR onto `main` listing
  PR #1 and PR #2.
- **Human** → merges the integration PR (`gh pr merge --squash`). One landing, one bump.

### Runtime verification in a wave: isolated, or serial when it cannot be

Only a repo with a `verification` block in `.claude/automation.config.json` verifies at all; the
recipe, its isolation contract and the verdicts are `../_conventions/verification.md`'s.
A wave adds two paths, chosen by the block's `isolatable` value:

- **Isolated (`isolatable: true`).** The orchestrator hands each `ticket-executor` a run
  identifier unique to its worktree (`<feature>-<NN>`), and the recipe derives every port, data
  directory and browser profile from it. Each ticket's verification runs in its own worktree, in
  parallel, once per tree after its gate, and its verdict and evidence land on its ticket branch.
- **Serial (`isolatable: false`).** No executor drives the recipe inside the wave: two instances
  would collide, and a collision must not look like a pass. Each ticket that has runtime
  acceptance criteria reports `verifier-blocked` with the reason *not isolatable in a wave*;
  a ticket without them has nothing to drive and keeps its test verdict. When the wave lands, the
  `merge-coordinator` verifies those tickets **one at a time on the integration branch**, after
  the last merge and before the bump and the integration PR; a `verifier-failed` result stops it
  there, as a red gate does.

The integration PR lists every landed ticket's verdict, says where each was produced, and
carries one aggregate line that is never stronger than its weakest ticket: a `verifier-blocked`
anywhere stays `verifier-blocked`.
Where it is stated: `orchestrate-wave` › *Verification in a wave*, `ticket-executor` ›
*Lean pipeline*, `merge-coordinator` › *Procedure* steps 6 and 8.

### The unit of parallelism is the ticket, not the worktree

Worktrees are disposable — millisecond setup, symlinked `node_modules`. "Continuing on
worktrees #1 and #2" does **not** mean stacking the next ticket onto the same branch; it
means retiring the finished worktree after the wave has landed and spinning a fresh one off
the **updated** `main` for the next wave:

```bash
cwrm ticket-a      # retire the finished worktree + branch (integration PR already merged)
cw   ticket-d      # fresh worktree off the new main, next ticket
```

Keep as many alive as you have disjoint tickets.

### What not to do

| Tempting | Why it's wrong | Do instead |
|---|---|---|
| Stack several tickets onto one worktree branch, merge "complete runs" | Breaks one-PR-per-ticket, produces huge unreviewable diffs, welds independent work into one lineage — the exact big-diff load the coordinator is *not* meant to carry | One branch = one ticket = one PR, all targeting `integration/<feature>` |
| Merge each wave ticket PR to `main` as it goes green | Wave PRs carry no version bump, so each one either fails the `version-guard` check against `main` or lands shipped-surface changes unbumped; and if they did bump, they would collide on the manifests | Ticket PRs target `integration/<feature>`; the `merge-coordinator` lands them and opens the one integration PR |
| Treat `integration/<feature>` as a throwaway validation branch that never becomes a PR | That was the pre-ticket-10 model; today the integration branch **is** the PR that lands on `main`, and it carries the wave's one bump | Let the coordinator finish: bump once, open the integration PR, hand it to the human |
| Give worktree agents cross-awareness so they negotiate merge timing | Re-couples what `plan:overlap` decoupled at planning time; the coordinator already orders merges by ticket number. The human's `plan:links` / `wts` view is the only cross-worktree surface needed | Plan disjoint up front; let the coordinator order the merges |

### The only real ordering case

Two otherwise-disjoint tickets that both touch a **hub file** (`package.json`, a barrel
`index.ts`, the lockfile) merge **serially** onto the integration branch: the first lands,
the second's mechanical conflict is trivial and the coordinator resolves it behind the gate.
Ticket-number order settles who goes first — no coordination needed.

**Genuinely coupled** tickets (logic that interacts) were never wave material: run them
**stacked / merge-gated** (sequential, conflict-free by construction), not as a wave.

### A ticket the coordinator could not land

A branch the coordinator marks `needs-human` (a sensitive or semantic conflict) is not in the
integration PR. Its ticket PR still targets `integration/<feature>`, and GitHub closes it when
that branch is deleted after the merge — so the orchestrator hands it to the human explicitly:
re-run it against the new `main` after the integration PR lands, or retarget it by hand. It is
never allowed to be closed silently by the branch delete.

## Worktree isolation: filesystem yes, git graph no

Worktrees feel like independent clones, but they are not. All worktrees of a repo share **one**
object store and **one** set of refs — `refs/heads/main`, `refs/remotes/origin/*`. Only HEAD, the
index, and the working tree are per-worktree. So a worktree isolates your **files**, not the
**git graph**: the moment `main`/`origin` moves, every worktree's view of `main` moves with it.

**The failure mode.** Pull or merge on your local `main` (or run a `git fetch` anywhere) while
sibling worktree agents are live, and you yank the shared ref out from under them. Their files
don't change, but their next `git status` / `git log` / `git diff main` shows foreign commits;
the agent tries to reconcile work it never did and derails. This is why landing one branch used
to confuse the others still running. (Full mechanics, with the deny/allow table:
[how-worktrees-work.md §4](./how-worktrees-work.md).)

**The rule — freeze `main` during a wave.** While parallel agents are running, do **not** move
your local `main`:

| Action | When | Why it's safe |
|---|---|---|
| `git branch integration/<feature> main` + push (the orchestrator, before dispatch) | before the first executor launches | a **new** ref, not a moved one — local `main` does not shift |
| `merge-coordinator` merging ticket branches onto `integration/<feature>` | **only after every agent in the wave has finished** | it moves the integration ref, never local `main`; and by then no worktree's view can be disturbed |
| `gh pr merge` of the **integration PR** (the human, on GitHub) | after the coordinator's report | remote-only — it does **not** touch your local refs |
| `git pull` / refresh local `main` | **only after the integration PR is merged** | by then no worktree's view can be disturbed |

This keeps the wave's landing from "[Landing](#landing-a-wave-is-one-integration-pr-a-single-ticket-is-its-own-pr)"
on the **remote** and on the integration ref, while every worktree's **local** view of `main`
stays frozen and stable for the duration of the wave.

**The enforcement.** You don't have to remember this: the `guard-worktree-main.sh` PreToolUse
hook now blocks `git fetch` / `pull` / `rebase` / `merge main` inside any linked worktree (exit 2,
fail-open everywhere else), so an agent physically cannot drag main's movement into its own
context — see the table in [how-worktrees-work.md §4](./how-worktrees-work.md).
The block names its way out: `npm run plan:sync` merges the base's remote tip into the agent's **own** branch, moves no shared ref and rewrites no history, so it is the one refresh that is safe inside a worktree ([plan-scripts.md](./plan-scripts.md)).
It is the single-ticket path's tool; a wave ticket stays on its pinned base and the `merge-coordinator` regenerates once on the integration branch.
The complementary
discipline is **`BASE_SHA` pinning**: the base a ticket's branch was cut from is pinned for the
whole ticket, and every review station diffs the **working tree** of that ticket's checkout
against the pinned `BASE_SHA` — never against live `main`, so the review baseline stays fixed
even as PRs land on the remote. The working-tree form is not a detail: the implementer does not
commit (the commit is the executor's last step), so asking for a range that ends at `HEAD` would
hand the reviewer an empty diff and buy a vacuous pass.

## Ticket 02 — gated merge-coordinator

The `merge-coordinator` skill (`${CLAUDE_PLUGIN_ROOT}/skills/merge-coordinator/`) lands a wave of completed
ticket branches onto the wave's integration branch, behind a test gate, and finishes the landing
with the one integration PR. The integration-PR ending:
`docs/done/harness-hygiene/10-waves-land-through-the-integration-pr.md`.

**Invoke it** by handing the skill the feature (or the explicit branch list, with PR numbers) to
integrate; the wave orchestrator does this once the wave drains. It:

1. Checks out `integration/<feature>` — the orchestrator created it from `main` before dispatch;
   run by hand outside a wave it creates it from `main` itself (never integrates onto `main`).
2. Orders the branches by ticket number — first `#NN`, else trailing `-NN` — and merges them
   serially, one `git merge --no-ff` at a time.
3. **Runs the gate after every merge/resolution:** `npm run plan:gate` with no argument, the full gate.
   It proceeds to the next branch only when the gate is green.
4. **On conflict**, classifies the conflicted paths with the CI-tested core:
   `git diff --name-only --diff-filter=U | node ${CLAUDE_PLUGIN_ROOT}/skills/merge-coordinator/merge-coordinator-core.mjs decide`
   (prints `{ action, sensitive, nonSensitive }`, exits **3** on `halt-sensitive`).
   - **Sensitive path** — one the review policy classifies **hard**
     (**`docs/_conventions/review-policy.md`**): `git merge --abort` and **stop for a
     human**. Never auto-resolved. (Mechanically the core still resolves its halt list
     from the legacy `sensitivePaths` key; moving it onto the effective policy is
     review-policy ticket 04.)
   - **Mechanical** (imports, formatting, lockfile/`package.json` list additions, adjacent
     non-semantic edits): resolved after reading both sides, then re-gated.
   - **Semantic** (logic that interacts): aborted and reported as **"should have been stacked,
     not waved"** — not papered over.
5. **Bumps the version once**, on the integration branch (in a plugin repo `plugin.json` +
   `package.json`, kept in sync), because the bump belongs to the PR that lands on `main` and no
   ticket branch carried it; then re-runs the gate.
6. **Opens the one integration PR** `integration/<feature>` → `main`, its description listing the
   ticket PRs it carries (and the `needs-human` ones it does not). Pushing the integration branch
   is what marks the ticket PRs merged on GitHub; it never closes, merges, or retargets one by hand.

**Hard rules:** it never merges or pushes to `main`, opens exactly one PR and never merges it, and
never closes/merges/retargets a ticket PR by hand (one-PR-per-ticket is preserved). Its output is
the opened integration PR plus a per-branch report — `clean` / `resolved-mechanical` /
`needs-human` — for a human to review and merge.

> Positioning: merge is inherently serial, so this does not parallelize integration; it removes
> the *manual* labor of hand-walking each merge. `plan:overlap` (step 1) is the real conflict
> prevention — this only mops up mechanical residue on shared hub files. Coupled tickets belong in
> stacked/merge-gated mode, not a wave.

## Links

- Planning toolchain (`plan:*` scripts): [plan-scripts.md](./plan-scripts.md)
- Worktree mechanics: [how-worktrees-work.md](./how-worktrees-work.md)
- Worktree lock (deep dive): [worktree-lock.md](./worktree-lock.md)
- Session statusline: [claude-statusline.md](./claude-statusline.md)
- Inspiration: https://github.com/mattpocock/sandcastle
