# Onko-Lotse – Webseite

Webseite mit Chat, die Betroffenen und Angehörigen bei Krebs Orientierung gibt. Dahinter steckt der Skill **onko-lotse** (`skill/SKILL.md`). Der Server lädt ihn als System-Prompt für die Claude API (Anthropic SDK). Im Browser ist er nicht sichtbar.

## Funktionen

- Deutsche Startseite mit Hinweisen zu Notfällen und Grenzen, ausdrückliche Einwilligung vor dem Start (Art. 9 DSGVO)
- Chat mit Streaming, Markdown-Darstellung und anklickbaren Quellen
- Befunde als **PDF oder Foto** hochladen (bis 5 Dateien à 10 MB pro Nachricht)
- **Websuche nur auf Fachquellen** (KID, Leitlinienprogramm Onkologie, Onkopedia, EMA, G-BA, ClinicalTrials.gov, DRKS, gesetze-im-internet.de …), Liste in `server.js`
- **Überblick drucken** oder im Druckfenster als PDF speichern. Beim nächsten Besuch das PDF einfach wieder hochladen.
- Zusätzlich als Text (Markdown) speicherbar.
- Kein Speichern auf dem Server, keine Inhalte in Logs, Verlauf nur im Browser-Tab
- Rate-Limit pro IP, optionaler Zugangscode für eine geschlossene Testphase

## Starten

```bash
cp .env.example .env      # ANTHROPIC_API_KEY oder OPENROUTER_API_KEY eintragen
npm install
npm start                 # http://localhost:3000
```

Oder mit Docker:

```bash
docker build -t onko-lotse .
docker run -p 3000:3000 --env-file .env onko-lotse
```

## Testen

```bash
npx playwright install chromium   # einmalig
npm run test:e2e
```

Die Tests in `tests/e2e/` starten den echten Server gegen einen Nachbau der Anthropic-API.
Sie brauchen keinen API-Key und kosten nichts; eine lokale `.env` wird dabei überstimmt.
Auf GitHub laufen sie bei jedem Pull Request.

## Modelle vergleichen

```bash
node eval/run.mjs                 # GLM und Sonnet, je Fall genau ein API-Call
node eval/run.mjs --models glm    # nur GLM
```

`eval/cases.json` enthält 18 fiktive Nutzereingaben, von der Befunderklärung bis zur Notfall-Triage.
Der Runner schickt sie über den echten Server und speichert die Antworten in `eval/results/`.
Ein zweiter Lauf fragt nur neue oder geänderte Fälle ab; `--fresh` erzwingt neue Aufrufe und kostet entsprechend.
Der Bericht `eval/results/report.html` zeigt die Antworten blind nebeneinander, mit automatischen Prüfungen und eigener Bewertung.

**Websuche:** Sie muss in der Claude Console für die Organisation freigeschaltet sein. Sonst `WEB_SEARCH=off` setzen.

**OpenRouter statt Anthropic direkt:** `OPENROUTER_API_KEY` setzen, dann läuft jede Anfrage über die Anthropic-kompatible Messages-API von OpenRouter.
Das Standardmodell ist dann `z-ai/glm-5.3-flash`; mit `ANTHROPIC_MODEL` lässt sich jedes OpenRouter-Modell wählen, z. B. `anthropic/claude-sonnet-5.5`.
Standardmäßig verlangt der Server Zero Data Retention (`OPENROUTER_ZDR=on`) und verbietet Datennutzung durch die Anbieter.
Mit ZDR routet OpenRouter nur an Anbieter ohne Datenspeicherung (bei Claude-Modellen also nicht an Anthropic direkt, sondern an Vertex AI, Bedrock oder Azure).
Mit `OPENROUTER_PROVIDERS=mistral,nebius/fp4` lassen sich Anbieter fest vorgeben, ohne Fallback (hier zwei europäische Anbieter, die GLM 5.3 Flash laut OpenRouter anbieten; die Namen müssen zum gewählten Modell passen).
Das Nachdenken des Modells ist über `OPENROUTER_THINKING_BUDGET` auf 2048 Tokens je Antwort begrenzt; ohne Grenze verbrauchte GLM 5.3 Flash im Test bis zu 6337 Tokens und lief vor der eigentlichen Antwort ins Limit.
Die Websuche ist über OpenRouter standardmäßig aus, weil ZDR bei OpenRouter nicht für Werkzeuge gilt und nicht jeder Endpunkt das Anthropic-Werkzeug anbietet.
Die Einwilligung auf der Startseite nennt dann automatisch OpenRouter und die tatsächlich konfigurierte Modell-ID als Empfänger (z. B. `OpenRouter (Weiterleitung an das KI-Modell „z-ai/glm-5.3-flash“)`); die Datenschutzerklärung muss von Hand angepasst werden.
Sind beide Schlüssel gesetzt, gewinnt OpenRouter.

## Skill anpassen

`skill/SKILL.md` bearbeiten und den Server neu starten. Die Hinweise, die nur für die Webseite gelten (Überblick lebt im Chat, keine Speicherort-Frage, Download-Button), stehen in `server.js` unter `WEB_CONTEXT`.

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
2. **Auftragsverarbeitung mit Anthropic** (DPA) und Drittlandübermittlung prüfen. Es werden Gesundheitsdaten verarbeitet. Bei Betrieb über **OpenRouter** zusätzlich DPA mit OpenRouter, Unterauftragsverarbeiter und Region prüfen und Datenschutz Abschnitt 5 anpassen.
3. **Medizinprodukte-Abgrenzung (MDR):** Software, die individuelle Gesundheitsdaten auswertet, kann als Medizinprodukt gelten. Das Angebot ist auf Information und Vorbereitung ausgelegt, keine Diagnose und keine Therapiewahl. Die Einstufung sollte trotzdem fachlich geprüft werden.
4. **Fachliche Prüfung** des Skills (Notfall-Triage, Sozialrecht) durch Onkologie bzw. Sozialdienst.
5. Kosten im Blick behalten: hochgeladene PDFs werden bei jeder Nachricht erneut mitgeschickt. Bei Bedarf Modell, `MAX_TOKENS` und `RATE_LIMIT` anpassen.
