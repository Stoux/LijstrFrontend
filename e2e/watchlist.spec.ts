import { watchlistOf } from './film-fixture';
import { expect, test } from './fixtures';

test.describe('Wil zien', () => {
  test('sorts by Verwacht and takes a title off with undo', async ({ page, api }) => {
    const rows = watchlistOf(api.films, 1, new Map()).rows;
    await page.goto('/wil-zien');
    const cards = page.getByTestId('watch-card');
    await expect(cards).toHaveCount(rows.length);

    await page.getByRole('combobox', { name: 'Sorteren' }).selectOption('expected');
    const best = Math.max(...rows.map((r) => r.expected ?? 0));
    await expect(cards.first().getByTestId('expected')).toHaveText(`~${best.toFixed(1)}`);

    const title = (await cards.first().locator('.truncate').first().textContent())?.trim() ?? '';
    await cards
      .first()
      .getByRole('button', { name: `${title} van je wil-zien halen` })
      .click();
    await expect(cards).toHaveCount(rows.length - 1);
    const id = rows.find((r) => r.title === title)!.id;
    expect(api.requestsTo('PUT', `/titles/${id}/state`).at(-1)?.body).toEqual({ w: false });

    await page.getByRole('button', { name: 'Ongedaan maken' }).click();
    await expect(cards).toHaveCount(rows.length);
  });

  test('filters on available now and others who want it too', async ({ page, api }) => {
    const rows = watchlistOf(api.films, 1, new Map()).rows;
    await page.goto('/wil-zien');
    const cards = page.getByTestId('watch-card');
    await expect(cards).toHaveCount(rows.length);

    await page.getByRole('button', { name: 'Nu te kijken' }).click();
    await expect(cards).toHaveCount(rows.filter((r) => r.providers.length).length);
    await page.getByRole('button', { name: 'Nu te kijken' }).click();

    await page.getByRole('button', { name: 'Ook bij anderen' }).click();
    const alsoWanted = rows.filter((r) =>
      api.films.rows.find((f) => f.id === r.id)!.ops.some((o) => o.u !== 1 && o.w),
    );
    expect(alsoWanted.length).toBeLessThan(rows.length);
    await expect(cards).toHaveCount(alsoWanted.length);
  });
});
