import { expect, test } from './fixtures';

test.describe('season and episode pages', () => {
  test('a season shows who thought what per episode and the reviews', async ({
    page,
    consoleErrors,
  }) => {
    await page.goto('/series/1/seizoen/3');
    await expect(page.getByRole('heading', { name: 'Seizoen 3' })).toBeVisible();
    const heat = page.getByTestId('season-heat');
    await expect(heat.getByRole('link', { name: 'E1', exact: true })).toBeVisible();
    await expect(heat.getByText('IMDb')).toBeVisible();
    await expect(page.getByTestId('season-review').first()).toBeVisible();
    await expect(page.getByTestId('my-season')).toContainText('gezien');
    await expect(page.getByTestId('episode-row').first()).toContainText('De val');
    expect(consoleErrors).toEqual([]);
  });

  test('the heatmap on the show page leads to the season', async ({ page }) => {
    await page.goto('/series/1');
    await page.getByTestId('heatmap').getByRole('button', { name: 'S2', exact: true }).click();
    await expect(page).toHaveURL('/series/1/seizoen/2');
    await page.getByRole('link', { name: 'S4', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Seizoen 4' })).toBeVisible();
  });

  test('Invullen rates episodes with thumbs and reactions in place', async ({ page, api }) => {
    await page.goto('/series/1/seizoen/2');
    await page.getByRole('button', { name: 'Invullen', exact: true }).click();
    const first = page.getByTestId('episode-row').first().getByTestId('episode-edit');
    await first.getByRole('button', { name: 'Goed' }).click();
    await expect(first.getByRole('button', { name: 'Goed' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await first.getByRole('button', { name: '🔥' }).click();
    await expect(first.getByRole('button', { name: '🔥' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.requestsTo('PUT', '/episodes/10201/opinion').at(-1)?.body).toEqual({ t: 1 });
    expect(
      api.requestsTo('PUT', `/episodes/10201/reactions/${encodeURIComponent('🔥')}`),
    ).toHaveLength(1);
  });

  test('an episode page: who saw it, comments and your own take', async ({ page, api }) => {
    await page.goto('/series/1/aflevering/10305');
    await expect(page.getByTestId('episode-title')).toHaveText('Laag water');
    await expect(page.getByTestId('episode-heat')).toContainText('Jij');
    await expect(page.getByTestId('episode-comment')).toContainText('Die cliffhanger');
    const mine = page.getByTestId('my-episode');
    await mine.getByRole('button', { name: 'Matig' }).click();
    await expect(mine.getByRole('button', { name: 'Matig' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await mine.getByRole('textbox', { name: 'Opmerking' }).fill('Mooi gefilmd.');
    await mine.getByRole('button', { name: 'Opslaan' }).click();
    await expect(
      page.getByTestId('episode-comment').filter({ hasText: 'Mooi gefilmd.' }),
    ).toBeVisible();
    expect(api.requestsTo('POST', '/titles/1/comments').at(-1)?.body).toMatchObject({
      bodyMd: 'Mooi gefilmd.',
      episode: 10305,
    });
    await page.getByRole('link', { name: 'Volgende aflevering' }).click();
    await expect(page).toHaveURL('/series/1/aflevering/10306');
  });

  test('an unseen episode hides its title until tapped', async ({ page, api }) => {
    const show = api.series.world[1];
    const me = show.viewers.find((v) => v.user.id === 1);
    if (me) me.seen = 0;
    const id = show.id * 10_000 + 101;
    await page.goto(`/series/${show.id}/aflevering/${id}`);
    await expect(page.getByTestId('episode-title')).toHaveText('S1E1');
    await page.getByRole('button', { name: 'Toch tonen' }).first().click();
    await expect(page.getByTestId('episode-title')).toHaveText('De val');
  });
});
