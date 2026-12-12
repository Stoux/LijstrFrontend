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
});
