# Execution modes and the parallel toolchain

Reference for `docs/CLAUDE.md`. Read this when you pick a feature's execution mode, launch a wave, or write a path pattern.
The convention states which mode is the default and that the choice is made once per feature; this file states what each mode actually requires.

## The three modes

Pick once per feature, before starting.

**Merge-gated (the default).**
Tickets run in `blocked_by` order, one at a time — finish a ticket, open its PR, stop.
The next ticket starts only after merge.
Required for a hard-sensitive ticket (`_conventions/review-policy.md` defines the class).
Merge-gated PRs of *different* features can still be open together, and each one rewrites the generated boards, so the later one may conflict in a dashboard once the earlier one lands.
That conflict is never resolved by hand: `npm run plan:sync` on the ticket branch merges the base and regenerates (`_conventions/generator.md` › *Concurrent PRs and `plan:sync`*).

**Stacked (opt-in).**
For mechanical multi-ticket work: continue past an open PR by branching ticket N+1 off ticket N's head; the PR targets ticket N's branch.
Merge bottom-up; GitHub retargets automatically.

**Wave (opt-in).**
Dependency-free tickets with **provably disjoint "Files in scope" tables** may run in parallel, each in its own git worktree.

- `npm run plan:overlap -- <feature>` mechanically checks disjointness (it exits non-zero when dependency-free tickets overlap), so run it as the wave-eligibility gate. Any file overlap → serialize those tickets.
  It reads each table's first cells in either spelling: the first backtick span, `` `src/app.js` ``, or a bare path-like token of the dialect below, `src/app.js` (`isBarePath` in `scripts/lib/files-in-scope.mjs` is the one definition).
  Any other cell, such as prose, a placeholder like `<path>` or a no-scope word like `none`, names no path, so a ticket with only those cannot be certified disjoint.
- Merge in ticket-number order. On a **semantic** merge conflict, abort the merge and re-execute the conflicting ticket against the merged tree — never hand-resolve a semantic conflict (it silently picks a side).
- Max 3 concurrent.
- A hard-sensitive ticket is excluded from waves and stays merge-gated; `plan:overlap` derives that exclusion from the policy's hard class (`_conventions/review-policy.md`).
- Wave integration is performed by the `merge-coordinator` skill (`${CLAUDE_PLUGIN_ROOT}/skills/merge-coordinator/`): a serial gated merge onto an `integration/<feature>` branch that resolves only mechanical residue behind the green gate, while sensitive paths and semantic conflicts stop for a human and it never merges to `main`.
- **The version bump is not a wave write.** Version manifests (`.claude-plugin/plugin.json`, `package.json`, and the release ref in `.claude-plugin/marketplace.json`, in a plugin repo) are never listed in Files-in-scope, so `plan:overlap` never sees a false collision on them.
  A wave's ticket PRs target `integration/<feature>` and carry no bump; CI's `version-guard` check waives the bump for a PR whose base is `integration/*`.
  The single integration PR into `main` carries the bump and is guarded like every other PR into `main`, so nothing reaches `main` unbumped.
  Merge-gated and stacked ticket PRs target `main` directly and bump as before.
  Decision and reasoning: `done/harness-hygiene/08-version-bump-vs-wave-eligibility.md` › Decision.

In every mode: an execution run never merges its own PRs.

## Parallel-execution toolchain

The tools that make wave/parallel runs safe — the `plan:overlap` eligibility gate, `plan:links` (worktree↔ticket↔PR tracking), the automatic worktree lock + git-guard, and the gated merge-coordinator — are mapped end to end in **`docs/runbooks/parallel-ticket-execution.md`**.
Start there before launching a wave.

## Path-pattern dialect (authoritative)

Wherever the toolchain names sensitive or in-scope paths — the config's `sensitivePaths` / `waveExcludePaths`, the merge-coordinator halt-list, and each ticket's Files-in-scope — the dialect is:

- a pattern ending in `/` is a **directory prefix**, covering everything beneath it;
- a pattern without one is an **exact file**.

This trailing-slash form is canonical.
For backward compatibility the merge-coordinator matcher also folds the legacy `foo/**` and `foo/*` glob spellings of a directory prefix to the `foo/` form, so a consumer config written either way still halts on everything under the directory.
