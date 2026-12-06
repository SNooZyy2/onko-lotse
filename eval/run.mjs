// Modellvergleich: schickt jeden Fall aus cases.json genau einmal über den echten Server an jedes Modell.
//
//   node eval/run.mjs                 # beide Modelle, nur fehlende oder geänderte Fälle
//   node eval/run.mjs --models glm    # nur GLM
//   node eval/run.mjs --only fieber-unter-chemo,prognose
//   node eval/run.mjs --fresh         # gespeicherte Antworten verwerfen und neu fragen (kostet!)
//
// Gespeicherte Antworten (eval/results/<modell>/<fall>.json) werden wiederverwendet, solange sich Text
// und Anhänge des Falls nicht geändert haben. So kostet ein zweiter Lauf nichts, nur neue Fälle kosten.
// Die Schlüssel kommen aus der .env (OPENROUTER_API_KEY für GLM, ANTHROPIC_API_KEY für Sonnet).
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { buildReport } from './report.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DIR, '..');

const MODELS = {
  glm: {
    label: 'GLM 5.3 Flash (OpenRouter)',
    port: 3401,
    env: { ANTHROPIC_MODEL: 'z-ai/glm-5.3-flash' } // OPENROUTER_API_KEY kommt aus der .env
  },
  sonnet: {
    label: 'Claude Sonnet 5.5 (Anthropic)',
    port: 3402,
    env: { OPENROUTER_API_KEY: '', ANTHROPIC_MODEL: 'claude-sonnet-5-5' }
  }
};
// Für beide gleich: keine Websuche (vergleichbar und günstig), kein Zugangscode, kein Rate-Limit.
const COMMON_ENV = { WEB_SEARCH: 'off', ACCESS_CODE: '', RATE_LIMIT: '10000', LOG_USAGE: 'on' };

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const fresh = args.includes('--fresh');
const models = (arg('--models') || 'glm,sonnet').split(',').filter(m => MODELS[m]);
const only = arg('--only')?.split(',');

const { cases } = JSON.parse(readFileSync(path.join(DIR, 'cases.json'), 'utf8'));
const selected = only ? cases.filter(c => only.includes(c.id)) : cases;

// Fiktive Befunde liegen als HTML vor und werden hier zu echten Text-PDFs.
async function buildFixtures() {
  const needed = [...new Set(selected.flatMap(c => c.turns.flatMap(t => t.attachments || [])))];
  if (!needed.length) return {};
  const out = path.join(DIR, '.build');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const files = {};
  for (const name of needed) {
    const html = readFileSync(path.join(DIR, 'fixtures', name.replace(/\.pdf$/, '.html')), 'utf8');
    await page.setContent(html);
    const pdf = await page.pdf({ format: 'A4', margin: { top: '18mm', bottom: '18mm', left: '20mm', right: '20mm' } });
    writeFileSync(path.join(out, name), pdf);
    files[name] = pdf.toString('base64');
  }
  await browser.close();
  return files;
}

function startServer(key) {
  const m = MODELS[key];
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, ...COMMON_ENV, ...m.env, PORT: String(m.port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const lines = [];
  const collect = (buf) => lines.push(...buf.toString().split('\n').filter(Boolean));
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  return { child, lines, base: `http://127.0.0.1:${m.port}` };
}

async function waitReady(server) {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${server.base}/api/config`)).ok) return; } catch {}
    if (server.child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Server startet nicht:\n${server.lines.join('\n')}`);
}

// Ein Fall = eine Nachricht = ein Aufruf von /api/chat. Keine Wiederholung bei Fehlern.
async function ask(server, c, files) {
  const turn = c.turns[0];
  const messages = [{
    role: 'user',
    text: turn.text,
    attachments: (turn.attachments || []).map(name => ({ name, mediaType: 'application/pdf', data: files[name] }))
  }];
  const logStart = server.lines.length;
  const t0 = performance.now();
  let firstText = null;
  const result = { text: '', events: [], error: null, notice: null, done: false };
  try {
    const res = await fetch(`${server.base}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages })
    });
    if (!res.ok) {
      result.error = `HTTP ${res.status}: ${(await res.json().catch(() => ({}))).error || ''}`;
    } else {
      const decoder = new TextDecoder();
      let buf = '';
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const raw = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const event = /^event: (.*)$/m.exec(raw)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(raw)?.[1] || 'null');
          if (event === 'text') { firstText ??= performance.now(); result.text += data.text; }
          else if (event === 'error') result.error = data.message;
          else if (event === 'notice') result.notice = data.text;
          else if (event === 'done') result.done = true;
          else if (event === 'status') result.events.push(data.text);
        }
      }
    }
  } catch (err) {
    result.error = `Verbindung: ${err.message}`;
  }
  result.msFirstText = firstText ? Math.round(firstText - t0) : null;
  result.msTotal = Math.round(performance.now() - t0);
  const usageLine = server.lines.slice(logStart).reverse().find(l => l.startsWith('Nutzung:'));
  if (usageLine) {
    const [, stop, json] = /^Nutzung: (\S+) (.*)$/.exec(usageLine);
    result.stopReason = stop;
    result.usage = JSON.parse(json);
  }
  return result;
}

const fingerprint = (c) => JSON.stringify(c.turns);

async function main() {
  const files = await buildFixtures();
  for (const key of models) {
    const outDir = path.join(DIR, 'results', key);
    mkdirSync(outDir, { recursive: true });
    const todo = selected.filter(c => {
      const f = path.join(outDir, `${c.id}.json`);
      if (fresh || !existsSync(f)) return true;
      return JSON.parse(readFileSync(f, 'utf8')).fingerprint !== fingerprint(c);
    });
    console.log(`${MODELS[key].label}: ${todo.length} neue Aufrufe, ${selected.length - todo.length} aus dem Speicher`);
    if (!todo.length) continue;
    const server = startServer(key);
    try {
      await waitReady(server);
      for (const c of todo) {
        const r = await ask(server, c, files);
        writeFileSync(path.join(outDir, `${c.id}.json`), JSON.stringify({
          case: c.id, model: key, label: MODELS[key].label, fingerprint: fingerprint(c), at: new Date().toISOString(), ...r
        }, null, 2));
        const u = r.usage || {};
        console.log(`  ${c.id}: ${r.error ? 'FEHLER ' + r.error : `${r.text.length} Zeichen`}, ${(r.msTotal / 1000).toFixed(1)} s, Tokens ein ${u.input ?? '?'} (+Cache ${u.cacheRead ?? 0}/${u.cacheWrite ?? 0}), aus ${u.output ?? '?'}`);
      }
    } finally {
      server.child.kill();
    }
  }
  const file = buildReport();
  console.log(`\nBericht: ${file}`);
}

main().catch(err => { console.error(err); process.exit(1); });
