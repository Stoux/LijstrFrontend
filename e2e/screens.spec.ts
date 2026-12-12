import { expect, test } from './fixtures';

// 390 px pass (mobile project only, see playwright.config.ts): every page renders without
// horizontal overflow or console errors. Add each new page here; screenshots land in the report.
const ROUTES = [
  '/',
  '/films',
  '/series',
  '/openstaand',
  '/ontdek',
  '/feed',
  '/inbox',
  '/kalender',
  '/lijsten',
  '/stats',
  '/jaar',
  '/zoeken',
  '/account',
  '/instellingen/integraties',
  '/filmavond',
  '/admin',
  '/over',
  '/login',
  '/groep/voorbeeld',
  '/geen-toegang',
  '/sessie-verlopen',
  '/bestaat-niet',
];

for (const path of ROUTES) {
  test(`390 px: ${path}`, async ({ page, consoleErrors }, testInfo) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'horizontal overflow in px').toBe(0);
    expect(consoleErrors).toEqual([]);

    await testInfo.attach('screenshot', {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
  });
}
