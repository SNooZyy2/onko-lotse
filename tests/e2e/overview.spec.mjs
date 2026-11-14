// Das Deliverable: der Überblick, gedruckt (A4/PDF) und als Text.
import { test, expect } from '@playwright/test';
import { start } from './helpers.mjs';

async function askForOverview(page) {
  await page.locator('#input').fill('MOCK_OVERVIEW bitte');
  await page.locator('#sendBtn').click();
  await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('.msg.has-overview')).toHaveCount(1);
}

test('„Überblick drucken“ setzt nur den Überblick als A4-Seite', async ({ page }, testInfo) => {
  await page.goto('/#lotse');
  await page.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
  await expect(page.locator('#printBtn')).toBeHidden();
  await page.locator('#consentBox').check();
  await page.locator('#consentBtn').click();
  await expect(page.locator('#printBtn')).toBeDisabled();

  await page.locator('#input').fill('Hallo');
  await page.locator('#sendBtn').click();
  await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('#printBtn')).toBeDisabled(); // noch kein Überblick

  await askForOverview(page);
  await expect(page.locator('#printBtn')).toBeEnabled();
  await page.locator('#printBtn').click();
  expect(await page.evaluate(() => window.__prints)).toBe(1);
  expect(await page.title()).toMatch(/^Überblick Anna \d{4}-\d{2}-\d{2}$/);
  await expect(page.locator('#printSheet h1')).toHaveText('Überblick für Anna');
  await expect(page.locator('#printSheet')).not.toContainText('Hier ist Ihr Überblick');

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#chat')).toBeHidden();
  await expect(page.locator('#printSheet')).toBeVisible();
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
  await testInfo.attach('ueberblick.pdf', { body: pdf, contentType: 'application/pdf' });
  // Eine Seite: genau ein /Type /Page-Objekt.
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
});

test('„Als Text speichern“ lädt den Überblick als Markdown', async ({ page }) => {
  await start(page);
  await askForOverview(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#downloadBtn').click()]);
  expect(dl.suggestedFilename()).toMatch(/^ueberblick-anna-\d{4}-\d{2}-\d{2}\.md$/);
});

test('deutsche Anführungszeichen werden beim Anzeigen geschlossen', async ({ page }) => {
  await start(page);
  await page.locator('#input').fill('Hallo');
  await page.locator('#sendBtn').click();
  await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 20_000 });
  const html = await page.evaluate(() => renderMarkdown('Button „Überblick drucken" und `x="a"`'));
  expect(html).toContain('„Überblick drucken“');
  expect(html).toContain('<code>x="a"</code>');
});
