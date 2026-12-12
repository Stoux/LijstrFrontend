import { expect, test } from './fixtures';

test('personal stats follow the period and type switch, in the URL', async ({ page, api }) => {
  await page.goto('/stats');
  await expect(page.getByRole('heading', { name: 'Jouw stats' })).toBeVisible();
  const kpis = page.getByTestId('stats-kpis');
  await expect(kpis).toContainText('Films48');
  await expect(page.getByText('Afgelopen 12 maanden')).toBeVisible();
  await expect(page.getByTestId('stats-bar')).toHaveCount(12);

  await page.getByTestId('stats-period').getByRole('button', { name: 'Alles' }).click();
  await expect(page).toHaveURL(/periode=alles/);
  await expect(kpis).toContainText('Films288');
  await expect(page.getByRole('heading', { name: 'Kijktijd per jaar' })).toBeVisible();
  await expect(page.getByTestId('stats-bar')).toHaveCount(8);

  await page.getByTestId('stats-type').getByRole('button', { name: 'Series' }).click();
  await expect(page).toHaveURL(/periode=alles&type=series|type=series&periode=alles/);
  await expect(kpis).toContainText('Series');
  await expect(kpis).toContainText('Afleveringen1.260');
  await expect(page.getByTestId('stats-records')).toContainText('Grootste binge');
  await expect(page.getByTestId('stats-records')).not.toContainText('Vaakst herkeken');

  await page.getByTestId('stats-type').getByRole('button', { name: 'Films' }).click();
  await expect(kpis).toContainText('Herkeken');
  await expect(page.getByTestId('stats-records')).toContainText('Vaakst herkeken');
  expect(api.requestsTo('GET', '/me/stats').map((r) => r.query)).toContainEqual({
    period: 'all',
    type: 'movie',
  });

  // reload keeps the switches
  await page.reload();
  await expect(
    page.getByTestId('stats-type').getByRole('button', { name: 'Films' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('blocks expand, and hovering a bar reads it out', async ({ page, isMobile }) => {
  await page.goto('/stats');
  const watch = page.getByTestId('stats-watchtime');
  await expect(watch.getByTestId('stats-watchtime-table')).toHaveCount(0);
  await watch.getByRole('button', { name: 'Meer of minder tonen' }).click();
  await expect(watch.getByTestId('stats-watchtime-table')).toBeVisible();
  await expect(watch.getByTestId('stats-watchtime-table')).toContainText('jan 2026');

  const genres = page.getByTestId('stats-genres');
  await expect(genres.getByText('Horror')).toHaveCount(0);
  await genres.getByRole('button', { name: 'Meer of minder tonen' }).click();
  await expect(genres.getByText('Horror')).toBeVisible();

  if (!isMobile) {
    await page.getByTestId('stats-bar').first().hover();
    await expect(page.getByTestId('stats-tip')).toContainText('jan 2026: 2 films');
  }
  await expect(page.getByTestId('stats-where')).toContainText('Thuisserver');
});

test('group stats: strictest and kindest, overlap, who watches the most', async ({ page }) => {
  await page.goto('/stats');
  await page.getByRole('link', { name: 'Groep', exact: true }).click();
  await expect(page).toHaveURL('/stats/groep');
  await expect(page.getByRole('heading', { name: 'Groepsstats' })).toBeVisible();
  // Lotte has 12 scores, too few to be the kindest
  await expect(page.getByTestId('stats-strict')).toContainText(
    'Joris Bakker is het strengst (6.2), Fleur de Wit het mildst (7.9).',
  );
  await expect(page.getByTestId('stats-overlap')).toContainText('79');
  await expect(page.getByTestId('stats-watchers')).toContainText('612');

  await page.getByTestId('stats-type').getByRole('button', { name: 'Films' }).click();
  await expect(page.getByTestId('stats-watchers')).toHaveCount(0);
  await expect(page.getByTestId('stats-divisive')).toContainText('Salt Dunes');
});
