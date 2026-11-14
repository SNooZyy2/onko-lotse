# Runbook: dispatch discipline

When a station may spend a whole new context, and when it must not.
Every orchestrating skill and the executor agent point here; none of them restates the rule.

## The two tools are not the same cost

| Tool | What it does | Cost |
|---|---|---|
| **Skill** | Loads that skill's instructions into the **current** context. | The text. No new context, no new agent. |
| **Agent** | Starts a **new** agent with a **fresh** context. | A whole context: re-reading the ticket, the config, the runbooks, plus its own output. |

A station that runs a pipeline is an *orchestrator*, not a worker.
Loading an orchestrator's instructions via the Skill tool costs a few thousand tokens.
Wrapping that same orchestrator in an Agent call costs a full context before it has done anything.

## The rule

**Dispatch an agent only for isolation or parallelism. Otherwise load the skill.**

There are exactly two things a new context buys that the Skill tool cannot:

1. **Isolation** — the worker must run somewhere else (its own git worktree), or must judge
   work *independently* of whoever produced it (a fresh adversarial reviewer must not have
   read the implementer's reasoning).
2. **Parallelism** — several units of work must run at the same time.

If neither applies, the layer is pure duplication: it re-reads what its caller already read,
and it hands the same text down again to the workers it dispatches.

| Situation | Correct move |
|---|---|
| Conductor runs **one** ticket | Load `direct-ticket` / `lean-ticket` / `execute-tickets` with the **Skill** tool, in the conductor's own context. |
| Conductor runs a **wave** | `orchestrate-wave` via the **Skill** tool; that skill then dispatches one `ticket-executor` **Agent** per ticket (isolation + parallelism). |
| A pipeline needs its implementer / reviewer | **Agent** — a reviewer that shares the implementer's context is not an independent review. |
| A pipeline needs another pipeline's steps | **Skill** — a nested orchestrator is instructions, not a worker. |

## Corollary: a layer never re-reads what it was handed

A caller that already read the ticket, the config, or a runbook **pastes the curated text down**.
The layer below treats that as its complete input and does not go read the same files again.

`lean-ticket` already states this for its own workers ("Subagents never read the ticket; you
paste curated full text into their prompts"). The rule is the same one level up: a wave hands
its executor the ticket text, the conventions brief, **and the mode it already decided**, so
the executor spends its context on the work rather than on re-deriving its caller's answer.

## Why

The routing tables in `conductor` and in `ticket-executor` are the *same* decision.
Before this rule, a single ticket ran:

```
conductor            (context 1)  reads board + ticket
└─ Agent ticket-executor  (context 2)  re-reads ticket + config + runbooks, re-decides the mode
   └─ Skill lean-ticket   (free — same context 2)
      ├─ Agent implementer (context 3)
      └─ Agent reviewer    (context 4)
```

Context 2 bought nothing: no worktree, no parallelism, no independence.
It re-derived a decision its caller had already made, from files its caller had already read.
Now the conductor loads the pipeline skill itself, and context 2 exists only inside a wave,
where the worktree makes it real.

## Where this connects

- Who runs the gate, and how often: **[gate-discipline.md](./gate-discipline.md)**.
- The stations and the executor-choice economics: **[ticket-pipeline.md](./ticket-pipeline.md)**.
- The wave that legitimately spends a context per ticket:
  **[parallel-ticket-execution.md](./parallel-ticket-execution.md)**.
- The agents themselves: **[agents.md](./agents.md)**.
