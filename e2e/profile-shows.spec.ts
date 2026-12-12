import { expect, test } from './fixtures';

test.describe('profile, films and series', () => {
  test('Alles mixes series into the grid, Series shows only them', async ({ page, api }) => {
    const started = api.series.world.filter((s) =>
      s.viewers.some((v) => v.user.id === 1 && v.seen > 0),
    );
    await page.goto('/account');
    const type = page.getByRole('group', { name: 'Soort' });
    await expect(type.getByRole('button', { name: 'Alles' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('profile-tiles')).toContainText('Afleveringen');
    await expect(page.getByTestId('profile-watching').first()).toBeVisible();
    await expect(page.getByTestId('profile-show').first()).toBeVisible();
    await expect(page.getByTestId('profile-title').first()).toBeVisible();

    await type.getByRole('button', { name: 'Series' }).click();
    await expect(page.getByTestId('profile-title')).toHaveCount(0);
    await expect(page.getByTestId('profile-show')).toHaveCount(Math.min(60, started.length));
    await expect(page.getByTestId('profile-tiles')).toContainText('Uitgekeken');

    await page.getByTestId('profile-show').first().click();
    await expect(page).toHaveURL(/\/series\/\d+$/);
  });

  test("someone else's profile asks for their shows", async ({ page, api }) => {
    const other = api.series.people[1];
    await page.goto(`/profiel/${other.username}`);
    await expect(page.getByTestId('profile-tiles')).toBeVisible();
    expect(api.requests.some((r) => r.path === `/users/${other.username}/shows`)).toBe(true);
  });
});
