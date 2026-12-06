// Robustheit des Chats: Anhänge, lange Gespräche, Abbrüche, Fehlermeldungen.
import { test, expect } from '@playwright/test';
import { BASE, start, sendAndWait, mockLog, bigPdf, smallPdf } from './helpers.mjs';

test('drei große PDFs: ältere fallen sichtbar heraus, kein Fehler', async ({ page }) => {
  await start(page);
  for (const n of [1, 2, 3]) {
    await page.locator('#fileInput').setInputFiles(bigPdf(`befund${n}.pdf`));
    await sendAndWait(page, `Hier ist Befund ${n}.`);
  }
  await sendAndWait(page, 'Was heißt das jetzt für mich?');
  await expect(page.locator('.msg.error')).toHaveCount(0);
  await expect(page.locator('.msg.note')).toHaveCount(2);
  await expect(page.locator('.msg.note').first()).toContainText('befund1.pdf');
  for (const e of (await mockLog()).slice(-4)) {
    expect(e.status).toBe(200);
    expect(e.size).toBeLessThan(32 * 1024 * 1024);
  }
});

test('zwei große PDFs in einer Nachricht: die zweite wird mit Namen abgelehnt', async ({ page }) => {
  await start(page);
  await page.locator('#fileInput').setInputFiles([bigPdf('befund1.pdf'), bigPdf('befund2.pdf')]);
  await expect(page.locator('#composerNote')).toContainText('befund2.pdf');
  await expect(page.locator('.chip')).toHaveCount(1);
});

test('31 Runden ohne Fehler', async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  for (let i = 1; i <= 31; i++) await sendAndWait(page, `Frage ${i}`);
  await expect(page.locator('.msg.error')).toHaveCount(0);
});

test('Abbruch mitten im Stream wird angezeigt', async ({ page }) => {
  await start(page);
  await sendAndWait(page, 'MOCK_MIDERROR bitte');
  await expect(page.locator('.msg.assistant').last().locator('.notice-line.interrupted')).toContainText('unvollständig');
});

test('Fehler vor der Antwort gibt Text und Anhang zurück', async ({ page }) => {
  await start(page);
  await page.locator('#fileInput').setInputFiles(smallPdf('klein.pdf'));
  await sendAndWait(page, 'MOCK_EARLYERROR mit Anhang');
  await expect(page.locator('.msg.error')).toContainText('ausgelastet');
  await expect(page.locator('#input')).toHaveValue('MOCK_EARLYERROR mit Anhang');
  await expect(page.locator('.chip')).toContainText('klein.pdf');
});

test('falscher Dateityp wird vor dem Senden mit Namen gemeldet', async ({ page }) => {
  await start(page);
  await page.locator('#fileInput').setInputFiles({ name: 'foto.heic', mimeType: 'image/heic', buffer: Buffer.from('xx') });
  await expect(page.locator('#composerNote')).toContainText('foto.heic');
  await expect(page.locator('.chip')).toHaveCount(0);
});

test('Senden, während eine große Datei noch eingelesen wird, nimmt die Datei mit', async ({ page }) => {
  await start(page);
  await page.locator('#input').fill('Hier mein Befund, sofort gesendet.');
  // Datei wählen und im selben Moment senden, wie bei einem schnellen Doppelgriff.
  await page.evaluate(() => {
    const bytes = new Uint8Array(9 * 1024 * 1024);
    bytes.set([37, 80, 68, 70, 45]);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'gross.pdf', { type: 'application/pdf' }));
    const input = document.getElementById('fileInput');
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    document.getElementById('composer').requestSubmit();
  });
  await expect(page.locator('.msg.user').last()).toContainText('gross.pdf', { timeout: 30_000 });
  await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 30_000 });
  expect((await mockLog()).at(-1).documents).toBe(1);
});

test('Server: falscher Typ und zu langer Verlauf liefern verständliche Meldungen', async () => {
  const post = (messages) => fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages })
  });
  let r = await post([{ role: 'user', text: 'x', attachments: [{ name: 'a.heic', mediaType: 'image/heic', data: 'eHg=' }] }]);
  expect(r.status).toBe(415);
  expect((await r.json()).error).toContain('a.heic');
  r = await post(Array.from({ length: 201 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: 'x' })));
  expect(r.status).toBe(413);
  expect((await r.json()).error).toContain('als PDF');
});

test('Anfragen an die API enthalten nur vom Server gebaute Blöcke', async ({ page }) => {
  await start(page);
  await sendAndWait(page, 'Hallo');
  const last = (await mockLog()).at(-1);
  expect(last.provider).toBeNull();
  expect(last.tools).toEqual([]);
  expect(last.cache).toBe(1);
});
