import { expect, test } from './fixtures';

test.describe('profile, series', () => {
  test('tiles, now watching and every started show', async ({ page, api }) => {
    const started = api.series.world.filter((s) =>
      s.viewers.some((v) => v.user.id === 1 && v.seen > 0),
    );
    await page.goto('/account');
    const part = page.getByTestId('profile-shows');
    await expect(part.getByRole('heading', { name: 'Series' })).toBeVisible();
    await expect(page.getByTestId('profile-show')).toHaveCount(Math.min(60, started.length));
    await expect(part).toContainText('Afleveringen');

    await page.getByTestId('profile-show').first().click();
    await expect(page).toHaveURL(/\/series\/\d+$/);
  });

  test("someone else's profile asks for their shows", async ({ page, api }) => {
    const other = api.series.people[1];
    await page.goto(`/profiel/${other.username}`);
    await expect(page.getByTestId('profile-shows')).toBeVisible();
    expect(api.requests.some((r) => r.path === `/users/${other.username}/shows`)).toBe(true);
  });
});
