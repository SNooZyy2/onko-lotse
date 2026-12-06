import { test, expect } from '@playwright/test';
import { OPENROUTER_BASE, start, sendAndWait, mockLog } from './helpers.mjs';

test.use({ baseURL: OPENROUTER_BASE });

test('Einwilligung nennt OpenRouter und das tatsächlich konfigurierte Modell', async ({ page }) => {
  await page.goto('/');
  const provider = page.locator('.provider-name');
  await expect(provider).toHaveText('OpenRouter (Weiterleitung an das KI-Modell „z-ai/glm-5.3-flash“)');
  await expect(provider).not.toContainText('Claude');
  await expect(provider).not.toContainText('Anthropic');
});

test('Chat über OpenRouter sendet Bearer-Token und verbietet Datenspeicherung', async ({ page }) => {
  await start(page);
  const marker = 'OPENROUTER_E2E_ROUTING';
  await sendAndWait(page, `Hallo ${marker}`);
  await expect(page.locator('.msg.assistant').last()).toContainText('Danke, ich habe Ihre Nachricht gelesen.');

  const entry = (await mockLog()).filter(e => (e.lastTexts || []).some(t => t.includes(marker))).at(-1);
  expect(entry).toBeTruthy();
  expect(entry.path).toContain('/v1/messages');
  expect(entry.auth).toBe('bearer');
  expect(entry.apiKeyHeader).toBe(false);
  expect(entry.model).toBe('z-ai/glm-5.3-flash');
  expect(entry.provider).toMatchObject({ data_collection: 'deny', zdr: true });
});
