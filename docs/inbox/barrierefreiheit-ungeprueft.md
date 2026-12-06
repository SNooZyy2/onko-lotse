---
title: Barrierefreiheit der neuen Oberfläche ist nicht automatisch geprüft
parked: 2026-12-06
source: "Beobachtung beim Planen nach PR 1"
cites:
  - public/index.html
  - public/style.css
---

# Barrierefreiheit der neuen Oberfläche ist nicht automatisch geprüft

## What was noticed
Die E2E-Suite prüft Abläufe und Layout bei zwei Breiten, aber weder Kontraste noch Tastaturbedienung noch die Ansage neuer Antworten durch Screenreader.

## Why it might matter
Die Zielgruppe ist oft älter und in einer Belastungssituation; ein Angebot dieser Art fällt je nach Betreiber unter das Barrierefreiheitsstärkungsgesetz.
Ob eine automatische Prüfung (etwa axe in Playwright) hier viel findet, ist offen.

## Where it came from
Planung des Features `launch-haertung` nach dem Review von PR #1.
