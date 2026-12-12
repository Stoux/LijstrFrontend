import { expect, test } from './fixtures';

test('feedback from the user menu, with the page URL and a screenshot', async ({ page, api }) => {
  await page.goto('/stats');
  await page.getByTestId('user-menu').filter({ visible: true }).click();
  await page.getByRole('menuitem', { name: 'Feedback' }).click();
  const dialog = page.getByTestId('feedback-dialog');
  await expect(dialog).toContainText('Pagina: /stats');
  await expect(dialog.getByRole('button', { name: 'Versturen' })).toBeDisabled();
  await dialog.getByLabel('Je bericht').fill('De grafiek springt bij het laden');
  await dialog.getByLabel('Screenshot van deze pagina meesturen').check();
  await dialog.getByRole('button', { name: 'Versturen' }).click();
  await expect(page.getByText('Bedankt! Je feedback is verstuurd.')).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(api.feedback).toEqual([
    { text: 'De grafiek springt bij het laden', pageUrl: '/stats', screenshot: true },
  ]);
});

test('feedback from the about page; Escape closes it', async ({ page, api }) => {
  await page.goto('/over');
  await expect(page.getByTestId('about-tmdb')).toContainText('TMDB');
  await page.getByRole('button', { name: 'Feedback geven' }).click();
  await expect(page.getByTestId('feedback-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('feedback-dialog')).toBeHidden();
  expect(api.feedback).toEqual([]);
});

test('visitors see the about page without the feedback button', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/over');
  await expect(page.getByTestId('about-tmdb')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Feedback geven' })).toHaveCount(0);
});

test('no access names the part that is off', async ({ page, api }) => {
  api.loginAs('joris');
  await page.goto('/series');
  await expect(page.getByTestId('forbidden')).toContainText('Series staan voor jou nog uit');
  await expect(page).toHaveURL('/series');
});

test('offline shows a banner until the connection is back', async ({ page, context }) => {
  await page.goto('/stats');
  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId('offline-banner')).toBeHidden();
});

test('a page whose code is gone shows the error page with a reference', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('user-menu').filter({ visible: true })).toBeVisible();
  // a deploy replaced the build under the open tab: lazy chunks are gone
  await page.route(/\/chunk-[^/]*\.js/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.getByRole('link', { name: 'Zoeken' }).filter({ visible: true }).first().click();
  const error = page.getByTestId('error-page');
  await expect(error).toContainText('Er staat een nieuwe versie van Lijstr klaar');
  await expect(error).toContainText(/Referentie: err_[a-z0-9]+/);
  await expect(page).toHaveURL('/zoeken');
});
