import { expect, test } from './fixtures';

test.describe('person', () => {
  test('shows what is on our list, then the rest to add', async ({ page, api, isMobile }) => {
    const directed = api.films.rows.filter((r) => r.people.includes(1001)).slice(0, 5);
    await page.goto('/film/' + directed[0].id);
    if (isMobile) {
      // the title's "Over" lives in the Info tab on a phone
      await page.getByRole('tab', { name: 'Info' }).click();
    }
    await page.getByRole('link', { name: 'Ada Regisseur' }).first().click();

    await expect(page).toHaveURL('/persoon/1001');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ada Regisseur');
    await expect(page.getByText('Regisseur', { exact: true })).toBeVisible();
    // films and the one series
    await expect(page.getByTestId('person-ours')).toHaveText(
      `${directed.length + 1} op onze lijst`,
    );
    const credits = page.getByTestId('person-credit');
    await expect(credits).toHaveCount(directed.length + 1);
    await expect(credits.filter({ hasText: directed[0].title })).toContainText('Regie, Scenario');
    await page.getByTestId('person-kind-films').click();
    await expect(credits).toHaveCount(directed.length);
    await page.getByTestId('person-kind-series').click();
    await expect(credits).toHaveCount(1);
    await expect(credits.first()).toContainText('Serie');
    await expect(page.getByTestId('person-rest')).toHaveCount(0);
    await page.getByTestId('person-kind-films').click();

    const rest = page.getByTestId('person-rest').getByTestId('hit-card');
    await expect(rest).toHaveCount(2);
    await rest
      .filter({ hasText: 'Paper Lantern' })
      .getByRole('button', { name: 'Op de lijst van De Lijstr OG zetten' })
      .click();
    await expect(page.getByTestId('person-credit')).toHaveCount(directed.length + 1);
  });

  test('your reviewers’ scores per row, and the films list filtered on this person', async ({
    page,
    api,
    isMobile,
  }) => {
    test.skip(isMobile, 'the member chips are desktop only');
    const other = api.films.rows.find((r) => !r.people.includes(1001))!;
    await page.goto('/persoon/1001');
    await expect(page.getByTestId('person-members').first()).toBeVisible();

    await page.getByTestId('person-filter').click();
    await expect(page).toHaveURL('/films');
    await page.getByRole('button', { name: 'Filters' }).click();
    await expect(page.getByTestId('filters-panel')).toContainText('Ada Regisseur');
    await page.keyboard.press('Escape');
    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill(other.title);
    await expect(page.getByText(other.title, { exact: true })).toHaveCount(0);
  });

  test('explains when TMDB is off', async ({ page, api }) => {
    api.tmdbOff = true;
    await page.goto('/persoon/1001');
    await expect(page.getByTestId('person-off')).toHaveText(
      'Personen staan uit: TMDB is niet gekoppeld.',
    );
  });
});
