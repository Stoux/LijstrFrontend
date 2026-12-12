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
    await expect(page.getByTestId('person-ours')).toHaveText(`${directed.length} op onze lijst`);
    const credits = page.getByTestId('person-credit');
    await expect(credits).toHaveCount(directed.length);
    await expect(credits.filter({ hasText: directed[0].title })).toContainText('Regie, Scenario');

    const rest = page.getByTestId('person-rest').getByTestId('hit-card');
    await expect(rest).toHaveCount(2);
    await rest
      .filter({ hasText: 'Paper Lantern' })
      .getByRole('button', { name: 'Op de lijst van De Lijstr OG zetten' })
      .click();
    await expect(page.getByTestId('person-credit')).toHaveCount(directed.length + 1);
  });

  test('explains when TMDB is off', async ({ page, api }) => {
    api.tmdbOff = true;
    await page.goto('/persoon/1001');
    await expect(page.getByTestId('person-off')).toHaveText(
      'Personen staan uit: TMDB is niet gekoppeld.',
    );
  });
});
