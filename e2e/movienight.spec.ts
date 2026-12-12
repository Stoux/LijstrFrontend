import type { Browser, Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures';
import { MockApi } from './mock-api';

/** Another person in their own browser, on the same movie nights as `api`. */
async function person(
  browser: Browser,
  info: TestInfo,
  api: MockApi,
  username: string | null,
): Promise<{ page: Page; mock: MockApi }> {
  const { viewport, isMobile, hasTouch, baseURL } = info.project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, baseURL });
  const page = await context.newPage();
  const mock = new MockApi();
  mock.nights = api.nights;
  mock.loginAs(username);
  await mock.install(page);
  return { page, mock };
}

async function answerAll(page: Page): Promise<void> {
  const questions = page.getByTestId('night-questions');
  await expect(questions).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await questions.getByRole('button', { name: 'Volgende' }).click();
  }
  await questions.getByRole('button', { name: 'Klaar' }).click();
}

test('two members and a guest swipe to a match and log it together', async ({
  page,
  api,
  browser,
}, info) => {
  test.slow();
  // Robin hosts
  await page.goto('/filmavond');
  await page.getByRole('button', { name: 'Filmavond starten' }).click();
  await expect(page).toHaveURL('/filmavond/KAAS-42');
  await expect(page.getByTestId('night-lobby')).toContainText('Jij');
  await expect(page.getByTestId('night-start')).toBeDisabled();

  // Fleur opens the link and is in; Kim has no account and joins as a guest
  const fleur = await person(browser, info, api, 'fleur');
  await fleur.page.goto('/filmavond/KAAS-42');
  await expect(fleur.page.getByTestId('night-lobby')).toContainText('Robin Vos');
  const kim = await person(browser, info, api, null);
  await kim.page.goto('/filmavond/kaas-42');
  await kim.page.getByLabel('Je naam').fill('Kim');
  await kim.page.getByRole('button', { name: 'Meedoen als gast' }).click();
  await expect(kim.page.getByTestId('night-lobby')).toContainText('Wachten tot de host start');

  // the host sees everyone arrive live, and starts
  await expect(page.getByTestId('night-member')).toHaveCount(3);
  await expect(page.getByTestId('night-lobby')).toContainText('gast');
  await page.getByRole('button', { name: 'Start met 3 mensen' }).click();

  // everyone answers; the host starts the deck
  for (const p of [fleur.page, kim.page, page]) await answerAll(p);
  await expect(page.getByTestId('night-combined')).toContainText('Alleen nieuw');
  await expect(kim.page.getByTestId('night-wait')).toBeVisible();
  await page.getByRole('button', { name: 'Swipen maar' }).click();

  // card 1: not everyone; card 2: everyone yes = a match, for all three
  for (const p of [page, fleur.page, kim.page]) {
    await expect(p.getByTestId('night-card-title')).toHaveText('Harbour Lights');
  }
  await page.getByRole('button', { name: 'Ja', exact: true }).click();
  await fleur.page.getByRole('button', { name: 'Nee', exact: true }).click();
  await kim.page.getByRole('button', { name: 'Ja', exact: true }).click();
  for (const p of [page, fleur.page, kim.page]) {
    await expect(p.getByTestId('night-card-title')).toHaveText('The Glass Orchard');
    await p.getByRole('button', { name: 'Ja', exact: true }).click();
  }
  for (const p of [page, fleur.page, kim.page]) {
    await expect(p.getByTestId('night-match')).toContainText('The Glass Orchard');
  }
  await expect(kim.page.getByTestId('night-match')).toContainText('De host kiest');

  // the host picks it: done for everyone
  await page.getByTestId('night-match').getByRole('button', { name: "Dit wordt 'm" }).click();
  for (const p of [page, fleur.page, kim.page]) {
    await expect(p.getByTestId('night-chosen')).toContainText('The Glass Orchard');
  }
  await expect(page.getByTestId('night-result')).toContainText('Harbour Lights');

  // members log it as seen together; the guest can't
  await page.getByRole('button', { name: 'Na afloop: samen gezien loggen' }).click();
  await expect(page.getByTestId('night-logged')).toBeVisible();
  await fleur.page.getByRole('button', { name: 'Na afloop: samen gezien loggen' }).click();
  await expect(fleur.page.getByTestId('night-logged')).toBeVisible();
  await expect(kim.page.getByTestId('night-chosen')).toContainText('Als gast log je niks');
  expect(api.nights.logs.sort()).toEqual([1, 2]);
  // the guest sent its token on every call
  expect(
    kim.mock.requestsTo('PUT', '/movie-nights/KAAS-42/votes/801').at(-1)?.headers['x-guest-token'],
  ).toMatch(/^guest-/);
});

test('an unknown code says so', async ({ page }) => {
  await page.goto('/filmavond/NOPE-00');
  await expect(page.getByTestId('night-not-found')).toBeVisible();
});

test('samen kijken: pick people, then a region of the Venn', async ({ page }) => {
  await page.goto('/samen-kijken');
  await expect(page.getByTestId('together-titles').locator('a')).toHaveCount(8);
  await page.getByTestId('together-people').getByRole('button', { name: 'Fleur' }).click();
  await expect(page.getByTestId('together-venn').locator('ellipse')).toHaveCount(2);
  const both = page.getByRole('button', { name: /Iedereen/ });
  await both.click();
  await expect(page.getByText('Iedereen', { exact: true }).first()).toBeVisible();
  const count = Number((await both.locator('span').last().textContent())?.trim());
  await expect(page.getByTestId('together-titles').locator('a')).toHaveCount(count);
});
