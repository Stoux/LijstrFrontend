import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const titles = (page: Page) => page.locator('app-virtual-list [data-testid=row-title]');

test.describe('series list', () => {
  test('opens on the group snapshot with season bars and positions', async ({
    page,
    consoleErrors,
  }) => {
    await page.goto('/series');
    await expect(page.getByText('De Lijstr OG · 220 series')).toBeVisible();
    await expect(titles(page).first()).toBeVisible();
    expect(await page.locator('app-virtual-list > [data-key]').count()).toBeLessThan(40);
    await expect(page.locator('app-season-bar').first()).toBeVisible();
    await expect(
      page
        .getByTestId('member-cell')
        .filter({ hasText: /S\d+E\d+|✓/ })
        .first(),
    ).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('sorts, filters on your progress and searches', async ({ page, isMobile }) => {
    await page.goto('/series');
    await page.getByRole('combobox', { name: 'Sorteren' }).selectOption('title');
    const first = (await titles(page).first().textContent())?.trim() ?? '';
    expect(first.replace(/^(the|de|het) /i, '')[0]).toBe('A');

    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill('lantern precinct');
    await expect(titles(page)).toHaveCount(1);
    await expect(titles(page).first()).toHaveText('Lantern Precinct');

    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill('');
    if (!isMobile) {
      await page.getByTestId('series-toolbar').getByRole('button', { name: 'Uitgekeken' }).click();
    }
    await page.getByRole('button', { name: 'Filters' }).click();
    if (isMobile) {
      await page.getByTestId('filters-panel').getByRole('button', { name: 'Uitgekeken' }).click();
    }
    await page.getByTestId('filters-panel').getByLabel('Loopt nog').check();
    await page.getByTestId('filters-panel').getByRole('button', { name: 'Klaar' }).click();
    await expect(titles(page).first()).toBeVisible();
    const before = await titles(page).count();
    expect(before).toBeGreaterThan(0);

    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill('zzzz-niets');
    await expect(page.getByTestId('series-empty')).toBeVisible();
  });

  test('revalidates with the ETag: a 304 keeps the cached list', async ({ page, api }) => {
    await page.goto('/series');
    await expect(titles(page).first()).toBeVisible();
    await page.reload();
    await expect(titles(page).first()).toBeVisible();
    const loads = api.requestsTo('GET', '/groups/de-lijstr-og/shows');
    expect(loads.at(-1)?.headers['if-none-match']).toBe('W/"shows-v1"');
  });

  test('a show opens on top of the list and closing keeps the scroll', async ({ page }) => {
    await page.goto('/series');
    await expect(titles(page).first()).toBeVisible();
    await page.evaluate(() => window.scrollBy(0, 2000));
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const y = await page.evaluate(() => window.scrollY);

    const link = page.locator('app-virtual-list > [data-key] a').nth(3);
    await link.dispatchEvent('click');
    await expect(page.getByTestId('show-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('show-overlay')).toHaveCount(0);
    await expect(page).toHaveURL('/series');
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  });
});
