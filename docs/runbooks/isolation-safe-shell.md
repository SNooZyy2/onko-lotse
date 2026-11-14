# Runbook: isolation-safe shell

How to write Bash commands that pass Claude Code's worktree isolation check, and what to do when one is refused.
This is the rule's one home: the `SessionStart` and `SubagentStart` hooks carry the compressed rule below, the dispatch surfaces `agents/ticket-executor.md` and `skills/execute-tickets/prompts/implementer.md` name its practices in one sentence, and every delivery path cites this file for the rest.

## Whose check this is

While a session is isolated in a git worktree, **Claude Code itself** checks every Bash and Monitor command before it runs.
That is the *Command shape* check, documented in `code.claude.com/docs/en/worktrees.md` › *How Claude Code enforces isolation*.
It blocks a command when it cannot verify from the command text that any git the command runs stays inside the worktree.
The documented triggers are a command name computed at runtime, syntax the check cannot parse, and an expansion such as `${!name}` or `${ command; }` that could run a command the text does not spell out.
The documentation is explicit: "You can't turn this check off."

It is **not** the plugin's Worktree-Guard.
`hooks/guard-worktree-main.sh` prints `🚫 Worktree-Guard: …` and guards a different thing (git state shared with the main checkout).
Changing that hook does not change this check, and nothing in this plugin can.

A refusal reads like this (`code.claude.com/docs/en/errors.md` › *Command blocked by the worktree isolation checks*):

```text
This session is isolated in the worktree <path>, but this command <reason>. Refusing to run it — ... Split it into plain, separate commands and run them from <path>.
```

## What the check must prove

From the text alone, before anything runs, the check must be able to see every git the command could run and see that each one stays inside the worktree.
Anything that hides a command or a working directory from the text defeats that proof, even when the command at runtime would have been harmless.
So the question to ask of a command is not "is this safe?" but "can a reader of this exact text prove it is safe?".

## The practices that follow

This is a principle, not a grammar.
Claude Code documents what the check must prove, not which syntax it accepts, and a list of allowed shapes would drift with every Claude Code release.
The practices below are what the principle implies for the work our sessions do every day:

- **One git operation per call, run plainly from the worktree.**
  The session already starts in the worktree, so a bare `git status` or `git commit -m "..."` needs nothing around it.
  An `&&` chain that mixes `git commit` with other steps is a common refusal; run the git step as its own call.
- **No `cd` before git.**
  A `cd <worktree>; …` chain that mentions git makes the working directory a runtime fact instead of a textual one.
  Use absolute paths for everything else, and let git run where the session already is.
- **Values spelled literally, never computed into a `git` or `gh` command line.**
  A `$(…)` substitution feeding `gh pr merge`, a variable in an operand position, or a loop over `gh` or `git` calls all put a value in the command that the text does not show.
  Read the value first in one call, then write it literally into the next.
- **File content written with the Write and Edit tools, never through a heredoc or an interpreter one-liner.**
  A heredoc piped into `node`, `python` or `bash` is syntax the check cannot see into.
  The file tools need no shell at all.
- **Read-only inspection kept free of git where it can be.**
  Reading a file, listing a directory or searching text needs no git, and a command that runs no git has nothing to prove.
  Use the Read tool, `ls`, `cat` or `grep` with absolute paths instead of `git show` or `git -C` where the working tree already holds the answer.

## On a refusal

The documented remedy is to "spell the flagged value literally and run git as its own plain command from inside the worktree".
In practice:

1. **Split** the command into plain, separate commands, one per Bash call.
2. **Spell the flagged value literally**: if the message names a variable, a substitution or a computed name, run the step that produces the value on its own, then paste the value into the next command.
3. **Run git alone**, from the worktree, with no `cd`, no pipe into it and no chain around it.

One retry in that shape should pass; a second refusal of the same step means a value is still computed somewhere in the text.

## The compressed rule

This is the text the hook injects through `SessionStart` into every session that starts, resumes, clears or compacts inside a linked worktree, and through `SubagentStart` into every subagent started inside one.
Its one source is the `COMPRESSED_RULE` constant in `hooks/isolation-shell-core.mjs`; this block quotes it verbatim, and `hooks/isolation-shell-core.test.mjs` fails when the two differ.
Change the constant first, then copy it here.

```text
Worktree isolation: Claude Code's Command shape check (it cannot be turned off) refuses a Bash command unless its text proves every git it runs stays in this worktree.
Run one git operation per call, plainly from the worktree, with no `cd` before git.
Spell values literally; never compute them into a git or gh command line.
Write files with the Write and Edit tools, never a heredoc or interpreter one-liner; keep read-only inspection free of git.
On a refusal: split into plain separate commands, spell the flagged value literally, run git alone.
See docs/runbooks/isolation-safe-shell.md
```

The hook decides by the same linked-worktree test `hooks/node_modules-symlink.sh` uses: the directory's `git rev-parse --path-format=absolute --git-dir` differs from its `--git-common-dir`.
A main checkout or a non-git directory gets nothing, and the hook is fail-open: any error exits 0 with no output, so it can never wedge a session.
It is wired in `hooks/hooks.json` under both `SessionStart` and `SubagentStart` with no matcher, so it fires on every source of either and re-delivers the rule after each compaction.
A subagent dispatched from the main checkout with `isolation: "worktree"` may start with the main checkout as its `cwd`, and then the hook stays silent for it.
That is why the dispatch surfaces are the third delivery path: `agents/ticket-executor.md` and `skills/execute-tickets/prompts/implementer.md` each carry the practices in one paragraph and cite this file, and `hooks/isolation-shell-citations.test.mjs` fails when any delivery path drops that citation.

## The baseline

A skill-doctor run on 2026-11-07 sampled 30 sessions from 11.10.–04.11.2026, 15 parent and 15 subagent sessions.
The condensed transcripts show **50 refusals in 25 of the 30 sessions**: 21 in parent sessions (12 of 15) and 29 in subagent sessions (13 of 15).
The collector truncates long sessions, so the real count was higher.
The refused shapes were the ones above: `cd <worktree>; …` chains that mention git, loops over `gh` or `git` calls, `$(…)` substitutions feeding `gh pr merge`, heredocs piped into an interpreter, a variable in an operand position, and `&&` chains mixing `git commit` with other steps.
The live measurement after the release (`isolation-safe-shell` ticket 04) compares against these numbers.

## Sources

- <https://code.claude.com/docs/en/worktrees.md> › *How Claude Code enforces isolation* — the *Command shape* check, its triggers, and that it cannot be turned off.
- <https://code.claude.com/docs/en/errors.md> › *Command blocked by the worktree isolation checks* — the refusal message and its remedy.

When Claude Code changes the check, re-verify against these two sections, then update this runbook and the constant together.
