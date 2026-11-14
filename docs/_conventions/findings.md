# Findings — what an executor noticed out of scope

Reference for `docs/CLAUDE.md`.
Read this when you record, read, or move a **finding**.
The convention names the folder; this file states the layout, the closed schema, the redeem values, and the old shapes that are still read.

A finding is something noticed while executing a ticket that the ticket does not cover.
It is recorded as **one file**, so it is found again instead of being buried in a shared log.

## Layout

```
<planningRoot>/<bucket>/<feature>/
  findings/
    NN-slug.md          # an open finding
    done/
      NN-slug.md        # the archive: a settled finding, or one decided not to be redeemed
```

- The file is named after the ticket whose execution produced it: `NN` is its `origin`, so the origin is visible in a directory listing.
- The folder is `findings/`, never `deferred/`: `deferred/` is the lifecycle bucket for parked items, and one word must not mean two things.
- `findings/` is **not a ticket source**.
  No tool counts its files as tickets, although they are shaped `NN-slug.md`: every ticket scan reads only the files directly inside a feature folder.
- A finding belongs to the feature whose folder holds it, and that feature may be in any bucket (`open/`, `deferred/`, `done/`); the generator validates findings wherever their feature is managed.
- Anything prefixed `_` is ignored, as everywhere else.

## The schema is closed

Start from `_templates/_finding.md`.

```yaml
---
title: The account token is in use without a verified expiry
origin: 4
found: 2026-10-13
redeem: ticket
receiver: 15
cites: [docs/runbooks/deploy.md]
---
```

| Key | Required | Value |
|---|---|---|
| `title` | yes | what was noticed, in one line |
| `origin` | yes | the ticket number whose execution produced it; `0` when unknown |
| `found` | yes | the ISO date (`YYYY-MM-DD`) it was found; not in the future |
| `redeem` | yes | where it is to be redeemed — one of the five values below |
| `receiver` | with `redeem: ticket` only | the number of the ticket that redeems it; **forbidden** with any other `redeem` |
| `cites` | yes | a **non-empty** list of repo-relative paths the finding rests on, inline `[a, b]` or one `- path` per line |

The feature is **not** a field: the folder says it, and a second statement would drift.
The body is free-form: what was noticed, why it matters, and what redeeming it would take.
Values are plain scalars; a trailing `# comment` on a line is read as part of the value, so keep comments in the body.
A value is one line on its key's own line: a YAML block scalar (`|`, `>`, with any modifier) is rejected by name, as it is for a lead.

The generator enforces (**non-zero exit** on any violation, exactly as for a lead or a ticket):

- every required key is present and non-empty, each missing one reported by name;
- no key outside the six above is present — an unknown key is an error by name, with the allowed keys;
- `origin` is a non-negative integer, and `found` a real ISO date that is not in the future (one day of timezone grace, as for a lead's `parked`);
- `redeem` is one of the five values;
- `receiver` is a positive ticket number, present with `redeem: ticket` and absent otherwise;
- `cites` is non-empty and every entry is a repo-relative path in the lead schema's path shape (`_conventions/inbox.md`);
- the body carries no tool-call residue (`_conventions/generator.md` → *Tool-call residue*).

What the schema check deliberately does **not** decide:

- **a cited path that no longer exists** is not an error — it stays in the list, because that is exactly what the findings report flags (below);
- **whether `receiver` names a real ticket** is the receiver check, below, which resolves it within the finding's own feature;
- **whether the file sits on the right side of the archive** is the archive rule, stated under *Redeem values* below (`plan:doctor` warns on a misplaced file).

## Redeem values

| `redeem` | Meaning | Lives in |
|---|---|---|
| `ticket` | a named ticket redeems it; `receiver` says which | `findings/` |
| `trigger` | it is redeemed when an event happens; the body names the event | `findings/` |
| `open` | nobody knows yet — written down instead of inventing a ticket number | `findings/` |
| `settled` | it has been redeemed | `findings/done/` |
| `none` | it was decided not to be redeemed | `findings/done/` |

`settled` and `none` belong in the archive, the other three outside it.

## The receiver check

`npm run plan:doctor` resolves the `receiver` of every finding with `redeem: ticket` among the tickets of the finding's **own** feature: the same bucket and the same folder.
A same-numbered ticket in another feature does not satisfy it, and neither does a feature of the same name in another bucket.
It reads the tickets through the doctor's one ticket scan, so the check sees exactly the tickets every other ticket-based audit sees.

It has two severities:

- **A receiver no ticket of the feature carries is an error**, naming the finding, the number and the feature: the reference is broken, not suspicious, and the run exits non-zero.
- **A receiver that is already `done` or `dropped` is a warning**, naming the finding and the ticket: the finding was not redeemed where it said it would be, or it was and is still open.
  Settle it into the archive, or name the ticket that will redeem it.

This holds in every bucket, so an open finding left behind in a `done/` feature warns too: every ticket there is terminal, and that is exactly the drift the warning names.
Archived findings (`findings/done/`) are not checked, because a settled finding's receiver may legitimately be finished.
Findings with another `redeem` value name no receiver; an invalid or old-head finding is `plan:status`'s to report, not this check's.
When the ticket scan fails (the doctor cannot ask git which planning files are ignored), the check is disabled along with every other ticket-based audit.

## The scope guard

`npm run plan:doctor` brings an open finding back into view when a ticket is about to touch the file it rests on.
It compares every ticket ahead of execution (`open`, `in-progress` or `blocked`) with every open finding in the planning tree, whichever feature and bucket holds it, a finished feature under `done/` included.
A ticket and a finding meet when a first-column path of the ticket's files-in-scope table **equals** a path in the finding's `cites`.
The comparison is exact: the cell's backticks are stripped, nothing else is normalized, there is no glob, and a directory cite does not cover a file under it.

It is **a warning, never an error**, one per ticket and finding, naming the ticket, the finding and every path they share: a ticket may touch a file without redeeming every finding on it.

It is silenced when the ticket already knows the finding:

- its files-in-scope name the finding's file (its repo-relative path);
- or its text carries the finding's file name as a whole token: not preceded by a letter, digit, `_` or `-`, and not followed by a word character, so `101-a.md` does not name `01-a.md` while `findings/01-a.md` does;
- or its text carries the finding's title, ignoring letter case and spacing, so a title quoted mid-sentence still counts.

It does not guard `deferred` or terminal tickets, or a ticket with no files-in-scope table.
Archived findings (`findings/done/`) never warn: they are settled or decided against.
An invalid or old-head finding is `plan:status`'s to report, not this guard's.
**Leads are not read**, even when one cites the path: a lead is unresearched by definition, and the inbox's own staleness signal reports it once the file changes.
When the ticket scan fails, the guard is disabled along with every other ticket-based audit; a repo without `findings/` sees nothing new.

## The findings report — live, never committed

```bash
npm run plan:status -- --findings          # every finding, with its staleness signal; writes nothing
npm run plan:status -- --findings --json   # the same, as one JSON document
```

The flag is named after the folder.
`--deferred` keeps its meaning: it reports parked lifecycle items, and findings are not among them.

Like every report mode, `--findings` validates the whole tree first: a broken finding or a broken ticket exits non-zero with an empty stdout, so a broken board is never read as a good one.
It combines with the other modes as they already combine (`--check --findings` is the report; `--inbox` and `--deferred` take precedence over it), and `--json` stays exclusive except with `--findings`, where it turns the report into data.
Bare `--json` is still the board.

**The signal is the leads' evidence rule**, computed by the same classifier, with `found` in the place of `parked` (`_conventions/inbox.md` → *The staleness signal*, whose vocabulary it shares verbatim):

- a cited file changed after `found` → *possibly stale*, with the count of changed files;
- a cited file that no longer exists → the louder signal, *cited path missing*;
- cited files untouched since `found` → *fresh*, not flagged, however old the finding is.

There is **no age-only flag** for findings.
A finding's `cites` is never empty, so evidence is always available, and evidence always wins the label.
"After it was found" is compared in commit instants when the commit that recorded the finding on its `found` date can be read from git, and by the leads' day-level rule when it cannot, exactly as for a lead.

The text report opens with one summary line (`findings: N open (M flagged), K archived`, or `findings: none`), then lists the open findings grouped by feature with their signal.
**Archived findings are listed apart and carry no signal**: they are settled or decided against, and a signal on them would be noise.
A finding in the old head format is listed and marked, with no evidence signal, because it carries no `found` date to measure against.

`--findings --json` prints `{ planningRoot, findings: [...] }`, one entry per finding, open and archived, each with its `feature`, `bucket`, repo-relative `path`, `archived`, `format` (`schema` or `old-head`), `frontmatter` as authored, and `verdict` (the classifier's result, or `null` where the text shows no signal).
So "all open findings under this path" is one filter over `findings`, on `archived` and `frontmatter.cites`.

The report is printed fresh on every run and **never written into a committed file**: its signal is a function of the cited files' histories, which no planning-file edit regenerates, so the committed-artifact rule (`_conventions/generator.md`) keeps it off every board.

## A finding on a loose item is a lead

A loose item has no folder to hold `findings/` and no ticket number for `origin`.
Its finding goes to the inbox as a **lead with a non-empty `cites`**, with `source` naming the loose item (`_conventions/inbox.md`).
The lead schema keeps `cites` optional, because a lead in general may rest on nothing citable yet; a lead that comes from a finding must not lose the field the finding required, so whoever writes one writes its `cites`.
A finding that can name no path at all is reported to the human, never written: not as a finding, and not as a lead, because a lead written from a finding always carries a non-empty `cites`.

## The old shapes — read, with a warning, never rejected

Two older shapes are read so that a plugin update never turns a repo's gate red.
Each is a **warning** on every `plan:status` surface, printed to stderr, and never changes an exit code:

- **The old head format.**
  A finding file with no frontmatter whose head is a `# title` over bold `**Key:** value` lines, as one consumer repo kept them.
  It is read: its title from the heading, its paths from the backticked tokens in its text.
  The warning reads "old head format".
- **`deferred-items.md`.**
  The plugin's former append-only log, one per feature.
  The warning names the migration command.

Both shapes are rewritten by one command, `npm run plan:status -- --migrate-findings`.

**A head that is not YAML-valid** is warned on the same footing: on every `plan:status` surface, on stderr, with no exit code.
It is a schema head the plugin's reader accepts but a strict YAML parser rejects or reads differently, as the command wrote them up to 0.88.0 (`` title: `fixtures.ts` liegt falsch ``, `title: Offen: Ein Fall`).
The rule is the writer's own, applied to each `title` as authored: a plain value the writer would have quoted, or a quoted value that is not a well-formed quoted scalar.
A value quoted although it need not be is valid.
The warning reads "head not YAML-valid", names the file and its keys, and names the migration command, which repairs it.
The typed keys are checked by the schema instead, and tickets are hand-authored, so neither is judged by this rule.

### The migration command

```bash
npm run plan:status -- --migrate-findings --dry-run   # print every file it would write or delete, change nothing
npm run plan:status -- --migrate-findings             # write them, then run the ordinary regenerate-and-validate pass
```

It walks every managed feature in every bucket and rewrites both old shapes:

- **An old-head finding is rewritten in place**: its title from the heading, `origin` from its file name's `NN-` prefix (`00-…` is `0`, `09-…` is `9`), `found` from its date line (else from its origin line), `redeem` from its status line, `cites` from its backticked paths, and its whole original text as the body.
- **A `deferred-items.md` is split** into one finding per entry, named `NN-slug.md` after the entry's origin ticket, in `findings/`, or in `findings/done/` when the entry is settled or decided against; then the file is deleted.
  An entry is a bullet, a bold-headed paragraph, or a whole `##` section, and its body is the section heading plus the entry's text, verbatim.
  A name already taken gets a `-2`, `-3` suffix.
- **An entry on a loose item becomes a lead** in the inbox, with `source` naming the item and a non-empty `cites`.
- **A head that is not YAML-valid is repaired in place**, in a finding on either side of the archive and in a lead (`_conventions/inbox.md`).
  Each flagged line is re-rendered by the writer from the value the reader reads, so the plugin reads the file exactly as before and a strict parser now reads the repaired lines the same.
  Only those lines change: the other keys keep their order and spelling, and every byte outside the `---` fences stays as it was.
  The repairs are listed under their own heading, apart from the old-shape rewrites, each with its lines before and after; `--dry-run` lists them and writes nothing.

What it derives, and from where:

- `found` (or a lead's `parked`) is the date in the section heading or the entry, ISO or `DD.MM.YYYY`.
- `origin` is the ticket the heading or the entry names ("from ticket 05", "surfaced by #04", "Found by ticket 02"), or `0` when none is named.
  An old-head finding takes it from its file name instead, because the convention already names a finding after its origin ticket; its origin line's prose is not consulted for it and stays in the body for a reader.
- Every derived `origin` other than `0` names a ticket of the finding's feature, one of its `NN-slug.md` files in whichever bucket it sits, so a PR number (`nach PR #191`) is never written as an origin.
- `redeem` is `open` when the entry states nothing; a status word maps to a redeem value (`fixed` and `erledigt` to `settled`, `wontfix` to `none`, `Ticket 04` to `ticket` with that receiver), and a ticked checkbox is `settled`.
  The status word is the leading word of the line, up to its first spaced dash, opening parenthesis, or colon (`erledigt (Ticket 09) — siehe dort` is `settled`), and the explanation after it stays in the body.
  An explanation never makes an unknown word known, and a `Ticket 04` that names another feature stays an unknown redeem value.
- `cites` are the entry's backticked paths with their line references dropped, kept only when the repo knows the path, on disk or in the history of `HEAD`, so a truncated name (`SKILL.md`) is never cited while a since-deleted file still is.
  A directory is cited only when the entry names no file.
- The log's file head (its title and intro) describes the log itself, so it is carried into no finding; the command prints it verbatim instead, so nothing is dropped silently.

**Undecidable entries are listed and left unchanged.**
An entry with no path to cite, no date, a future date, an unknown redeem value, no title, or a resolution note that may settle another entry is undecidable, and so is text outside any entry or a file head that names a path.
An old-head file whose derived `redeem` disagrees with its side of the archive is undecidable too: `open`, `ticket` or `trigger` for a file in `findings/done/`, `settled` or `none` for a file in `findings/` (the reason names both, `redeem "open" for a file in findings/done/`), so the command never writes a finding the archive rule would flag.
An old-head file whose name has no `NN-` prefix is undecidable (`file name names no origin ticket`).
A derived `origin` that names no ticket of the feature is undecidable too, on either path (`origin 66 names no ticket of <feature>`), so one such entry leaves its whole `deferred-items.md` waiting.
An entry with no path never becomes a lead: a finding that cites nothing is not a finding.
A file is migrated **whole or not at all**, so a file with one undecidable entry is left exactly as it was, and its ready entries are reported as such.
The list is printed last, by file, with each entry's reasons; resolve each by hand — supply the date from the commit that wrote it, the path from what the entry is about — and run the command again.
The command is never loosened to swallow an undecidable entry.

**It writes YAML-valid heads**: a `title` or `source` is written plain only when every YAML parser reads it back as the same string, and double-quoted with `\` and `"` escaped otherwise, so a strict parser such as PyYAML reads each head as the plugin's own reader does.
**It is idempotent**: a second run finds nothing to migrate and repairs nothing, and its output passes `-- --check` with no head warning.
It is temporary, and it is removed together with the readers, the head repair with them; until then a repo that migrated early has one command to run.

**Exit criterion.**
The readers are removed once this repo and the consumer repo (BWH) have both migrated.
The release that removes them is announced in the changelog of the minor release before it, so a repo that updates late is warned before it is turned red.

## Inert without findings

A repo with no `findings/` folder and no `deferred-items.md` sees no new error and no new warning, and the generator writes exactly what it wrote before: findings add no row to any board.
Its findings report is the one line `findings: none`.
