import { expect, test } from './fixtures';

// 390 px pass (mobile project only, see playwright.config.ts): every page renders without
// horizontal overflow or console errors. Add each new page here; screenshots land in the report.
const APP_ROUTES = [
  '/',
  '/welkom',
  '/welkom?wie=nieuw',
  '/films',
  '/films/3',
  '/film/3',
  '/film/3/loggen',
  '/series',
  '/series/5001',
  '/series/5001/seizoen/3',
  '/series/5001/aflevering/50010305',
  '/series/5001/loggen?s=2',
  '/openstaand',
  '/openstaand?focus=1',
  '/wil-zien',
  '/ontdek',
  '/ontdek?shelf=trending',
  '/zoeken?q=paper',
  '/persoon/1001',
  '/feed',
  '/inbox',
  '/kalender',
  '/lijsten',
  '/lijsten/1',
  '/stats',
  '/stats/groep',
  '/stats?periode=alles&type=series',
  '/jaar',
  '/jaar/2019',
  '/jaar/alle',
  '/zoeken',
  '/account',
  '/profiel/fleur',
  '/instellingen',
  '/instellingen/account',
  '/instellingen/taal',
  '/instellingen/privacy',
  '/instellingen/servers',
  '/instellingen/integraties',
  '/instellingen/integraties/nieuw',
  '/instellingen/spoilers',
  '/instellingen/meldingen',
  '/vergelijken',
  '/vergelijken/fleur',
  '/filmavond',
  '/filmavond/NOPE-00',
  '/samen-kijken',
  '/admin',
  '/admin/gebruikers',
  '/admin/uitnodigingen',
  '/admin/groep',
  '/admin/quotes',
  '/admin/niet-gematcht',
  '/admin/titels',
  '/admin/volgorde',
  '/admin/koppelingen',
  '/admin/jobs',
  '/admin/feedback',
  '/admin/audit',
  '/groep/de-lijstr-og',
  '/over',
  '/geen-toegang',
  '/bestaat-niet',
];

/** Pages for visitors, rendered logged out. */
const GUEST_ROUTES = [
  '/',
  '/films',
  '/films/3',
  '/series',
  '/login',
  '/wachtwoord-vergeten',
  '/nieuw-wachtwoord/reset123',
  '/uitnodiging',
  '/uitnodiging/welkom123',
  '/uitnodiging/bestaand123',
  '/uitnodiging/verlopen123',
  '/groep/de-lijstr-og',
  '/groep/de-lijstr-og/films',
  '/groep/bestaat-niet',
  '/over',
];

const routes = [
  ...APP_ROUTES.map((path) => ({ path, guest: false })),
  ...GUEST_ROUTES.map((path) => ({ path, guest: true })),
];

for (const { path, guest } of routes) {
  test(`390 px: ${path}${guest ? ' (visitor)' : ''}`, async ({
    page,
    api,
    consoleErrors,
  }, testInfo) => {
    if (guest) {
      api.loginAs(null);
    }
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    // measure the settled page: under load the display font can still be swapping in
    await page.evaluate(() => document.fonts.ready);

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
