import { expect, test } from './fixtures';
import { LONG_SHOW } from './series-fixture';

const show = `/series/${LONG_SHOW}`;
/** Episode ids are `show × 10000 + season × 100 + episode`. */
const ep = (s: number, e: number) => LONG_SHOW * 10_000 + s * 100 + e;

test.describe('season and episode pages', () => {
  test('a season shows who thought what per episode and the reviews', async ({
    page,
    consoleErrors,
  }) => {
    await page.goto(`${show}/seizoen/3`);
    await expect(page.getByRole('heading', { name: 'Seizoen 3' })).toBeVisible();
    const heat = page.getByTestId('season-heat');
    await expect(heat.getByRole('link', { name: 'E1', exact: true })).toBeVisible();
    await expect(heat.getByText('IMDb')).toBeVisible();
    await expect(page.getByTestId('season-review').first()).toBeVisible();
    await expect(page.getByTestId('my-season')).toContainText('gezien');
    await expect(page.getByTestId('episode-row').first()).toContainText('De val');
    expect(consoleErrors).toEqual([]);
  });

  test('episode notes: a line per episode and an Afleveringen tab per person', async ({ page }) => {
    await page.goto(`${show}/seizoen/3`);
    const note = page.getByTestId('episode-note').first();
    await expect(note).toBeVisible();
    await expect(note).toContainText(':');

    // someone with notes: their card switches to the episodes
    const card = page
      .getByTestId('season-review')
      .filter({ has: page.getByTestId('opinion-eps-tab').and(page.locator(':enabled')) })
      .first();
    const tab = card.getByTestId('opinion-eps-tab');
    if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(card.getByTestId('opinion-notes').locator('li').first()).toContainText('E');
  });

  test('the heatmap on the show page leads to the season', async ({ page }) => {
    await page.goto(show);
    await page.getByTestId('heatmap').getByRole('button', { name: 'S2', exact: true }).click();
    await expect(page).toHaveURL(`${show}/seizoen/2`);
    await page.getByRole('link', { name: 'S4', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Seizoen 4' })).toBeVisible();
  });

  test('TMDB scores sit next to IMDb on a season and an episode', async ({ page }) => {
    await page.goto(`${show}/seizoen/1`);
    await expect(page.getByTestId('season-extern')).toContainText('TMDB');
    await page.goto(`${show}/aflevering/${ep(1, 1)}`);
    await expect(page.getByTestId('episode-tmdb')).toHaveText(/^TMDB \d\.\d$/);
  });

  test('Invullen rates episodes with thumbs and reactions in place', async ({ page, api }) => {
    const long = api.series.show(LONG_SHOW);
    if (long) long.mineEps = new Map([[ep(2, 1), { s: null, t: null, reactions: [] }]]);
    await page.goto(`${show}/seizoen/2`);
    await page.getByRole('button', { name: 'Invullen', exact: true }).click();
    const first = page.getByTestId('episode-row').first().getByTestId('episode-edit');
    await first.getByRole('button', { name: 'Goed' }).click();
    await expect(first.getByRole('button', { name: 'Goed' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await first.getByRole('button', { name: '🔥' }).click();
    await expect(first.getByRole('button', { name: '🔥' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.requestsTo('PUT', `/episodes/${ep(2, 1)}/opinion`).at(-1)?.body).toEqual({ t: 1 });
    expect(
      api.requestsTo('PUT', `/episodes/${ep(2, 1)}/reactions/${encodeURIComponent('🔥')}`),
    ).toHaveLength(1);

    await first.getByRole('button', { name: 'Cijfer voor E1' }).click();
    const editor = page.getByTestId('episode-score');
    await editor.getByRole('button', { name: '+1' }).click();
    await expect(editor.getByTestId('score-value')).toHaveText('8.0');
    await editor.getByRole('button', { name: 'Opslaan' }).click();
    await expect(first.getByRole('button', { name: 'Cijfer voor E1' })).toHaveText('8.0');
    expect(api.requestsTo('PUT', `/episodes/${ep(2, 1)}/opinion`).at(-1)?.body).toEqual({ s: 8 });
  });

  test('your season: Beoordelen saves an own season score', async ({ page, api }) => {
    await page.goto(`${show}/seizoen/2`);
    const card = page.getByTestId('my-season');
    await card.getByRole('button', { name: /Beoordelen|Cijfer wijzigen/ }).click();
    const rate = page.getByTestId('season-rate');
    const shown = rate.getByTestId('score-value');
    const start = (await shown.textContent()) ?? '';
    await rate.getByRole('button', { name: '+.1' }).click();
    await expect(shown).not.toHaveText(start);
    const value = Number(await shown.textContent());
    await rate.getByRole('button', { name: 'Opslaan' }).click();
    await expect(rate).toHaveCount(0);
    expect(api.requestsTo('POST', `/shows/${LONG_SHOW}/log`).at(-1)?.body).toMatchObject({
      rating: { s: value },
      season: 2,
    });
  });

  test('an episode page: who saw it, comments and your own take', async ({ page, api }) => {
    await page.goto(`${show}/aflevering/${ep(3, 5)}`);
    await expect(page.getByTestId('episode-title')).toHaveText('Laag water');
    await expect(page.getByTestId('episode-heat')).toContainText('Jij');
    const talk = page.getByTestId('episode-comments');
    await expect(talk.getByTestId('comment')).toContainText('Die cliffhanger');
    const mine = page.getByTestId('my-episode');
    await mine.getByRole('button', { name: 'Matig' }).click();
    await expect(mine.getByRole('button', { name: 'Matig' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const shown = mine.getByTestId('score-value');
    const start = (await shown.textContent()) ?? '';
    await mine.getByRole('button', { name: '−.1' }).click();
    await expect(shown).not.toHaveText(start);
    const picked = Number(await shown.textContent());
    await mine.getByRole('button', { name: 'Cijfer opslaan' }).click();
    await expect
      .poll(() => api.requestsTo('PUT', `/episodes/${ep(3, 5)}/opinion`).at(-1)?.body)
      .toEqual({ s: picked });

    await talk.getByTestId('composer-input').fill('Mooi gefilmd.');
    await talk.getByRole('button', { name: 'Plaatsen' }).click();
    await expect(talk.getByTestId('comment').filter({ hasText: 'Mooi gefilmd.' })).toBeVisible();
    expect(api.requestsTo('POST', `/titles/${LONG_SHOW}/comments`).at(-1)?.body).toMatchObject({
      bodyMd: 'Mooi gefilmd.',
      episodeId: ep(3, 5),
    });
    await page.getByRole('link', { name: 'Volgende aflevering' }).click();
    await expect(page).toHaveURL(`${show}/aflevering/${ep(3, 6)}`);
  });

  test('an unseen episode hides its title until tapped', async ({ page, api }) => {
    const other = api.series.world[1];
    const me = other.viewers.find((v) => v.user.id === 1);
    if (me) me.seen = 0;
    const id = other.id * 10_000 + 101;
    await page.goto(`/series/${other.id}/aflevering/${id}`);
    await expect(page.getByTestId('episode-title')).toHaveText('S1E1');
    await page.getByRole('button', { name: 'Toch tonen' }).first().click();
    await expect(page.getByTestId('episode-title')).toHaveText('De val');
  });
});
