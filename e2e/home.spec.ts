import { outstandingOf } from './film-fixture';
import { expect, test } from './fixtures';

test.describe('home, films', () => {
  test('the behind banner leads into Eén voor één', async ({ page }) => {
    await page.goto('/');
    const banner = page.getByTestId('behind-banner');
    await expect(banner).toContainText('films achter');
    await banner.getByRole('link', { name: 'Eén voor één' }).click();
    await expect(page).toHaveURL('/openstaand?focus=1');
    await expect(page.getByTestId('focus-mode')).toBeVisible();
  });

  test('Te doen rows open the right Openstaand bucket', async ({ page, api }) => {
    const open = outstandingOf(api.films, 1);
    await page.goto('/');
    await expect(page.getByTestId('todo-todo')).toContainText(String(open.todo.length));
    await page.getByTestId('todo-noScore').click();
    await expect(page).toHaveURL('/openstaand?tab=cijfer');
    await expect(page.getByTestId('bucket-noScore')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('open-row')).toHaveCount(open.noScore.length);
  });

  test('Samen kijken: what you and others want and none of you saw', async ({ page, api }) => {
    // the fixture's want flags: Robin (1) plus at least one other, nobody of them saw it
    const shared = api.films.rows.filter((r) => {
      const wanters = r.ops.filter((o) => o.w);
      return (
        wanters.some((o) => o.u === 1) && wanters.length > 1 && !wanters.some((o) => o.a === 'yes')
      );
    });
    test.skip(!shared.length, 'the fixture has no shared wants');
    await page.goto('/');
    const block = page.getByTestId('home-together');
    await expect(block.locator('a[href^="/film/"]')).toHaveCount(Math.min(4, shared.length));
    await expect(page.getByTestId('home-together-who')).toHaveText(
      /^\s*Jij(,| en) .+ willen deze zien\s*$/,
    );
    await block.getByRole('link', { name: 'Openen' }).click();
    await expect(page).toHaveURL('/samen-kijken');
  });
});
