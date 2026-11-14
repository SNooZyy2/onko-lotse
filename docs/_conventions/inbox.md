# The inbox — leads, before the lifecycle

Reference for `docs/CLAUDE.md`. Read this when you author, read, or research a **lead**.
The convention states the rule (`inbox/` is visible, never schedulable); this file states the format, the staleness signal, and the exits.

`inbox/` is where an observation waits for research instead of being written as a ticket.
Writing it as a ticket is a guess at the answer before doing the work: it forces a scope, a branch name and acceptance criteria onto something whose size is exactly the open question.

**It is not a third lifecycle bucket.**
`open/ ↔ done/` is the lifecycle; a lead has not entered it.
So a lead is never proposed as ready work, never waved, and never dispatched to an executor — the inbox is visible, never schedulable.

## Lead format

A closed schema — three required keys, one optional, and five that are an **error**:

```yaml
---
title: shared cron-auth helper           # required
parked: 2026-06-30                       # required; ISO date it entered the inbox, static
source: docs/done/observability/07-…md   # required; where it came from (path, PR url, or prose)
cites:                                   # optional; repo-relative paths its claims rest on
  - src/app/api/cron/cleanup/route.ts
---
```

`ticket`, `branch`, `blocked_by`, `status` and `type` are **forbidden**, not merely optional, and a lead carrying any of them fails validation by name: *a lead is not a ticket; if it is scoped enough to name a branch, it belongs in `open/`.*
Making them optional would let leads drift back into looking like tickets — a format that asserts a currency its content cannot vouch for, which is the exact failure the inbox exists to end.
Any **other** key is an error as well, also reported by name: closed means those four keys are the whole vocabulary, so a stray `owner` or `priority` belongs in the body, not the frontmatter.
A value is one line on its key's own line: a YAML block scalar (`|`, `>`, with any modifier) is rejected by name, because its text lines would otherwise be dropped silently.

The body is free-form.
Start from `_templates/_lead.md`, which suggests headings for what was noticed, why it might matter, and where it came from — and deliberately has **no** acceptance-criteria and **no** validation section.

The generator enforces (**non-zero exit** on any violation, exactly as for an invalid ticket):

- every required key is present, and `parked` is a real ISO date that is not in the future (one day of grace, so a local evening and CI's UTC never disagree);
- no forbidden key is present (each is reported by name);
- no key outside `title` / `parked` / `source` / `cites` is present (each is reported by name, with the allowed keys);
- the body is non-empty;
- the body carries no **tool-call residue** (see `_conventions/generator.md` → *Tool-call residue*; the same rule covers tickets and loose items);
- every `cites` entry is a repo-relative path (a *missing* cited path is not an error — it is a staleness signal).

Both `plan:status --check` and `plan:doctor` enforce this schema with the same reader, so each violation is an error in both, naming the same file and rule.

A lead whose `title` or `source` is not YAML-valid as written — a plain value the writer would have quoted (`title: Offen: Ein Fall`, or a ` #` a strict parser reads as a comment), or a quoted value that is not a well-formed quoted scalar — is a **warning**, not an error.
It prints "head not YAML-valid" on every `plan:status` surface, on stderr, with no exit code, naming the file and `npm run plan:status -- --migrate-findings`.
That command repairs the head in place, rewriting only the flagged lines, exactly as it repairs a finding's (`_conventions/findings.md` → *The migration command*).

## The staleness signal — live, never committed

A parked lead has no way to learn that the world moved on, so without a signal it decays into **confident wrongness** — the field audit behind this feature found 13 of 15 parked items still exact and 2 obsolete, with nothing distinguishing them.
Both signals below are **computed on demand and never stored** — not in frontmatter, and (since #12) not in the generated index either:

```bash
npm run plan:status -- --inbox     # the live report: age + signal per lead; writes nothing
```

The committed index carries `Lead | Parked | Cites | Source` and nothing time-dependent, because of the **committed-artifact rule** (`_conventions/generator.md`): a byte-compared file may render only values determined by the files whose change triggers its regeneration.
`Age` is a function of the whole repo's commit history and `Signal` of the **cited** files' histories — neither is in that set, so both could go stale with nobody having edited a planning file, and `--check` would fail a build that changed nothing.
The signal therefore lives on surfaces nothing byte-compares — the `--inbox` report, the conductor's board read, `/to-spec` — which is also what lets it use the wall clock, so a lead in a repo that has gone quiet keeps aging where a human reads it.

The cost, stated because it is real: someone browsing the index on a forge sees no signal. The readers who need it arrive through live surfaces, and the conductor reports the inbox on *every* board read — the design's one forcing function.

**1. Citation touch — the primary signal.**
Each path under `cites` has its last change compared against `parked`.
Any cited file changed since then makes the lead *possibly stale*, with the count of touched files; a cited path that no longer exists is reported **distinctly and more loudly** (a deleted file says more than a modified one); untouched citations mean *fresh*.
This is the only signal that links a lead back to the code its claims rest on, which is why it is primary — and why **evidence always wins the label**: a lead with untouched citations is not flagged no matter how old it is, and a lead whose citation moved is flagged no matter how young.

**2. Age — the fallback.**
`today − parked`, reported for every lead by `--inbox`.
Past `inboxStaleDays` (optional in `.claude/automation.config.json`, **default 30**) a lead with **no citations at all** is flagged *re-verify before use*.
Age is a **weak** signal and the index does not pretend otherwise: the audit's 13 accurate and 2 stale items were parked on the same day, so age alone cannot separate them.
It is cheap, it is the only thing available for a lead carrying no `cites`, and it beats no signal at all.

The report must let a reader tell **evidence from a clock at a glance** — that distinction is the point of the signal, so the two flagged wordings never overlap (*possibly stale — n cited files changed* vs *re-verify before use — age only*).

**"After it was parked" is compared in commit instants.**
`parked` is an authored date, so it cannot by itself say whether a file changed before or after the observation was made on that day. The generator therefore resolves a **park instant**: the last commit touching the lead file **on its authored `parked` date**. When git corroborates the date that way, a citation counts as touched only if its own commit instant is strictly later — and a citation changed in the very commit that parked the lead is *not* evidence, which is exactly the mid-diff workflow the runbook prescribes.
Anchoring on the commit that merely *added* the file is wrong and measurably so (7/13 false positives against 4/13 on the pinned corpus): a lead can be written one day and parked another.
When no commit corroborates the authored date — a migrated or backfilled lead, an uncommitted one — **no instant is claimed** and the day-level rule below applies unchanged. That fallback is what keeps a migrated corpus scoring correctly.

**Recall over precision, deliberately.**
A false positive costs one re-read.
A false negative is the failure this feature exists to prevent: an obsolete lead presenting as authoritative.
So every ambiguous case resolves toward flagging — a citation whose history cannot be read counts as touched, a **missing** cited path always flags (citing a path that does not exist is an authoring error, caught loudest and earliest), and the wording is *possibly* stale, never *stale*.
**Do not "fix" the false-positive rate by weakening recall**; that trades the cheap failure for the expensive one.
Instants are not such a weakening and were measured before shipping: recall held at 2/2 on the pinned corpus while false positives went 9/13 → 4/13, because the only cases removed are citations that changed *before* the observation was made.

**Without a park instant, the day-level rule (and its one exception).**
A citation changed on the same calendar day as `parked` counts as touched — it may well have been changed after the observation — with one exception: at **age zero** it does not, because a lead cannot have gone stale on the day it was parked. A **missing** citation still flags at age zero, an **unknown** last-change date still counts as touched, and from age one onward same-day counts.
This approximation exists only for leads git cannot corroborate; with a park instant, "after" is exact and no grace period is needed.

## The two exits

A lead leaves the inbox in exactly two ways, and **both delete the file**:

- **promoted** — `/to-spec` researches it into a feature, a loose item, or a single ticket, and that artifact backlinks the lead's path;
- **dropped** — with the reason in the commit message.

There is no archive of unscoped leads, because an archive of unscoped leads is precisely the graveyard the inbox exists to prevent, and git history already holds every deleted file.
