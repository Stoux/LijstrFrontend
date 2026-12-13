import { profileFilmsOf } from './film-fixture';
import { expect, test } from './fixtures';

test.describe('profile, films', () => {
  test('your own: numbers, % ingevuld, grid with filters, diary', async ({ page, api }) => {
    const view = profileFilmsOf(api.films, 1, true);
    await page.goto('/account');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Robin Vos');
    await expect(page.getByTestId('profile-filled')).toContainText(
      `${view.stats.filled!.pct}% ingevuld`,
    );
    await expect(page.getByTestId('profile-tiles')).toContainText(
      `${view.stats.scored} met cijfer`,
    );

    // Robin watches series too: Films narrows the grid back to films only
    await page.getByRole('button', { name: 'Films', exact: true }).click();
    const grid = page.getByTestId('profile-title');
    await expect(grid).toHaveCount(Math.min(60, view.titles.length));
    await page.getByRole('button', { name: 'Met cijfer' }).click();
    await expect(page.getByText(`${view.stats.scored} films`)).toBeVisible();

    await page.getByRole('combobox', { name: 'Sorteren' }).selectOption('score');
    const best = Math.max(...view.titles.map((x) => x.s ?? 0));
    await expect(grid.first()).toContainText(best.toFixed(1));

    await page.getByRole('tab', { name: 'Dagboek' }).click();
    await expect(page.getByTestId('profile-diary').locator('section').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Reviews' }).click();
    const reviews = page.getByTestId('profile-reviews');
    await expect(reviews.locator('li')).toHaveCount(view.stats.reviews);
    const open = view.titles.filter((x) => x.review && !x.spoiler).length;
    await expect(reviews.getByTestId('review-text')).toHaveCount(open);
    await expect(reviews.getByTestId('review-text').first()).toContainText('mooi gefilmd');
    const spoilers = reviews.getByTestId('review-spoiler');
    const hidden = await spoilers.count();
    expect(hidden).toBeGreaterThan(0);
    await spoilers.first().click();
    await expect(reviews.getByTestId('review-text')).toHaveCount(open + 1);
    await expect(spoilers).toHaveCount(hidden - 1);
  });

  test('your own: Favorieten on top, your lists in their own tab', async ({ page, api }) => {
    await page.goto('/account');
    await page.getByRole('button', { name: 'Films', exact: true }).click();
    const favourites = page.getByTestId('profile-favourites').getByRole('link');
    await expect(favourites).toHaveCount(4);
    const best = [...profileFilmsOf(api.films, 1, true).titles].sort(
      (a, b) => (b.s ?? 0) - (a.s ?? 0),
    )[0];
    await expect(favourites.first()).toHaveAttribute('title', best.title);

    await page.getByRole('tab', { name: 'Lijsten' }).click();
    const own = api.lists.filter((l) => !l.group && l.ownerId === 1);
    await expect(page.getByTestId('profile-lists').getByRole('link')).toHaveCount(own.length);
  });

  test('a profile only for the groups says so', async ({ page }) => {
    await page.goto('/profiel/joris');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Joris Bakker');
    await expect(page.getByTestId('profile-private')).toHaveText(
      'Alleen zichtbaar voor je groepen',
    );
  });

  test("someone else's, from the group", async ({ page }) => {
    await page.goto('/profiel/fleur');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fleur de Wit');
    await expect(page.getByTestId('profile-filled')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Instellingen' })).toHaveCount(0);
  });

  test('an unknown user', async ({ page }) => {
    await page.goto('/profiel/niemand');
    await expect(page.getByTestId('profile-not-found')).toBeVisible();
  });
});
