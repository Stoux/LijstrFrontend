import { expect, test } from './fixtures';

test.describe('shell @smoke', () => {
  test('loads and navigates without console errors', async ({ page, consoleErrors, isMobile }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();

    const nav = isMobile ? page.getByTestId('bottom-tabs') : page.getByTestId('sidebar');
    await expect(nav).toBeVisible();

    // exact: the sidebar's Lijsten shortcuts may hold a "Kerstfilms"
    await nav.getByRole('link', { name: 'Films', exact: true }).click();
    await expect(page).toHaveURL('/films');
    await expect(page.getByRole('heading', { level: 1, name: 'Films' })).toBeVisible();
    await expect(page).toHaveTitle('Films · Lijstr');

    await nav.getByRole('link', { name: 'Series', exact: true }).click();
    await expect(page).toHaveURL('/series');
    await expect(page.getByRole('heading', { level: 1, name: 'Series' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('the sidebar lists your lists and Samen kijken (one group: no Groepen)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'the sidebar is desktop only');
    await page.goto('/');
    const lists = page.getByTestId('sidebar-lists');
    await expect(lists.getByRole('link', { name: 'Kerstfilms' })).toBeVisible();
    await expect(lists.getByRole('link', { name: '🍿 Samen kijken' })).toBeVisible();
    await expect(page.getByTestId('sidebar-groups')).toHaveCount(0);
    await lists.getByRole('link', { name: 'Kerstfilms' }).click();
    await expect(page).toHaveURL('/lijsten/1');
  });

  test('shows the API version from ping', async ({ page }) => {
    await page.goto('/over');

    await expect(page.getByRole('main').getByTestId('app-version')).toHaveText('v3.0.0-SNAPSHOT');
  });

  test('toasts a ProblemDetail 500 in Dutch', async ({ page }) => {
    await page.route('**/api/v1/ping', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'https://lijstr.nl/errors/internal_error',
          title: 'Internal Server Error',
          status: 500,
          instance: '/api/v1/ping',
          errorCode: 'internal_error',
        }),
      }),
    );
    await page.goto('/over');

    await expect(
      page.getByText('Er ging iets mis aan onze kant. Het is gelogd en we kijken ernaar.'),
    ).toBeVisible();
  });
});

test('switches language at runtime and remembers it on the account', async ({
  page,
  api,
  isMobile,
}) => {
  await page.goto('/over');
  const menu = isMobile
    ? page.getByRole('banner').getByTestId('user-menu')
    : page.getByTestId('sidebar').getByTestId('user-menu');

  await menu.click();
  await page.getByRole('button', { name: 'en', exact: true }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'About Lijstr' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(api.requestsTo('PATCH', '/me').map((r) => r.body)).toEqual([{ uiLang: 'en' }]);
});

test('unknown URLs show the 404 page', async ({ page }) => {
  await page.goto('/bestaat-niet');

  await expect(page.getByRole('heading', { name: 'Deze scène is eruit geknipt' })).toBeVisible();
});
