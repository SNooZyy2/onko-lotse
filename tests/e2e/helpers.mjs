// Gemeinsame Helfer für die E2E-Tests.
import { expect } from '@playwright/test';

export const APP_PORT = Number(process.env.E2E_APP_PORT || 3310);
export const MOCK_PORT = Number(process.env.E2E_MOCK_PORT || 4310);
export const BASE = `http://127.0.0.1:${APP_PORT}`;
export const OPENROUTER_APP_PORT = Number(process.env.E2E_OPENROUTER_APP_PORT || 3311);
export const OPENROUTER_BASE = `http://127.0.0.1:${OPENROUTER_APP_PORT}`;

// Einwilligung geben und den Chat öffnen.
export async function start(page) {
  await page.goto('/');
  await page.locator('#consentBox').check();
  await page.locator('#consentBtn').click();
  await expect(page.locator('#input')).toBeVisible();
}

// Nachricht senden und warten, bis die Antwort (oder ein Fehler) fertig ist.
export async function sendAndWait(page, text) {
  const before = await page.locator('.msg.assistant, .msg.error').count();
  await page.locator('#input').fill(text);
  await page.locator('#sendBtn').click();
  await expect(page.locator('.msg.assistant, .msg.error')).toHaveCount(before + 1, { timeout: 30_000 });
  await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 30_000 });
}

// Was beim Nachbau der Anthropic-API angekommen ist.
export const mockLog = async () => (await fetch(`http://127.0.0.1:${MOCK_PORT}/_log`)).json();

// Ein „Befund“ von 9 MB: groß genug, dass drei davon das Anhang-Budget sprengen.
export function bigPdf(name) {
  const buffer = Buffer.alloc(9 * 1024 * 1024 + 512, 0x20);
  buffer.write('%PDF-1.4\n', 0);
  return { name, mimeType: 'application/pdf', buffer };
}

export const smallPdf = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
