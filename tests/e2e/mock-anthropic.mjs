// Nachbau der Anthropic Messages API (nur Streaming) für die E2E-Tests, ohne echten API-Key.
// Steuerung über den Text der letzten User-Nachricht:
//   "MOCK_MIDERROR"   → streamt Text, dann ein error-Event mitten im Stream
//   "MOCK_EARLYERROR" → error-Event vor dem ersten Text
//   "MOCK_OVERVIEW"   → antwortet mit einem "# Überblick für Anna"
//   sonst             → kurze Antwort
// Wie die echte API: Requests über 32 MB → 413 request_too_large.
// GET /_log liefert je Anfrage Größe, Dokumente, Bilder und Cache-Breakpoints (für Assertions).
import http from 'node:http';

const PORT = Number(process.env.MOCK_PORT || 4010);
const LIMIT = 32 * 1024 * 1024;
const log = [];

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/_log') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(log));
  }
  let size = 0; const chunks = []; let tooBig = false;
  req.on('data', c => { size += c.length; if (size > LIMIT) tooBig = true; else chunks.push(c); });
  req.on('end', () => {
    if (tooBig) {
      log.push({ status: 413, size });
      res.writeHead(413, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'request_too_large', message: 'Request exceeds the maximum allowed number of bytes.' } }));
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const last = body.messages.at(-1);
    const lastText = last.content.filter(b => b.type === 'text').map(b => b.text).join(' ');
    const counts = { messages: body.messages.length, documents: 0, images: 0, texts: [] };
    for (const m of body.messages) for (const b of m.content) {
      if (b.type === 'document') counts.documents++;
      if (b.type === 'image') counts.images++;
    }
    counts.lastTexts = last.content.filter(b => b.type === 'text').map(b => b.text.slice(0, 300));
    counts.cache = body.messages.flatMap(m => m.content).filter(b => b.cache_control).length;
    log.push({ status: 200, size, ...counts, path: req.url, auth: req.headers.authorization ? 'bearer' : (req.headers['x-api-key'] ? 'x-api-key' : 'none'), authValue: (req.headers.authorization || '').slice(0, 20), apiKeyHeader: Boolean(req.headers['x-api-key']), model: body.model, provider: body.provider || null, tools: (body.tools || []).map(t => t.type) });

    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    ev('message_start', { message: { id: 'msg_mock', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } });
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    const parts = lastText.includes('MOCK_OVERVIEW')
      ? ['Hier ist Ihr Überblick.\n\n', '# Überblick für Anna\n\n## Was als Nächstes\n\n', '1. **Termin am 21.11.:** Ergebnis der Molekularpathologie erfragen.\n', '2. **Kliniksozialdienst:** wegen AHB ansprechen.\n\n## Was wir wissen\n\n1. **Gesichert:** Befund vom 03.11.\n']
      : ['Danke, ich habe Ihre Nachricht gelesen. ', 'Das ist der erste Teil der Antwort. ', 'Und hier geht es weiter mit dem zweiten Teil.'];
    if (lastText.includes('MOCK_EARLYERROR')) {
      ev('error', { error: { type: 'overloaded_error', message: 'Overloaded' } });
      return res.end();
    }
    let i = 0;
    const tick = () => {
      if (i < parts.length) {
        ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: parts[i++] } });
        if (lastText.includes('MOCK_MIDERROR') && i === 2) {
          ev('error', { error: { type: 'overloaded_error', message: 'Overloaded' } });
          return res.end();
        }
        return setTimeout(tick, 150);
      }
      ev('content_block_stop', { index: 0 });
      ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 20 } });
      ev('message_stop', {});
      res.end();
    };
    setTimeout(tick, 100);
  });
});
server.listen(PORT, '127.0.0.1', () => console.log(`mock anthropic on ${PORT}`));
