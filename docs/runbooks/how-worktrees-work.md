# Runbook: Parallele Claude-Sessions per Git-Worktree

**Zweck:** Mehrere Claude-Instanzen gleichzeitig an verschiedenen Branches arbeiten lassen, ohne dass sie sich gegenseitig Dateien überschreiben — und ohne pro Worktree minutenlang `npm install` zu warten.

**Mentales Modell:** ein Worktree = ein Ordner = eine Branch = eine Claude-Instanz. Alle teilen sich denselben `.git`-Store und **eine** `node_modules`-Installation.

---

## TL;DR

```bash
source ~/.bashrc       # einmalig, damit cw/cwrm/wts im Terminal greifen

cw feedback-work       # Worktree starten (eigener Branch, je Task ein Terminal)
cw other-work          # zweiter paralleler Worktree

wts                    # alle Worktrees + Status (dirty/clean, in main?) auf einen Blick
cwrm feedback-work     # fertigen Worktree + Branch wieder entfernen
```

Jeder Worktree startet **sofort lauffähig**: `.env.local`, `.mcp.json`, deine Claude-Settings und die Skills (`asana`, `execute-tickets`) sind da, `node_modules` ist verlinkt — kein `npm install`, kein Warten.

Drei Helfer halten den Überblick: **`wts`** listet alle Worktrees mit Merge-Status (zeigt fertige zum Aufräumen), **`cwrm <name>`** entfernt einen fertigen Worktree samt Branch, und ein **Guard-Hook** blockt `git checkout/switch main` im Worktree (sonst bleibt er liegen statt automatisch aufgeräumt zu werden). Die **Claude-Statusline** zeigt dasselbe pro Session — siehe [Navigation](#navigation-wo-bin-ich-gerade).

---

## Voraussetzung

Claude Code bringt Worktrees **nativ** mit — kein externes Skript nötig:

```bash
claude --worktree <name>     # bzw. -w <name>
```

Das legt einen isolierten Worktree unter `.claude/worktrees/<name>/` an (Branch `worktree-<name>`, abgezweigt von der Default-Branch `main`) und startet Claude direkt darin.

`.claude/` wird **selektiv getrackt** (Ticket #05): Projekt-Tooling (`hooks/`, `agents/`,
`settings.json`, die Skills `asana`/`execute-tickets`) ist eingecheckt; die Worktree-Checkouts
unter `.claude/worktrees/`, Session-Daten (`.claude/projects/`) und maschinenlokale Dateien
(`.claude/settings.local.json`, die Skill-Symlinks) bleiben git-ignoriert — die
Worktree-Checkouts tauchen also **nicht** als untracked-Dateien im Haupt-Checkout auf.

---

## Was in diesem Repo eingerichtet ist

### 1. `.worktreeinclude` (Repo-Wurzel)

Steuert, welche **git-ignorierten** Dateien in jeden neuen Worktree kopiert werden. Kopiert werden nur Pfade, die hier matchen **und** in `.gitignore` stehen — getrackte Dateien also nie.

Seit `.claude/` **selektiv getrackt** wird (Ticket #05), reisen `hooks/`, `agents/`,
`settings.json` und die Skills `asana`/`execute-tickets` über den **normalen Checkout** in jeden
Worktree — sie stehen daher **nicht mehr** in `.worktreeinclude`. Übrig bleiben nur die wirklich
git-ignorierten, maschinenlokalen Dateien:

```
.env.local                      # einziges Env-File; für npm run dev, Supabase, Stripe …
.mcp.json                       # lokale MCP-Config; sonst fehlen im Worktree die MCP-Server
.claude/settings.local.json     # Permissions/Allowlist, damit der Worktree gleich tickt
```

> Die Worktree-Checkouts unter `.claude/worktrees/`, Session-Daten (`.claude/projects/`) und die
> Skill-Symlinks (`caveman`, `tdd`, … → `.agents/`) bleiben git-ignoriert und werden weder
> getrackt noch kopiert.

### 2. `node_modules`-Hook in `.claude/settings.json`

`node_modules` wird **nicht kopiert** (zu groß, zu langsam), sondern per Symlink auf die `node_modules` des Haupt-Repos verlinkt — in Millisekunden, null zusätzlicher Speicher.

Das erledigt ein `SessionStart`-Hook automatisch beim Start:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "test \"$(git rev-parse --path-format=absolute --git-dir 2>/dev/null)\" != \"$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)\" && [ ! -e node_modules ] && ln -sfn \"$(dirname \"$(git rev-parse --path-format=absolute --git-common-dir)\")/node_modules\" node_modules || true"
          }
        ]
      }
    ]
  }
}
```

**Wichtig — der Hook ist praktisch nur im Worktree aktiv:**

- **Haupt-Repo:** `git-dir` und `git-common-dir` sind gleich → Bedingung falsch → Hook **steigt sofort aus**, `node_modules` wird nicht angefasst.
- **Worktree:** die beiden Pfade unterscheiden sich → Symlink `node_modules` → Haupt-Repo wird gesetzt (nur falls noch nicht vorhanden).

`.claude/settings.json` ist seit Ticket #05 **getrackt** und damit für jeden Checkout/Worktree
gleich; nur `.claude/settings.local.json` (Permissions) bleibt maschinenlokal.

#### Der Symlink muss auch vor git versteckt werden

Der Hook legt einen **Symlink** an, keinen Ordner. Die praktisch überall verwendete
`.gitignore`-Zeile lautet aber `node_modules/` — und der Schrägstrich am Ende bedeutet in git
**nur Verzeichnis**. Ein Symlink ist für git ein Blob, kein Verzeichnis, also greift die Regel
nicht: jeder Worktree startete dauerhaft mit `?? node_modules`.

Das ist nicht bloß Rauschen. Die `wts`-Übersicht weiter unten blendet ihren Aufräum-Hinweis
`→ cwrm <name>` nur bei einem Dirty-Count von **null** ein. Solange der Symlink als untracked
gezählt wird, ist dieser Count nie null — der Hinweis erscheint also **nie**, auch nicht bei
einem Worktree, dessen PR längst gemergt und der gefahrlos löschbar ist.

Deshalb sorgt derselbe Hook auch für die Abdeckung, mit **einer** Zeile in
`$GIT_COMMON_DIR/info/exclude`:

- **Warum dort und nicht in `.gitignore`:** `info/exclude` ist klon-lokal und wird nie
  committet. Bestehende Installationen reparieren sich damit beim nächsten Session-Start von
  selbst — ohne PR, ohne dass irgendein Consumer-Repo etwas tun muss.
- **Warum der *gemeinsame* git-dir:** ein Worktree hat zwar sein eigenes `.git/worktrees/<name>/`,
  aber git liest `info/exclude` **nicht** von dort. Nachgemessen, nicht angenommen.
- **Additiv und idempotent:** die Zeile wird nur angehängt, wenn sie fehlt; vorhandener Inhalt
  wird nie umgeschrieben.
- **Nur bei einem Symlink:** hat ein Worktree seine eigene echte `node_modules`-Installation,
  greift bereits die normale `.gitignore`-Regel, und der Hook fasst nichts an.

Die dauerhafte Lösung bleibt trotzdem die `.gitignore` selbst: dort gehört `node_modules`
**ohne** Schrägstrich hin, weil nur diese Form mit dem Repo mitreist. `/automation-init`
Schritt 5b trägt sie ein, `npm run plan:doctor` warnt, wenn sie fehlt.

### 3. bashrc-Funktionen `cw`, `cwrm` und `wts`

```bash
# ~/.bashrc
cw()  { claude --dangerously-skip-permissions --worktree "$@"; }   # Worktree starten
cwrm() {                                                           # Worktree + Branch entfernen
  local n="$1" root
  [ -n "$n" ] || { echo "Nutzung: cwrm <name>"; return 1; }
  root="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || { echo "kein git-Repo"; return 1; }
  root="$(dirname "$root")"
  git -C "$root" worktree remove "$root/.claude/worktrees/$n" && git -C "$root" branch -d "worktree-$n"
}
wts() {                                                            # alle Worktrees + Status auflisten
  local root def cur
  root="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || { echo "kein git-Repo"; return 1; }
  root="$(dirname "$root")"
  def="$(git -C "$root" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null)"; def="${def#origin/}"
  [ -z "$def" ] && def=main
  cur="$(git rev-parse --show-toplevel 2>/dev/null)"
  echo "WORKTREES ($(basename "$root"), default=$def) — *=hier"
  {
    printf 'WT\tBRANCH\tSTATE\tWHERE\n'
    git -C "$root" worktree list --porcelain | awk '/^worktree /{print $2}' | while read -r p; do
      br="$(git -C "$p" symbolic-ref --quiet --short HEAD 2>/dev/null)"
      [ -z "$br" ] && br="@$(git -C "$p" rev-parse --short HEAD 2>/dev/null)"
      dirty="$(git -C "$p" status --porcelain 2>/dev/null | grep -c .)"
      [ "$p" = "$cur" ] && mark="*" || mark=" "
      [ "$p" = "$root" ] && glyph="⌂" || glyph="⊟"
      if [ "${dirty:-0}" -gt 0 ]; then st="*${dirty}"; else st="clean"; fi
      if [ "$br" = "$def" ]; then
        where="(default)"
      elif git -C "$p" merge-base --is-ancestor HEAD "$def" 2>/dev/null || git -C "$p" diff --quiet "$def" HEAD 2>/dev/null; then
        where="✓ in $def"
        case "$br" in worktree-*) [ "${dirty:-0}" -eq 0 ] && where="$where → cwrm ${br#worktree-}";; esac
      else
        ab="$(git -C "$p" rev-list --left-right --count "${def}...HEAD" 2>/dev/null)"
        bN="$(echo "$ab" | awk '{print $1}')"; aN="$(echo "$ab" | awk '{print $2}')"
        rel=""; [ "${aN:-0}" -gt 0 ] && rel="↑$aN"; [ "${bN:-0}" -gt 0 ] && rel="$rel${rel:+ }↓$bN"
        where="${rel:-=} $def"
      fi
      printf '%s%s\t%s\t%s\t%s\n' "$mark" "$glyph" "$br" "$st" "$where"
    done
  } | column -t -s "$(printf '\t')"
}
```

Nutzung: `cw feedback-work` startet einen Worktree, `cwrm feedback-work` räumt ihn nach dem
Mergen auf (Worktree **und** Branch `worktree-feedback-work`; `branch -d` verweigert bei
ungemergter Arbeit und schützt so vor Verlust). `wts` listet **alle** Worktrees mit Branch,
dirty/clean und Merge-Status — fertige (`✓ in main`) und damit aufräumbare Worktrees siehst
du so auf einen Blick, samt passendem `cwrm`-Befehl. Beispiel:

```
WORKTREES (GeckoVisionHubApp, default=main) — *=hier
WT  BRANCH                        STATE  WHERE
*⌂  main                          clean  (default)
 ⊟  worktree-planning-convention  clean  ✓ in main → cwrm planning-convention
```

`wts` erkennt — wie die [Statusline](./claude-statusline.md) — auch **Squash-Merges**
(identischer Tree gegenüber `main`), nicht nur klassische Merge-Commits.

> Dieses Runbook beschreibt die Worktree-**Mechanik**. Den Überblick über die ganze
> Werkzeugkette für *sichere Paralleltasks* — Overlap-Check (`plan:overlap`), Links
> (`plan:links`, s. u.), Lock (s. u.) und den gegateten Merge — gibt
> **[Parallele Ticket-Ausführung](./parallel-ticket-execution.md)**.

Es ist bewusst eine **Funktion**, kein Alias: so steht `--dangerously-skip-permissions`
zuverlässig vor dem Worktree-Namen, statt von `--worktree` als Wert verschluckt zu werden.

> ⚠️ **Bypass-Permissions:** `--dangerously-skip-permissions` startet Claude ohne
> Berechtigungs-Nachfragen — der Agent darf im Worktree alles ausführen. Bewusst gewählt
> für reibungslose Paralleltasks; nur in vertrauenswürdigen Repos verwenden.

### 4. Guard-Hook: keine Befehle, die die geteilten Refs bewegen oder den Worktree auf `main` schieben

Genau **ein** Auslöser hat früher Worktrees „kleben" lassen: Wird ein Worktree auf den
Default-Branch (`main`) geschoben, greift Claudes eingebautes „unveränderter Worktree →
automatisch entfernen" nicht mehr — der Worktree bleibt liegen, und der nächste
`cw <name>` steigt in genau diesen wieder ein (Agent startet auf `main`).

Der zweite, subtilere Auslöser: alle Worktrees teilen sich **einen** Object-Store und **einen**
Satz Refs (`refs/heads/main`, `refs/remotes/origin/*`); nur HEAD, Index und Arbeitsverzeichnis
sind pro Worktree getrennt. Worktrees geben dir also **Dateisystem-Isolation, keine
Git-Graph-Isolation.** Bewegt sich `main`/`origin` — durch ein `git pull` oder ein `git fetch`
in **irgendeinem** Worktree — verschiebt sich im selben Moment die `main`-Sicht **jedes**
Worktrees. Die Dateien bleiben unangetastet, aber ein parallel laufender Agent sieht beim
nächsten `git status`/`git log`/`git diff main` plötzlich fremde Commits auftauchen, versucht
sie zu versöhnen und entgleist. Deshalb blockt der Guard `fetch`/`pull`/`rebase`/`merge main`
im Worktree und macht die Isolation strukturell — `git push` bleibt dagegen **erlaubt**, sonst
bräche `gh pr create`.

Ein `PreToolUse`-Hook auf das Bash-Tool unterbindet das an der Wurzel.
Das Plugin verdrahtet ihn selbst in `hooks/hooks.json`; ein Consumer-Repo braucht dafür keinen Block in `.claude/settings.json`:

```json
"PreToolUse": [
  {
    "matcher": "Bash",
    "hooks": [
      { "type": "command", "command": "bash \"${CLAUDE_PLUGIN_ROOT}/hooks/guard-worktree-main.sh\"" },
      { "type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}/hooks/guard-locked-git.mjs\"" }
    ]
  }
]
```

Der zweite Eintrag ist der Lock-Guard aus dem [Worktree-Lock](./worktree-lock.md).
Das Skript `hooks/guard-worktree-main.sh` blockt — nur im Worktree — die Befehle, die
die geteilten Refs bewegen oder den Worktree auf `main` schieben (`master` ist mitgemeint):

| Befehl | im Worktree | im Haupt-Checkout |
|--------|-------------|-------------------|
| `git checkout main` / `git switch main` | 🚫 Exit 2 | ✅ erlaubt |
| `git fetch` (jede Form) | 🚫 Exit 2 | ✅ erlaubt |
| `git pull` (jede Form) | 🚫 Exit 2 | ✅ erlaubt |
| `git rebase` (jede Form) | 🚫 Exit 2 | ✅ erlaubt |
| `git merge main` / `git merge origin/main` | 🚫 Exit 2 | ✅ erlaubt |
| `git merge <anderer-branch>` | ✅ erlaubt | ✅ erlaubt |
| `npm run plan:sync` (eigenen Branch auf Basis-Stand bringen) | ✅ erlaubt | ✅ erlaubt |
| `git checkout -b foo main` (neuer Branch aus main) | ✅ erlaubt | ✅ erlaubt |
| `git checkout main -- pfad` (Datei wiederherstellen) | ✅ erlaubt | ✅ erlaubt |
| `git push` (nötig für `gh pr create`) | ✅ erlaubt | ✅ erlaubt |
| alles andere | ✅ erlaubt | ✅ erlaubt |

Die Meldung beim Block nennt das Verb, den Grund (geteilte Refs) und den sanktionierten
Ausweg: `npm run plan:sync`.
Das Skript holt den Remote-Stand der Basis und merged ihn **nur in den eigenen Branch**.
Es bewegt keinen geteilten Ref (Fetch mit `--refmap=`), schreibt keine History um (Merge, nie
Rebase) und löst Konflikte, die ausschließlich in generierten Dashboard-Tabellen liegen, durch
Neugenerieren.
Jeden anderen Konflikt bricht es ab und lässt den Branch unverändert (Exit 2).
Früher verwies die Meldung auf den Haupt-Checkout und „nach der Welle" — eine
Worktree-isolierte Session erreicht den Haupt-Checkout aber nicht, und außerhalb einer Welle
gibt es keine (Issue #119).
Die Entscheidungen des Guards in der Tabelle oben sind unverändert.
Details und Exit-Codes: [plan-scripts.md](./plan-scripts.md).

Fail-open: kein Git-Repo / kein Worktree → der Hook beendet sich sofort mit 0. Greift der
Block mal daneben, bekommt Claude die Begründung via stderr zurück und kann umdisponieren.
Er reist mit dem Plugin (`${CLAUDE_PLUGIN_ROOT}/hooks/`) und greift damit in jedem Repo und jedem Worktree, in dem das Plugin installiert ist.

> Der Guard schützt Befehle, die **Claude** über das Bash-Tool ausführt. Tippst du
> `git switch main` von Hand im Worktree-Terminal, greift er nicht — dann gilt weiter die
> Faustregel: im Worktree nicht auf `main` wechseln.

### 5. `npm run plan:links`: Worktree ↔ Ticket ↔ PR auf einen Blick

Während `wts` rein lokal den Merge-Status zeigt, zieht `npm run plan:links` zusätzlich den
**PR-Status von GitHub** heran und verknüpft jeden Worktree mit seinem Planning-Ticket:

```bash
npm run plan:links
```

Pro Worktree zeigt die Tabelle **Branch**, **Ticket-Nr.** (best-effort aus dem Branch
abgeleitet — `—`, wenn keine eindeutige Zuordnung möglich ist) und **PR Nr. + Status**
(`OPEN`/`MERGED`/`CLOSED`). Worktrees, deren PR bereits **`MERGED` oder `CLOSED`** ist,
werden anschließend als **stale** gelistet — samt passendem `cwrm <name>`-Befehl zum
Aufräumen:

```
WORKTREE           BRANCH                       TICKET  PR
GeckoVisionHubApp  feat/planning-03-plan-links  #03     —
wt-feedback        worktree-feedback-work       —       #410 MERGED

Stale worktrees (PR merged/closed) — safe to clean up:
  wt-feedback  (PR #410 MERGED)  →  cwrm feedback-work
```

Fehlt `gh` oder ist es nicht authentifiziert, degradiert das Skript sauber: Es gibt eine
kurze Notiz auf stderr aus (`gh unavailable …`) und zeigt Worktree-, Branch- und
Ticket-Spalten **ohne** PR-Status — kein Crash.

> **Optionaler `wtl`-Shortcut** (`~/.bashrc`): da `wts`/`cwrm` außerhalb des Repos in der
> bashrc leben, hier ein knapper Wrapper, der aus jedem Worktree heraus die Staleness-Sicht
> aufruft (sucht die Repo-Wurzel und ruft dort `npm run plan:links` auf):
>
> ```bash
> wtl() {                                                          # Worktrees + PR-Status (stale-Flag)
>   local root
>   root="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || { echo "kein git-Repo"; return 1; }
>   root="$(dirname "$root")"
>   ( cd "$root" && npm run --silent plan:links )
> }
> ```

### 6. Worktree-Lock: kein paralleles Clobbering desselben Worktrees

Zwei Claude-Sessions (oder Mensch + Session) können denselben Worktree-**Ordner** öffnen und sich
gegenseitig Dateien + Git-State überschreiben. Ein Lock macht das sichtbar und unterbindet die
gefährliche Hälfte: ein **`SessionStart`-Hook** akquiriert beim Start atomar einen Lock und *warnt*
(er kann nicht blocken), ein **`PreToolUse(Bash)`-Guard** *verweigert* mutierende git-Befehle unter
einem fremden lebenden Lock, und `SessionEnd` gibt frei. Crash-sicher per `process.kill(pid, 0)`
gegen die persistierte pid (kein Leak bei Hard-Kill), fail-open bei jedem Fehler.

Das vollständige Modell — beide Hooks im Detail, die deny/allow-Tabelle, Crash-Safety, „warum nur
warnen", „kein Guard-the-Guard" und wo der Code lebt — steht im
eigenen Runbook: **[Worktree-Lock](./worktree-lock.md)**.

---

## Benutzung

```bash
# je Paralleltask ein eigenes Terminal/Tab:
cw feedback-work
cw other-work
```

Regeln, die alles sauber halten:

1. **Eine Branch kann nur in einem Worktree ausgecheckt sein.** Jeder Worktree braucht also seinen eigenen Namen/Branch — niemals zwei Worktrees auf dieselbe Branch zeigen lassen. (Git erzwingt das.)
2. **`.next/` bleibt pro Worktree getrennt** — Build-Caches kollidieren nie.
3. **Zurückführen:** auf der Worktree-Branch committen, dann aus dem Haupt-Checkout `git merge worktree-<name>` oder einen PR öffnen. Gemeinsame Historie, alles landet an einem Ort.
4. **Im Worktree nicht auf `main` wechseln** — sonst bleibt er liegen statt automatisch aufgeräumt zu werden. Für Claude-Befehle erzwingt das der Guard-Hook (s. o.); von Hand gilt es als Faustregel.

---

## Navigation: wo bin ich gerade?

Beim parallelen Arbeiten ist die häufigste Verwirrung: *„Ich bin in einem Worktree,
aber meine Arbeit ist längst in `main` — der Branch-Name sagt mir das nicht."* Zwei
Werkzeuge beantworten „wo bin ich / wo komme ich her / was ist noch offen":

- **`wts`** im Terminal → Überblick über **alle** Worktrees (s. Abschnitt 3 oben).
- **`npm run plan:links`** → dieselbe Worktree-Liste plus **PR-Status** und Ticket-Bezug,
  mit `cwrm`-Hinweis für fertige (stale) Worktrees (s. Abschnitt 5 oben).
- **Claude-Statusline** → Status der **aktuellen** Session, bei jedem Prompt. Legende,
  beide Achsen und Beispiele im eigenen Runbook: **[Claude-Statusline lesen](./claude-statusline.md)**.

---

## Wenn ein Worktree *andere* Pakete braucht

Alle Worktrees teilen sich standardmäßig **eine** installierte Dependency-Tree (der Symlink). Das ist für Paralleltasks auf derselben `main` ideal. Es wird nur dann zum Problem, wenn ein Worktree die Dependencies ändert (z. B. neues Paket in `package.json`). Dann diesen einen Worktree abkoppeln:

```bash
# im betroffenen Worktree
rm node_modules            # entfernt nur den Symlink
npm install                # eigene Installation für diesen Worktree
```

---

## Aufräumen

```bash
cwrm <name>                                      # Komfort: Worktree + Branch in einem (bashrc-Funktion)

# oder von Hand:
git worktree list                                # was läuft noch?
git worktree remove .claude/worktrees/<name>     # Worktree entfernen
git branch -d worktree-<name>                     # Branch löschen (nach Merge)
git worktree prune                                # verwaiste Einträge bereinigen
```

---

## Troubleshooting

| Symptom | Ursache / Lösung |
|---------|------------------|
| `npm run dev` findet keine Pakete | Symlink fehlt — prüfen mit `ls -l node_modules`. Hook lief nicht? Manuell setzen: `ln -sfn "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/node_modules" node_modules` |
| MCP-Server fehlen im Worktree | `.mcp.json` wurde nicht kopiert — steht es in `.worktreeinclude` und ist es git-ignoriert? |
| Worktree lässt sich nicht anlegen („branch already checked out") | Diese Branch ist schon in einem anderen Worktree aktiv — anderen Namen wählen oder alten Worktree entfernen. |
| Hook läuft im Haupt-Repo (unerwünscht) | Sollte nicht passieren — die Worktree-Prüfung (`git-dir != git-common-dir`) verhindert das. Mit dem Snippet aus „Benutzung" gegenprüfen. |
| `cw <name>` startet auf `main` statt auf eigenem Branch | Ein alter Worktree dieses Namens liegt noch auf `main` und wird wiederverwendet. Mit `cwrm <name>` entfernen, dann neu starten. Der Guard-Hook (s. o.) verhindert die Ursache künftig. |
| 🚫 „Worktree-Guard"-Meldung beim `git switch main` | Beabsichtigt — im Worktree nicht auf `main` wechseln. Zurück mit `git switch -`. Ist der Wechsel wirklich nötig, im Haupt-Checkout erledigen. |
| ⚠️ „Worktree-Lock"-Warnung beim Start | Eine **lebende** zweite Session hält denselben Worktree (s. [Worktree-Lock](./worktree-lock.md)). Die andere Session fortsetzen (`claude --resume`) oder einen eigenen Worktree mit `cw <other-name>` nehmen. Hält die Warnung obwohl keine zweite Session läuft? → veralteter Lock; er wird beim nächsten Start automatisch reclaimed, sobald die alte pid wirklich tot ist. |
| 🔒 git-Befehl wird mit „Worktree-Lock" verweigert | Beabsichtigt — eine fremde lebende Session hält den Worktree. Read-only-git geht weiter; für Mutationen die andere Session beenden/fortsetzen. Manuell lösbar (Notnagel): die Lock-Datei unter `<git-dir>/worktree-locks/<name>.lock` löschen, wenn sicher ist, dass keine zweite Session läuft. |
