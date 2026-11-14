# Onko-Lotse – Webseite

Webseite mit Chat, die Betroffenen und Angehörigen bei Krebs Orientierung gibt. Dahinter steckt der Skill **onko-lotse** (`skill/SKILL.md`). Der Server lädt ihn als System-Prompt für die Claude API (Anthropic SDK). Im Browser ist er nicht sichtbar.

## Funktionen

- Deutsche Startseite mit Hinweisen zu Notfällen und Grenzen, ausdrückliche Einwilligung vor dem Start (Art. 9 DSGVO)
- Chat mit Streaming, Markdown-Darstellung und anklickbaren Quellen
- Befunde als **PDF oder Foto** hochladen (bis 5 Dateien à 10 MB pro Nachricht)
- **Websuche nur auf Fachquellen** (KID, Leitlinienprogramm Onkologie, Onkopedia, EMA, G-BA, ClinicalTrials.gov, DRKS, gesetze-im-internet.de …), Liste in `server.js`
- **Brief herunterladen** als Markdown. Beim nächsten Besuch einfach wieder einfügen.
- Kein Speichern auf dem Server, keine Inhalte in Logs, Verlauf nur im Browser-Tab
- Rate-Limit pro IP, optionaler Zugangscode für eine geschlossene Testphase

## Starten

```bash
cp .env.example .env      # ANTHROPIC_API_KEY eintragen
npm install
npm start                 # http://localhost:3000
```

Oder mit Docker:

```bash
docker build -t onko-lotse .
docker run -p 3000:3000 --env-file .env onko-lotse
```

**Websuche:** Sie muss in der Claude Console für die Organisation freigeschaltet sein. Sonst `WEB_SEARCH=off` setzen.

## Skill anpassen

`skill/SKILL.md` bearbeiten und den Server neu starten. Die Hinweise, die nur für die Webseite gelten (Brief lebt im Chat, keine Speicherort-Frage, Download-Button), stehen in `server.js` unter `WEB_CONTEXT`.

## Struktur

```
server.js            Express + Anthropic SDK, Streaming (SSE), Websuche, Eingabeprüfung
skill/SKILL.md       der Skill (System-Prompt)
public/index.html    Startseite + Chat
public/app.js        Chat-Logik im Browser
public/style.css     Gestaltung (Hallmark, Thema Atelier)
public/tokens.css, public/base.css   generiert vom Hallmark-Scaffold, nicht von Hand ändern
public/fonts/, public/vendor/        Schriften, marked und DOMPurify, selbst gehostet
public/datenschutz.html, public/impressum.html   Vorlagen, müssen ausgefüllt werden
```

## Vor einer öffentlichen Freischaltung

1. **Impressum und Datenschutz** ausfüllen (Vorlagen mit Platzhaltern).
2. **Auftragsverarbeitung mit Anthropic** (DPA) und Drittlandübermittlung prüfen. Es werden Gesundheitsdaten verarbeitet.
3. **Medizinprodukte-Abgrenzung (MDR):** Software, die individuelle Gesundheitsdaten auswertet, kann als Medizinprodukt gelten. Das Angebot ist auf Information und Vorbereitung ausgelegt, keine Diagnose und keine Therapiewahl. Die Einstufung sollte trotzdem fachlich geprüft werden.
4. **Fachliche Prüfung** des Skills (Notfall-Triage, Sozialrecht) durch Onkologie bzw. Sozialdienst.
5. Kosten im Blick behalten: hochgeladene PDFs werden bei jeder Nachricht erneut mitgeschickt. Bei Bedarf Modell, `MAX_TOKENS` und `RATE_LIMIT` anpassen.
