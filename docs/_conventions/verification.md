# Runtime verification — verdicts, the recipe, the evidence

Reference for `docs/CLAUDE.md`.
Read this when you state how far a change was verified, write or maintain a verification recipe, record verification evidence, configure the `verification` block, or write a verification plan.
It is the one prose home of the verdict list, the recipe contract, the feature map's shape and the evidence folder; skills, runbooks and templates cite it and never restate them.

A green gate says the tests passed.
It does not say the feature works, because nothing in the gate ever launches the app and uses it.
Runtime verification closes that gap: a repo-local **recipe** launches the app, drives the change the way a user would, and brings back **evidence**, and every code PR states a graded **verdict** on how far its change was actually verified.

## The verdicts

The list is **closed**: a verdict is exactly one of these six values, spelled as written.

| Verdict | Meaning |
|---|---|
| `live-verified` | the recipe drove the change on its real surface and the evidence shows the expected end state |
| `test-verified` | a targeted test exercised the changed path and passed; no live confirmation |
| `type-check-only` | only the compile or type check covered the change; valid only for a typing-only change |
| `not-verified` | nothing observed the behavior: no recipe is configured, or the ticket has no runtime acceptance criteria for it to drive, and no targeted test exercised the changed path; the gate ran |
| `verifier-blocked` | the recipe could not run: port conflict, missing credential, broken harness, not isolatable in a wave |
| `verifier-failed` | the recipe ran and the expected end state was not reached |

The rules that govern the list:

- A verdict is the **strongest value the evidence supports**, never a stronger one.
- A blocked or failed verification is **never rounded up**.
  An aggregate over several tickets passes a `verifier-blocked` or `verifier-failed` value through unchanged.
- A verdict **belongs to the tree it was produced on**.
  A merged refresh produces a new tree and invalidates the verdict; it is not reused, as the gate's result is not.
- `type-check-only` for a behavioral change is a **wrong** verdict, not a weak one.
- `verifier-failed` is a finding for the fix loop and **never opens a PR** as a known failure.
  `verifier-blocked` and `not-verified` may open the PR, with the reason stated.
- A configured recipe that cannot be found or launched yields `verifier-blocked`, never a silent fallback to `not-verified`.
- Every PR from an executor of code tickets carries exactly one verdict in its Validation section, with the evidence it rests on.
  Work with **no runtime behavior** carries no verdict, because there is nothing to observe.

### The verdict line

A PR states its verdict in **one line** of its `## Validation` section, in this one shape:

```
Runtime verdict: <value> <evidence or reason>
```

- The line starts with the label `Runtime verdict:`, spelled and capitalized exactly so; leading whitespace is ignored, anything else before the label (a list bullet, bold) makes it not a verdict line.
- After the label comes exactly one value from the list above, matched exactly, written bare or in one pair of backticks; nothing may be attached to it, so `live-verified,` is not a value.
- After the value, separated by whitespace, comes the evidence or the reason as free text, which must not be empty.
- The `## Validation` section runs from that heading to the next heading of level one or two, or to the end of the body; `###` subsections inside it belong to it.
- Lines inside fenced code blocks are not read, so a quoted example is neither a verdict line nor a heading.
- The section carries **exactly one** such line, and the rest of the body carries **none**: a verdict line outside the section is an error even beside a valid one inside it.

The label is `Runtime verdict:` rather than a bare `Verdict:` because the same body's review plan reports each station's own verdict (`PASS`, `FAIL`, `CLEAN`), and only a label that names the runtime verification cannot be read as one of those.

An example line:

```
Runtime verdict: `live-verified` — the recipe drove the sign-in journey to the dashboard; evidence: `docs/open/<feature>/evidence/04/`
```

`plan:verdict` checks the line wherever a PR's diff touches a `runtimePaths` pattern (`docs/runbooks/plan-scripts.md`).
It checks the shape and the value only; whether the verdict is honest stays the reviewer's and the executor's self-check's job.

### The CI contract

The executors run `plan:verdict` on their drafted body before they open a PR, but only the repo's own CI catches a PR that never went through an executor.
The plugin never writes into a repo's CI, so the repo wires the check itself, and any CI that meets these three rules meets the contract:

- **When:** the job runs on every pull request event that can change the body or the head — the PR is opened, its head gets new commits, its body is edited, or it is reopened.
  The body is not part of the diff, so a body edit must trigger the job although it changes no file; a filter on changed paths therefore never gates it.
- **What:** the job hands `plan:verdict` the PR's body, from a file or on standard input, and the PR's base ref as `--base`, with that base's history present back to the merge base.
  The body is untrusted text, so it reaches the tool as data and is never pasted into a shell script.
- **Outcome:** any non-zero exit fails the job; exit 1 is the body's to fix and exit 2 the setup's, and neither is a pass.

The repo's `prTool` names its PR tool, and for each supported value the package ships one example that implements this contract:

| `prTool` | Example |
|---|---|
| `gh` | `repo-template/verdict-check.github-actions.example.yml` |

A PR tool without a shipped example gets this contract alone, and the repo writes its own job against it.
An example is a starting point the repo copies and adapts; the contract, not the example, is the rule.

## The recipe

The recipe is **consumer knowledge**: a repo-local skill that knows how to launch, drive and inspect this one app.
The plugin ships the generator, the maintenance skill and this contract; it never ships a recipe.
The generator's default location is `.claude/skills/runtime-verification/`, a name that cannot collide with a repo-root `verify` skill, which Claude Code treats as an override of its bundled `/verify`.

The recipe is found **through the config**, never by a name search (*The `verification` block* below).
Discovery by naming convention breaks silently when a repo holds two candidates or renames one.

### Surfaces

A **surface** is a way a user, an operator or another system reaches the app, and it qualifies by three criteria, not by its kind:

- **deterministic** — the same stimulus on the same state gives the same result, so a check can be repeated;
- **controllable from a throwaway instance** — a run can bring about the state it needs inside an instance it started itself;
- **observable through an oracle** — a check can tell a right result from a wrong one, from what the run can see.

An HTTP service, a browser app, a command-line tool and a hook fed JSON on stdin are common surfaces, and they are examples, not the set.
A deploy script driven against a container, a router configuration rendered and checked offline, or a scheduled job run once on demand qualify in the same way, when they meet the three criteria.
A target the run itself starts — a container, a namespace, a virtual machine, a simulation of a dependency (*Send paths*) — is part of the instance: *Isolation* derives it from the run identifier, and Cleanup stops it.
A recipe may cover **several surfaces**, as long as each one meets the criteria; its Launch, Drive and Evidence sections name each surface it covers.
A skill is **not a surface**.
Its runtime is an agent following prose, which only a headless agent can drive, slowly, expensively and nondeterministically, and a verdict built on that would not be reproducible.

### The contract is closed

A recipe has exactly these six sections, each grounded in what the repo actually contains, with no placeholder left:

| Section | What it must satisfy |
|---|---|
| **Launch** | Reaches a **usable** state from an empty data directory, migrations and seed data included. *Ready* means usable, not merely that a process answers. |
| **Doctor** | Read-only. Answers whether this instance is worth driving, before anything is driven. |
| **Drive** | Names real handles from the repo and prefers stable ones — accessible names, data attributes, route paths, command names, prompt strings — over coordinates. |
| **Evidence** | States the proof standards: the real user path, never internal setters or test-only endpoints; the action **and** the resulting state; side effects next to what is visible; a dry-run or test mode verified by observing what it skips, never by trusting its name; for every send path, which of the ways in *Send paths* neutralizes it. |
| **Cleanup** | Stops only what this run started, never kills by process name, and never deletes the evidence. |
| **Helpers** | Every helper the recipe ships is executable, and its invocation appears in the recipe. |

A recipe neutralizes every send path and never drives one (*Send paths*).

### Send paths

A **send path** is any effect that reaches beyond the instance a run started.
Email, payments, messages, webhooks and a tool's own telemetry are send paths.
So is live infrastructure: a command on a real host, a hypervisor operation, and a change to a real network, tailnet, DNS or router configuration.
A recipe never drives a send path.
It neutralizes each one in one of three ways, and its Evidence section says which, for every send path the app has:

- a **test setting** — a sandbox key, a local mail catcher, a payment test mode, a disabled outbound call — verified as the Evidence row of *The contract is closed* states;
- a **throwaway target** the run starts in place of the real one;
- a **simulation** of the dependency, a local stand-in that answers as the real one would.

A throwaway target and a simulation the run starts are part of the instance (*Surfaces*), so *Isolation* and Cleanup cover them.
A drive against a simulation can yield `live-verified`, because the surface driven is still the app's own and only its dependency is simulated.
Its evidence names the stand-in and what it does not reproduce, so a reader sees what the pass rests on.
An effect that none of the three can stand in for is not driven at all: the path is left uncovered, and a check of it stays with a human.

### Isolation

The executor hands the recipe one **run identifier**, derived from its worktree, in the environment variable `RUNTIME_VERIFICATION_RUN_ID`.
The value is lowercase letters, digits and hyphens, at most 32 characters, so it is safe in a path, a profile name and a port derivation.
It is set on **every** helper invocation, not once: an agent's shell does not keep its environment between calls.
The recipe derives every resource two instances could share — ports, data directories, browser profiles — from it, so parallel worktrees do not collide and a collision cannot look like a pass.
A recipe that cannot isolate says so in the config (`isolatable: false`) and is never driven in parallel: inside a wave its verification is `verifier-blocked` for that reason, and it runs serially on the integration branch when the wave lands.

### Who writes it

The recipe has exactly three writers:

- the **generator**, which writes it once and proves it before hand-over, and records each product gap its first drive finds as a lead in the inbox;
- the **maintenance skill**, which changes no product file but the recipe and its feature map, and records what it found as findings: it writes a finding or lead for each product regression and settles the recorded drift findings its corrections answered;
- a **ticket that names the recipe in its files in scope**.

Every other executor never edits the recipe or its feature map.
Drift it notices between the recipe and the app is recorded as a finding (`_conventions/findings.md`), so parallel tickets never conflict over the recipe and every recipe change is reviewed on its own.
The recipe's directory is a soft-sensitive path in the review policy; the generator registers it there when it writes the config.

### Proven, not plausible

A recipe that was never executed is a **draft**, not a deliverable.
Before the generator hands a recipe over, and before the maintenance skill ships a correction, it runs the recipe end to end, breaks one feature on purpose to prove that a check **can fail**, restores the feature exactly, and confirms the evidence survives cleanup.
A check that cannot fail passes on a broken app, which is worse than no check, because it reads as proof.

A **ticket** that adds or changes a check in the recipe proves each such check the same way, in its development loop (*Who runs it, and when*).
It breaks the feature the check observes, shows the check failing for that reason, restores the feature byte-identical to before the break, and shows the check passing.
Byte-identical is measured against a snapshot taken **before** the break — a checksum of each file the break will touch, recorded first — never against the last commit, because the ticket's own change is not committed yet.
The break may touch feature files outside the ticket's files in scope, provided the restore is proven byte-identical, so nothing of the break lands in the diff.
The proof is recorded in the ticket's `fail-proof/` subfolder (*The evidence folder*), and the PR cites it there.
Its failing step is the proof working, never a `verifier-failed`.
A check with no such proof is not proven and does not ship.

A **substitute break** may stand in only when the obvious break cannot be seen by the check in this app's data — for example a break that matters only when two records collide, where the seed data never collides.
It must make the **same** check fail for the **same** condition the check exists to observe; another check failing, or this one failing for another reason, proves nothing.
The check is never changed to make a break visible: the check proven is byte for byte the check that ships.
The evidence shows the obvious break's invisibility rather than asserting it — the obvious break applied, the check run and passing, and the data that explains why — then states why the substitute exercises the same condition.
Both breaks are restored byte-identical.

A recipe that claims `isolatable: true` proves that claim as well: two instances with distinct run identifiers are launched at the same time, both pass Doctor, and one journey is driven in each — a standalone journey, or a whole chain in its declared order (*The feature map* › *Chains*).
Then both Cleanups are started at the same time, both complete, and afterwards nothing either instance started is still running or left behind — no process, container, volume, network or data directory.
The Cleanups overlap because a wave cleans up its instances in parallel, so a cleanup that is safe only on its own proves nothing about a wave.
How a recipe makes its Cleanup safe under that overlap is the recipe's own business.
Until that held, the claim is the interview's word, and a wrong `true` lets a wave drive colliding instances whose verdicts belong to a sibling.
When it does not hold, the recipe is `isolatable: false`, stated with the resource that collided; a collision during the overlapping Cleanups counts exactly as one during Launch or Drive.

The proof ships with the recipe, so that it can be run again rather than reconstructed: a recipe that claims `isolatable: true` ships it as one of its *Helpers*.
That helper is executable, invoked from the recipe, takes the two run identifiers, and reports each step's command and its result.
The generator runs this helper before hand-over; the maintenance skill runs it again when a correction touches Launch, Doctor or Cleanup, because the proof exercises all three and Launch decides which resources an instance takes.

## The feature map

The recipe carries a feature map: one **index** plus one **page per user-facing feature**.
Each page has exactly four sections:

| Section | Content |
|---|---|
| *Sub-features* | what the feature consists of, as a user sees it |
| *How to get to it* | every entry point, from a fresh launch |
| *Driving it* | the handles and steps that exercise it |
| *Gotchas* | what makes it fail for reasons other than a defect, and why |

A journey whose precondition the seed data lacks, and that no earlier member of a chain it belongs to produces (*Chains* below), **reports a failure** and records the reason under *Gotchas*; it is never weakened to pass.
A proof that drives one convenient entry point is **incomplete** when the map lists others, and a skipped entry point is never reported as verified through a different one.

### Chains

By default every journey **stands alone**: it reaches its own precondition from Launch and depends on no other journey having run.
In a stateful app one journey often needs the state another leaves behind — an item created in one place is processed in another — and a recipe says so only by declaring a **chain** in the feature map's index.

A chain declaration is a **named, ordered list of journeys**, each named exactly as the feature map names it — whatever the recipe drives it by, be it a script, a helper argument or a named step — with no file layout implied:

```
Chain <name>:
1. <journey>
2. <journey>
```

- The first member reaches its precondition from Launch, as a standalone journey does; each later member may consume the state the members before it produced.
- A journey may be a member of several chains, such as a shared setup journey that starts each of them.
- A journey outside a declared chain may not depend on another journey's state; one that does is drift, which the maintenance skill corrects (*Who writes it*).
- A later member has no precondition of its own, so whoever drives it — the verification step, the isolation proof, a reviewer's one named path, the development loop, a fail-proof (*Proven, not plausible*; *Who runs it, and when*) — first drives the members before it, in declared order, on the same instance.
  Those earlier members are how the named path reaches its precondition, not paths of their own.
  For a member of several chains, any one declared chain that contains it serves.
- Only the verification step and the isolation proof drive a chain **as a unit**: from its first member to its last, in declared order, on one instance, with each member's result reported.
  The verification step drives each chain that contains a criterion's journey once.
- A fail-proof for a member's check shows that member's check failing for its own reason with every earlier member passing.
- A member that fails leaves every later member **unobserved** in that run, never separately failing, and the report names the member that broke the chain.
  A failure no *Gotchas* line names yields `verifier-failed` for the run (*The verdicts*); an expected failure lowers no verdict (*The evidence folder*), but the later members are unobserved all the same.
- A ticket's runtime criterion names the journey it needs, **never the order**; the order is recipe knowledge, written once here.

## The evidence folder

Evidence lives **with the ticket**, not in the PR.
The planning tree is the project's source of truth, and a PR is only the history of one implementation.

```
<planningRoot>/open/<feature>/
  evidence/
    NN/                 # the evidence of ticket NN, committed on its ticket branch
```

- The folder is committed on the ticket branch, so it reaches every reader from the tree: a reviewer agent reads it directly, a human sees committed images in the PR's file view as a by-product, and it moves to `done/` with its feature.
- It is **implicitly in scope** for its own ticket, as the ticket file itself is, and never appears in a files-in-scope table.
  Each ticket's folder is its own, so parallel tickets never conflict over it.
- It is **not a ticket source**: every ticket scan reads only the `NN-slug.md` files directly inside a feature folder.
- A verdict cites its evidence by the committed path, which binds the verdict to the tree it was produced on.
- An uncommitted folder is not an option: recycling the worktree deletes untracked files, so the evidence would vanish exactly when the review needs it.

Committed binaries stay in history for good, so the volume is **capped**:

- textual evidence comes first — commands, their output, accessibility snapshots;
- a screenshot shows only the end state an assertion rests on, and is compressed;
- the folder's total size per ticket stays under the `verification` block's limit, **2 MiB** (2097152 bytes) by default.

A ticket that adds or changes a check in the recipe keeps that check's fail-proof (*Proven, not plausible*) in one fixed subfolder of its evidence folder:

```
evidence/
  NN/
    fail-proof/         # one file per proven check
```

- Each file records, as commands with their output, the break, the failing run with the reason it failed, the restore's byte-identity check against the snapshot, and the passing run.
  For a substitute break it records the obvious break's invisibility as well, and why the substitute exercises the same condition.
- The subfolder sits inside the folder the verdict cites and counts toward the size cap, but it is **not verdict evidence**: it proves the check, not the change, and the verdict is read from the rest of the folder.
- A later verification run that replaces the folder's evidence replaces everything except `fail-proof/`, which stays as the implementer left it.

An **expected failure** is a failure the feature map's *Gotchas* names in advance — such as a journey whose precondition the seed data lacks, which reports a failure rather than being weakened to pass (*The feature map*).
A verification run that hits one keeps its evidence in a second fixed subfolder of the evidence folder, kept apart from the evidence the verdict rests on:

```
evidence/
  NN/
    expected-failures/  # one file per expected failure the run hit
```

- Each file cites the *Gotchas* line it matches — the feature page's path and the line quoted verbatim — and records, as commands with their output, the failing step and the reason it failed.
- A *Gotchas* line names a failure only if it exists verbatim in the feature map at the base the ticket's diff is measured against.
  A line the ticket under verification adds or rewords names nothing, so a failure it would cover is not expected, and a ticket cannot excuse its own regression by writing one.
- An expected failure **never raises a verdict and never lowers one**: the verdict is read from the remaining evidence, as if the failing journey had not been driven.
  That journey's runtime criterion is therefore unobserved, and the verdict is the strongest value the remaining evidence supports (*The verdicts*); when every journey on the changed path is an expected failure, the verdict cannot be `live-verified`.
- A failure that no *Gotchas* line names is **not expected**, whatever the recipe thinks; it is evidence like any other, and the rule above for expected failures does not shield it from `verifier-failed`.
  A file in `expected-failures/` without a matching *Gotchas* line therefore counts as ordinary evidence wherever it sits, and can lower the verdict.
- The subfolder counts toward the size cap, as `fail-proof/` does.
- The two subfolders are **separate** and never share a file: `fail-proof/` proves a check and belongs to the implementer, `expected-failures/` belongs to the run that produced it.
  A later verification run that replaces the folder's evidence therefore replaces `expected-failures/` along with the rest; only `fail-proof/` stays.

## The `verification` block

The per-repo config `.claude/automation.config.json` names the recipe in one block, which is the one home for the recipe's location, its feature map, its isolation declaration, the evidence limit, the paths whose change is runtime behavior and the date from which new tickets must say what to drive:

```json
"verification": {
  "recipe": ".claude/skills/runtime-verification/SKILL.md",
  "featureMap": ".claude/skills/runtime-verification/features/README.md",
  "isolatable": true,
  "evidenceMaxBytes": 2097152,
  "runtimePaths": ["src/"],
  "criteriaRequiredFrom": "2026-01-01"
}
```

| Field | Required | Meaning |
|---|---|---|
| `recipe` | yes | repo-relative path of the recipe's skill file |
| `featureMap` | yes | repo-relative path of the feature map's index |
| `isolatable` | yes | whether two instances can run side by side from different run identifiers |
| `evidenceMaxBytes` | no | the evidence folder's size limit per ticket, a positive integer; 2097152 when absent |
| `runtimePaths` | yes | a non-empty array of patterns in the path-pattern dialect (`_conventions/execution.md`); a path matching one is runtime behavior |
| `criteriaRequiredFrom` | yes | a calendar date `YYYY-MM-DD`; the ticket rule holds only tickets whose `created` is on or after it, so existing tickets need no backfill |

Runtime behavior is declared, never inferred: no file is runtime behavior unless a `runtimePaths` pattern matches it.
The values of `runtimePaths` and `criteriaRequiredFrom` above, and in the shipped example `repo-template/verification.block.example.json`, are neutral placeholders; each consumer sets its own.
A `runtimePaths` pattern that matches no tracked file is a warning, as an unmatched review-policy path is.

An **absent** block means runtime verification is off: the spine is unchanged, and a code PR's verdict can be no stronger than `test-verified`.
A block that is present but **wrong** — a missing or mistyped field, or a recipe or feature map that does not exist or that the repo ignores, and so can never be committed — is an error, never a fallback to off.
A repo that configured verification and then lost its recipe must never pass as a repo that simply has none.
The one present block that is not an error is a **legacy block**: one with **neither** `runtimePaths` nor `criteriaRequiredFrom`, the shape of every block written before 0.89.0 made the two fields required.
Its other fields are checked as usual, but the runtime-criteria rule and the verdict-line rule are **inactive** until both fields are added: no ticket is held to the rule, no PR to the verdict line, and nothing fails on the block's account.
`plan:status`, `plan:verdict` and `plan:doctor` each say so in one `⚠` warning that names the remedy, and `plan:status -- --json` reports it as `runtimeCriteriaRule: "inactive"` (`_conventions/generator.md` › *Live surfaces*).
To make the rules active, add both fields in one change: `runtimePaths` with patterns that cover the repo's runtime code, and `criteriaRequiredFrom` set to the day you add them, so the tickets that already exist need no backfill.
`verification-setup` is the upgrade path: on a legacy block it proposes `runtimePaths` from the recipe's surfaces, writes both fields once the human approves them, and changes nothing else (`skills/verification-setup/SKILL.md` › *When this runs, and who runs it*).
A block with exactly one of the two, or with either malformed, is an upgrade begun and got wrong, and is an error like any other wrong block.
`plan:doctor` is what checks the block.

## The verification plan

The verification plan records, per entry point of the app, what can be verified and how, before any recipe is built.
It is consumer knowledge, as the recipe is, and it is found through the config, never by a name search.
The per-repo config names it in one optional top-level key, apart from the `verification` block:

```json
"verificationPlan": ".claude/skills/runtime-verification/verification.plan.json"
```

The key holds the repo-relative path of one JSON file.
It sits outside the block on purpose: the block switches runtime verification on, three tools read it, and a plan exists before any recipe does.
The shipped example `repo-template/verification.plan.example.json` is a valid plan with two entries, one `runtime-drive` and one `human-checkpoint`.

### The schema

The schema is **closed** at every level: a key it does not name is an error, as a value outside a closed list is.
The file is one object with exactly one key, `entries`, a non-empty array of entry objects.

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | the entry point's name, a non-empty string, unique in the plan |
| `reachedAt` | yes | where it is reached from a fresh launch: a command, a route, a script, a unit |
| `stimulus` | yes | how a run exercises it |
| `observables` | yes | a non-empty array of what can be seen afterwards |
| `oracle` | yes | how a right result is told from a wrong one |
| `effects` | yes | an array of the entry point's effects, each `{ what, reach }`, empty when it has none |
| `coverage` | yes | how the existing tests reach it today: `{ level, tests }` |
| `risk` | yes | a positive integer rank, 1 first: the cost of a defect against how poorly the tests reach it |
| `method` | yes | the method class, one of the closed list below |
| `tool` | yes | a researched choice, or `{ "unresearched": "<reason>" }` |
| `status` | yes | `planned`, `covered-by-recipe`, `gap` or `dropped` |
| `reason` | for `gap` and `dropped` | why, a non-empty string; allowed on any status |

An **effect** carries `what`, a non-empty string, and `reach`, one of four values:

| `reach` | Meaning |
|---|---|
| `instance` | the effect stays inside the instance the run started |
| `throwaway-target` | the effect reaches a target the run itself started, part of the instance (*Surfaces*) |
| `simulated` | the effect reaches a simulation of the dependency the run started; the effect also carries `doesNotReproduce`, what the stand-in does not reproduce |
| `live-only` | the effect reaches a live system, a send path none of *Send paths*' three ways can neutralize |

A `throwaway-target` or `simulated` effect may carry `standsInFor`, the `what` of a `live-only` effect of the same entry it stands in for.
The three reaches below `live-only` are the neutralizations *Send paths* names, so a `live-only` effect is exactly a send path a recipe never drives.

**Coverage** is `{ "level": <none | partial | full>, "tests": [<test names>] }`.
`none` names no test, and `partial` and `full` name at least one.

The **method classes** are a closed vocabulary, in the same way the verdicts are: `runtime-drive`, `throwaway-target`, `simulation`, `render-and-check`, `schema-or-contract`, `property-based`, `human-checkpoint` and `formal`.
`formal` is admitted to the plan but not built: until a formal-verification skill exists, an entry with `method: formal` carries `status: gap`.

The **tool** has one of two shapes:

- a **choice**: `chosen`, the candidate picked; `alternatives`, the other candidates weighed; `measures`, a non-empty array of what they were weighed on; and `sources`, a non-empty array, each `{ "url": <http(s) URL>, "read": <YYYY-MM-DD> }`, the primary source and the day it was read;
- **unresearched**: `{ "unresearched": "<reason>" }` and nothing else, when the choice could not be researched, for example in a session without web search.

Two candidates are the floor.
A choice with an empty `alternatives` is a single candidate, and it also carries `searchedFor`, naming the search that found no second one.

### The reach rule

An effect whose reach is `live-only` forces `method: human-checkpoint`, unless a `throwaway-target` or `simulated` effect of the same entry names it in `standsInFor`.
A deploy script that runs commands on a real host is such a case: its `live-only` effect is the change on the host, and an effect of reach `throwaway-target` that runs the same script against a throwaway container, with `standsInFor` naming the host effect, lets the entry use `method: throwaway-target`.

### The polarity

The polarity is the `verification` block's, without its warning, because a plan is optional and switches nothing on:

- an **absent** key is silent, neither an error nor a warning;
- a key that is not a repo-relative path, or names a file that is missing, that the repo ignores, that does not parse as JSON, or that breaks the schema, is an **error**, never a fallback to no plan.

Each error names the entry, by its `name` or by its index when the name is missing, and the field, for example `✗ verificationPlan: entry "deploy" › method "guess" is not one of …`.
Every break is reported, not only the first.
`plan:doctor` is what checks the plan.

## Who runs it, and when

The full recipe pass is the **orchestrator's alone**, once per tree, after the gate, exactly as the gate is (`docs/runbooks/gate-discipline.md`).
The orchestrator did not write the code, and gate discipline already forbids any agent to start a full verification of its own.
A subagent may drive **one named path** its own question requires — a reviewer proving one finding — and never runs the full pass.

The one wider grant is the **development loop**, and only when the ticket's files in scope name parts of the recipe or its feature map.
Then its implementer may launch, drive and clean up the recipe as often as writing those parts needs.
The loop runs under a run identifier of its own, in the format *Isolation* fixes and distinct from the one the orchestrator's pass uses.
It ends with the recipe's Cleanup, after which nothing the loop started is still running or left behind, by the same list the isolation proof checks (*Proven, not plausible*).
It is not granted to a ticket that runs in a wave while the recipe is not isolatable, because it would collide with its siblings' runs (*Isolation*).
The loop is development, not verification: it yields no verdict, and the one record it leaves in the evidence folder is the `fail-proof/` subfolder, which is not verdict evidence either (*The evidence folder*).
The full pass stays the orchestrator's, once per tree, after the gate, whatever the loop showed.
Generation and maintenance are explicit, human-initiated acts; no executor starts either.

What the recipe drives comes from the ticket's **runtime acceptance criteria**: the criteria that need the running app, kept apart from the rest under the heading `### Runtime acceptance criteria`, a subsection of `## Acceptance criteria` (`_templates/feature/_ticket.md`).
It is a `###` subsection rather than its own `##` section so that its boxes count toward the size marks like every other criterion (`_conventions/ticket-size.md`).

The subsection has exactly two legal shapes:

- one or more checkbox criteria, each an observable outcome on the running app;
- exactly one line `Nothing to drive: <reason>`, with a non-empty reason.

The token `Nothing to drive:` is fixed and language-independent, so a consumer that writes its tickets in any language uses the same machine-readable token; the reason after it is free text in any language.
The line is not a checkbox, so it is not a criterion and does not count toward the size marks.
A ticket with that line has nothing to drive, and its verdict is `test-verified` or `not-verified`, whichever the tests support.
