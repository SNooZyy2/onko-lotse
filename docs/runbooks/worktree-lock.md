# Runbook: Worktree-Lock — kein paralleles Clobbering desselben Worktrees

**Zweck:** Verhindern, dass zwei Claude-Sessions (oder Mensch + Session) denselben
Worktree-**Ordner** öffnen und sich gegenseitig Dateien und Git-State überschreiben.

Teil der Werkzeugkette aus **[Parallele Ticket-Ausführung](./parallel-ticket-execution.md)**;
die Worktree-Mechanik drumherum steht im **[Worktree-Runbook](./how-worktrees-work.md)**.

---

Eine Branch kann zwar nur in **einem** Worktree ausgecheckt sein (Git erzwingt das), aber **zwei
Claude-Sessions** — oder Mensch + Session — können denselben Worktree-**Ordner** öffnen. Dann
schreiben beide dieselben Dateien und denselben Git-State und überschreiben sich gegenseitig. Ein
Lock macht das sichtbar und unterbindet die gefährliche Hälfte davon.

## Zwei Hooks, zwei Aufgaben

Das Plugin verdrahtet beide selbst in `hooks/hooks.json` gegen `${CLAUDE_PLUGIN_ROOT}`; ein Consumer-Repo braucht keinen Block in `.claude/settings.json`:

1. **`SessionStart` → `hooks/worktree-lock.mjs` (akquirieren + warnen).** Nur bei
   `source: "startup"` aktiv (`resume`/`clear`/`compact` sind dieselbe Session, kein neuer
   Anspruch). Legt atomar (`O_EXCL`) `<git-dir>/worktree-locks/<name>.lock` an mit
   `{ pid, sessionId, branch, acquiredAt }`. Der git-dir wird per `git rev-parse --git-dir`
   aufgelöst — im *linked* Worktree ist `.git` eine **Datei**, nie ein Verzeichnis, also niemals
   einen literalen `.git/…`-Pfad schreiben. Hält schon eine **lebende fremde** Session den Lock,
   gibt der Hook eine laute Warnung via `additionalContext` aus (er **kann nicht blocken**, s. u.).
   Ist die pid des Halters **tot**, wird der Lock **übernommen** (reclaim).
2. **`PreToolUse(Bash)` → `hooks/guard-locked-git.mjs` (durchsetzen).** Liegt ein
   **fremder lebender** Lock auf diesem Worktree, **verweigert** der Guard mutierende git-Befehle
   (`push`, `commit`, `reset`, `merge`, `rebase`, `pull`, `switch`/`checkout`, `restore`, `stash`,
   `cherry-pick`, `revert`, `apply`, `am`, `clean`, `branch -d`/`-D`/`--delete`) via
   `permissionDecision: "deny"`. Read-only-git und alles Nicht-git passiert. **Das ist die echte
   Durchsetzung.**
3. **`SessionEnd` → `hooks/worktree-lock.mjs` (freigeben).** Gibt den **eigenen** Lock
   best-effort frei, wenn die Session sauber endet (nicht zu verwechseln mit `Stop`, das nach
   *jedem Turn* feuert — `SessionEnd` feuert einmal beim echten Session-Ende).

| Befehl (bei fremdem **lebendem** Lock) | Verhalten |
|---|---|
| `git push` / `commit` / `reset` / `merge` / `rebase` / `pull` / `switch` / `checkout` / `restore` / `stash` / `cherry-pick` / `revert` / `apply` / `am` / `clean` / `branch -d`/`-D`/`--delete` | 🔒 deny |
| `git status` / `log` / `diff` / `branch` (Liste) / `fetch` | ✅ erlaubt |
| jeder Nicht-git-Befehl | ✅ erlaubt |
| dieselben git-Mutationen, aber Lock ist **eigen**, **tot** oder **nicht vorhanden** | ✅ erlaubt |

Maßgeblich ist der Code, nicht diese Liste: `MUTATING_SUBCOMMANDS` und `BRANCH_DELETE_FLAGS` in
`hooks/worktree-lock-core.mjs`.
Weichen beide ab, gilt der Kern, und dieses Runbook ist nachzuziehen.

## Warum `SessionStart` nur warnt statt zu blocken

Gegen die Hooks-Doku verifiziert: ein `SessionStart`-Hook **kann eine Session nicht abbrechen** —
Exit-Code 2 zeigt nur stderr, die Session läuft trotzdem weiter. Darum die Aufteilung:
`SessionStart` *warnt* (Notiz-Kanal), `PreToolUse` *setzt durch* (gegateter Kanal). Lifecycle-Hooks
sind Benachrichtigung, nicht Enforcement.

## Crash-Safety — der tragende Teil

Lifecycle-Hooks feuern nur an sauberen Turn-/Session-Grenzen; bei `SIGKILL` / OOM / gekilltem
Terminal-Pane feuert **gar kein** Hook. Ein Lock, der **nur** per `SessionEnd` freigegeben würde,
würde also bei jedem Hard-Kill leaken. Genau deshalb entscheidet der reclaim per
`process.kill(pid, 0)` gegen die **auf der Platte persistierte** pid — **nie** gegen In-Memory-State.
So hinterlässt selbst ein Reclaimer, der mitten in der Operation stirbt, ein Urteil, das der nächste
`SessionStart` aus der Lock-**Datei** rekonstruiert. `kill(pid, 0)` ist deterministisch
tot-oder-lebendig und hat keine crashed-vs-hung-Ambiguität einer Pane-/Output-Staleness-Heuristik.

## Warum kein „Guard-the-Guard"

Der `PreToolUse`-Guard läuft **synchron, einmal pro Tool-Call** — er ist also inhärent genau dann
lebendig, wenn Durchsetzung gebraucht wird. Es gibt keine Hintergrund-Watcher-Schleife, die man am
Leben halten (und mit einem zweiten Guard überwachen) müsste.

## Wo der Code lebt

Die Hooks reisen mit dem Plugin: die Wrapper `hooks/worktree-lock.mjs` und
`hooks/guard-locked-git.mjs` sind in `hooks/hooks.json` gegen `${CLAUDE_PLUGIN_ROOT}` verdrahtet
und greifen damit in jedem Repo und jedem Worktree, in dem das Plugin installiert ist.
Die **Entscheidungslogik** liegt getrennt **und CI-getestet** daneben in
`hooks/worktree-lock-core.mjs` (Tests: `hooks/worktree-lock-core.test.mjs`, laufen via
`npm test`); die Wrapper bleiben dünn und delegieren jedes Urteil dorthin.
Der Grund: die Wrapper lesen stdin, Prozess und git, was ein Unit-Test ohne laufende Session nicht
treiben kann.
Der Kern fällt jedes Urteil in reinen Funktionen; seine Lock-Datei-Zugriffe sind über ein
explizites `lockDir` und eine injizierbare `isAlive`-Probe parametrisiert und laufen im Test gegen
ein temporäres Verzeichnis.

Fail-open in beiden Hooks: bei **jedem** internen Fehler beenden sie sich mit 0 und lassen die
Session bzw. den Tool-Call durch — ein Lock-Hook darf niemals eine Session oder einen Befehl
verklemmen.

> Bekannte Grenze: `kill(pid, 0)` kann eine **wiederverwendete pid** nicht von der ursprünglichen
> unterscheiden — auf einer Dev-Maschine im relevanten Zeitfenster praktisch irrelevant. Und ein
> per `--resume` fortgesetztes Session behält ihre `sessionId`, aber ihr Lock zeigt noch auf die
> tote Ursprungs-pid; eine *dritte* gleichzeitige Session könnte den Lock dann fälschlich
> reclaimen. Beide Fälle sind eng und bewusst nicht abgesichert.

## Troubleshooting

| Symptom | Ursache / Lösung |
|---------|------------------|
| ⚠️ „Worktree-Lock"-Warnung beim Start | Eine **lebende** zweite Session hält denselben Worktree. Die andere Session fortsetzen (`claude --resume`) oder einen eigenen Worktree mit `cw <other-name>` nehmen. Hält die Warnung obwohl keine zweite Session läuft? → veralteter Lock; er wird beim nächsten Start automatisch reclaimed, sobald die alte pid wirklich tot ist. |
| 🔒 git-Befehl wird mit „Worktree-Lock" verweigert | Beabsichtigt — eine fremde lebende Session hält den Worktree. Read-only-git geht weiter; für Mutationen die andere Session beenden/fortsetzen. Manuell lösbar (Notnagel): die Lock-Datei unter `<git-dir>/worktree-locks/<name>.lock` löschen, wenn sicher ist, dass keine zweite Session läuft. |
