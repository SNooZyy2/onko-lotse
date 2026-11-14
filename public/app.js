// Onko-Lotse – Browser-Logik
// Der Verlauf liegt nur im Arbeitsspeicher dieses Tabs (kein localStorage, keine Server-Speicherung).

const $ = (id) => document.getElementById(id);
const state = { history: [], pending: [], busy: false, accessCode: '' };
const MAX_FILE = 10 * 1024 * 1024;

// ---------- Einwilligung & Konfiguration ----------
let accessRequired = false;
fetch('/api/config').then(r => r.json()).then(c => {
  accessRequired = c.accessCodeRequired;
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
  $('input').focus();
});

// ---------- Markdown ----------
function renderMarkdown(text) {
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
    f.textContent = '📎 ' + files.map(x => x.name).join(', ');
    el.appendChild(f);
  }
}

// ---------- Anhänge ----------
$('fileInput').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    if (file.size > MAX_FILE) { alert(`${file.name} ist größer als 10 MB.`); continue; }
    if (state.pending.length >= 5) { alert('Höchstens 5 Dateien pro Nachricht.'); break; }
    const data = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    state.pending.push({ name: file.name, mediaType: file.type, data });
  }
  e.target.value = '';
  renderChips();
});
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
  const text = $('input').value.trim();
  if (state.busy || (!text && !state.pending.length)) return;
  const files = state.pending.splice(0);
  renderChips();
  $('input').value = '';
  $('starters').hidden = true;

  const userMsg = { role: 'user', text: text || 'Bitte sieh dir die angehängten Unterlagen an.', attachments: files };
  state.history.push(userMsg);
  showUser(userMsg.text, files);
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
  let frame = 0;
  const paint = () => { frame = 0; body.innerHTML = renderMarkdown(answer); scrollDown(); };

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(state.accessCode ? { 'x-access-code': state.accessCode } : {}) },
      body: JSON.stringify({ messages: state.history })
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
        else if (ev === 'sources') sources = data;
        else if (ev === 'error') throw new Error(data.message);
      }
    }
  } catch (err) {
    status.textContent = '';
    if (!answer) {
      bubble.remove();
      state.history.pop();
      const e = addBubble('error');
      e.textContent = err.message || 'Es ist ein Fehler aufgetreten.';
      $('input').value = userMsg.text;
      setBusy(false);
      return;
    }
  }

  if (frame) cancelAnimationFrame(frame);
  paint();
  body.classList.remove('typing');
  status.textContent = '';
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
  state.history.push({ role: 'assistant', text: answer || '(keine Antwort)' });
  setBusy(false);
  scrollDown();
}

function setBusy(b) {
  state.busy = b;
  $('sendBtn').disabled = b;
  $('sendBtn').textContent = b ? '…' : 'Senden';
  const hasAnswer = state.history.some(m => m.role === 'assistant');
  $('downloadBtn').disabled = b || !hasAnswer;
  $('resetBtn').disabled = b || state.history.length === 0;
}

// ---------- Brief herunterladen ----------
$('downloadBtn').addEventListener('click', () => {
  const answers = state.history.filter(m => m.role === 'assistant').map(m => m.text);
  const brief = [...answers].reverse().find(t => /^#\s*Brief/m.test(t));
  let text = brief ? brief.slice(brief.search(/^#\s*Brief/m)) : answers.at(-1);
  if (!text) return;
  const name = (/^#\s*Brief für\s+([^\n]+)/m.exec(text)?.[1] || 'onko-lotse')
    .trim().toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-|-$/g, '');
  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob([text + '\n'], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `brief-${name}-${date}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------- Neu beginnen ----------
$('resetBtn').addEventListener('click', () => {
  if (!confirm('Gespräch wirklich löschen? Laden Sie vorher den Brief herunter, wenn Sie ihn behalten möchten.')) return;
  state.history = []; state.pending = [];
  $('messages').innerHTML = '';
  $('starters').hidden = false;
  renderChips();
  setBusy(false);
});

window.addEventListener('beforeunload', (e) => {
  if (state.history.length) { e.preventDefault(); e.returnValue = ''; }
});
