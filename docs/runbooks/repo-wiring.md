# Runbook: repo wiring — `/automation-init`, config, and the tracked helpers

**Purpose:** how the plugin *lands* in a repo and how it is *configured* there — the one-time
`/automation-init` step, the per-repo `.claude/automation.config.json` that de-couples the
skills from any one project's paths, the `.worktreeinclude` file-copy list, and the
`package.json` scripts.
This is the "make it work in my repo" runbook; the day-to-day pipelines are in
**[ticket-pipeline.md](./ticket-pipeline.md)**.

## Plugin vs. repo — the split

The plugin ships the **brain** — skills, agents, and worktree-safety hooks — and those work
the moment the plugin is installed (`/plugin install gecko-dev-automation`), because the hooks
are wired against `${CLAUDE_PLUGIN_ROOT}`, never against a consumer's `.claude/`.
What a plugin **cannot** do on its own is drop repo-local content and patch repo-local files.
That is the job of `/automation-init`, run **once**, in the **main checkout** of a fresh repo.

## `/automation-init` — the one-time wiring

`automation-init` is an **operator**: it does the mechanical copies and patches itself, asks
the human only for the few repo-specific values, and **never overwrites an existing file**
without surfacing it first (every copy is skip-if-exists).

What it does, in order:

1. **Registry and package.**
   Writes `.npmrc` with the one line `@gecko2ai:registry=https://npm.pkg.github.com` if absent, and never a token.
   Then runs `npm i -D -E @gecko2ai/gecko-dev-automation@<plugin version>` (`-E` is `--save-exact`), the exact version read from the plugin's `.claude-plugin/plugin.json`, so both `package.json` and the lockfile pin it.
   On `401`, `403` or `404` it stops and prints the remedy from **Registry setup** below.
2. **Planning convention + templates.**
   Copies `docs/CLAUDE.md`, `docs/_conventions/` and `docs/_templates/` from the installed package (`node_modules/@gecko2ai/gecko-dev-automation/docs/`) into `docs/`.
   It creates `docs/open/`, `docs/done/`, `docs/deferred/` and `docs/inbox/` empty; `npm run plan:status` creates their indexes.
3. **Runbooks + overview.**
   Copies the package's `docs/runbooks/*.md` into `docs/runbooks/`, and `automation-overview.html` from the plugin into `docs/`.
   The glob means a new runbook ships with no edit here; migrating an existing local convention onto the planning inbox is covered by **[lead-inbox.md](./lead-inbox.md)**.
4. **The `plan:*` lines in `package.json`.**
   Adds each absent `plan:*` line in the bin form of the table below.
   An existing line of the old form `node scripts/<tool>.mjs` is rewritten to its bin form, the one surfaced exception to "existing scripts untouched", and each rewritten line is listed.
   Any other existing value is left alone and reported.
5. **Old copies.**
   If any of the five tools of a copy-based install, or its `.test.mjs`, still sits under `scripts/`, lists them and asks before deleting; it deletes only what the human confirms.
   A tool copy left in place is what `npm run plan:doctor` reports as a stale-copy error.
   See **[plan-scripts.md](./plan-scripts.md)** for the tools themselves.
6. **Worktree wiring** — copies the `.worktreeinclude` example if absent (see below), and
   appends the two `.gitignore` entries the worktree flow needs if they are missing:
   `.claude/worktrees/` and `node_modules` **without** a trailing slash. Append-only; an
   existing `.gitignore` is never rewritten or reordered. The bare `node_modules` matters
   because the worktree copy is a **symlink**, which the directory-only `node_modules/`
   spelling does not match — see **[how-worktrees-work.md](./how-worktrees-work.md)**.
7. **Per-repo config** — copies the example to `.claude/automation.config.json`, then asks the
   human for `mainBranch`, this repo's **sensitive paths**, and any **stop reminders**, and
   writes the answers in. *This is the de-coupling step.*
   A new config gets the gate split into a `plan` and a `product` part, the product part built from the repo's own `lint`, `typecheck`, `test` and `build` scripts; an existing config's `gate` is left as it is, a string gate included (see **Splitting the gate** below).
8. **Stop reminders (optional)** — if any were named, wires a project Stop-hook in the repo's
   *own* `.claude/settings.json` (kept out of the plugin by design).
9. **The `cw` helper** — prints the worktree shell function for the human to paste into their
   `~/.bashrc` once per machine (a shell function can't be installed by a plugin). Full picker
   version: **[how-worktrees-work.md](./how-worktrees-work.md)**.
10. **Verify.**
    Runs `npm run plan:status`, which creates and renders the board and inbox indexes, then `npm run plan:doctor`.
    A clean doctor confirms the installed package, the convention folder, the `package.json` wiring and the config are consistent.

**After init**, the entry point is `/conductor`; everything else (`/lean-ticket`,
`/execute-tickets`, `/orchestrate-wave`, `/merge-coordinator`, the four agents, the worktree
hooks) is already live from the plugin install.

**Optional, after init: runtime verification.**
The recommended first step is `/verification-survey` (`gecko-dev-automation:verification-survey`): it measures every entry point the repo has, in any domain, chooses a method per entry and researches the tools against dated sources, and writes a verification plan the human approves; it builds nothing.
The config's `verificationPlan` key names the plan, and `plan:doctor` checks it (`docs/_conventions/verification.md` › *The verification plan*).
`/verification-setup` (`gecko-dev-automation:verification-setup`) generates the repo's verification recipe, proves it live, and writes the config's `verification` block, so code PRs can reach `live-verified` instead of stopping at `test-verified`; it builds from the approved plan when there is one, and works without it.
It is a separate, human-initiated step because it needs the human's approval of the tools it will use; without it the spine is unchanged and `plan:doctor` warns that runtime verification is off.
What the recipe is, and what the block holds: `docs/_conventions/verification.md`.

## Registry setup

The package `@gecko2ai/gecko-dev-automation` is private on GitHub Packages, and every read of it needs authentication.
Three things are set up once each, all by a person; `/automation-init` does none of them and never writes a token.
The source is ADR-5's appendix (`docs/reviews/adr/ADR-5-scripts-ship-as-npm-package.md`).

### Each developer machine, once

Create a **classic** personal access token with the single scope `read:packages` (Settings → Developer settings → Personal access tokens → Tokens (classic)).
Fine-grained tokens do not work with GitHub Packages.
Add one line to `~/.npmrc`, never to a repo:

```
//npm.pkg.github.com/:_authToken=<token>
```

Nobody needs `write:packages`: publishing happens only from the plugin's release workflow.
A `401` or `404` from `npm i` or from `npm view @gecko2ai/gecko-dev-automation versions` means the token is missing, is fine-grained, or lacks `read:packages`.

### Each consumer repository, once: Manage Actions access

On `github.com/orgs/Gecko2AI/packages`, open the package, then Package settings → **Manage Actions access** → Add repository → select the consumer repo → role **Read**.
From then on that repo's workflows read the package with their own `GITHUB_TOKEN` and no secret.

### Each consumer repository's CI: the `setup-node` block

The consumer's `.npmrc` already carries the registry line (`/automation-init` step "Registry and package").
The workflow authenticates with the job's own token:

```yaml
permissions:
  contents: read
  packages: read
steps:
  - uses: actions/setup-node@v7
    with:
      node-version: 22
      registry-url: https://npm.pkg.github.com
      scope: '@gecko2ai'
  - run: npm ci
    env:
      NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
  - run: npm run plan:status -- --check
```

The plugin writes no workflow file into your repo: this block lives only in this runbook, and the consumer adds it to its own CI.
For the verdict check it ships an example, `repo-template/verdict-check.github-actions.example.yml`, whose contract is `docs/_conventions/verification.md` › *The CI contract*.
For the gate it ships `repo-template/gate.github-actions.example.yml` (**Splitting the gate** below).
A consumer outside the org, or one not yet granted read access, needs a classic PAT with `read:packages` stored as a repository secret and used as `NODE_AUTH_TOKEN` instead.

## `.claude/automation.config.json` — the de-coupling config

This one file holds everything repo-specific, so the skills stay generic and read their
answers from here instead of hard-coding them.
`conductor` reads it at the **start of every invocation**; `orchestrate-wave` and
`execute-tickets` read it too.
If it is missing, the skills fall back to the shipped example paths and note that
`/automation-init` has not been run.

| Key | Purpose |
|---|---|
| `mainBranch` | The default branch. Skills say "`main`" as an example but use this value. |
| `prTool` | How PRs are opened/read (`gh`). |
| `planCommands` | The npm-script names for `plan:status` / `plan:overlap` / `plan:links` / `plan:doctor` / `plan:sync` / `plan:verdict` / `plan:gate` / `plan:context`. |
| `gate` | **The repo's own validation gate.** What every completed ticket must pass before its PR opens; the planning convention and the ticket template reference this key instead of hardcoding commands. Two shapes: an object with exactly the two non-empty `&&`-chained command strings `plan` (the `plan:*` checks) and `product` (lint, typecheck, test, build), e.g. `{ "plan": "npm run plan:doctor && npm run plan:status -- --check", "product": "npm test" }`; or one `&&`-chained command string, the shape older installs have. The **full gate** of an object is `plan && product`, so the product part runs only when the plan part passed; the full gate of a string is the string. Must name only scripts the repo actually defines: `npm run plan:doctor` fails on any `npm run X` segment whose script is missing from `package.json`, naming the part (`gate.plan` / `gate.product`) of an object, and fails on an object with any other member, a missing member, or a member that is not a non-empty string. It warns, never fails, on a string gate (pointing at the split) and when the key is absent, so older installs still pass. |
| `reviewPolicy` | **The review policy's mechanical half.** Declares the sensitivity classes (path patterns per class), the per-class review floor, and wave eligibility; what those mean and how they are applied is owned by **`docs/_conventions/review-policy.md`**. |
| `sensitivePaths` | **LEGACY** — superseded by `reviewPolicy`. A config still carrying it resolves into the effective policy (its entries become the hard class); `plan:doctor` warns. |
| `waveExcludePaths` | **LEGACY** — superseded by `reviewPolicy`: wave eligibility now derives from the class, so no separate exclusion list exists. Resolved the same way; `plan:doctor` warns, and errors on an entry the hard class does not cover. |
| `stopReminders` | Optional project-specific Stop-hook reminders (e.g. a local DB stack to shut down). Empty = none. |

What a class means, which review floor it triggers, and why a hard-sensitive ticket is never
waved are all answered by the policy home — the `reviewPolicy` block above plus
**`docs/_conventions/review-policy.md`** — never by this runbook.

> Tuning example: the shipped example config carries VisionHub's class members as defaults
> (`supabase/…`, `src/lib/platform/…`, in the canonical trailing-slash dir-prefix form). This
> plugin's *own* config replaces them with the plugin's safety-critical files (the lock core,
> the two git-guards, the merge-coordinator core) — a bug in any of those breaks the safety
> guarantees the plugin sells, so they are the hard class here. Retune the class members per
> repo; the classes themselves and their floors stay the policy home's.

### Splitting the gate

A split `gate` is an object with a `plan` part, the `plan:*` checks, and a `product` part, everything else (the shape is the `gate` row above).
What it buys is CI time: `npm run plan:gate -- --base <ref>` runs only the plan part when the diff against the base is planning-only, and the plan part, then the product part, for any other diff.
What counts as planning-only is defined once, in **[plan-scripts.md](./plan-scripts.md)** › `plan:gate`; in short, only the four planning buckets, never the convention files beside them.
A string gate is still valid and always runs whole, so an install that predates the split loses nothing; `npm run plan:doctor` warns about it, and splitting it means moving its `plan:*` segments into `plan` and the rest into `product`, in the order they ran.
`/automation-init` writes the split shape into a new config and leaves an existing `gate` alone.

The CI side is one job: `repo-template/gate.github-actions.example.yml`, which a consumer copies by hand into `.github/workflows/` (`/automation-init` never copies it).
It runs on every pull request with no `paths` filter, installs the package as **Registry setup** says, checks out with `fetch-depth: 0`, and calls `plan:gate` with the PR's base.
The missing filter is the point: a path-filtered workflow that is skipped leaves a required status check pending, and a planning-only PR still needs its plan part.
With a string gate the same workflow runs the whole gate on every PR, which is how a string gate always ran, and never a missed check.

## `.worktreeinclude` — machine-local files carried into worktrees

Lists the files that `claude --worktree <name>` copies into each new worktree.
Only paths that match here **and** are git-ignored are copied — tracked files travel via the
normal checkout and must **not** be listed.
Since `.claude/` is selectively tracked (hooks, agents, `settings.json`, and the shipped
skills all ride the checkout), what remains here is only the genuinely machine-local,
git-ignored files:

```
.env.local
.mcp.json
.claude/settings.local.json
```

The surrounding worktree mechanics — `cw` / `cwrm` / `wts`, the `node_modules` symlink,
cleanup — are in **[how-worktrees-work.md](./how-worktrees-work.md)**.

## `package.json` scripts

Nine npm-run aliases.
`/automation-init` writes the eight `plan:*` ones into a consumer repo, each running a bin of the installed package `@gecko2ai/gecko-dev-automation`.
The plugin's own repo is the package, so its dogfood lines run the same tools by path (`node scripts/<tool>.mjs`), and `plan:doctor` accepts either form there.

| Script | Runs | Notes |
|---|---|---|
| `npm test` | `vitest run` | One-shot (non-watch) run of the vitest suite — the tested cores (worktree-lock, merge-coordinator, and the `plan:*` pure functions). The CI/`npm test` gate. |
| `npm run plan:status` | `plan-status` | Regenerates the planning dashboards; `-- --check` is the no-write CI gate. |
| `npm run plan:overlap -- <feature>` | `plan-overlap` | Wave-eligibility check. |
| `npm run plan:links` | `plan-links` | Worktree ↔ ticket ↔ PR linker. |
| `npm run plan:sync` | `plan-sync` | Merges the base's remote tip into the current ticket branch and regenerates the dashboards; safe inside a worktree. |
| `npm run plan:doctor` | `plan-doctor` | Audits the install in one pass: docs tree, the installed package and its bins, `package.json` wiring, config keys. |
| `npm run plan:verdict -- --base <ref> --body <file>` | `plan-verdict` | Checks that a PR whose diff touches `runtimePaths` carries its one verdict line; exit codes in [plan-scripts.md](./plan-scripts.md). |
| `npm run plan:gate` | `plan-gate` | Runs the config's `gate`: the full gate by default, `-- --part plan` or `-- --part product` for one part, `-- --base <ref>` for the parts that diff needs; modes and exit codes in [plan-scripts.md](./plan-scripts.md). |
| `npm run plan:context -- --branch <name>` | `plan-context` | Measures from this machine's Claude Code transcripts the context one ticket's run consumed, per role and in total; always exit 0, `unmeasured` with a reason when there is nothing to measure. |

`plan:status`, `plan:overlap`, `plan:links`, `plan:sync`, `plan:doctor`, `plan:verdict`, `plan:gate` and `plan:context` are documented in full in
**[plan-scripts.md](./plan-scripts.md)**.

## Links

- Day-to-day pipelines: [ticket-pipeline.md](./ticket-pipeline.md)
- Planning tools: [plan-scripts.md](./plan-scripts.md)
- Worktree mechanics: [how-worktrees-work.md](./how-worktrees-work.md)
- The convention `/automation-init` lands: [CLAUDE.md](../CLAUDE.md)
