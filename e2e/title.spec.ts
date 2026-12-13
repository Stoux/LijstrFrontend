import type { Page } from '@playwright/test';
import type { MockApi } from './mock-api';
import { expect, test } from './fixtures';

/** A title robin (the viewer) never filled in. */
const openTitle = (api: MockApi) => api.films.rows.find((r) => !r.ops.some((o) => o.u === 1))!;
const myCard = (page: Page) => page.getByTestId('my-card');

test.describe('title page', () => {
  test('opens as an overlay from the list, then as its own page', async ({ page, api }) => {
    // one with opinions of others (the newest-active rows can be fresh adds without any)
    const { title } = api.films.rows.find((r) => r.ops.some((o) => o.u !== 1 && o.s != null))!;
    await page.goto('/films');
    // past the first-paint head, so the rows don't re-sort under the click
    await expect(page.getByText('De Lijstr OG · 240 films')).toBeVisible();
    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill(title);
    const link = page.locator('app-virtual-list > [data-key] a').first();
    await expect(link.getByTestId('row-title')).toHaveText(title);
    await link.click();

    const overlay = page.getByTestId('title-overlay');
    await expect(overlay.getByRole('heading', { level: 1 })).toHaveText(title);
    await overlay.getByRole('link', { name: 'Als pagina openen' }).click();

    await expect(page).toHaveURL(/\/film\/\d+$/);
    await expect(page.getByTestId('title-overlay')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByTestId('opinion-card').first()).toBeVisible();
  });

  test('answers optimistically and undoes from the toast', async ({ page, api }) => {
    const film = openTitle(api);
    await page.goto(`/film/${film.id}`);
    await myCard(page).getByRole('button', { name: 'Niet gezien', exact: true }).click();

    await expect(myCard(page)).toContainText('niet gezien');
    await expect(myCard(page).getByRole('link', { name: 'Toch gezien' })).toBeVisible();
    expect(api.requestsTo('PUT', `/titles/${film.id}/state`).at(-1)?.body).toEqual({ a: 'no' });

    await page.getByRole('button', { name: 'Ongedaan maken' }).click();
    await expect(page.getByText('Teruggezet')).toBeVisible();
    await expect(
      myCard(page).getByRole('button', { name: 'Niet gezien', exact: true }),
    ).toBeVisible();
    expect(api.requestsTo('POST', '/undo/undo-1000')).toHaveLength(1);
  });

  test('rolls back with a toast when a write fails', async ({ page, api }) => {
    const film = openTitle(api);
    api.failWrites = true;
    await page.goto(`/film/${film.id}`);
    await page.getByTestId('want-button').click();

    await expect(page.getByText('Niet opgeslagen, we hebben het teruggezet.')).toBeVisible();
    await expect(page.getByTestId('want-button')).toHaveAttribute('aria-pressed', 'false');
  });

  test('toggles the group list and posts in the discussion', async ({ page, api }) => {
    const film = openTitle(api);
    await page.goto(`/film/${film.id}`);

    await page.getByRole('button', { name: 'Op een lijst' }).click();
    await page.getByTestId('group-list-toggle').click();
    await expect(page.getByTestId('group-list-toggle')).toHaveAttribute('aria-pressed', 'false');
    expect(api.requestsTo('DELETE', `/groups/de-lijstr-og/titles/${film.id}`)).toHaveLength(1);

    // your lists, with what's already on them
    const mine = page.getByTestId('my-list-toggle');
    await expect(mine).toHaveCount(2);
    await expect(mine.filter({ hasText: 'Mijn top 3' })).toHaveAttribute('aria-pressed', 'false');
    await mine.filter({ hasText: 'Mijn top 3' }).click();
    await expect(mine.filter({ hasText: 'Mijn top 3' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.requestsTo('POST', '/lists/2/items').at(-1)?.body).toEqual({ titleId: film.id });

    await page.getByRole('tab', { name: 'Discussie' }).click();
    await expect(page.getByText('Nog geen discussie. Begin er een.')).toBeVisible();
    await page.getByRole('textbox', { name: 'Zeg iets…' }).fill('Wie kijkt mee vrijdag?');
    await page.getByRole('button', { name: 'Plaatsen' }).click();
    await expect(page.getByTestId('comment')).toContainText('Wie kijkt mee vrijdag?');
    await expect(page.getByRole('tab', { name: 'Discussie' })).toContainText('1');
  });

  test('replies under someone and shows the timeline', async ({ page, api }) => {
    const film = api.films.rows.find((r) => r.ops.filter((o) => o.u !== 1).length > 1)!;
    await page.goto(`/film/${film.id}`);
    const card = page.getByTestId('opinion-card').first();
    await card
      .getByRole('button', { name: /Reageer|reacties?/ })
      .first()
      .click();
    await card.getByRole('textbox', { name: 'Zeg iets…' }).fill('Eens!');
    await card.getByRole('button', { name: 'Plaatsen' }).click();
    await expect(card.getByTestId('comment')).toContainText('Eens!');
    const posted = api.requestsTo('POST', `/titles/${film.id}/comments`).at(-1)?.body as {
      onUser: number;
    };
    expect(posted.onUser).toBeGreaterThan(1);

    await page.getByRole('tab', { name: 'Tijdlijn' }).click();
    await expect(page.getByTestId('timeline')).toContainText('Fleur de Wit gaf een 7.5');
    await expect(page.getByTestId('timeline')).toContainText('Jij zette hem op de groepslijst');
  });

  test('says so when a title does not exist', async ({ page }) => {
    await page.goto('/film/999999');
    await expect(page.getByTestId('title-not-found')).toContainText('Deze film bestaat niet');
  });
});
