---
feature: <feature-slug>
status: <draft | approved>
created: <YYYY-MM-DD>
---

# <Feature name> — PRD

<One-paragraph summary of what this spec defines.
This file is the durable **WHAT** for the feature; `gecko-dev-automation:to-tickets` slices it into the **HOW**.
Keep perishable detail (file paths, code) out of *Implementation Decisions* — see the anti-staleness rule in the `to-spec` skill.>

## Problem Statement

<What is broken or missing, and why it matters.>

## Solution

<The WHAT: the shape of the answer, at spec altitude.>

## User Stories

<A long numbered list, each of the form "As an actor, I want a feature, so that a benefit".>

1. As a <actor>, I want <feature>, so that <benefit>.

## Implementation Decisions

<The decisions that constrain HOW, without rotting detail — no file paths or code snippets.
One deliberate exception: a prototype-derived state machine / reducer / schema / type shape that encodes a decision more precisely than prose can, trimmed to the decision-rich part.>

## Testing Decisions

<What makes a good test here, and which seams the feature is tested at.
Prefer existing seams, use the highest seam possible, and keep them few — the ideal number is one.
Note any prior art to follow.>

## Out of Scope

<What this explicitly does NOT cover.>

## Further Notes

<Open questions, risks, and anything that does not fit above.>
