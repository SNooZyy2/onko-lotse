// Chat-Zustände auf Desktop und Telefon: kein horizontales Scrollen, Bedienelemente sichtbar.
import { test, expect } from '@playwright/test';

for (const vp of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
  test(`Chat-Zustände bei ${vp.width} px`, async ({ page }, testInfo) => {
    await page.setViewportSize(vp);
    await page.goto('/#lotse');
    await expect(page.locator('#accessWrap')).toBeHidden();
    await expect(page.locator('#lotseActions')).toBeHidden();
    await page.locator('#consentBox').check();
    await page.locator('#consentBtn').click();

    await page.locator('#input').fill('MOCK_OVERVIEW bitte');
    await page.locator('#sendBtn').click();
    await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 20_000 });
    await expect(page.locator('#starters')).toBeHidden();
    await page.locator('#input').fill('MOCK_MIDERROR');
    await page.locator('#sendBtn').click();
    await expect(page.locator('#sendBtn')).toBeEnabled({ timeout: 20_000 });
    await page.locator('#fileInput').setInputFiles([
      { name: 'foto.heic', mimeType: 'image/heic', buffer: Buffer.from('x') },
      { name: 'befund.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') }
    ]);
    await expect(page.locator('.chip')).toHaveCount(1);
    await expect(page.locator('#composerNote')).toContainText('foto.heic');

    for (const id of ['#printBtn', '#resetBtn', '#downloadBtn', '#sendBtn']) await expect(page.locator(id)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.locator('#lotse').scrollIntoViewIfNeeded();
    await testInfo.attach(`chat-${vp.width}.png`, { body: await page.locator('.sheet').screenshot(), contentType: 'image/png' });
  });
}
