# Runbook: `plan:*` scripts — the planning toolchain

**Purpose:** the reference for the eight zero-dependency Node tools that turn ticket frontmatter under `docs/` into the things a human would otherwise track by hand — generated dashboards, a wave-eligibility gate, worktree-cleanup signals, a ticket branch kept up to date with its base, a PR's runtime verdict line checked against its diff, the validation gate run in the parts a diff needs, the context one ticket's run consumed, and an audit that the install itself is complete.

This runbook is the deep dive behind two rows of the toolchain table in **[parallel-ticket-execution.md](./parallel-ticket-execution.md)** (`plan:overlap`, `plan:links`), plus the dashboard generator the planning convention leans on, the base refresh, and the install doctor.
The convention itself — folder layout, ticket frontmatter, status model — is owned by **[CLAUDE.md](../CLAUDE.md)**; this runbook explains the *tools* that read and enforce it.

> Language note: English, to match `docs/CLAUDE.md`, which owns the
> ticket/execution vocabulary these scripts operate on.

## At a glance

| Script | Invoke | Does | Exit / gate |
|---|---|---|---|
| **`planning-status.mjs`** | `npm run plan:status` | regenerates the README ticket tables + portfolio index; validates the convention | `-- --check` writes nothing and exits non-zero on stale tables or invalid frontmatter — the CI gate |
| **`plan-overlap.mjs`** | `npm run plan:overlap -- <feature>` | checks that a feature's open tickets touch provably-disjoint files | exits non-zero when dependency-free tickets overlap or can't be certified disjoint |
| **`plan-sync.mjs`** | `npm run plan:sync` | merges the base's remote tip into the current ticket branch; resolves conflicts confined to generated tables by regenerating | exits **0** when the branch contains the base, **1** when it could not start, **2** when a conflict needs a human (merge aborted, branch unchanged) |
| **`plan-verdict.mjs`** | `npm run plan:verdict -- --base <ref> --body <file>` | checks that a PR whose diff touches `runtimePaths` carries exactly one well-formed verdict line in its `## Validation` section | exits **0** when it passes or has nothing to enforce, **1** when the PR body fails the rule, **2** on a usage or configuration error |
| **`plan-gate.mjs`** | `npm run plan:gate -- --base <ref>` | runs the config's `gate`: the full gate, one named part, or only the plan part when the diff is planning-only | exits **0** when every chosen part passed, the failing part's status otherwise, **2** on a usage or setup error |
| **`plan-context.mjs`** | `npm run plan:context -- --branch <name>` | measures from this machine's Claude Code transcripts how much context one ticket's run consumed, per agent role and in total; `-- --report` reads the measured context back from merged PRs, per declared size | always exits **0**, measured or `unmeasured` with a named reason (with `--report`: reported, or a named result); **2** on a usage error |
| **`plan-links.mjs`** | `npm run plan:links` | joins each git worktree → branch → ticket (read off the branch) → PR; flags stale ones | informational (no gate); prints a `cwrm` command per stale worktree; `-- --json` prints the rows as data and writes nothing |
| **`plan-doctor.mjs`** | `npm run plan:doctor` | audits that this repo's install is complete and consistent: convention, boards, toolchain, config, gate, review policy, tickets, findings | exits **1** when any required piece is missing or invalid; warnings and hints never move the exit code |

All eight are Node 22, ESM, zero-dependency.
Every one takes `--root <path>` (or `--root=<path>`), the repo to work on; without it, the git toplevel of the current directory, else the current directory.
A flag a tool does not define is a usage error (exit 1; exit 2 for `plan:verdict`, whose exit 1 means the PR body fails, for `plan:gate`, whose other exits are its parts', and for `plan:context`, whose only other exit is 0) that prints the tool's usage text, never silently ignored.
They live in `scripts/`, and those live files are the source: this repo runs them, and they ship to consumers in the package `@gecko2ai/gecko-dev-automation`.

## Shared design — pure core, thin `main()`

Every one of the eight follows the same shape, and it is worth understanding once:

- **All logic lives in pure, exported, unit-tested functions** — `parseFrontmatter`,
  `validateProject`, `renderTicketTable`, `assessWave`, `pathsOverlap`, `deriveLinks`,
  `matchTicketNumber`, and so on. Each has a vitest suite in the co-located `*.test.mjs`,
  run by `npm test`.
- **All I/O lives in a thin `main()`** — the only place that spawns `git`/`gh`, touches the
  filesystem, writes to the console, or calls `process.exit`. The pure functions never spawn
  a process and never throw on missing/empty input.
- **`main()` runs only when the file is invoked directly**, guarded by `isMainModule(import.meta.url)` from `scripts/lib/is-main.mjs`.
  Importing the module (from a test, or from a sibling script) never triggers a scan or a spawn.
  The guard realpaths both the module's URL and `process.argv[1]` before comparing them.
  npm installs each bin as a symlink and node realpaths the module but not the argv path, so the plain `pathToFileURL(process.argv[1])` comparison it replaced never matched, and an installed tool exited 0 having done nothing.
- **The frontmatter parser is shared.** `parseFrontmatter` is defined in `planning-status.mjs` and imported by `plan-overlap`, `plan-links` and `plan-doctor`, so the ticket schema is parsed one way everywhere.
  `plan-sync` parses no frontmatter itself; it imports the config, planning-root and board-marker helpers and regenerates through the generator.
  `plan-verdict` reads no ticket either; it imports the config reader and the `verification` block's reader from `planning-status`, and the path-pattern matcher from `plan-doctor`.
  `plan-gate` reads no ticket either; it imports the config and planning-root readers from `planning-status`, and reads the `gate` key through `scripts/lib/gate.mjs`.
  `plan-context` reads no ticket; it reads transcripts only through `scripts/lib/transcripts-claude-code.mjs`, the one module that knows their format, and in its `--report` mode reads the config's `prTool` through `planning-status` and PR bodies through `scripts/lib/context-report.mjs`.

Because I/O is quarantined in `main()`, the tools degrade instead of crashing: a missing
`gh`, a folder outside the repo, or a ticket without frontmatter yields a dash or a skipped
row, never a stack trace.

### Where the code lives

`scripts/plan-*.mjs` and `scripts/planning-status.mjs` are the **source**, and this repo runs those same files against its own `docs/`.
There is no second copy to keep in sync.
They ship in the package `@gecko2ai/gecko-dev-automation` as its bins (`plan-status`, `plan-overlap`, `plan-links`, `plan-doctor`, `plan-sync`, `plan-verdict`, `plan-gate`, `plan-context`).
`/automation-init` installs the package into a consumer repo at the plugin's exact version and points the `plan:*` lines of its `package.json` at those bins.

---

## `plan:status` — dashboard generator + convention validator

`scripts/planning-status.mjs` — the one you run most. It does two jobs at once: it
**regenerates** the generated tables, and it **validates** that every managed feature obeys
the planning convention.

**Scan.** It walks `docs/open/`, `docs/done/` and `docs/deferred/` (the three lifecycle buckets under `planningRoot` from `.claude/automation.config.json`, default `docs`), and for each feature folder reads every ticket's frontmatter (`ticket`, `title`, `status`, `created`, `type`, `branch`, `blocked_by`, and `size` and `cites` where present) from its flat `NN-slug.md` files.
It also reads the leads in `docs/inbox/`, which sits before the lifecycle and is not a bucket, and the findings in each feature's `findings/`.
Folders and files prefixed `_` are ignored, and so are folders git ignores — a locally-ignored folder can't exist on a fresh CI checkout, so a row for it would always read as stale.

**Managed vs. unmanaged.** A feature is *managed* only if its `README.md` contains **both**
the `<!-- TICKETS:START -->` and `<!-- TICKETS:END -->` markers. A README with just one is
malformed and treated as unmanaged — listed in the portfolio but neither validated nor
written, so a half-marked file can't make the marker rewrite throw.

**Validate.** For each managed feature it enforces the invariants and fails on the first
violation:

- every required frontmatter field is present;
- a `done/` item carries only terminal (`done` / `dropped`) tickets, and an `open/` item
  carries at least one schedulable (`open` / `in-progress` / `blocked`) ticket;
- a `deferred/` item carries at least one `deferred` ticket and no schedulable one, and a
  `deferred` ticket sits nowhere but `deferred/`;
- a `blocked` ticket must name a non-empty `blocked_by`;
- every `blocked_by` id must resolve to a real ticket in that feature.

**Render.** It rewrites the text between the markers with a generated ticket table (`# | Title | Status`, plus a `Blocked by` column only when some ticket has dependencies).
For the top-level board `docs/open/README.md`, the `docs/done/README.md` archive index and the `docs/deferred/README.md` register it renders a portfolio index (`Item | Status | →`, one row per item with its per-status ticket counts), and it renders the inbox index `docs/inbox/README.md`.
Output is deterministic and idempotent: running it twice changes nothing the second time.
Status icons in a ticket table: 🟢 open, 🟡 in-progress, 🔴 blocked, 🔵 deferred, ✅ done, ⚪ dropped.
A portfolio row counts tickets per status, except that the open count is split into `ready · waiting · to split` (e.g. `2 ready · 1 waiting · 1 done`).
In a feature dashboard, an open row that is not ready carries a derived parenthesis, `🟢 open (waiting)` or `🟢 open (to split)`; it is a rendering of `open`, not a status.
The rule behind both: `docs/_conventions/generator.md` › *Derived readiness markers and counts*.

**No date column.**
Every cell of a generated table comes from ticket frontmatter, and none from git.
The tables used to carry an `Updated` date read from `git log -1 --format=%cs`, and lost it (issue #119).
A commit date is rewritten by every squash merge, rebase and amend without the ticket changing, so a PR merged the day after its last commit left the main branch's own tables stale, and the next regeneration rewrote rows of tickets its PR never touched.
The date is still available live: `npm run plan:status -- --json` carries `updated` per item, and the `--deferred` report uses it as its fallback park date.
Why a committed table may not render it: `docs/_conventions/generator.md` › *The committed-artifact rule*.

**Modes.**

| Command | Behavior |
|---|---|
| `npm run plan:status` | rewrites all managed tables in place; idempotent |
| `npm run plan:status -- --check` | writes nothing; exits **1** on any stale table or invalid frontmatter, listing the offending files |
| `npm run plan:status -- --inbox` | writes nothing; prints the live inbox report, each lead with its age and staleness signal |
| `npm run plan:status -- --deferred` | writes nothing; prints the live deferred report, each parked item with its park date and staleness signal |
| `npm run plan:status -- --findings` | writes nothing; prints the live findings report, the staleness verdict per finding |
| `npm run plan:status -- --json` | writes nothing; prints the scanned **and validated** board as one JSON document on stdout |
| `npm run plan:status -- --findings --json` | writes nothing; prints every finding and its verdict as one JSON document |
| `npm run plan:status -- --migrate-findings` | rewrites old-shape findings into the closed schema (temporary, for the migration) |
| `npm run plan:status -- --migrate-findings --dry-run` | prints that rewrite and what it leaves behind; writes nothing |

`--json` combines with no other mode but `--findings`, `--migrate-findings` with no other mode,
and `--dry-run` only with `--migrate-findings`; any other combination is a usage error.
Every mode takes `--root <path>` (or `--root=<path>`).
The tool's own usage text (`USAGE` in `scripts/planning-status.mjs`, printed on any usage error)
is the authoritative list; this table follows it.

The `--check` mode is the CI gate, and it is why the convention says **never hand-edit the
tables** — a hand edit will diverge from the generator and fail the check.

**`--json` is the machine-readable board.**
It renders the same items the tables render — features with their tickets, plus the loose items — as `{ planningRoot, features, looseItems }`, each item carrying every frontmatter key it declares plus its repo-relative `file`, its derived `updated`, and a derived `ready`.
The conductor reads it instead of `sed`-ing the generated table and re-scanning ticket frontmatter, filtering on `ready && type === "AFK"`.

`ready` is `status: open` with every `blocked_by` id resolving to a `done` or `dropped` ticket (a dropped blocker will never land, so waiting on it is waiting forever); a loose item is ready when its status is `open`.
One exported predicate, `isReady`, computes it, so nothing else has to re-implement the rule.
`--json` runs the same validation as `--check` first and exits non-zero with an **empty** stdout on an invalid board — an agent must never get well-formed data from a broken board — and it combines with no other mode but `--findings`, since each other mode prints a different document.
Unmanaged features are omitted (nothing validates them), and parked leads are not included at all; see [`_conventions/generator.md`](../_conventions/generator.md), *Live surfaces*.
Each item also carries `runtimeCriteria`, and the document carries `runtimeCriteriaRule` at the top level: `active`, `inactive` or `off`, the state of the runtime-criteria rule.
A `verification` block with neither `runtimePaths` nor `criteriaRequiredFrom` is a legacy block ([`_conventions/verification.md`](../_conventions/verification.md) › *The `verification` block*): in every mode it prints one `⚠` line naming the remedy, its rule is `inactive`, and the exit code is unaffected.
A block with only one of the two, or either malformed, is a configuration error that fails every mode.

## `plan:overlap` — wave-eligibility checker

`scripts/plan-overlap.mjs` — mechanizes the "are these tickets provably disjoint?" judgment
that [Wave mode](../_conventions/execution.md) otherwise asks a human to make by eye.

**Input.** For a feature's **open** tickets it parses each ticket's `## Files in scope`
table, taking the backtick-wrapped path from the first column of each body row. The header and
separator rows are skipped, parsing stops at the next `## ` heading, and a first-column cell
with no backtick path (prose like "admin editor") contributes nothing.

**Overlap rule.** Two declared paths overlap when they are equal, or when one is a directory
prefix of the other **at a `/` boundary** — so `src/lib/platform` covers
`src/lib/platform/auth.ts` but not `src/lib/platformX.ts`. Trailing slashes are normalized
away first.

**Verdicts.** It emits one row per unordered ticket pair:

- **`DISJOINT`** — their file lists share nothing.
- **`OVERLAP`** — they share a path (the shared paths are printed).
- **`UNKNOWN`** — one of the pair has no `Files in scope` table, so disjointness can't be
  certified.

A pair is *dependency-free* unless one ticket lists the other in `blocked_by` (either
direction); such a pair is already serialized, so its overlap doesn't gate.

**Exit code.** `0` iff every dependency-free pair is `DISJOINT` **and** every ticket has a
non-empty scope table; otherwise `1`. That makes it a usable gate:

```bash
npm run plan:overlap -- <feature>
# ✓ Wave-eligible → the open tickets may run concurrently, one worktree each
# ✗ Not wave-eligible → serialize the overlapping tickets via blocked_by
```

## `plan:sync` — bring a ticket branch up to date with its base

`scripts/plan-sync.mjs` — the sanctioned refresh for a ticket branch whose base moved.
It covers two situations that used to need a human at the keyboard: a worktree cut from a stale base (the ticket file is not in it), and a ticket PR that shows `CONFLICTING` because another PR landed first.

```bash
npm run plan:sync                      # base = mainBranch from .claude/automation.config.json
npm run plan:sync -- --base <branch>   # another base, by hand; the executors only ever sync against mainBranch
```

**What it does.**
It fetches the base's tip from `origin` and compares it with the current branch.
A branch that already contains the tip is left alone.
A branch with no commits of its own is fast-forwarded.
Anything else is merged, with the commit held back until the dashboards are regenerated from the merged tickets.

**Conflicts.**
A conflict confined to a generated table contains no decision, because the table is a pure function of the ticket files; the script resolves it by regenerating.
"Confined" is checked, not assumed: each conflicted dashboard is re-merged three ways with its generated regions emptied on all three sides, and only a clean result counts.
A conflict in any other file, or in the hand-written prose of a dashboard, is a human's.
The dashboards are regenerated after every real merge, conflicted or not, since two branches can each write the identical row `1 done` and merge cleanly into a row that should read `2 done`.

**Exit codes.**

| Exit | Meaning | State of the branch |
|---|---|---|
| **0** | the branch contains the base's tip (already did, fast-forwarded, or merged) | synced; re-run the gate, then push |
| **1** | the run itself failed: usage error, a base that is not a plain branch name, uncommitted changes, detached HEAD, on the base branch itself, a merge already in progress, a failed fetch, or a merge commit git rejected (a commit hook) | unchanged — fix the named cause and run it again |
| **2** | a decision needs a human: a conflict in a hand-written file or in the hand-written part of a dashboard, or a merged board the generator rejects | unchanged — the merge was aborted |

**What exit 2 still leaves to a person.**
Three shapes are expected, and none of them is a defect of the script:

- Two PRs edited the same hand-written lines.
- Two PRs into `mainBranch` each bumped the version manifests.
  Those files are hand-written, so the second PR to land always stops here; the resolution is to take the base's version and bump once more.
- Two PRs each completed a different ticket of one feature, and together they completed the feature.
  The merge is clean as text, but the generator refuses an `open/` item whose every ticket is terminal; the resolution is the whole-item `git mv` to `done/`.

The guard that blocks `git fetch` and `git merge <default>` binds agent sessions, not a person's own terminal.
A human resolves an exit 2 in that checkout with an ordinary `git fetch` and `git merge`, then regenerates with `npm run plan:status`.
An agent stops and reports the files instead.

**The base must be a plain branch name.**
The name reaches git inside a fetch refspec, and a refspec can name its own destination; `main:refs/remotes/origin/main` would move exactly the ref this script promises to leave alone.
So `--base`, and `mainBranch` from the config, are held to letters, digits, `.`, `_`, `-` and `/`, and anything else is exit 1 before git runs.

**The remote is `origin`.**
A repo whose remote carries another name gets exit 1 from the fetch; the plugin already requires `origin` for its PR stations.

**What it never does.**

- It moves no shared ref.
  The fetch names one branch and passes `--refmap=`, which switches off git's opportunistic remote-tracking update, so `refs/remotes/origin/*` and every branch but the current one stay where they were.
  That is why it is safe inside a linked worktree, where the [worktree guard](./how-worktrees-work.md) blocks `git fetch` / `pull` / `rebase` / `merge <default>` run by hand.
- It rewrites no history.
  It merges and never rebases, so nothing needs a force-push and no pinned base sha is orphaned.
- It never leaves a half-finished merge behind: every failure path aborts first.
- It never updates the base branch itself, and never pushes.
- It never acts on another checkout.
  It drops an inherited `GIT_DIR` / `GIT_WORK_TREE` before calling git and refuses to run unless git resolves to the checkout the script sits in.
- It never overwrites a local file.
  git merges over an *ignored* file without a word, so a path the base adds that already exists here untracked or ignored is exit 1, with the file untouched.

**What it does run.**
The dashboards are regenerated with the *merged* tree's `planning-status.mjs`, because the merged commit has to pass the merged tree's own `--check`.
Code from the base therefore runs during the sync - the same code the gate runs a moment later.
Point `--base` only at a branch you would merge and gate anyway.

## `plan:verdict` — does the PR carry its one verdict line?

`scripts/plan-verdict.mjs` — the PR-side check of runtime verification.
When a PR's diff touches a path that the `verification` block's `runtimePaths` declares runtime behavior, its body must carry exactly one verdict line in the shape `../_conventions/verification.md` › *The verdicts* defines.

```bash
npm run plan:verdict -- --base main --body pr-body.md   # the body from a file
npm run plan:verdict -- --base main < pr-body.md        # or on stdin
```

**What it does.**
It reads `.claude/automation.config.json` itself and diffs `<base>...HEAD`, the PR's own changes since it left the base, with `git diff --no-renames --name-only`.
A deleted file counts as touched, and a file renamed out of a runtime path counts under both names, never only the new one.
When no changed path matches a `runtimePaths` pattern, nothing is required.
Otherwise the body's `## Validation` section must carry exactly one `Runtime verdict:` line with a value from the closed list and its evidence, and the rest of the body none.
It calls no forge API, so it runs the same in any CI and in an executor's own context; the base must exist locally with its history back to the merge base, so a CI job fetches it first, deep enough (`fetch-depth: 0`, or `git fetch --deepen`).
It checks the shape and the value, never whether the verdict is honest.

**Exit codes.**

| Exit | Meaning | Output |
|---|---|---|
| **0** | no `verification` block (nothing to enforce), a legacy block without both `runtimePaths` and `criteriaRequiredFrom` (the rule is inactive), a diff that touches no runtime path, or exactly one well-formed line | the note `⚠ … nothing to enforce` on stderr, which for a legacy block names it and adds a `fix:` line, or `✓ plan:verdict: <value>` (or the no-runtime-path line) on stdout |
| **1** | the diff touches a runtime path and the body fails the rule: no Validation section, no line, two lines, an unknown value, no evidence after the value, or a line outside the section; a `Validation` heading of another level and a label behind a bullet or bold are named as such | `✗` on stderr, one `-` line per problem, then a `fix:` line |
| **2** | the check could not run: a usage error, an unreadable body, a config that does not parse, a `verification` block with only one of `runtimePaths` and `criteriaRequiredFrom` or either malformed, a base that does not resolve, or a base that shares no merge base with HEAD (a shallow clone). A block that is present but wrong fails closed here as everywhere and is never read as off, so a missing `criteriaRequiredFrom` beside a `runtimePaths` is exit 2 by intent, although this check never reads the date | `✗` on stderr with a `fix:` line where there is one |

Exit 1 is the PR's to fix; exit 2 is the setup's, so a CI job can tell the two apart.

## `plan:gate` — run the parts of the gate a diff needs

`scripts/plan-gate.mjs` — runs this repo's validation gate, the `gate` key of `.claude/automation.config.json`.
The key is either one command string (an unsplit gate) or an object with a `plan` and a `product` part (a split gate), read through `scripts/lib/gate.mjs`, the same reader `plan:doctor` audits it with.
The full gate of a split gate is the plan part, then the product part only once the plan part passed.

```bash
npm run plan:gate                        # the full gate
npm run plan:gate -- --part plan         # one part of a split gate (or `--part product`)
npm run plan:gate -- --base origin/main  # only the parts the diff against the base needs
```

**Modes.**

| Invoke | A split gate runs | An unsplit gate runs |
|---|---|---|
| no argument | the plan part, then the product part | the whole command |
| `--part plan` / `--part product` | that one part | nothing: exit 2, the gate is unsplit |
| `--base <ref>`, planning-only diff | the plan part only | the whole command |
| `--base <ref>`, any other diff | the plan part, then the product part | the whole command |

`--part` and `--base` exclude each other; each also takes the `=` form.

**What counts as planning-only.**
The diff is `<ref>...HEAD`, the branch's own changes since it left the base, read with `git diff --no-renames --name-only` exactly as `plan:verdict` reads it.
It reads committed history only: uncommitted and untracked changes are not part of `<ref>...HEAD`, so they are not classified, and a run before committing uses the full gate (no argument) instead.
A diff is planning-only when every changed path lies under one of the four buckets of the planning root: `<planningRoot>/open/`, `/done/`, `/deferred/` or `/inbox/` (`planningRoot` from the config, `docs` by default).
A leading `./` and a trailing `/` on `planningRoot` are ignored, and `.` (or `./`) is the repo root itself, whose buckets are the top-level `open/`, `done/`, `deferred/` and `inbox/`.
An empty diff is planning-only, since nothing product-side changed.
A renamed file counts by its old and its new path, so a file moved from `src/` into `docs/open/` is a product change.
The convention files beside the buckets — the planning `CLAUDE.md`, `_conventions/`, `_templates/`, the runbooks — are **not** planning-only: in this repo they are shipped surface that product tests read, and in a consumer they are copied package content whose drift `plan:doctor` checks.
The tool never widens that set (gate-split, `design/PRD.md` › *What counts as planning-only*).
Like `plan:verdict`, it needs the base locally with its history back to the merge base, so a CI job fetches it first, deep enough (`fetch-depth: 0`).

**Output.**
The first line on stdout names the parts it will run and the reason in one sentence, before any part starts, e.g. `plan:gate: plan only — all 3 changed paths are under docs/open|done|deferred|inbox`, or `plan:gate: plan and product — 1 of 4 changed paths is outside docs/open|done|deferred|inbox (src/app.js)`.
For an unsplit gate the line starts `plan:gate: the whole gate —` and says the gate is unsplit.
Each part then runs in a shell in the repo root, its output passed straight through; a failure ends with one `✗ plan:gate:` line on stderr naming the part and its exit, and a pass with `✓ plan:gate: … passed` on stdout.

**Exit codes.**

| Exit | Meaning | Output |
|---|---|---|
| **0** | every chosen part passed | the first line, the parts' own output, then `✓ plan:gate: … passed` |
| **the part's** | a part failed: the plan part's status (the product part never started), the product part's, or an unsplit gate's; a part killed by a signal is 1 | `✗ plan:gate: the <part> part failed (exit <n>)` on stderr, naming any part that did not run |
| **2** | a setup failure detected before any part ran: a usage error (an unknown flag, `--part` other than `plan` or `product`, `--part` with `--base`), no config or one that does not parse, a `gate` that is absent or malformed, a `planningRoot` that is not a path, `--part` on an unsplit gate, a base that does not resolve, or a base that shares no merge base with HEAD | `✗ plan:gate:` on stderr naming the cause, with a `fix:` line where there is one; no first line |

A part may exit 2 itself; whether the first line was printed tells the two apart, and the `✗` line names the cause either way.

## `plan:context` — how much context one ticket's run consumed

`scripts/plan-context.mjs` — measures one ticket's run from the Claude Code transcripts on this machine, in tokens, never money.

```bash
npm run plan:context -- --branch feat/04-csv-export          # the one line, then one row per agent
npm run plan:context -- --branch feat/04-csv-export --json   # the same report as one JSON object
```

**What it reads.**
The transcripts under the projects root: `--projects <dir>`, else `$PLAN_CONTEXT_PROJECTS_DIR`, else `$CLAUDE_CONFIG_DIR/projects`, else `~/.claude/projects`.
Under it, the project directories of the checkout `--root` names (default: the git toplevel of the current directory), resolved to its main checkout, so a run from inside a worktree reads the main checkout's directory and every worktree's.
Claude Code names a project directory after the absolute working directory with every character that is not an ASCII letter or digit replaced by `-`, so `/home/me/repo` is `-home-me-repo` and its worktrees share that name followed by `-`.
In each directory it reads the main sessions (`<session>.jsonl`) and their subagents (`<session>/subagents/agent-<id>.jsonl`, with the sidecar `agent-<id>.meta.json`).

**The join by branch.**
Every transcript entry records the branch it ran on.
A subagent belongs to the ticket when its entries record `--branch`, and then counts whole; a main session contributes only its entries recorded on that branch.

**Roles.**
Each subagent is one row, its role read from its sidecar only, never from its prompt: `implementer`, `reviewer`, `other` (another station), or `unknown` (no sidecar, or one naming neither an agent type nor a description).
The main-session entries on the branch are one more row, the `orchestrator` share, marked `shared` because the same session may carry context from other tickets.

**The four metrics**, per row and in total.
Peak context: the largest input + cache-read + cache-creation count on one assistant turn; the total's peak is the largest row peak.
Turns: the assistant turns with usage, one per API response however many entries it was written as.
Cache tokens read: their sum.
Compactions: the compaction boundaries.

**Unmeasured is not a failure.**
A run with nothing to measure prints `Measured context (<branch>): unmeasured — <reason>: …` (or `"outcome": "unmeasured"` with `reason.code` in `--json`) and exits 0, because measurement is evidence and never a gate.
The reasons are `no-projects-root`, `no-project-directory`, `no-transcript-on-branch` and `unparseable-transcript`.

**What it never reads.**
Message content: from an entry it reads the type, the recorded branch, the message id, the input-side usage counts and the compaction marker, and from a sidecar the agent type and description, so neither output form can carry what an agent read.

**Exit codes.**

| Exit | Meaning | Output |
|---|---|---|
| **0** | measured, or unmeasured with a named reason; with `--report`, reported, or a named result | the line and the rows, or the JSON report, on stdout; a skipped unparseable line or transcript is a `⚠` note on stderr |
| **2** | a usage error: neither `--branch` nor `--report`, an unknown argument, a value flag without its value or with an invalid one, a flag of the other mode | `✗ plan:context:` on stderr with the usage text |

### `--report` — measured context per declared size, from merged PRs

```bash
npm run plan:context -- --report                                   # the last 100 merged PRs
npm run plan:context -- --report --since 2026-11-01 --limit 30     # merged on or after the date, at most 30
npm run plan:context -- --report --json                            # the same as one JSON object
```

**What it reads.**
Merged PRs, never transcripts, because the PR is the record of truth.
It lists them through the config's `prTool` (an absent `prTool` is `gh`; `gh` is the one it can list with): `gh pr list --state merged --limit <n> --json number,mergedAt,headRefName,body`, plus `--search merged:>=<date>` with `--since`, run from the checkout.
`--limit` defaults to 100 and takes 1 to 1000.
`--since` takes a `YYYY-MM-DD` date in UTC, compared to the UTC date of each PR's `mergedAt` (merged on or after it); that comparison is applied again to the listed PRs, so the range never rests on the search alone.
`--report` takes no `--branch` and no `--projects`, and the branch mode takes no `--since` or `--limit`; mixing them is a usage error.

**What it reads from a body.**
Two lines of the review plan (`gecko-dev-automation:lean-ticket` › *The review plan*): the estimate line, for the declared size (`declared size M`, and the earlier spellings `` `size: S` `` and `Size: estimated S`), and the measured line this tool prints, `Measured context (<branch>): peak N tokens, T turns, C cache tokens read, K compactions — …`, or its `unmeasured` form.
The estimate line is read from the `Review plan` section when the body has one, and from the whole body only when it has none, so prose before the plan never names the size.
It tolerates the wrapping a body puts around the measured line (a bullet, backticks, bold, a blockquote, a fenced code block, anywhere in the body) and is strict on the numbers: a measured line whose numbers are not in the printed shape is *malformed*.

**The branch match.**
A measured or `unmeasured` line counts only when the branch it names is the PR's own head branch (`headRefName`), because a body may quote another branch's run as evidence.
Among the lines naming the head branch, a measured one wins over an `unmeasured` one and an `unmeasured` one over a malformed one, and among equals the last one wins, so an earlier quoted line never masks the PR's own.
A body whose every measured line names another branch has the status `other-branch`.
It prints no title and no body text, only PR numbers, sizes, reason codes and the numbers.

**What it prints.**
A head line with the counts, then one row per declared size (`S`, `M`, `L`, then `no size` for a measured PR whose estimate names none) with the count, p50, p90 and max of peak context, turns and cache tokens read, and the number of PRs with a compaction.
The percentiles are nearest-rank: of the n values sorted ascending, the one at rank ⌈p/100 · n⌉, so every printed value is one a PR recorded.
Only measured PRs enter the distributions.
An `unmeasured` PR, a PR with a review plan but no measured line, one with a malformed measured line, and one with only another branch's measured line are each counted on their own and listed by number, so a thin sample is visible.
A PR with no review plan at all is only counted.

**Named results, exit 0.**
`"outcome": "no-pr-tool"` with `reason.code` `pr-tool-not-found` (not on `PATH`), `pr-tool-failed` (a non-zero exit, or no JSON list of PRs) or `pr-tool-unsupported` (a `prTool` other than `gh`); `"outcome": "no-measured-pr"` when no PR in range carries a measured line, with the counts still printed.
A report is evidence for recalibrating `docs/_conventions/ticket-size.md`, never a gate.

## `plan:links` — worktree ↔ branch ↔ ticket ↔ PR linker

`scripts/plan-links.mjs` — answers "which of my parallel worktrees are done and can be torn
down?"

**Join.** It parses `git worktree list --porcelain` into one record per worktree (path,
name, branch — `null` for a detached HEAD), lists PRs with `gh pr list --state all`, and joins
them into one row each: **worktree → branch → ticket → PR → stale**.

**PR match** is exact: a PR joins a worktree when its `headRefName` equals the branch. If
`gh` is missing or unauthenticated the tool prints a notice and degrades — you still get the
worktree/branch/ticket columns, just without PR state.

**Ticket match reads the branch first.**
An executor edits its ticket file *on its branch* (`status: in-progress`, later `status: done`), and that edit is readable from the main checkout without checking anything out.
So for every worktree whose branch is not `mainBranch`, the tool asks git which planning files the branch changed (`git diff --name-only <mainBranch>...<branch> -- <planningRoot>/open`), keeps the ticket files among them, and reads each one's branch-side frontmatter with `git show <branch>:<path>`.
Those are the worktree's tickets, and the row is labelled `KEY: branch` — a fact, not a guess.
The path filter is conservative: only `<planningRoot>/open/` may contribute, never `done/` and never `inbox/`, and `README.md`, `_`-prefixed paths, non-`.md` files and anything nested deeper than a feature folder are dropped.

**The word-stem heuristic is now only the fallback.**
When a branch has touched no ticket file at all, the tool falls back to `matchTicketNumber` and labels the row `KEY: heuristic`.
That matcher is unchanged and stays deliberately conservative, because there is no reliable ticket→branch key in a branch *name* (a ticket's `branch:` frontmatter is commit-message-shaped; real branches are ad hoc; every feature reuses the same `#01`, `#02`… numbers).
It claims a number **only** when the branch carries a number that exactly one ticket declares **and** that ticket shares a distinctive word-stem with the branch (generic tokens like `feat`/`fix`/`planning` are filtered; a 4-char stem bridges `links`↔`linking`).
In every uncertain case it prints `—` rather than guess wrong.
The `KEY` column is how you tell a fact from a guess, so never read a `heuristic` row as if it were a `branch` one.

**The `TICKET` cell carries both statuses.**
A ticket renders as `#02 (in-progress on branch, open on main)` — its `status` on the branch and its `status` in the main checkout, which is how work in flight is visible from `main`.
A heuristic row has no branch-side status to report, so it reads `#03 (open on main)`; a row with no ticket at all still reads `—`.
When one branch carries several tickets they are joined with ` + `.
The cell spells out at most the first two and counts the rest as ` + N more`, so a branch that archives a whole feature cannot stretch the column past the `KEY` and `PR` ones — `--json` carries the full list.

**Staleness.** A worktree is stale once its PR is `MERGED` or `CLOSED` — the work has landed
or been abandoned and the worktree can go. The tool lists each stale worktree with a
ready-to-run `cwrm <name>` cleanup command.

```
WORKTREE              BRANCH                       TICKET                                                 KEY        PR
gecko-dev-automation  main                         —                                                      heuristic  —
agent-links           feat/planning-02-links       #02 (in-progress on branch, open on main)              branch     #42 OPEN
agent-archive         feat/lead-inbox-12-artifact  #01 (done on branch) + #02 (done on branch) + 10 more  branch     #43 OPEN
worktree-linking      feat/planning-03-plan-links  #03 (open on main)                                     heuristic  #41 MERGED

Stale worktrees (PR merged/closed) — safe to clean up:
  worktree-linking  (PR #41 MERGED)  →  cwrm worktree-linking
```

**`--json` is the machine surface.**
`npm run plan:links -- --json` prints the same rows as one JSON document and writes nothing, so it is safe from a read-only station (it is what the conductor's board read consumes).
The document is a bare array with **one object per worktree**:

```json
[
  {
    "path": "/repo/.claude/worktrees/agent-links",
    "name": "agent-links",
    "branch": "feat/planning-02-links",
    "key": "branch",
    "tickets": [
      {
        "file": "docs/done/machine-readable-board/02-links-read-ticket-state-from-branches.md",
        "ticket": 2,
        "title": "plan:links reads ticket state from live branches",
        "statusOnBranch": "in-progress",
        "statusOnMain": "open"
      }
    ],
    "pr": { "number": 42, "state": "OPEN", "url": "https://github.com/o/r/pull/42" },
    "stale": false
  }
]
```

`pr` is `null` when no PR matches the branch, `tickets` is `[]` when neither key found one (a detached worktree, or the main checkout), and `statusOnMain` is `null` for a ticket file that exists only on the branch.
An empty board prints `[]`, never prose, so a caller never has to special-case a sentence; the "gh unavailable" notice goes to stderr and cannot corrupt the document.

## `plan:doctor` — is this install complete?

`scripts/plan-doctor.mjs` — answers "is everything `/automation-init` should have wired actually here, and does it agree with itself?"
A half-finished install does not fail loudly on its own: a repo whose `scripts/` and config landed but whose `docs/` never did simply reads as an empty board.
The doctor names each gap with its remedy, up front.

```bash
npm run plan:doctor                  # audit this repo
npm run plan:doctor -- --root <path> # audit another checkout
```

`--root` is its only flag; any other flag is a usage error (exit 1).

**What it checks.**

- **The provenance block, first.** Which root it measured, that root's branch and HEAD, and the package the doctor runs from, checked to belong to that tree — so a green run against the wrong tree is visible.
- **The planning root** exists; when it does not, that error is listed before every path it explains.
- **The install pieces**: the convention (`docs/CLAUDE.md`), the ticket templates, the boards with their markers, the config, and `package.json`.
  The inbox and the deferred bucket are only warned about, because an install that predates them is still complete.
- **The toolchain**, in the shape the repo has: a package install (a leftover copy of the scripts beside it is an error), this repo's own dogfood layout, or a pre-0.72 install of copied scripts (a warning with the upgrade path).
  On a package install it also warns when the pinned package differs from the installed plugin version, or when the repo's convention files drift from the package's.
- **The gate**: every npm-script segment of the configured `gate` command names a script `package.json` defines.
- **The review policy**: the `reviewPolicy` block's shape and consistency, including the hard class's `demote` key; a config with only the legacy keys has them derived into a block and validated the same way, and a config with both is checked for contradiction.
  A sensitive path that matches no tracked file is a warning, since the gate is then a no-op for it.
- **`ticketSize`**: its shape when present (absent is a hint); with the axis on, a warning on a ticket whose acceptance criteria outnumber the `M` mark without an `L` estimate.
- **`verification`** (shape in `_conventions/verification.md`): an absent block is a warning that runtime verification is off.
  A legacy block, with neither `runtimePaths` nor `criteriaRequiredFrom`, is a warning too, naming the remedy: its rules are inactive and the install still looks complete; its other keys are checked as usual.
  A present block is an error when its shape is wrong — not an object, an unknown key, a missing or non-path `recipe` or `featureMap`, a missing or non-boolean `isolatable`, an `evidenceMaxBytes` that is not a positive integer, a `runtimePaths` missing beside a `criteriaRequiredFrom` or one that is not a non-empty array of patterns the path-pattern dialect accepts, a `criteriaRequiredFrom` missing beside a `runtimePaths` or one that is not a real `YYYY-MM-DD` date — and when its recipe or feature map is not a file in the repo, so a repo that lost its recipe never passes as one that has none.
  It is an error too when the repo ignores the recipe or the feature map, since an ignored file is never committed; the remedy names the `.gitignore` exception that re-includes it.
  A tracked or intent-to-add file (`git add -N`) passes under a matching rule, because git never reports an indexed path as ignored; an ignored path that is also missing reports the ignore alone, the cause of the gap; and a failing ignore query is its own error, never read as "not ignored".
  A `runtimePaths` pattern that matches no tracked file is a warning, as an unmatched sensitive path is, since it then declares nothing as runtime behavior.
- **The evidence cap**: a ticket's evidence folder (`<feature>/evidence/NN/`, in any bucket) whose files total more than `evidenceMaxBytes` (2 MiB when unset, and when the block is absent) is an error naming the ticket, the folder's size and the limit; git-ignored files are not counted.
- **`.gitignore`** covers the worktree flow (a warning).
- **Pre-plugin hook wiring**: a hook entry in `.claude/settings.json` or `.claude/settings.local.json` that runs `worktree-lock.mjs`, `guard-locked-git.mjs` or `guard-worktree-main.sh` from the repo's `.claude/hooks/` is an error, one per settings file and hook file, naming its events.
  The plugin wires those hooks itself, so such an entry is a second, stale lock or guard running beside the shipped one.
  The repo's own hooks are never reported, and an absent or unparsable settings file is no finding of this check.
- **The tickets**: the cited-line audit warns when a ticket ahead of execution cites a file that does not exist or a line past its end; deferred and terminal tickets are not audited.
- **Moved planning paths**: a warning for each path under `<planningRoot>/open/`, `/deferred/` or `/done/` that names nothing in the working tree, cited in any tracked Markdown file outside `<planningRoot>/done/` and any `findings/done/`.
  It names the citing file and line, and, when exactly one candidate exists, where the path moved: the same path under another lifecycle bucket, or the same finding under its feature's `findings/done/`.
  An `inbox/` path is not checked, because a lead is deleted when it leaves the inbox and the backlink to it outlives it; a token carrying `<`, `>`, `*` or `{` is a placeholder, and one carrying an elision (`…` or `...`) a shorthand, neither a citation; trailing `.`, `,`, `)`, `:` and backticks are stripped, and a `#fragment` or `:line` suffix cites the path before it.
  The archive is not scanned, because a finished record's citations describe when it was written, and neither is a non-Markdown file.
- **The findings**: the archive rule warns on a finding in the wrong place (`settled` or `none` outside `findings/done/`, `ticket`, `trigger` or `open` inside it); a `receiver` that names no ticket of the finding's own feature is an error, one that names a finished ticket a warning; and the scope guard warns when a ticket ahead of execution touches a path an open finding cites without naming the finding.

**Output and exit codes.**
Each error prints as `✗ <what>` with a `fix:` line on stderr, each warning as `⚠ <what>` with a `fix:` line, each hint as `ℹ <what>; <remedy>` on stdout.

| Exit | Meaning | Last line |
|---|---|---|
| **0** | no error; warnings and hints may be listed above | `✓ plan:doctor — install looks complete (N warning(s) above).` |
| **1** | at least one error, or a usage error | `plan:doctor — N problem(s) found. This install is incomplete.` |

Warnings and hints never move the exit code: an older but valid install stays green on an upgrade.

## Where they sit in the workflow

Three of them map onto the [safe sequence](./parallel-ticket-execution.md#the-safe-sequence) for
parallel work:

1. **Author tickets**, then keep the dashboards honest with `plan:status` (and let
   `plan:status -- --check` gate CI).
2. **`plan:overlap -- <feature>`** decides which open tickets may run as a parallel wave.
3. Launch one worktree per disjoint ticket.
4. **`plan:links`** tells you which worktrees have landed so you can `cwrm` them.

**`plan:sync`** belongs to the single-ticket path instead: run it on a ticket branch before work starts when the base is behind, and again before reporting its PR as landable.

**`plan:verdict`** belongs at the PR: on the drafted body before it opens, and in CI on the opened PR, whose body is not part of the diff.

**`plan:gate`** runs the gate wherever it runs: the full gate before a PR opens, and in CI on the opened PR with `--base` set to its base, so a planning-only PR runs the plan part alone.

**`plan:context`** belongs after a ticket's run, on the machine that ran it: it reads that machine's transcripts for the ticket's branch.

**`plan:doctor`** sits outside the loop: run it after `/automation-init`, after a plugin update, and whenever a board reads as unexpectedly empty.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `plan:status -- --check` fails as "stale" | The generated tables diverged from frontmatter — usually a hand edit inside the markers, or an item moved `open/`↔`done/`. Run `npm run plan:status` and commit the regenerated tables. |
| `plan:status` throws `✗ <feature>: …` and writes nothing | A convention violation (missing field, wrong status for the bucket, `blocked` without `blocked_by`, or a dangling `blocked_by` id). Fix the named ticket's frontmatter. |
| A feature shows `unmanaged` in the portfolio | Its `README.md` is missing one or both `TICKETS` markers. Add both markers around where the table should go. |
| A ticket PR shows `CONFLICTING` and only generated `README.md` tables conflict | Another PR landed first and both regenerated the same board. Run `npm run plan:sync` on the ticket branch, re-run the gate, push. Never resolve the table by hand. |
| `plan:sync` exits **2** | The conflict is in a hand-written file or in a dashboard's prose, or the merged board is invalid; stderr names the files. The branch is unchanged. An agent stops and reports; a person resolves it in their own terminal with an ordinary `git fetch` + `git merge`, then `npm run plan:status` (see *What exit 2 still leaves to a person*). |
| `plan:sync` exits **1** with "rejected the merge commit" | A commit hook refused the merge commit. The merge itself was clean and has been rolled back. Fix what the hook names and run it again. |
| `npm run plan:sync` reports a missing script | The checkout predates 0.50.0, or was cut from a base that does. On the base branch, install the package at the plugin's exact version (`npm i -D -E @gecko2ai/gecko-dev-automation@<version>`) and point the `plan:*` lines at its bins (`"plan:sync": "plan-sync"` and the seven beside it); re-running `/automation-init` does both. A worktree cut before that cannot refresh itself and is recreated from the updated base. |
| `plan:sync` exits **1** with "uncommitted changes" | Commit first. It refuses a dirty tree so that an aborted merge can restore the branch exactly. |
| `plan:overlap` reports `UNKNOWN` | A ticket has no `## Files in scope` table (or its first column is all prose, no backtick paths). Add the table — a ticket that can't declare its scope can't be certified for a wave. |
| `plan:links` shows a `TICKET` as `—` with `KEY: heuristic` | The branch has changed no ticket file under `<planningRoot>/open`, so the branch key had nothing to read and the fallback stem heuristic found no confident match — it prefers a dash over a wrong guess. The row flips to `KEY: branch` as soon as the executor sets `status: in-progress` on its ticket; until then the worktree/branch/PR columns are the authoritative part. |
| `plan:links` shows a ticket under `KEY: heuristic` that looks wrong | A `heuristic` row is a guess from the branch *name*, not a fact: the branch may belong to another feature that reuses the same `#NN`. Treat it as *possibly* that ticket, and read `KEY: branch` rows as the certain ones. |
| `plan:links` prints "gh unavailable" | `gh` is missing or unauthenticated; PR/stale columns are dropped, the rest still works. Run `gh auth login` to restore them. |

## Links

- Toolchain hub: [parallel-ticket-execution.md](./parallel-ticket-execution.md)
- The convention these tools enforce: [CLAUDE.md](../CLAUDE.md)
- Worktree mechanics (`cw` / `cwrm` / `wts`): [how-worktrees-work.md](./how-worktrees-work.md)
- Worktree lock & git-guard: [worktree-lock.md](./worktree-lock.md)
- Scripts: `scripts/planning-status.mjs`, `scripts/plan-overlap.mjs`, `scripts/plan-links.mjs`,
  `scripts/plan-sync.mjs`, `scripts/plan-doctor.mjs`, and the shared `scripts/lib/`
  (the live files are the source; they ship in the package `@gecko2ai/gecko-dev-automation`)
