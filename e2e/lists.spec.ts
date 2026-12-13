import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const items = (page: Page) => page.getByTestId('list-item');

test.describe('lists', () => {
  test("shows yours and the group's, and creates a group list", async ({ page, api }) => {
    await page.goto('/lijsten');
    await expect(page.getByTestId('lists-mine').getByTestId('list-card')).toHaveCount(1);
    await expect(page.getByTestId('lists-groups').getByTestId('list-card')).toContainText([
      'Kerstfilms',
    ]);

    await page.getByRole('button', { name: 'Nieuwe lijst' }).click();
    await page.getByRole('textbox', { name: 'Naam' }).fill('Halloween-marathon');
    await page.getByRole('button', { name: 'De Lijstr OG' }).click();
    await page.getByRole('button', { name: 'Maken' }).click();

    await expect(page).toHaveURL(/\/lijsten\/\d+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halloween-marathon');
    expect(api.requestsTo('POST', '/lists').at(-1)?.body).toEqual({
      name: 'Halloween-marathon',
      description: null,
      group: 'de-lijstr-og',
    });
  });

  test('adds a title, reorders, writes a note and removes', async ({ page, api }) => {
    const film = api.films.rows.find((r) => r.title.toLowerCase().includes('paper'))!;
    await page.goto('/lijsten/1');
    await expect(items(page)).toHaveCount(4);
    await expect(items(page).first()).toContainText('Traditie sinds 2015');

    await page.getByRole('button', { name: 'Toevoegen' }).click();
    const panel = page.getByTestId('add-panel');
    await panel.getByRole('searchbox').fill(film.title);
    await panel
      .getByRole('button', { name: `${film.title} toevoegen` })
      .first()
      .click();
    await expect(
      panel.getByTestId('add-result').filter({ hasText: film.title }).first(),
    ).toContainText('Staat erop');
    await panel.getByRole('button', { name: 'Sluiten' }).click();
    await expect(items(page)).toHaveCount(5);

    await page.getByRole('button', { name: 'Bewerken' }).click();
    // edit mode swaps the poster grid for draggable rows
    await expect(page.getByRole('textbox', { name: /^Notitie bij / }).first()).toBeVisible();
    const second = (await items(page).nth(1).locator('.font-semibold').textContent())?.trim() ?? '';
    await page.getByRole('button', { name: `${second} omhoog` }).click();
    await expect(items(page).first()).toContainText(second);
    expect(api.requestsTo('PUT', '/lists/1/order')).toHaveLength(1);

    await page.getByRole('textbox', { name: `Notitie bij ${second}` }).fill('Eerst deze');
    await page.getByRole('textbox', { name: `Notitie bij ${second}` }).blur();
    await expect
      .poll(() => api.requestsTo('PATCH', `/lists/1/items/${api.lists[0].items[0].titleId}`).length)
      .toBe(1);

    await page.getByRole('button', { name: `${film.title} van de lijst halen` }).click();
    await expect(items(page)).toHaveCount(4);
    await page.getByRole('button', { name: 'Klaar' }).click();
    await expect(items(page).first()).toContainText('Eerst deze');
  });

  test('numbered posters by default, rows on request (remembered), share copies the link', async ({
    page,
    context,
  }) => {
    // no share sheet here: the link goes on the clipboard
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/lijsten/1');
    const grid = page.getByTestId('list-grid');
    await expect(grid.getByTestId('list-item')).toHaveCount(4);
    await expect(grid.getByTestId('list-item').first()).toContainText('1');

    await page.getByTestId('list-view').click();
    await expect(page.getByTestId('list-grid')).toHaveCount(0);
    await expect(page.getByTestId('list-items').getByTestId('list-item')).toHaveCount(4);
    await page.reload();
    await expect(page.getByTestId('list-items').getByTestId('list-item')).toHaveCount(4);

    await page.getByTestId('list-share').click();
    await expect(page.getByText('Link gekopieerd')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/lijsten\/1$/);
  });

  test("someone else's list is read-only", async ({ page }) => {
    await page.goto('/lijsten/3');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fleurs favorieten');
    await expect(page.getByRole('button', { name: 'Bewerken' })).toHaveCount(0);
  });

  test('deletes your own list', async ({ page, api }) => {
    await page.goto('/lijsten/2');
    await page.getByRole('button', { name: 'Bewerken' }).click();
    await page.getByRole('button', { name: 'Lijst verwijderen' }).click();
    await page.getByRole('button', { name: 'Verwijderen', exact: true }).click();
    await expect(page).toHaveURL('/lijsten');
    expect(api.requestsTo('DELETE', '/lists/2')).toHaveLength(1);
  });
});
