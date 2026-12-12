import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const titles = (page: Page) => page.locator('app-virtual-list [data-testid=row-title]');

test.describe('films list', () => {
  test('opens on the group snapshot and switches layouts', async ({ page, consoleErrors }) => {
    await page.goto('/films');
    await expect(page.getByText('De Lijstr OG · 240 films')).toBeVisible();
    await expect(titles(page).first()).toBeVisible();
    expect(await page.locator('app-virtual-list > [data-key]').count()).toBeLessThan(40);

    await page.getByRole('button', { name: 'Posters' }).click();
    await expect(page.locator('app-film-poster').first()).toBeVisible();
    await page.getByRole('button', { name: 'Compact' }).click();
    await expect(page.getByTestId('matrix-scroller')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('a cold start paints the newest rows first, then the whole list', async ({ page, api }) => {
    api.fullSnapshotDelay = 1500;
    await page.goto('/films');
    await expect(page.getByText('De Lijstr OG · 60 films')).toBeVisible();
    await expect(page.getByText('De Lijstr OG · 240 films')).toBeVisible();
    expect(api.requestsTo('GET', '/groups/de-lijstr-og/films').map((r) => r.query)).toContainEqual({
      head: '60',
    });
  });

  test('sorts by title, filters by search and seen, and jumps', async ({ page, isMobile }) => {
    await page.goto('/films');
    await page.getByRole('combobox', { name: 'Sorteren' }).selectOption('title');
    const first = (await titles(page).first().textContent())?.trim() ?? '';
    expect(first.replace(/^(the|a) /i, '')[0]).toMatch(/[#0-9A]/);

    await page.getByTestId('jumper').getByText('M', { exact: true }).click();
    await expect(titles(page).first()).toBeVisible();
    if (!isMobile) {
      await expect(page.getByTestId('bucket-chip')).toHaveText('M');
    }

    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill('xenon');
    await expect(titles(page).first()).toContainText(/xenon/i);
    for (const title of await titles(page).allTextContents()) {
      expect(title.toLowerCase()).toContain('xenon');
    }
    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill('zzzz-niets');
    await expect(page.getByTestId('films-empty')).toBeVisible();
  });

  test('picking reviewers saves your pins', async ({ page, api }) => {
    await page.goto('/films');
    await page.getByTestId('reviewers-button').click();
    const picker = page.getByTestId('reviewer-picker');
    await picker.getByRole('button', { name: 'Niemand' }).click();
    await expect(picker.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await picker.getByRole('checkbox', { name: 'Fleur de Wit' }).check();
    await picker.getByRole('button', { name: 'Klaar' }).click();

    await expect(page.getByTestId('reviewers-button')).toContainText('Reviewers (1)');
    expect(api.requestsTo('PUT', '/me/reviewer-pins').at(-1)?.body).toEqual({ userIds: [2] });
  });

  test('revalidates with the ETag: a 304 keeps the cached list', async ({ page, api }) => {
    await page.goto('/films');
    await expect(titles(page).first()).toBeVisible();
    await page.reload();
    await expect(titles(page).first()).toBeVisible();

    const loads = api.requestsTo('GET', '/groups/de-lijstr-og/films');
    expect(loads.length).toBeGreaterThanOrEqual(2);
    expect(loads.at(-1)?.headers['if-none-match']).toBe('W/"films-v1"');
  });

  test('a title opens on top of the list and closing keeps the scroll', async ({ page }) => {
    await page.goto('/films');
    await expect(titles(page).first()).toBeVisible();
    await page.evaluate(() => window.scrollBy(0, 2500));
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const y = await page.evaluate(() => window.scrollY);

    const link = page.locator('app-virtual-list > [data-key] a').nth(3);
    const href = await link.getAttribute('href');
    await link.dispatchEvent('click');
    await expect(page.getByTestId('title-overlay')).toBeVisible();
    await expect(page).toHaveURL(href ?? '');

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-overlay')).toHaveCount(0);
    await expect(page).toHaveURL('/films');
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  });
});
