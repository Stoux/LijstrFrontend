import { expect, test } from './fixtures';
import { LONG_SHOW } from './series-fixture';

test.describe('series: networks, season reviews, releases, diary', () => {
  test('the list filters on network', async ({ page, api }) => {
    const target = api.series.world[0].networks[0];
    const name = api.series.snapshot.networks[target].name;
    const others = api.series.world.filter((s) => !s.networks.includes(target));
    await page.goto('/series');
    await page.getByRole('button', { name: 'Filters' }).click();
    await page
      .getByTestId('filters-panel')
      .getByRole('combobox', { name: 'Zender / dienst' })
      .selectOption({ label: name });
    await page.getByTestId('filters-panel').getByRole('button', { name: 'Klaar' }).click();
    // every row left is on that network: none of the other shows' titles shows up
    const titles = page.getByTestId('row-title').filter({ visible: true });
    await expect(titles.first()).toBeVisible();
    const shown = await titles.allTextContents();
    const otherTitles = new Set(others.map((s) => s.title));
    expect(shown.filter((t) => otherTitles.has(t.trim()))).toEqual([]);
  });

  test('a season review on Meningen opens its own thread', async ({ page, api }) => {
    const show = api.series.show(LONG_SHOW);
    const other = show?.viewers.find(
      (v) => v.user.id !== 1 && v.explicitSeasons[0] && v.seasonScores[0] != null,
    );
    if (!show || !other) throw new Error('fixture: someone rated S1 of the long show');
    await page.goto(`/series/${LONG_SHOW}`);
    const network = api.series.snapshot.networks[show.networks[0]].name;
    await expect(page.getByTestId('show-page')).toContainText(`${network} · `);
    await page
      .getByTestId('person-seasons')
      .filter({ visible: true })
      .getByRole('button', { name: /1 reactie/ })
      .first()
      .click();
    await expect
      .poll(() =>
        api.requests.some(
          (r) => r.path === `/titles/${LONG_SHOW}/comments` && r.query['season'] === '1',
        ),
      )
      .toBe(true);
    const box = page.getByRole('textbox', { name: 'Reageer op de review van S1' }).first();
    await box.fill('Eens, die finale!');
    await box.press('Control+Enter');
    await expect
      .poll(() => api.requestsTo('POST', `/titles/${LONG_SHOW}/comments`).at(-1)?.body)
      .toMatchObject({ season: 1, bodyMd: 'Eens, die finale!' });
  });

  test('the calendar shows a Wil zien release as a film', async ({ page }) => {
    await page.goto('/kalender');
    const release = page
      .getByTestId('calendar-item')
      .filter({ hasText: 'Film van je Wil zien komt uit' })
      .first();
    await expect(release.getByRole('link').first()).toHaveAttribute('href', '/film/3');
  });

  test('the profile diary has watched episodes', async ({ page }) => {
    await page.goto('/account');
    await page.getByRole('tab', { name: 'Dagboek' }).click();
    await expect(
      page.getByTestId('diary-item').filter({ hasText: '· S1E2' }).first(),
    ).toBeVisible();
  });
});
