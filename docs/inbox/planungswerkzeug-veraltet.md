---
title: Planungswerkzeug im Repo ist älter als das installierte Plugin
parked: 2026-12-06
source: "Ausgabe von npm run plan:doctor am 2026-12-06"
cites:
  - package.json
  - docs/runbooks/parallel-ticket-execution.md
  - docs/runbooks/plan-scripts.md
---

# Planungswerkzeug im Repo ist älter als das installierte Plugin

## What was noticed
`plan:doctor` warnt: `@gecko2ai/gecko-dev-automation` ist im Repo auf 0.102.0 festgelegt, das Plugin auf der Maschine ist 0.115.0.
Zwei Runbooks zitieren Pfade unter `docs/done/`, die es in diesem Repo nicht gibt (`parallel-ticket-execution.md:198`, `plan-scripts.md:459`).
Ein `verification`-Block fehlt; die Laufzeitverifikation ist damit aus.

## Why it might matter
Die Warnungen sind toleriert und blockieren nichts.
Ein Nachziehen über `/gecko-dev-automation:init` ersetzt kopierte Konventionen und Runbooks; welche Folgen 13 Versionen Abstand haben, ist ungeprüft.
Die Laufzeitverifikation (`/verification-setup`) verlangt eine ausdrückliche Freigabe durch einen Menschen.

## Where it came from
Erster Lauf des Leitstands in diesem Repo.
