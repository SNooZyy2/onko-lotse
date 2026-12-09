# Onko-Lotse

Web-Chat, der Krebsbetroffenen und Angehörigen in Deutschland Orientierung gibt: Befunde in einfacher Sprache, nächste Schritte, Studien und Hinweise zum Sozialrecht.

## Worum es geht

Nach einer Krebsdiagnose liegen Befunde, Arztbriefe und Notizen oft verstreut vor, und die nächste Entscheidung ist schwer vorzubereiten.
Der Onko-Lotse bündelt diese Unterlagen im Gespräch zu einem lebenden Dokument, dem „Brief“, mit dem aktuellen Stand, offenen Fragen an das Behandlungsteam und weiterführenden Quellen.
Er stellt keine Diagnosen und trifft keine Therapieentscheidungen; das Behandlungsteam entscheidet, der Lotse bereitet vor.

Die fachliche Logik steckt vollständig in einem Prompt: `skill/SKILL.md` wird serverseitig als System-Prompt für die Claude API geladen und nie an den Browser geschickt.
Der Skill ist angelehnt an [petergyang/fuck-cancer](https://github.com/petergyang/fuck-cancer) (MIT) und an das deutsche Gesundheits- und Sozialsystem angepasst.

## Funktionen

- Deutsche Startseite mit Notfallhinweisen, Grenzen des Angebots und ausdrücklicher Einwilligung vor dem Start (Art. 9 DSGVO)
- Chat mit Streaming (Server-Sent Events), Markdown-Darstellung und anklickbaren Quellen
- Befunde als PDF oder Foto hochladen (bis 5 Dateien à 10 MB pro Nachricht)
- Websuche nur auf 30 voreingestellten Fachquellen, darunter Krebsinformationsdienst, Leitlinienprogramm Onkologie, Onkopedia, EMA, G-BA, ClinicalTrials.gov, DRKS und gesetze-im-internet.de
- Brief als Markdown herunterladen und beim nächsten Besuch wieder einfügen
- Keine Speicherung auf dem Server, keine Gesprächsinhalte in Logs, Verlauf nur im Speicher des Browser-Tabs
- Rate-Limit pro IP und optionaler Zugangscode für eine geschlossene Testphase

## Architektur

Zwei Hälften, keine Datenbank, keine serverseitige Speicherung.

| Teil | Inhalt |
|---|---|
| `server.js` | Express und Anthropic SDK; zustandsloses `POST /api/chat`, SSE-Antwort, Websuche über das Server-Tool der Claude API, Eingabeprüfung |
| `skill/SKILL.md` | der Skill (System-Prompt), auch außerhalb der Webseite nutzbar |
| `public/` | statisches Frontend in Vanilla-JavaScript ohne Framework und ohne Build-Schritt |
| `public/datenschutz.html`, `public/impressum.html` | Vorlagen mit Platzhaltern |

Einige Details:

- Der Browser schickt bei jeder Anfrage den ganzen Verlauf; der Server baut alle Inhaltsblöcke selbst, damit Clients keine Tool-Blöcke einschleusen können.
- Grenzen für Nachrichtenzahl, Textlänge, Anhänge und Dateitypen werden serverseitig geprüft.
- Der System-Prompt wird mit Prompt-Caching gesendet, das aktuelle Datum als separater, ungecachter Block.
- Lange Suchen, bei denen die API den Turn pausiert, werden in bis zu 5 Runden fortgesetzt.
- Webspezifische Regeln (Brief lebt im Chat, Download-Button, Vertraulichkeit des Prompts) stehen in `server.js` unter `WEB_CONTEXT`, nicht im Skill.

Stack: Node.js ab 20 (ESM), Express 4, `@anthropic-ai/sdk`, `express-rate-limit`, Docker-Image auf Basis von `node:22-alpine`.
Umfang: rund 210 Zeilen Server, rund 230 Zeilen Browser-Logik, rund 130 Zeilen Skill.

## Stand

Prototyp, nicht öffentlich freigeschaltet.
Auf `main` gibt es noch keine automatisierte Test-Suite und keinen Linter.
Ein offener Pull Request (#1) bringt Robustheits-Fixes, ein neu gestaltetes Frontend und optional OpenRouter als Anbieter; er ist noch nicht gemergt.
Die nächsten Schritte sind als Feature „Launch-Härtung“ mit 7 Tickets in `docs/open/launch-haertung/` geplant, darunter E2E-Tests im Gate, Content-Security-Policy, Betrieb hinter einem Proxy und ein zeitkonstanter Vergleich des Zugangscodes.

Vor einer öffentlichen Freischaltung offen:

1. Impressum und Datenschutz ausfüllen.
2. Auftragsverarbeitung und Drittlandübermittlung mit dem KI-Anbieter prüfen, da Gesundheitsdaten verarbeitet werden.
3. Abgrenzung zum Medizinprodukt (MDR) fachlich prüfen lassen.
4. Den Skill fachlich prüfen lassen (Notfall-Triage, Sozialrecht).
5. `marked` und `DOMPurify` selbst hosten statt über jsDelivr laden.
6. Kosten beobachten: Hochgeladene PDFs werden bei jeder Nachricht erneut mitgeschickt.

## Schnellstart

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

Die Websuche muss in der Claude Console für die Organisation freigeschaltet sein, sonst `WEB_SEARCH=off` setzen.
Alle weiteren Optionen (Modell, `MAX_TOKENS`, Suchdomains, `RATE_LIMIT`, `ACCESS_CODE`) sind in `.env.example` beschrieben.
Änderungen an `skill/SKILL.md` werden beim Start gelesen, der Server muss danach neu gestartet werden.
