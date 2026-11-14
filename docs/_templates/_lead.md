---
title: <short title — what was noticed, not what to do about it>
parked: <YYYY-MM-DD>
source: <where it came from: a repo-relative path, a PR url, or one line of prose>
cites:
  - <optional; a repo-relative path a claim below rests on — one per line, drop the key if none>
---

# <title>

<A lead: an observation worth keeping that is not yet worth scheduling. It lives directly
under `docs/inbox/` and has NOT entered the lifecycle — no `status`, no ticket number, no
branch, no dependencies. If you can already name a branch for it, it is scoped: write it as
a ticket under `docs/open/` instead. The body below is free-form; there are deliberately no
acceptance criteria and no validation section, because those assert a plan that does not
exist yet. Research (`/to-spec`) is what decides whether this is a feature, a loose item, or
no longer relevant.>

## What was noticed
<The observation itself, concretely. Name files and lines where you can — that is what makes
it checkable later, and every path you list under `cites:` is watched for change.>

## Why it might matter
<The cost of leaving it, or the value of doing it. A guess is fine; say that it is one.>

## Where it came from
<The ticket, PR, review, or incident this fell out of, and anything a reader would need to
reconstruct the context.>
