# Runbook: gate discipline

Who runs the full gate, how often, and what a subagent is allowed to run instead.
Every executor skill points here; none of them restates the rule.

## The rule

**The full gate runs exactly once per ticket, by the orchestrator, after the reviews pass.**

The full gate is what the consuming repo declares in `.claude/automation.config.json` under `gate`: one `&&`-chained command string, or a split gate with a `plan` and a `product` part.
It runs as `npm run plan:gate` with no argument, which runs a string gate whole and a split one as `plan && product` (`docs/runbooks/plan-scripts.md` › `plan:gate`); no executor runs the `gate` string by hand or assembles the chain from its parts.
The orchestrator runs it with Bash, in its own context, and never dispatches a subagent to run it.

"Once" is once **per tree**.
If the base refresh before the push (`npm run plan:sync`) had to merge the base into the branch, the tree that was gated is not the tree being shipped, and the orchestrator runs the gate again on the merged result.
That is the only second gate run a ticket ever gets, it is still the orchestrator's, and a refresh that found the branch already current triggers none.

**The verification is the second once-per-tree run.**
When `.claude/automation.config.json` has a `verification` block, the orchestrator runs the recipe's full pass right after the gate, under exactly the same rule: once per tree, by the orchestrator, never dispatched, and once more on the merged result when the refresh merged (`gecko-dev-automation:lean-ticket` › *The verification step*; the recipe and its verdicts: `docs/_conventions/verification.md`).
Without a block there is no second run.

A subagent may run **targeted** checks that its own work requires.
It may not run the full chain, the full test suite, or the build.

| Who | May run | May not run |
|---|---|---|
| Implementer | `lint` and `typecheck` (cheap, needed for the self-check), plus the specific test files covering its own change, and one named path through the recipe its own question needs, or the development loop, when the ticket names recipe parts in scope (`docs/_conventions/verification.md` › *Who runs it, and when*) | the full test suite, `build`, the chained gate, the recipe's full pass |
| Reviewer (spec, convention, adversarial) | targeted greps, and a specific test or one recipe path it needs to prove or disprove one finding | any run that is not tied to a named finding, the full suite, `build`, the chained gate, the recipe's full pass |
| Validator | exactly the one ticket-declared validation step it was handed, through the recipe when the step needs the running app | the standard gate, which is not a ticket step, and the recipe's full pass |
| Orchestrator | the full gate, once per tree, then the recipe's full pass, once per tree | nothing is off limits here |

## Why

Measured in the `bohrwerkzeuge-hoffmann` consumer over 48 hours on 2026-08-22.

Ticket 07 ran 11 agents.
Seven of them independently started the full test suite, and every run was green.
Across the window: 762 vitest runs, 58 of them over 1000 tests, 78 complete `lint && typecheck && test && build` chains, 616 playwright invocations, and 27 `npm ci` installs.

The consumer spent 2.85 billion tokens in those 48 hours, 81 percent of it inside subagents.
A green gate re-run by a fresh agent costs a full agent dispatch, its context, and its wall-clock, and it returns the answer the previous run already gave.

The problem was documented before it was fixed.
The `lean-ticket` skill records an earlier dogfood where the full pipeline spent about 530k subagent tokens on a 49-line fix, and names among the waste "a separate validation agent re-running an already-green gate".
That note sat in the skill for weeks while the pipeline kept doing it.

## What this does not weaken

The gate itself does not shrink.
The same full gate runs, on the same code, before any PR opens.

Review depth does not shrink either.
A reviewer that needs to run a test to prove a finding still runs it.
What it no longer does is run the whole suite to confirm what the previous stage already confirmed.

The distinction is **evidence-driven versus ceremonial**.
A run tied to a named question is evidence.
A run that starts because "the gate should be green" is ceremony, and the orchestrator's single run at the end covers it.

## Anti-cheat

A subagent that skipped a targeted check must say so.
Reporting `PASS` on a check it did not run is the one unforgivable failure, and it is worse than the ceremony this rule removes.
The orchestrator's single gate run is the backstop, not a licence for a subagent to guess.

If the orchestrator's gate fails, the failure goes back into the fix loop with the real output attached.
It never goes into the PR description as a known-broken note.
