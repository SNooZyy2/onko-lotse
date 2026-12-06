// Onko-Lotse – Browser-Logik
// Der Verlauf liegt nur im Arbeitsspeicher dieses Tabs (kein localStorage, keine Server-Speicherung).

const $ = (id) => document.getElementById(id);
const state = { history: [], pending: [], busy: false, accessCode: '' };
// Grenzen kommen vom Server (/api/config); dies sind nur Ersatzwerte, falls die Abfrage scheitert.
let limits = {
  maxFilesPerMessage: 5,
  maxAttachmentBytes: 10 * 1024 * 1024,
  maxAttachmentB64Total: 24 * 1024 * 1024,
  allowedMedia: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf']
};

// ---------- Einwilligung & Konfiguration ----------
let accessRequired = false;
fetch('/api/config').then(r => r.json()).then(c => {
  accessRequired = c.accessCodeRequired;
  if (c.limits) limits = { ...limits, ...c.limits };
  $('accessWrap').hidden = !accessRequired;
}).catch(() => {});

$('consentBox').addEventListener('change', e => { $('consentBtn').disabled = !e.target.checked; });
$('consentBtn').addEventListener('click', () => {
  if (accessRequired) {
    state.accessCode = $('accessCode').value.trim();
    if (!state.accessCode) { $('accessCode').focus(); return; }
  }
  $('consent').hidden = true;
  $('chat').hidden = false;
  $('lotseActions').hidden = false;
  $('input').focus();
});

// ---------- Markdown ----------
function renderMarkdown(text) {
  // Modelle schließen deutsche Anführungen oft mit " statt “. Das wird hier vor dem Rendern korrigiert.
  text = text.replace(/„([^“”"\n]{0,300})["”]/g, '„$1“');
  if (window.marked && window.DOMPurify) {
    const html = DOMPurify.sanitize(marked.parse(text, { breaks: false, gfm: true }));
    const div = document.createElement('div');
    div.innerHTML = html;
    div.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    return div.innerHTML;
  }
  const esc = text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return `<p>${esc.replace(/\n/g, '<br>')}</p>`;
}

// ---------- Nachrichten anzeigen ----------
function addBubble(role, cls = '') {
  const el = document.createElement('div');
  el.className = `msg ${role} ${cls}`.trim();
  $('messages').appendChild(el);
  scrollDown();
  return el;
}
function scrollDown() { const m = $('messages'); m.scrollTop = m.scrollHeight; }

function showUser(text, files) {
  const el = addBubble('user');
  el.textContent = text;
  if (files.length) {
    const f = document.createElement('div');
    f.className = 'files';
    f.textContent = 'Angehängt: ' + files.map(x => x.name).join(', ');
    el.appendChild(f);
  }
}

// ---------- Anhänge ----------
const b64Size = (bytes) => Math.ceil(bytes / 3) * 4;
const pendingB64 = () => state.pending.reduce((n, f) => n + f.data.length, 0);

function composerNote(text) {
  const n = $('composerNote');
  n.textContent = text || '';
  n.hidden = !text;
}

// Große Dateien brauchen einen Moment zum Einlesen. send() wartet darauf, sonst ginge die Nachricht ohne die Datei raus.
let readingFiles = 0;
let filesRead = Promise.resolve();

$('fileInput').addEventListener('change', async (e) => {
  let finish;
  filesRead = Promise.all([filesRead, new Promise(r => (finish = r))]);
  readingFiles++;
  try { await readFiles(e); } finally { readingFiles--; finish(); }
});

async function readFiles(e) {
  const problems = [];
  for (const file of e.target.files) {
    if (!limits.allowedMedia.includes(file.type)) {
      problems.push(`„${file.name}“ hat ein Format, das nicht unterstützt wird. Möglich sind PDF, JPEG, PNG, WebP und GIF.`);
      continue;
    }
    if (file.size > limits.maxAttachmentBytes) { problems.push(`„${file.name}“ ist größer als 10 MB.`); continue; }
    if (state.pending.length >= limits.maxFilesPerMessage) {
      problems.push(`Höchstens ${limits.maxFilesPerMessage} Dateien pro Nachricht.`);
      break;
    }
    if (pendingB64() + b64Size(file.size) > limits.maxAttachmentB64Total) {
      problems.push(`„${file.name}“ passt nicht mehr in diese Nachricht. Schicken Sie die Datei bitte mit der nächsten.`);
      continue;
    }
    const data = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    state.pending.push({ name: file.name, mediaType: file.type, data });
  }
  e.target.value = '';
  composerNote(problems.join(' '));
  renderChips();
}

// Anhänge reisen bei jeder Nachricht mit. Passen sie nicht mehr ins Budget, fallen die ältesten heraus,
// dauerhaft (so bleibt der Verlauf für den Prompt-Cache stabil). Gibt die Namen der neu herausgefallenen zurück.
function applyAttachmentBudget() {
  let used = 0;
  const dropped = [];
  for (let i = state.history.length - 1; i >= 0; i--) {
    for (const a of state.history[i].attachments || []) {
      if (a.omitted) continue;
      if (used + a.data.length <= limits.maxAttachmentB64Total) { used += a.data.length; continue; }
      a.omitted = true;
      a.data = null;
      dropped.push(a.name);
    }
  }
  return dropped.reverse();
}

function payload() {
  return state.history.map(m => ({
    role: m.role,
    text: m.text,
    ...(m.attachments ? {
      attachments: m.attachments.map(a => a.omitted
        ? { name: a.name, mediaType: a.mediaType, omitted: true }
        : { name: a.name, mediaType: a.mediaType, data: a.data })
    } : {})
  }));
}
function renderChips() {
  const list = $('attachList');
  list.innerHTML = '';
  state.pending.forEach((f, i) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = f.name;
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = '×'; x.title = 'Entfernen';
    x.onclick = () => { state.pending.splice(i, 1); renderChips(); };
    chip.appendChild(x);
    list.appendChild(chip);
  });
}

// ---------- Senden ----------
$('starters').addEventListener('click', (e) => {
  const t = e.target.closest('button')?.dataset.text;
  if (t) { $('input').value = t; send(); }
});
$('composer').addEventListener('submit', (e) => { e.preventDefault(); send(); });
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
});

async function send() {
  if (state.busy) return;
  if (readingFiles) {
    state.busy = true;
    $('sendBtn').disabled = true;
    $('sendBtn').textContent = 'Datei wird gelesen …';
    await filesRead;
    setBusy(false);
  }
  const text = $('input').value.trim();
  if (!text && !state.pending.length) return;
  const files = state.pending.splice(0);
  composerNote('');
  renderChips();
  $('input').value = '';
  $('starters').hidden = true;

  const userMsg = { role: 'user', text: text || 'Bitte sieh dir die angehängten Unterlagen an.', attachments: files };
  state.history.push(userMsg);
  showUser(userMsg.text, files);
  const dropped = applyAttachmentBudget();
  if (dropped.length) {
    const n = addBubble('note');
    n.textContent = `Ältere Unterlagen werden ab jetzt nicht mehr mitgeschickt, weil das Gespräch sonst zu groß wird: ${dropped.join(', ')}. Der Lotse kennt sie aus dem bisherigen Gespräch. Wenn es auf Details daraus ankommt, hängen Sie die Datei bitte erneut an.`;
  }
  setBusy(true);

  const bubble = addBubble('assistant');
  const body = document.createElement('div');
  body.className = 'typing';
  bubble.appendChild(body);
  const status = document.createElement('div');
  status.className = 'status';
  bubble.appendChild(status);

  let answer = '';
  let sources = [];
  let finished = false;
  let notice = '';
  let frame = 0;
  const paint = () => { frame = 0; body.innerHTML = renderMarkdown(answer); scrollDown(); };

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(state.accessCode ? { 'x-access-code': state.accessCode } : {}) },
      body: JSON.stringify({ messages: payload() })
    });
    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Anfrage fehlgeschlagen.');
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const raw = buf.slice(0, idx); buf = buf.slice(idx + 2);
        const ev = /^event: (.*)$/m.exec(raw)?.[1];
        const data = JSON.parse(/^data: (.*)$/m.exec(raw)?.[1] || '{}');
        if (ev === 'text') { answer += data.text; status.textContent = ''; if (!frame) frame = requestAnimationFrame(paint); }
        else if (ev === 'status') status.textContent = data.text;
        else if (ev === 'notice') notice = data.text;
        else if (ev === 'sources') sources = data;
        else if (ev === 'done') finished = true;
        else if (ev === 'error') throw new Error(data.message);
      }
    }
  } catch (err) {
    status.textContent = '';
    if (!answer) {
      // Nichts angekommen: Nachricht samt Anhängen zurück in das Eingabefeld, damit nichts verloren geht.
      bubble.remove();
      state.history.pop();
      const e = addBubble('error');
      e.textContent = err.message || 'Es ist ein Fehler aufgetreten.';
      $('input').value = text;
      state.pending = files.filter(f => !f.omitted);
      renderChips();
      setBusy(false);
      return;
    }
    if (!notice) notice = `${err.message || 'Die Verbindung wurde unterbrochen.'} Die Antwort oben ist deshalb unvollständig.`;
  }
  // Stream endete ohne "done": Antwort ist abgeschnitten, auch wenn kein Fehler-Event kam.
  const interrupted = !finished;
  if (interrupted && !notice) notice = 'Die Verbindung wurde unterbrochen. Die Antwort oben ist deshalb unvollständig. Bitte stellen Sie die Frage noch einmal.';

  if (frame) cancelAnimationFrame(frame);
  paint();
  body.classList.remove('typing');
  status.textContent = '';
  // Ein Überblick bekommt dieselben gesetzten Linien wie die Beispielkarte auf der Startseite.
  if (OVERVIEW_RE.test(answer)) bubble.classList.add('has-overview');
  if (notice) {
    const n = document.createElement('p');
    n.className = interrupted ? 'notice-line interrupted' : 'notice-line';
    n.setAttribute('role', 'status');
    n.textContent = notice;
    bubble.appendChild(n);
  }
  if (sources.length) {
    const s = document.createElement('div');
    s.className = 'sources';
    s.innerHTML = '<b>Quellen</b><ul></ul>';
    const ul = s.querySelector('ul');
    for (const src of sources) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = src.url; a.textContent = src.title; a.target = '_blank'; a.rel = 'noopener noreferrer';
      li.appendChild(a); ul.appendChild(li);
    }
    bubble.appendChild(s);
  }
  // Das Modell soll in der nächsten Runde wissen, dass seine Antwort abgeschnitten war.
  state.history.push({ role: 'assistant', text: (answer || '(keine Antwort)') + (interrupted ? '\n\n[Antwort unterbrochen]' : '') });
  setBusy(false);
  scrollDown();
}

function setBusy(b) {
  state.busy = b;
  $('sendBtn').disabled = b;
  $('sendBtn').textContent = b ? '…' : 'Senden';
  const hasOverview = latestOverview() !== null;
  $('printBtn').disabled = b || !hasOverview;
  $('downloadBtn').disabled = b || !hasOverview;
  $('resetBtn').disabled = b || state.history.length === 0;
}

// ---------- Überblick drucken / als Text speichern ----------
// Der Überblick beginnt mit "# Überblick für <Vorname>" (Format aus WEB_CONTEXT in server.js).
const OVERVIEW_RE = /^#\s*(?:Überblick|Ueberblick)\b/m;

function latestOverview() {
  const answers = state.history.filter(m => m.role === 'assistant').map(m => m.text);
  const hit = [...answers].reverse().find(t => OVERVIEW_RE.test(t));
  if (!hit) return null;
  return hit.slice(hit.search(OVERVIEW_RE)).replace(/\n*\[Antwort unterbrochen\]\s*$/, '').trim();
}

function overviewName(text) {
  return (/^#\s*(?:Überblick|Ueberblick)\s+für\s+([^\n]+)/m.exec(text)?.[1] || '').trim();
}

$('printBtn').addEventListener('click', () => {
  const text = latestOverview();
  if (!text) return;
  const name = overviewName(text);
  const today = new Date();
  const stand = today.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  const sheet = $('printSheet');
  sheet.innerHTML = `
    <article class="print-doc">
      <header class="print-head"><span>Onko-Lotse</span><span>Stand: ${stand}</span></header>
      <div class="print-body">${renderMarkdown(text)}</div>
      <footer class="print-foot">Zum Fortsetzen dieses PDF beim nächsten Besuch im Onko-Lotse hochladen (${location.host}).</footer>
    </article>`;
  // Der Dokumenttitel wird im Druckfenster zum Dateinamen des PDFs.
  const title = document.title;
  document.title = `Überblick${name ? ' ' + name : ''} ${today.toISOString().slice(0, 10)}`;
  document.body.classList.add('print-overview');
  // Erst nach dem Druckdialog zurücksetzen: Safari auf iOS kehrt aus print() sofort zurück.
  // Das Druckblatt selbst bleibt stehen; es ist am Bildschirm unsichtbar und wird beim nächsten Druck ersetzt.
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('print-overview');
    document.title = title;
  }, { once: true });
  window.print();
});

$('downloadBtn').addEventListener('click', () => {
  const text = latestOverview();
  if (!text) return;
  const name = overviewName(text).toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-|-$/g, '') || 'onko-lotse';
  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob([text + '\n'], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ueberblick-${name}-${date}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------- Neu beginnen ----------
$('resetBtn').addEventListener('click', () => {
  if (!confirm('Gespräch wirklich löschen? Speichern Sie vorher den Überblick als PDF, wenn Sie ihn behalten möchten.')) return;
  state.history = []; state.pending = [];
  $('messages').innerHTML = '';
  $('starters').hidden = false;
  renderChips();
  setBusy(false);
});

window.addEventListener('beforeunload', (e) => {
  if (state.history.length) { e.preventDefault(); e.returnValue = ''; }
});
