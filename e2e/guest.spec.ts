import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** TMDB images: a 1x1 GIF, no network in tests. */
async function stubImages(page: Page): Promise<void> {
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  await page.route('https://image.tmdb.org/**', (route) =>
    route.fulfill({ contentType: 'image/gif', body: gif }),
  );
}

test('a visitor lands on the public films list in the normal shell', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/');
  await expect(page).toHaveURL('/films');
  await expect(page.getByText('240 films')).toBeVisible();
  await expect(page.locator('[data-testid=visitor-login]:visible')).toBeVisible();
  expect(api.requestsTo('GET', '/groups/de-lijstr-og/films/me')).toHaveLength(0);

  const first = page.locator('a[href^="/films/"]').first();
  await first.click();
  const overlay = page.getByTestId('title-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.getByRole('link', { name: 'Open als pagina' })).toHaveCount(0);
  await expect(overlay.locator('a[href$="/loggen"]')).toHaveCount(0);
});

test('a visitor opening a members-only page goes to the login', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/feed');
  await expect(page).toHaveURL('/login?terug=%2Ffeed');
});

test('the public group page shows the counts', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/groep/de-lijstr-og');
  await expect(page.getByTestId('group-films-count')).toHaveText(String(api.films.rows.length));
  await expect(page.getByTestId('group-series-count')).toHaveText(String(api.series.world.length));
});

test('login shows a backdrop from the group favourite on desktop', async ({ page, api }, info) => {
  test.skip(info.project.name === 'mobile', 'the art panel is desktop only');
  api.loginAs(null);
  await stubImages(page);
  // only the backdrop matters here
  await page.route(/\/api\/v1\/titles\/\d+$/, (route) =>
    route.fulfill({ json: { title: { backdrop: '/bd.jpg' } } }),
  );
  await page.goto('/login');
  await expect(page.getByTestId('login-backdrop')).toHaveAttribute('src', /w1280\/bd\.jpg$/);
});

test('a visitor opens the public group films list, read-only', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/groep/de-lijstr-og');
  await page.getByTestId('group-films').click();
  await expect(page).toHaveURL('/groep/de-lijstr-og/films');
  await expect(page.getByText('240 films')).toBeVisible();
  // no personal overlay for a visitor
  expect(api.requestsTo('GET', '/groups/de-lijstr-og/films/me')).toHaveLength(0);

  const first = page.locator('a[href^="/groep/de-lijstr-og/films/"]').first();
  const title = (await first.textContent())?.trim() ?? '';
  await first.click();
  const overlay = page.getByTestId('title-overlay');
  await expect(overlay).toBeVisible();
  await expect(page).toHaveURL(/\/groep\/de-lijstr-og\/films\/\d+$/);
  await expect(overlay.getByRole('link', { name: 'Open als pagina' })).toHaveCount(0);
  await expect(overlay.locator('a[href$="/loggen"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(overlay).toBeHidden();
  await expect(page).toHaveURL('/groep/de-lijstr-og/films');
  expect(title.length).toBeGreaterThan(0);
});

test('a member opening their own group goes to the app lists', async ({ page }) => {
  await page.goto('/groep/de-lijstr-og');
  await page.getByTestId('group-films').click();
  await expect(page).toHaveURL('/films');
});

test('a visitor opens a show from the public series list and closes it again', async ({
  page,
  api,
}) => {
  api.loginAs(null);
  await page.goto('/groep/de-lijstr-og/series/');
  await expect(page.getByText('220 series')).toBeVisible();
  await page.locator('a[href^="/groep/de-lijstr-og/series/"]').first().click();
  await expect(page.getByTestId('show-overlay')).toBeVisible();
  await expect(page).toHaveURL(/\/groep\/de-lijstr-og\/series\/\d+$/);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('show-overlay')).toHaveCount(0);
  await expect(page).toHaveURL('/groep/de-lijstr-og/series');
});
