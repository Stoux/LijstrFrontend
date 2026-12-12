import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

interface Visible {
  key: string;
  index: number;
  top: number;
  title: string;
}

/** The row right under the sticky bars, read from the DOM. */
function firstVisible(page: Page): Promise<Visible> {
  return page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('app-vlist-spike-page');
    const sticky = Number(host?.dataset['stickyTop'] ?? 0);
    let best: Visible | undefined;
    for (const row of document.querySelectorAll<HTMLElement>('app-virtual-list > [data-key]')) {
      const rect = row.getBoundingClientRect();
      // a pixel of slack: scroll positions are whole (device) pixels
      if (rect.bottom > sticky + 1 && (!best || rect.top < best.top)) {
        best = {
          key: row.dataset['key'] ?? '',
          index: Number(row.dataset['index']),
          top: rect.top,
          title: row.querySelector('[data-testid=row-title]')?.textContent?.trim() ?? '',
        };
      }
    }
    if (!best) {
      throw new Error('no rows rendered');
    }
    return best;
  });
}

/** Scroll, then give the list two frames to render the new range. */
async function scrollBy(page: Page, y: number): Promise<void> {
  await page.evaluate((dy) => window.scrollBy(0, dy), y);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

const headIn = (page: Page) =>
  expect(page.locator('app-virtual-list > [data-index="0"] [data-testid=row-title]')).toBeVisible();

const stickyTop = (page: Page) =>
  page
    .locator('app-vlist-spike-page')
    .evaluate((el) => Number((el as HTMLElement).dataset['stickyTop']));

const fullListIn = (page: Page) =>
  expect(page.getByTestId('vlist-count')).toHaveText('1917 titles', { timeout: 10_000 });

test('renders only a window of the 1,917 titles and reaches the end', async ({
  page,
  consoleErrors,
}) => {
  await page.goto('/dev/lijst?fullDelay=100');
  await fullListIn(page);

  const rows = page.locator('app-virtual-list > [data-key]');
  expect(await rows.count()).toBeLessThan(40);
  expect(await page.evaluate(() => document.getElementsByTagName('*').length)).toBeLessThan(3000);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('app-virtual-list > [data-index="1916"]')).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test('jumps exactly to the start of a bucket', async ({ page }) => {
  await page.goto('/dev/lijst?fullDelay=100');
  await fullListIn(page);
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('title');

  await page.getByTestId('jumper').getByText('M', { exact: true }).click();

  await expect(page.getByTestId('bucket-chip')).toHaveText('M');
  const row = await firstVisible(page);
  expect(row.top).toBeCloseTo(await stickyTop(page), 0);
  expect(row.title.replace(/^(the|a) /i, '')).toMatch(/^M/);
  // the first M: the row above it is still an L
  const above = await page
    .locator(`app-virtual-list > [data-index="${row.index - 1}"] [data-testid=row-title]`)
    .textContent();
  expect(above?.trim().replace(/^(the|a) /i, '')).toMatch(/^L/);
});

test('swaps the full list in behind the head without moving a row', async ({ page }) => {
  await page.goto('/dev/lijst?fullDelay=2500');
  await headIn(page);
  await scrollBy(page, 1200);
  const before = await firstVisible(page);
  expect(before.key).not.toMatch(/^s/);
  await expect(page.getByTestId('vlist-count')).toHaveText('Loading the full list…');

  await fullListIn(page);
  await page.evaluate(() => new Promise(requestAnimationFrame));

  const after = await firstVisible(page);
  expect(after.key).toBe(before.key);
  expect(after.top).toBe(before.top);
});

// mobile cards change height on the swap (estimate → real); desktop rows are constant
test('keeps a placeholder row in place when the real heights arrive', async ({ page }) => {
  await page.goto('/dev/lijst?fullDelay=2500');
  await headIn(page);
  // past the 60-row head, into the placeholders
  await scrollBy(page, 9000);
  await expect(page.getByTestId('skeleton-row').first()).toBeVisible();
  const before = await firstVisible(page);
  expect(before.key).toMatch(/^s/);

  await fullListIn(page);
  await page.evaluate(() => new Promise(requestAnimationFrame));

  const after = await firstVisible(page);
  expect(after.index).toBe(before.index);
  expect(Math.abs(after.top - before.top)).toBeLessThan(1);
});

for (const layout of ['hybrid', 'grid', 'matrix']) {
  test(`${layout}: comes back to the same row after opening a title`, async ({ page }) => {
    await page.goto(`/dev/lijst?layout=${layout}&fullDelay=100`);
    await fullListIn(page);
    await scrollBy(page, 6000);
    const before = await firstVisible(page);

    // a dispatched click: Playwright's own would scroll the link into view first
    await page
      .locator(`app-virtual-list > [data-key="${before.key}"] a`)
      .first()
      .dispatchEvent('click');
    await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await expect(page.locator(`app-virtual-list > [data-key="${before.key}"]`)).toBeVisible();
    const after = await firstVisible(page);
    expect(after.key).toBe(before.key);
    expect(Math.abs(after.top - before.top)).toBeLessThan(1);
  });
}

test('poster grid: rows are chunks of the column count', async ({ page, isMobile }) => {
  await page.goto('/dev/lijst?layout=grid&fullDelay=100');
  await fullListIn(page);

  const firstRow = page.locator('app-virtual-list > [data-index="0"] app-spike-poster');
  await expect(firstRow).toHaveCount(isMobile ? 3 : 8);

  await page.getByTestId('jumper').getByText('Old', { exact: true }).click();
  await expect(page.getByTestId('bucket-chip')).toHaveText('Older');
});

test('matrix: the sticky header follows the sideways scroll', async ({ page }) => {
  await page.goto('/dev/lijst?layout=matrix&fullDelay=100');
  await fullListIn(page);

  await page.getByTestId('matrix-scroller').evaluate((el) => (el.scrollLeft = 300));
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );

  const [head, body] = await Promise.all([
    page.locator('app-vlist-spike-page .w-max > :nth-child(2)').boundingBox(),
    page
      .locator('app-virtual-list > [data-index="0"] [data-testid=matrix-cell]')
      .first()
      .boundingBox(),
  ]);
  expect(Math.abs((head?.x ?? 0) - (body?.x ?? -99))).toBeLessThan(1);
});

test('an expanded card is measured, the rows below move with it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dev/lijst?fullDelay=100');
  await fullListIn(page);
  const row = (i: number) => page.locator(`app-virtual-list > [data-index="${i}"]`);
  const box = async (i: number) => (await row(i).boundingBox())!;
  const before = await box(1);

  await row(1).getByRole('button', { name: 'Expand' }).click();
  await expect(row(1).getByTestId('row-expansion')).toBeVisible();
  await expect.poll(async () => (await box(1)).height).toBeGreaterThan(before.height);
  const expanded = await box(1);
  expect(expanded.y).toBe(before.y);
  await expect.poll(async () => (await box(2)).y).toBeCloseTo(expanded.y + expanded.height, 0);

  await row(1).getByRole('button', { name: 'Expand' }).click();
  await expect.poll(async () => (await box(2)).y).toBeCloseTo(before.y + before.height, 0);
});
