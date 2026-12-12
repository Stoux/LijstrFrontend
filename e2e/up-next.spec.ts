import { expect, test } from './fixtures';

test.describe('Up next on the dashboard', () => {
  test('checks in the next episode from the card and moves on', async ({ page, api }) => {
    await page.goto('/');
    const card = page.getByTestId('up-next-card').first();
    await expect(card).toBeVisible();
    const button = card.getByRole('button', { name: /gezien$/ });
    const before = (await button.textContent())?.trim() ?? '';
    await button.click();
    await expect(page.getByTestId('checkin-sheet')).toBeVisible();
    await page.getByTestId('checkin-done').click();
    await expect(page.getByTestId('up-next-card').first().getByRole('button')).not.toHaveText(
      before,
    );
    expect(api.requests.some((r) => r.method === 'POST' && r.path.endsWith('/checkin'))).toBe(true);
  });

  test('a running rewatch shows as ↻ rewatch and checks in on the run', async ({ page, api }) => {
    const show = api.series.world.find((s) => s.viewers.some((v) => v.user.id === 1 && v.seen > 0));
    if (show) show.run = 2;
    await page.goto('/');
    const rewatch = page.getByTestId('up-next-card').filter({ hasText: '↻ rewatch' });
    await expect(rewatch).toHaveCount(1);
    await rewatch.getByRole('button').click();
    await expect(page.getByTestId('checkin-sheet')).toContainText('(rewatch)');
    const call = api.requests
      .filter((r) => r.method === 'POST' && r.path.endsWith('/checkin'))
      .at(-1);
    expect(call?.body).toEqual({ run: true });
  });
});
