import { expect, test } from './fixtures';

test.describe('search', () => {
  test('adds a TMDB result to the group list in two steps', async ({ page, api }) => {
    await page.goto('/zoeken');
    await page.getByRole('searchbox', { name: 'Zoeken' }).fill('paper');
    await expect(page).toHaveURL('/zoeken?q=paper');

    const tmdb = page.getByTestId('tmdb-hits');
    const row = tmdb.getByTestId('hit-row').filter({ hasText: 'Paper Lantern' });
    await expect(row).toContainText('Nog niet op Lijstr');
    await row.getByRole('button', { name: 'Op de lijst van De Lijstr OG zetten' }).click();

    await expect(row.getByTestId('on-list')).toHaveText('Op De Lijstr OG');
    await expect(page.getByText('Op de lijst van De Lijstr OG gezet')).toBeVisible();
    expect(api.requestsTo('POST', '/titles/ensure').at(-1)?.body).toEqual({
      kind: 'movie',
      tmdbId: 9001,
    });
    expect(api.requestsTo('POST', '/groups/de-lijstr-og/titles/59001')).toHaveLength(1);
  });

  test('opens a TMDB result after pulling it in', async ({ page }) => {
    await page.goto('/zoeken?q=orbit');
    await page
      .getByTestId('hit-row')
      .filter({ hasText: 'The Quiet Orbit' })
      .getByRole('button')
      .first()
      .click();
    await expect(page).toHaveURL('/film/59004');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Quiet Orbit');
  });

  test('our own results show the group list and toggle Wil zien', async ({ page, api }) => {
    const film = api.films.rows.find((r) => !r.ops.some((o) => o.u === 1))!;
    await page.goto(`/zoeken?q=${encodeURIComponent(film.title)}`);
    const row = page
      .getByTestId('local-hits')
      .getByTestId('hit-row')
      .filter({ hasText: film.title })
      .first();
    await expect(row.getByTestId('on-list')).toBeVisible();
    await row.getByRole('button', { name: 'Wil zien' }).click();
    await expect(row.getByRole('button', { name: 'Wil zien' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(api.requestsTo('PUT', `/titles/${film.id}/state`).at(-1)?.body).toEqual({ w: true });
  });

  test('says when nothing matches', async ({ page }) => {
    await page.goto('/zoeken?q=zzqq');
    await expect(page.getByTestId('no-hits')).toContainText('Niets gevonden voor "zzqq"');
  });
});

test.describe('discover', () => {
  test('shows shelves, opens one as a grid and adds from a card', async ({ page, api }) => {
    await page.goto('/ontdek');
    const trending = page.getByTestId('shelf-trending');
    await expect(trending.getByTestId('hit-card')).toHaveCount(12);
    await trending.getByRole('link', { name: 'Alles (16)' }).click();

    await expect(page).toHaveURL('/ontdek?shelf=trending');
    const grid = page.getByTestId('shelf-grid');
    await expect(grid.getByTestId('hit-card')).toHaveCount(16);
    const card = grid.getByTestId('hit-card').filter({ hasText: 'Lantern Bay' });
    await card.getByRole('button', { name: 'Op de lijst van De Lijstr OG zetten' }).click();
    // shown at once (optimistic); the ensure + POST land a moment later
    await expect(card).toContainText('Op de lijst');
    await expect
      .poll(() => api.requestsTo('POST', '/groups/de-lijstr-og/titles/59003').length)
      .toBe(1);
  });

  test('explains when TMDB is off, the group shelves stay', async ({ page, api }) => {
    api.tmdbOff = true;
    await page.goto('/ontdek');
    await expect(page.getByRole('alert')).toHaveText(
      'TMDB is niet gekoppeld: trending en de rest staan uit.',
    );
    await expect(page.getByTestId('shelf-reviewers')).toBeVisible();
  });

  test('group shelves: reviewers’ favourites, what the group watches, Films / Series', async ({
    page,
  }) => {
    await page.goto('/ontdek');
    const top = page.getByTestId('shelf-reviewers');
    await expect(top.getByTestId('hit-score').first()).toBeVisible();
    const watching = page.getByTestId('shelf-group');
    await expect(watching.getByTestId('hit-card').first()).toContainText('kijken nu');

    // Series: no film shelves from TMDB, series only
    await page.getByTestId('kind-series').click();
    await expect(page).toHaveURL('/ontdek?soort=series');
    await expect(page.getByTestId('shelf-trending')).toHaveCount(0);
    await expect(page.getByTestId('shelf-group')).toBeVisible();
    // Films: no "Je groep kijkt nu" (series only)
    await page.getByTestId('kind-films').click();
    await expect(page.getByTestId('shelf-group')).toHaveCount(0);
    await expect(page.getByTestId('shelf-trending')).toBeVisible();
  });

  test('Nieuw op NL-diensten says where, also with TMDB off', async ({ page, api }) => {
    api.tmdbOff = true;
    const [film] = api.films.rows;
    api.newOnProviders = [
      {
        id: film.id,
        kind: 'movie',
        title: film.title,
        year: film.year,
        poster: null,
        onGroupLists: [1],
        newOn: { id: 8, name: 'Netflix' },
      },
    ];
    await page.goto('/ontdek');
    const shelf = page.getByTestId('shelf-providers');
    await expect(shelf).toContainText('Nieuw op NL-diensten');
    await expect(shelf.getByTestId('hit-card')).toHaveCount(1);
    await expect(shelf.getByTestId('hit-card')).toContainText('Nu op Netflix');
  });
});
