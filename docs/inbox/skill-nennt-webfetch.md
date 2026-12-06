---
title: Skill nennt WebFetch, die Webseite bietet nur die Websuche
parked: 2026-12-06
source: "PR 1, Abschnitt Offen"
cites:
  - skill/SKILL.md
  - server.js
---

# Skill nennt WebFetch, die Webseite bietet nur die Websuche

## What was noticed
`skill/SKILL.md` verweist bei der Studiensuche (ClinicalTrials.gov-API, DRKS) auf einen Abruf über WebFetch.
`server.js` gibt dem Modell nur das Werkzeug `web_search`; `WEB_CONTEXT` sagt bereits „Du hast nur eine Websuche“ und hat Vorrang.

## Why it might matter
Vermutung: Das Modell könnte einen Abruf ankündigen, den es nicht ausführen kann, oder API-Adressen als Suchanfrage verwenden.
Ob das in der Praxis vorkommt, ist ungeprüft; eine Prüfung braucht echte Modellantworten (kostenpflichtig) oder die fachliche Durchsicht des Skills, die ohnehin aussteht.
Der Skill soll auch außerhalb der Webseite funktionieren, dort ist WebFetch richtig.

## Where it came from
PR #1 nennt den Punkt unter „Offen“; der Review von PR #1 hat ihn nicht weiter untersucht.
