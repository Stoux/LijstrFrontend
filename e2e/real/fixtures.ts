import { type Browser, type Page, type TestInfo, test as base, expect } from '@playwright/test';
import { AdminApi, ApiSession, type Person } from './backend';

/**
 * `admin`: the seed admin's API session for this worker; whatever it made is cleaned up after
 * the test file. Every page fails its test on an uncaught app error.
 */
export const test = base.extend<object, { admin: AdminApi }>({
  admin: [
    async ({ playwright }, use) => {
      const admin = await AdminApi.login(playwright.request);
      await use(admin);
      await admin.cleanUp();
      await admin.dispose();
    },
    { scope: 'worker' },
  ],
  page: async ({ page }, use) => {
    page.on('pageerror', (error) => {
      throw error;
    });
    await use(page);
  },
});

export { expect };

export const home = (page: Page) => expect(page.getByRole('heading', { level: 1, name: /^Hoi / }));

export async function logIn(page: Page, person: Person): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam of e-mail').fill(person.username);
  await page.getByLabel('Wachtwoord', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
  await home(page).toBeVisible();
}

/** Another person in their own browser, same viewport as the project. */
export async function otherBrowser(browser: Browser, info: TestInfo): Promise<Page> {
  const { viewport, isMobile, hasTouch, baseURL } = info.project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, baseURL });
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  return page;
}

/** API calls as a test person (seeding data the UI flow then reads). */
export function as(person: Person): Promise<ApiSession> {
  return ApiSession.as(person.username, person.password);
}

export const isMobile = (info: TestInfo) => !!info.project.use.isMobile;
