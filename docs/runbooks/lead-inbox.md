# The lead inbox — parking, migrating, and the way out

`<planningRoot>/inbox/` is where an observation waits for **research** instead of being written as a ticket.

This runbook is the **operator's** view: how to park one in a minute, how to convert an existing local convention onto this one, and what the staleness signal actually costs in practice.
It does **not** restate the format — the convention (`<planningRoot>/_conventions/inbox.md`) is the single source of truth for the lead schema, the validation rules, and the two exits.
Read it there; operate from here.

---

## 1. Park a lead (the one-minute path)

The moment leads are actually created is **mid-diff**, when you notice something out of scope and do not want to lose it.
So this has to be short enough to do without leaving the change you are on:

```bash
cp <planningRoot>/_templates/_lead.md <planningRoot>/inbox/<slug>.md
```

Fill three fields and write the body:

| Field | What goes in |
|---|---|
| `title` | what was **noticed**, not what to do about it |
| `parked` | today, ISO. Static — it never gets updated |
| `source` | where it came from: a repo-relative path, a PR url, or one line of prose |
| `cites` *(optional)* | the repo-relative paths your claims **rest on** — see §4, this is the field that does the work |

Then `npm run plan:status` and commit it with whatever you were already committing.

**Do not give it a status, a ticket number, or a branch.**
Those are an error, not an omission, and the validator rejects them by name.
If you can already name a branch for it, you have scoped it — write it as a ticket under `<planningRoot>/open/` instead.

---

## 2. Migrate a `deferred/` folder

The shape this recipe is written for: a folder of files that look like tickets — `status: deferred`, a `branch:`, `blocked_by:`, acceptance criteria — which nobody has scheduled and nobody re-reads.

Per file:

| From | To |
|---|---|
| `deferred: <date>` | `parked: <date>` — same date, renamed key |
| `source: …` | keep verbatim |
| `title: …` | keep, but re-read it: it should name what was *noticed* |
| `status: deferred` | **delete** |
| `branch: …` | **delete** |
| `blocked_by: …` | **delete** |
| `ticket: NN` | **delete**; rename the file to a slug with no number |
| `type: AFK/HUMAN` | **delete** |
| `## Acceptance criteria` | **delete** the whole section |
| `## Files in scope` | **delete** the table — but mine it for `cites` first (§4) |
| body prose | keep |

### This is a downgrade in apparent precision, and that is the point

You are deleting a branch name, a dependency graph, and a checklist, and replacing them with three fields and free prose.
That feels like losing information. It is not.

The ticket format **asserted a currency the content could not vouch for**: an acceptance criterion written four weeks ago, never reviewed since, reads exactly like one written yesterday.
A reader cannot tell them apart, so they trust the stale one.
The lead format asserts only what is actually known — *this was noticed, on this date, from here* — and everything else is explicitly an open question until someone researches it.

If deleting the acceptance criteria feels wrong for a particular item, that is a signal worth acting on: it may be genuinely scoped work that belongs in `open/` as a ticket, not in the inbox at all.
Decide that per item, deliberately. Do not split the difference by keeping half a ticket.

---

## 3. Migrate a `deferred-items.md` file

Do not do this by hand: a `deferred-items.md` is the old shape of a feature's **findings**, not a pile of leads, and one command rewrites it.

```bash
npm run plan:status -- --migrate-findings --dry-run   # print what would be written, change nothing
npm run plan:status -- --migrate-findings             # write it
```

Each entry becomes one finding in the feature's `findings/` (or `findings/done/` for a settled one), and the file is deleted.
An entry on a loose item becomes a lead here, with `source` naming the item.
An entry the command cannot decide — no path to cite, no date, an unknown redeem value — is listed and left unchanged, together with the rest of its file; resolve each by hand, then run the command again.
The rules, and what is undecidable: `docs/_conventions/findings.md` › *The migration command*.

---

## 4. Derive `cites` — the step that makes the migration worth doing

`cites` is optional in the schema and **decisive** in practice: it is the only input to the primary staleness signal.
A lead with no citations gets nothing but a clock, and the clock is weak (see §6).

**Derive them from the paths the source item already names.**
A deferred ticket almost always names the code its claim rests on — in the prose, or in its `Files in scope` table.
Converting those into `cites` is what turns the migration from a copy into a working signal.

### Cite what the claim RESTS ON, not what the work would TOUCH

This is the distinction that decides your false-positive rate, and the measured numbers in §6 show exactly what ignoring it costs.

| Cite it | Do not cite it |
|---|---|
| the file whose **current content** makes the claim true | a file the item proposes to **create** |
| the file the observation was made **about** | every file in the `Files in scope` table |
| the test that **asserts** the behavior described | a path mentioned in passing as context |

Three concrete rules, each of which cost a false positive in the scored corpus:

1. **Never cite a path that does not exist yet.** A migration placeholder (`supabase/migrations/<new>_….sql`) or a route the item wants to add will be reported as a *missing citation* — the signal's loudest flag — on day one, forever.
2. **Never cite a truncated path.** `security/admin-gates.test.ts` written in prose for `src/__tests__/security/admin-gates.test.ts` reads as a deleted file.
3. **Verify every path exists** before you commit the lead. `plan:status --check` deliberately does *not* check existence (a vanished path is a signal, not an error), so this one is on you.

Repo-relative, no line numbers. A line number is stale the first time anyone edits above it.

### Citing too much is its own signal, and it points at `/to-spec`

`plan:status` warns when a lead carries more than `inboxMaxCites` citations — default **5**, tunable in `.claude/automation.config.json`.
Strictly greater-than, so a lead citing exactly five is silent.
It is a warning and nothing else: it names the file, it prints the remedy, and it changes no exit code, so `--check` stays green and no build ever fails over it.
An over-cited lead is a smell, not a violation, and a fourth signal that fails the build is a fourth signal people learn to ignore.

**The remedy is `/to-spec`, not a shorter list.**
If an item needs sixteen citations, the item is not a lead: it can already name that much of the codebase, which means it has finished scoping itself and what it is holding is a spec.
That is why the warning fires at the moment the lead is written — the only moment its author can act on it — rather than arriving four weeks later as one more flagged row.
Deleting citations to get under the number satisfies nothing: it costs you the primary staleness signal (above) and leaves the item exactly as un-researched as it was.

The number is a starting point, not a measured threshold, and §6 is the reason to say so plainly.
The citation-volume correlation that first argued for a cap did not survive the instant-based classifier — the 3-or-more band went from 2/2 flagged to 0/2 — so what justifies the cap now is the authorship shape reported from the field, not a score.
Raise it if your leads legitimately rest on more.

---

## 5. The validator is the backstop — run it

```bash
npm run plan:status -- --check
```

A hand-migration is exactly the moment the following get introduced, and each is a **non-zero exit** naming the file:

- a leftover ticket field (`branch`, `blocked_by`, `status`, `ticket`, `type`) — reported by name, with the reason;
- a malformed or future `parked` date;
- an empty body;
- **tool-call residue** — a `</…>` closing tag or a `<function_calls>` marker, meaning the file was truncated mid-transcript and has been sitting there unread. This is not hypothetical: the audit that motivated this feature found exactly this in a four-week-old parked item, and a second instance in an archived ticket;
- a `cites` entry that is not repo-relative.

Run it before you open the PR, not after.

**What `--check` does and does not guarantee about the index.**
It guarantees the committed index matches what the generator produces *for the repo's current HEAD*.
`Age` and `Signal` are measured against the **HEAD commit date**, not against the wall clock — otherwise the committed table would go stale overnight and fail your build with nobody having edited anything.
So the signal advances when the repo advances. In a repo that has gone quiet it stops moving, which is the intended reading: here "the world moved on" means repo activity, and if nothing was committed then nothing moved.

---

## 6. Measured behavior — what the signal actually costs

**Read this before you "improve" the classifier.**

Scored against a real, pinned corpus: `Gecko2AI/GeckoVisionHubApp`, `docs/deferred/` — **15 items, all parked `2026-06-30`, audited `2026-07-28`**, 13 accurate and 2 known stale.
Both stale items had been **resolved by other work**, not drifted, and all 15 share a parking date — which is precisely why citation-touch is the primary signal and age is only a fallback.

Scored **twice**, against two different citation sets, because the second run overturned the first run's conclusion.

| Citation set | Citations | Recall on the 2 stale | False positives |
|---|---|---|---|
| Derived mechanically from each item's own prose | 39–46 | **2 / 2** | 7 / 13 |
| **Authored by hand by the corpus owner** | **26** | **2 / 2** | **9 / 13** |

Both rows are the **day model**, kept as the historical control. The shipped classifier compares commit instants and scores the hand-authored set at **2/2 recall, 4/13 false positives** — see *Fixed twice* below.

**Recall is the bar and it held in both runs.** Citation-touch caught both stale items every time, and age caught nothing — every item is 28 days old against a 30-day threshold, so nothing was flagged by the clock alone. That is the intended shape: evidence decides, the clock only covers leads with no citations at all.

### Careful citing made the false-positive rate WORSE, not better

The first run predicted 7/13 was an *upper bound*, on the reasoning that a bigger, sloppier citation set must be more trigger-happy. **That was wrong.**
Hand-authored citations produced **9 of 13** accurate items flagged — **11 of the 15 items in the corpus**. (Under the shipped instant-based classifier the same set scores 4/13; the mechanism described here still holds, the rate no longer does.)

The mechanism is coverage, not volume.
A sloppy derivation *misses* citations: two items ended up with none at all, fell through to the age fallback, and went unflagged.
Careful citing gives every item at least one citation pointed at the file that actually matters — and the file that actually matters is precisely the file people edit.

Citation count appeared to track flagging, weakly, with every band bad — **and this table did not survive the next fix**; see *Fixed twice* below, where the ≥3 band goes to 0/2:

| Citations on an accurate item | Flagged (day model) | Flagged (instants) |
|---|---|---|
| 3 or more | 2 / 2 | **0 / 2** |
| exactly 2 | 4 / 5 | 2 / 5 |
| 1 or fewer | 3 / 6 | 2 / 6 |

### What that means for you

**Do not read "cite carefully" as "and then you will get fewer false positives."** You will get *better* citations. §4 is still right — cite what the claim rests on — because the payoff is that a flag means something.

Two specific contributors were identified at this rate. The first is **fixed** (below), and it was the larger one:

- ~~**The same-day boundary fires.**~~ A citation changed *on* the parking date counted as touched — a recall-biased approximation forced by day resolution — and it produced several of these false positives (e.g. `e2e-staging-smoke/06`, whose `playwright.config.ts` last changed on the parking date itself, in the very commit that parked the item). Fixed in #12 by comparing commit instants; false positives fell 9/13 → 4/13 with recall unchanged.
- **A binary "changed since parked" cannot express degree.** Over four weeks in an active repo, most files anyone would cite have been touched at least once. The signal has no way to say *touched trivially* versus *touched where the claim lives*.

The second is unfixed and should not be fixed by quietly loosening recall.
The open question — whether the threshold, a recency weight, a changed-of-N ratio, or nothing at all is the right answer — is parked as a lead at `<planningRoot>/inbox/staleness-false-positive-rate.md`, which is the first real use of this feature.

### Fixed twice: first the day of parking, then the day after

Dogfooding surfaced a case neither scoring run predicted — a lead rendered `possibly stale` at an age of **`0d`**, because its citations last changed on the parking date (one of them in the very commit that created it). A lead cannot have gone stale on the day it was parked, and §1 tells you to park one **mid-diff about the code you are editing**, so every such lead was arriving pre-flagged.

The first fix (#09) made a same-day citation count only once the lead had aged at all. **That was half a fix, and the field caught the other half:** the grace period expired by the *clock*, so the same lead was fresh on day one and flagged **permanently** from day two — on evidence that predates the observation. A signal that fires on arrival teaches the reader to ignore it; one that fires the next morning and never stops teaches the same thing a day later.

The second fix (#12) removed the approximation instead of tuning it. `parked` is an authored date and cannot say *when* on that day the observation was made, so the generator now resolves a **park instant** — the last commit touching the lead file on its authored `parked` date — and counts a citation as touched only if its own commit instant is strictly later. Same-day citations sort themselves out exactly, and the grace period is gone rather than adjusted.

Re-scored against the same pinned fixture, with the shipped classifier:

| model | recall on the 2 stale | false positives |
|---|---|---|
| calendar day + grace period (#09) | 2 / 2 | **9 / 13** |
| commit instants (#12) | 2 / 2 | **4 / 13** |

**Recall held, which is the bar.** `feedback-fixes/15` stays flagged because its citation changed at 15:28 against a park at 12:58 — after the observation, same day. The five items that stop being false positives all cite files last changed *at or before* the park instant, and two of them cite files changed in **exactly the commit that parked them** — which is what §1 tells you to do.

**One rule decides half the benefit.** The park instant must be the commit that *parked* the item, not the one that *added* the file: a lead (or a deferred ticket) can be written one day and parked another. Anchoring on the add-commit scores **7/13** on this same corpus. When no commit corroborates the authored date — every migrated item, whose `parked` is backfilled to its original date — no instant is claimed and the day-level rule applies unchanged, recall bias included. That fallback is not an edge case; it is the whole migration path.

**What this does to §4's citation guidance:** nothing about *what* to cite, but the volume correlation in the table above no longer holds. Both items with ≥3 citations were flagged under the day model and neither is under instants, so "more citations ⇒ more flags" is not supported by this corpus any more. Cite what the claim rests on, for the reason §4 gives — that a flag means something — not because volume predicts anything.

---

## 7. The way out

A lead leaves in exactly two ways, and **both delete the file**:

- **promoted** — `gecko-dev-automation:to-spec` researches it. That station reads a staleness flag as a warning about the lead's *own contents*: it re-verifies the cited paths against live code and re-derives the ask **from the code**, because the documented failure mode is a lead whose headline claim went obsolete while the underlying problem got *worse*. Research decides the outcome — a feature with a PRD, a loose item, a single ticket, or *no longer relevant*. Whatever it becomes backlinks the lead's original path, and the lead is deleted in the same commit.
- **dropped** — deleted, with the reason in the commit message.

Never leave a promoted lead behind: a duplicated lead is a lead that will be researched and acted on twice.

The `conductor` reports the inbox on **every** board read — a lead count plus a flagged count — and never dispatches one.
Visible, never schedulable. That line is the only regular forcing function against the inbox becoming the graveyard it exists to prevent.

---

## Known gap — "scoped, correct, and not now"

One shape the two exits do not cover, reported from the field and recorded here rather than papered over.

An item can be **fully scoped, still correct, and deliberately unscheduled** — a product decision that the feature is not being built at this time.
It is not an unresearched lead, so it does not belong in the inbox; it is not promotable (there is nothing left to research); and it is not droppable (the analysis is sound and would have to be redone).

**The convention does not answer this yet.**
A `deferred` status and a `<planningRoot>/deferred/` bucket are specified but not shipped; until they are, such an item **stays where it is** and migrates later.

Do not force it into a lead in the meantime.
A lead that is already scoped, with its analysis intact, is exactly the format-asserting-a-currency-it-cannot-vouch-for problem this whole feature exists to end — pointed the other way.
And do not force it into `open/` either: it would sit on the board as ready work that nobody intends to start, which is the complaint that opened this track.
