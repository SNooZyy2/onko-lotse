# The review policy — how much scrutiny a change must receive

Reference for `docs/CLAUDE.md`. Read this at any decision point that asks "which review does this diff get".
This file and the `reviewPolicy` block in `.claude/automation.config.json` are the policy's **only two homes**: the block carries what a machine can evaluate, this file carries what only prose can, and each names the other.
Every other surface — a skill, an agent, a runbook — **cites** one of the two; none restates them.
If you are about to copy a list from this file into another one, stop: the copy will be wrong the day after the next policy change, silently, and in a safety-relevant direction.

## The three classes

Every diff is in exactly one class.
The tests run in order — hard, then soft, then neither — and the first match wins, so a path that falls under both a hard and a soft pattern is hard.
Class is decided from the ticket's files-in-scope before work starts, and re-checked against the real diff before the PR opens.

**Hard-sensitive.**
The change *touches* a path in `classes.hard.paths`, or its behavior falls in a `classes.hard.categories` name.
The shipped category names are `migration` (any DB schema or migration change), `rls` (row-level-security policies), `auth` (authentication or authorization flows), and `credit` (anything that computes, charges, or refunds money or credits).
Credit logic is hard-sensitive **here, in this sentence, once** — no matter which executor runs the ticket, waved or not.

**Soft-sensitive.**
Not hard, but the change *touches* a tenant or privilege boundary: the shipped category names are `service-role` (code running with the service-role client or an equivalent privileged credential), `tenant-boundary` (logic that scopes data by tenant, org, or user id), and `storage-delete` (deleting or overwriting storage by a caller-influenced prefix).
`classes.soft.paths` may add repo-specific paths.

**Neither.**
Everything else.

The trigger verb is **touches**, in every class test: a diff that touches a classed path is in the class, whether or not the touched lines changed behavior.
Recall over precision, decided once — a false positive costs one extra review section, a false negative is an unreviewed tenant-boundary diff.

A repo's concrete paths and category selections live in its own config block; the class *meanings* live only here.
The config never defines what a category means, and this file never lists a repo's paths.

## The floor — a minimum, never a script

Per class, the floor names the review that is **mandatory**.
An executor may always exceed its floor by judgment; it may never undercut it.
Depth above the floor is the executor's call — that is the division of labor: policy owns the minimum, judgment owns the rest.

| Class | Floor |
|---|---|
| hard | the `security-audit` station, the `security-lens` review section, and the `human-checkpoints` before merge |
| soft | the `security-lens` review section |
| neither | the baseline spine (implement → independent review → gate) — no mandatory security stations |

Station vocabulary, defined once: `security-audit` is the adversarial specialist station (the `security-audit` agent); `security-lens` is the security section of the one adversarial reviewer's checklist; `human-checkpoints` are the named stop-points a human must pass explicitly before the change lands.
A floor entry in a config block must be one of these names.

## Wave eligibility — derived, not listed

A **hard-sensitive ticket is never waved**; soft and neither are wave-eligible.
`waveEligible.hard` is therefore always `false` — a config that says otherwise is invalid, not a preference.
There is no second, independent exclusion list to keep in agreement with the classes: eligibility follows class.
(Older configs carrying `waveExcludePaths` keep working; `plan:doctor` reports the key as superseded by the policy block.)

## Demotion by file suffix

The hard class may name file suffixes that are reviewed as a named softer class, so a README next to a hard-sensitive directory does not keep its ticket out of every wave:

```jsonc
"hard": { "paths": ["supabase/functions/"], "categories": [], "demote": { "suffixes": [".md"], "to": "soft" } }
```

The rules, applied the same way by every consumer of the hard class (`plan:overlap`'s wave exclusion and the merge-coordinator's halt list):

1. A **file** that touches a hard path and whose name ends in one of `demote.suffixes` is in class `demote.to` instead of hard.
   It is wave-eligible exactly when `to` is.
2. The demotion applies to files only, never to a directory entry.
   A files-in-scope entry naming a directory beneath a hard directory stays hard (it also allows the code files beneath it); so does an entry above a hard path.
   Only a file matched by a hard **directory** pattern can be demoted; an exact-file hard pattern never demotes.
3. The demotion applies to the path test only.
   A diff whose behavior falls in a hard category stays hard whatever endings its files carry.
   Categories are judged by the executor, not the tools, so this rule is the executor's to apply.
4. A diff with one hard file that is not demoted is hard, even if everything else is prose.
5. `to` is `soft` or `neither` and nothing else.

The suffix is matched at the **end** of the file name, case-sensitively: `README.md` is demoted, `README.md.ts` and `README.MD` are not.
A spelling the list does not name stays hard.
A path that is not a clean relative file path — an empty, `.` or `..` segment, a trailing `/`, a backslash, or a control character — stays hard too, so a crafted path cannot leave the hard class through demotion.

`soft` is the usual target.
Prose next to a guard carries security statements readers rely on, and the `security-lens` catches a wrong one; the `security-audit` station and the `human-checkpoints` are what a file without runtime behavior does not need.

**Fail-safe polarity: anything invalid demotes nothing.**
`plan:doctor` reports each invalid shape as a named error: `demote` not an object with exactly `suffixes` and `to`, an empty `suffixes` list, a suffix that does not start with `.` (or carries a path separator, whitespace or a control character), a `to` other than `soft` or `neither`, and a `to` the block's `waveEligible` does not mark `true`.
An exact-file entry in `classes.hard.paths` that itself ends in a demoted suffix is a contradiction the doctor rejects, not one it resolves.
A `classes.hard.paths` list that is empty, or carries any entry that is not a non-empty string without leading or trailing whitespace, demotes nothing either — the doctor rejects the bad entry, and no consumer carries a demotion through a block it rejects.
"Invalid" here is judged on the `demote` key and `classes.hard.paths` only: another defect in the block (such as `waveEligible.hard: true`) is an error the doctor reports but does not by itself disable the demotion, because the merge-coordinator cannot run the doctor's whole-block audit and gating only the doctor's side would make the consumers disagree.
Demotion is a property of the hard class only: `demote` on `classes.soft` is an unknown key.
A policy derived from the legacy keys (`sensitivePaths` / `waveExcludePaths`) never demotes, and neither does a merge-coordinator halt list that fell back to the legacy keys or to its built-in default.

## The exits — a closed list

A review run ends in exactly one of these states, and there is no other legal terminal state:

1. **PASS** — every finding resolved (or none); the PR opens clean.
2. **PASS with deferred items** — out-of-scope observations recorded as findings in the feature's `findings/` (`_conventions/findings.md`), or as leads in the inbox on a loose item; the diff itself is clean.
3. **WARN-note PR** — a *non-security* finding still stands after the bounded fix rounds; the PR opens with an explicit `WARN: unresolved <finding>` in its description.
   Never for a security finding.
4. **Security halt** — a security finding (from the `security-audit` station or the `security-lens`) still stands after the bounded fix rounds: the run **halts**.
   The branch is pushed, **no PR is opened**, and a human is notified with the finding attached.
   There is never a third fix round and never a WARN-note for the security class.
5. **Escalation** — the run stops and hands the ticket to a heavier executor (mis-routed shape, or mid-run reclassification below).
6. **BLOCKED** — inside a wave: the run stops and reports to the orchestrator (see below).

## Mid-run reclassification

The diff on disk outranks the ticket's claimed class: when the real diff turns out more sensitive than the ticket said, the discovered class applies from that moment.

- **In a single run** (one executor, one worktree): reclassify, then **re-arm in place** — the now-required floor stations run before the PR may open.
  Do not restart, do not silently continue with the old floor.
- **Inside a wave**: **stop**.
  Mark the ticket `BLOCKED`, report the discovered class to the orchestrator, and end the run — a hard-sensitive diff never continues executing in parallel, because the wave's isolation guarantees were computed from the old class.

## The mechanical half

The config block's shape (the block lives in `.claude/automation.config.json`; the example ships in `repo-template/automation.config.example.json`):

```jsonc
"reviewPolicy": {
  "classes": {
    "hard": { "paths": ["supabase/migrations/"], "categories": ["migration", "rls", "auth", "credit"] },
    "soft": { "paths": [], "categories": ["service-role", "tenant-boundary", "storage-delete"] }
  },
  "floor": {
    "hard": ["security-audit", "security-lens", "human-checkpoints"],
    "soft": ["security-lens"],
    "neither": []
  },
  "waveEligible": { "hard": false, "soft": true, "neither": true }
}
```

Path patterns use the canonical trailing-slash dialect (`_conventions/execution.md`): a pattern ending in `/` is a directory prefix, one without is an exact file.
`plan:doctor` validation of the block's shape and internal consistency lands with review-policy ticket #02; until then the block is read, not checked.
