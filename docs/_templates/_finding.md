---
title: <short title — what was noticed, not what to do about it>
origin: <the ticket number whose execution found it; 0 when unknown — also the NN of this file's name>
found: <YYYY-MM-DD>
redeem: <ticket | trigger | open | settled | none>
receiver: <the ticket number that redeems it — only with `redeem: ticket`; drop the key otherwise>
cites:
  - <a repo-relative path this finding rests on — at least one, one per line>
---

# <title>

<A finding: something noticed while executing a ticket that the ticket does not cover. It lives
in its feature as `findings/NN-slug.md`, NN being `origin`, and moves to `findings/done/` once
`redeem` is `settled` or `none`. The feature is the folder, not a field. If you cannot name a
single path for `cites`, this is not a finding: report it to the human instead of writing
it — not here, and not as a lead in `docs/inbox/`. The schema is closed — see `_conventions/findings.md`.>

## What was noticed
<The observation itself, concretely. Name files and lines; every path under `cites:` is what a
later ticket touching that file is warned about.>

## Why it matters
<The cost of leaving it. A guess is fine; say that it is one.>

## How to redeem it
<What closing it would take — and, for `redeem: trigger`, the event that makes it due.>
