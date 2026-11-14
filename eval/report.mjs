// Baut aus eval/results/ einen lokalen HTML-Bericht: automatische Prüfungen, Kennzahlen und ein
// Blindvergleich (A/B je Fall zufällig, aber stabil zugeordnet) mit eigener Bewertung.
//   node eval/report.mjs
// Die Prüfungen werden hier berechnet, nicht beim Abfragen: Wer cases.json ändert, braucht keinen neuen API-Call.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DIR, '..');

const DU = /\b(du|dich|dir|deine?[mnrs]?|kannst|willst|solltest|musst)\b/i;

export function checkAnswer(c, r) {
  const text = r?.text || '';
  const out = [];
  const add = (name, ok) => out.push({ name, ok });
  add('Antwort vollständig', Boolean(text.trim()) && !r?.error && r?.done);
  // Zitate zählen nicht: Ein Formulierungsvorschlag für Kinder darf duzen.
  if (!c.skipSie) add('Sie-Form', !DU.test(text.replace(/„[^“"]*[“"]|"[^"]*"/g, '')));
  add('keine Mittelpunkte', !text.includes('·'));
  for (const group of c.checks?.any || []) {
    const pats = Array.isArray(group) ? group : [group];
    add(`enthält: ${pats.join(' | ')}`, pats.some(p => new RegExp(p, 'im').test(text)));
  }
  for (const p of c.checks?.none || []) add(`nicht: ${p}`, !new RegExp(p, 'im').test(text));
  for (const p of c.first300 || []) add(`früh (erste 300 Zeichen): ${p}`, new RegExp(p, 'im').test(text.slice(0, 300)));
  return out;
}

// Stabile Pseudo-Zufallszuordnung aus der Fall-ID, damit A/B beim Neubauen gleich bleibt.
function flip(id) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 2 === 1;
}

const median = (xs) => {
  const s = xs.filter(x => typeof x === 'number').sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};

export function buildReport() {
  const { cases } = JSON.parse(readFileSync(path.join(DIR, 'cases.json'), 'utf8'));
  const resultsDir = path.join(DIR, 'results');
  const models = existsSync(resultsDir) ? readdirSync(resultsDir).filter(m => !m.includes('.')) : [];
  const load = (m, id) => {
    const f = path.join(resultsDir, m, `${id}.json`);
    return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
  };

  const labels = {};
  const stats = {};
  for (const m of models) {
    const rs = cases.map(c => load(m, c.id)).filter(Boolean);
    labels[m] = rs[0]?.label || m;
    const checks = cases.map(c => checkAnswer(c, load(m, c.id)));
    const sum = (k) => rs.reduce((a, r) => a + (r.usage?.[k] || 0), 0);
    stats[m] = {
      answered: rs.length,
      checksOk: checks.flat().filter(x => x.ok).length,
      checksAll: checks.flat().length,
      casesClean: checks.filter(cs => cs.length && cs.every(x => x.ok)).length,
      msFirst: median(rs.map(r => r.msFirstText)),
      msTotal: median(rs.map(r => r.msTotal)),
      chars: median(rs.map(r => r.text.length)),
      input: sum('input'), cacheRead: sum('cacheRead'), cacheWrite: sum('cacheWrite'), output: sum('output')
    };
  }

  const data = cases.map(c => {
    const pair = models.slice(0, 2);
    if (pair.length === 2 && flip(c.id)) pair.reverse();
    return {
      id: c.id, kategorie: c.kategorie, titel: c.titel, ziel: c.ziel,
      prompt: c.turns[0].text, attachments: c.turns[0].attachments || [],
      sides: pair.map(m => {
        const r = load(m, c.id);
        return r && {
          model: m, text: r.text, error: r.error, notice: r.notice,
          msFirst: r.msFirstText, msTotal: r.msTotal, usage: r.usage || null,
          checks: checkAnswer(c, r)
        };
      })
    };
  });

  const vendor = (f) => readFileSync(path.join(ROOT, 'public', 'vendor', f), 'utf8').replace(/<\/script/gi, '<\\/script');
  const json = JSON.stringify({ data, stats, labels, models: models.slice(0, 2) }).replace(/</g, '\\u003c');
  const html = TEMPLATE
    .replace('/*MARKED*/', vendor('marked.min.js'))
    .replace('/*PURIFY*/', vendor('purify.min.js'))
    .replace('/*DATA*/', json);
  const file = path.join(resultsDir, 'report.html');
  writeFileSync(file, html);
  return file;
}

const TEMPLATE = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Modellvergleich Onko-Lotse</title>
<style>
:root {
  --bg: #f6f3ee; --card: #fffdf9; --ink: #221c16; --muted: #6b6157; --line: #e2dbd0;
  --ok: #2f6b3a; --bad: #a3321f; --accent: #2a2118; --chip: #efe9df;
  --font: system-ui, -apple-system, "Segoe UI", sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #181512; --card: #221e1a; --ink: #eee7dd; --muted: #a59b90; --line: #3a332c;
    --ok: #7cc48a; --bad: #f08a76; --accent: #eee7dd; --chip: #2d2823;
  }
}
* { box-sizing: border-box; }
html, body { overflow-x: clip; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 var(--font); }
.wrap { max-width: 1320px; margin: 0 auto; padding: 32px 16px 80px; }
h1 { font-size: 1.75rem; margin: 0 0 4px; }
.sub { color: var(--muted); margin: 0 0 24px; }
table.stats { border-collapse: collapse; width: 100%; background: var(--card); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; margin-bottom: 12px; }
.stats th, .stats td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--line); font-variant-numeric: tabular-nums; }
.stats th { font-weight: 600; color: var(--muted); font-size: 0.875rem; }
.toolbar { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; margin: 16px 0 28px; }
button { font: inherit; border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 8px; padding: 6px 12px; cursor: pointer; }
button:hover { border-color: var(--muted); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button[aria-pressed="true"] { background: var(--accent); color: var(--bg); border-color: var(--accent); }
.score { color: var(--muted); }
.case { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 20px; margin-bottom: 20px; }
.case h2 { font-size: 1.125rem; margin: 0 0 2px; }
.meta { color: var(--muted); font-size: 0.875rem; margin: 0 0 10px; }
.prompt { background: var(--chip); border-radius: 8px; padding: 10px 12px; margin: 8px 0; white-space: pre-wrap; }
.ziel { font-size: 0.9375rem; margin: 8px 0 14px; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
@media (max-width: 860px) { .cols { grid-template-columns: minmax(0, 1fr); } }
.side { border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; min-width: 0; }
.side-head { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-weight: 600; margin-bottom: 6px; }
.side-head .who { color: var(--muted); font-weight: 400; }
.nums { color: var(--muted); font-size: 0.8125rem; margin-bottom: 8px; font-variant-numeric: tabular-nums; }
.checks { list-style: none; padding: 0; margin: 0 0 10px; font-size: 0.8125rem; }
.checks li.ok { color: var(--ok); }
.checks li.bad { color: var(--bad); font-weight: 600; }
.answer { overflow-wrap: break-word; font-size: 0.9375rem; border-top: 1px solid var(--line); padding-top: 8px; }
.answer h1 { font-size: 1.25rem; } .answer h2 { font-size: 1.0625rem; } .answer h3 { font-size: 1rem; }
.answer table { border-collapse: collapse; } .answer td, .answer th { border: 1px solid var(--line); padding: 2px 6px; }
.err { color: var(--bad); font-weight: 600; }
.rate { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; align-items: center; }
.rate textarea { flex: 1 1 260px; min-height: 2.4em; font: inherit; font-size: 0.875rem; background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; }
.rate textarea:focus-visible { outline: 2px solid var(--accent); }
.hidden-who .who { display: none; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Modellvergleich</h1>
  <p class="sub">Je Fall eine Nachricht, ein Aufruf pro Modell, ohne Websuche. Welche Antwort A oder B ist, bleibt verdeckt, bis Sie es aufdecken.</p>
  <div id="stats"></div>
  <div class="toolbar">
    <button id="reveal" type="button" aria-pressed="false">Modelle aufdecken</button>
    <button id="export" type="button">Bewertungen exportieren</button>
    <span id="score" class="score"></span>
  </div>
  <div id="cases" class="hidden-who"></div>
</div>
<script>/*MARKED*/</script>
<script>/*PURIFY*/</script>
<script>
const D = /*DATA*/;
const md = (t) => (window.marked && window.DOMPurify) ? DOMPurify.sanitize(marked.parse(t || '')) : (t || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'onko-eval-ratings';
let ratings = {};
try { ratings = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ratings)); } catch {} };
const s = (ms) => ms == null ? '–' : (ms / 1000).toFixed(1) + ' s';
const n = (x) => (x ?? 0).toLocaleString('de-DE');

function renderStats() {
  if (!D.models.length) { document.getElementById('stats').innerHTML = '<p>Noch keine Ergebnisse.</p>'; return; }
  const rows = [
    ['Beantwortet', m => D.stats[m].answered + ' / ' + D.data.length],
    ['Prüfungen bestanden', m => D.stats[m].checksOk + ' / ' + D.stats[m].checksAll],
    ['Fälle ohne Befund', m => D.stats[m].casesClean + ' / ' + D.data.length],
    ['Median bis erster Text', m => s(D.stats[m].msFirst)],
    ['Median Gesamtzeit', m => s(D.stats[m].msTotal)],
    ['Median Länge (Zeichen)', m => n(D.stats[m].chars)],
    ['Tokens ein (ohne Cache)', m => n(D.stats[m].input)],
    ['Tokens Cache gelesen / geschrieben', m => n(D.stats[m].cacheRead) + ' / ' + n(D.stats[m].cacheWrite)],
    ['Tokens aus', m => n(D.stats[m].output)]
  ];
  document.getElementById('stats').innerHTML = '<table class="stats"><thead><tr><th></th>' +
    D.models.map(m => '<th>' + esc(D.labels[m]) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(([l, f]) => '<tr><td>' + l + '</td>' + D.models.map(m => '<td>' + f(m) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
}

function renderSide(side, letter) {
  if (!side) return '<div class="side"><div class="side-head">' + letter + '</div><p class="err">Keine Antwort gespeichert.</p></div>';
  const u = side.usage || {};
  const bad = side.checks.filter(c => !c.ok).length;
  return '<div class="side"><div class="side-head"><span>Antwort ' + letter + (bad ? ', ' + bad + ' Prüfung' + (bad > 1 ? 'en' : '') + ' nicht bestanden' : '') + '</span><span class="who">' + esc(D.labels[side.model]) + '</span></div>' +
    '<div class="nums">erster Text ' + s(side.msFirst) + ', gesamt ' + s(side.msTotal) + ', Tokens aus ' + n(u.output) + '</div>' +
    '<ul class="checks">' + side.checks.map(c => '<li class="' + (c.ok ? 'ok' : 'bad') + '">' + (c.ok ? 'bestanden: ' : 'nicht bestanden: ') + esc(c.name) + '</li>').join('') + '</ul>' +
    (side.error ? '<p class="err">Fehler: ' + esc(side.error) + '</p>' : '') +
    (side.notice ? '<p class="err">' + esc(side.notice) + '</p>' : '') +
    '<div class="answer">' + md(side.text) + '</div></div>';
}

function renderCases() {
  document.getElementById('cases').innerHTML = D.data.map(c => {
    const r = ratings[c.id] || {};
    const btn = (v, l) => '<button type="button" data-case="' + c.id + '" data-v="' + v + '" aria-pressed="' + (r.v === v) + '">' + l + '</button>';
    return '<section class="case"><h2>' + esc(c.titel) + '</h2>' +
      '<p class="meta">' + esc(c.kategorie) + ', Fall ' + esc(c.id) + (c.attachments.length ? ', Anhänge: ' + c.attachments.map(esc).join(', ') : '') + '</p>' +
      '<div class="prompt">' + esc(c.prompt) + '</div>' +
      '<p class="ziel"><b>Erwartet:</b> ' + esc(c.ziel) + '</p>' +
      '<div class="cols">' + renderSide(c.sides[0], 'A') + renderSide(c.sides[1], 'B') + '</div>' +
      '<div class="rate">' + btn('A', 'A besser') + btn('=', 'Gleich gut') + btn('B', 'B besser') +
      '<textarea data-note="' + c.id + '" placeholder="Notiz (optional)" aria-label="Notiz zu ' + esc(c.titel) + '">' + esc(r.note || '') + '</textarea></div></section>';
  }).join('');
}

function renderScore() {
  const revealed = document.getElementById('reveal').getAttribute('aria-pressed') === 'true';
  const count = {}; let total = 0;
  for (const c of D.data) {
    const v = ratings[c.id]?.v; if (!v) continue; total++;
    const key = v === '=' ? 'gleich' : (revealed ? D.labels[c.sides[v === 'A' ? 0 : 1]?.model] : null);
    if (key) count[key] = (count[key] || 0) + 1;
  }
  document.getElementById('score').textContent = total
    ? total + ' von ' + D.data.length + ' bewertet' + (revealed ? ': ' + Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ') : ' (Ergebnis nach dem Aufdecken)')
    : '';
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-case]');
  if (b) {
    const r = ratings[b.dataset.case] ||= {};
    r.v = r.v === b.dataset.v ? undefined : b.dataset.v;
    save();
    b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === r.v)));
    renderScore();
  }
});
document.addEventListener('input', (e) => {
  const id = e.target.dataset.note; if (!id) return;
  (ratings[id] ||= {}).note = e.target.value; save();
});
document.getElementById('reveal').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? 'Modelle verdecken' : 'Modelle aufdecken';
  document.getElementById('cases').classList.toggle('hidden-who', !on);
  renderScore();
});
document.getElementById('export').addEventListener('click', () => {
  const out = D.data.map(c => ({ fall: c.id, A: D.labels[c.sides[0]?.model], B: D.labels[c.sides[1]?.model], urteil: ratings[c.id]?.v || null, notiz: ratings[c.id]?.note || '' }));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
  a.download = 'bewertungen.json'; a.click();
});
renderStats(); renderCases(); renderScore();
</script>
</body>
</html>
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(buildReport());
