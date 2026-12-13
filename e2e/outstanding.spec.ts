import type { Page } from '@playwright/test';
import type { LogRequest } from '../src/app/core/api/models';
import { outstandingOf } from './film-fixture';
import { expect, test } from './fixtures';

const rows = (page: Page) => page.getByTestId('open-row');

test.describe('Openstaand', () => {
  test('answers a title in place and undoes it', async ({ page, api }) => {
    const total = outstandingOf(api.films, 1).todo.length;
    const notSeen = outstandingOf(api.films, 1).notSeen.length;
    await page.goto('/openstaand');
    await expect(page.getByTestId('bucket-todo')).toContainText(String(total));
    const first = rows(page).first();
    const title = (await first.locator('.font-semibold').first().textContent())?.trim() ?? '';

    await first.getByRole('button', { name: 'Niet gezien' }).click();
    await expect(rows(page).filter({ hasText: title })).toHaveCount(0);
    await expect(page.getByTestId('bucket-todo')).toContainText(String(total - 1));
    const id = api.films.rows.find((r) => r.title === title)!.id;
    expect(api.requestsTo('PUT', `/titles/${id}/state`).at(-1)?.body).toEqual({ a: 'no' });
    // answered "niet gezien": it moves to that bucket, live
    await expect(page.getByTestId('bucket-notSeen')).toHaveText(
      new RegExp(`Niet gezien\\s*${notSeen + 1}$`),
    );

    await page.getByRole('button', { name: 'Ongedaan maken' }).click();
    await expect(rows(page).filter({ hasText: title })).toHaveCount(1);
    await expect(page.getByTestId('bucket-todo')).toContainText(String(total));
  });

  test('"Nog een cijfer": give one or leave it', async ({ page, api }) => {
    await page.goto('/openstaand');
    await page.getByTestId('bucket-noScore').click();
    const before = outstandingOf(api.films, 1).noScore.length;
    expect(before).toBeGreaterThan(1);
    await expect(rows(page)).toHaveCount(before);

    await rows(page).first().getByRole('button', { name: 'Laat maar' }).click();
    await expect(rows(page)).toHaveCount(before - 1);
    const put = api.requests.filter((r) => r.method === 'PUT' && r.path.endsWith('/state')).at(-1);
    expect(put?.body).toEqual({ noScoreOk: true });

    await rows(page).first().getByRole('button', { name: 'Cijfer geven' }).click();
    await expect(page).toHaveURL(/\/film\/\d+\/loggen$/);
  });

  test('"Nog een cijfer" with a 2014 hint: shown on the row, the log flow starts there', async ({
    page,
    api,
  }) => {
    const [first] = outstandingOf(api.films, 1).noScore;
    api.hints.set(first.id, { source: 'site_2014', hint: '+', startScore: 6.4 });
    await page.goto('/openstaand?tab=cijfer');
    const row = rows(page).filter({ has: page.getByTestId('import-hint') });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId('import-hint')).toHaveText('In 2014: +');
    await row.getByRole('button', { name: 'Cijfer geven' }).click();
    await expect(page).toHaveURL(`/film/${first.id}/loggen`);
    await expect(page.getByTestId('import-hint')).toHaveText('In 2014: +');
    await expect(page.getByTestId('score-value')).toHaveText('6.4');
  });

  test('a film the server saw you play says so on its row', async ({ page, api }) => {
    const [first] = outstandingOf(api.films, 1).todo;
    api.playback.add(first.id);
    await page.goto('/openstaand');
    const row = rows(page).filter({ has: page.getByTestId('open-playback') });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId('open-playback')).toHaveText(
      '▶ Afgespeeld op de server, niet bevestigd',
    );
  });

  test('Series: what the group saw, answered in place', async ({ page, api }) => {
    await page.goto('/openstaand');
    await page.getByTestId('open-kind-series').click();
    await expect(page).toHaveURL('/openstaand?soort=series');
    const before = await rows(page).count();
    expect(before).toBeGreaterThan(1);
    const first = rows(page).first();
    // fixture titles repeat: go by the id in the row's link
    const href = (await first.locator('a').first().getAttribute('href')) ?? '';
    const id = Number(href.split('/').at(-1));

    await first.getByRole('button', { name: 'Niet gezien' }).click();
    await expect(rows(page)).toHaveCount(before - 1);
    await expect(page.locator(`[data-testid="open-row"] a[href="${href}"]`)).toHaveCount(0);
    expect(api.requestsTo('PUT', `/titles/${id}/state`).at(-1)?.body).toEqual({ a: 'no' });

    // ✓ opens the show to fill it in
    await rows(page).first().getByRole('link', { name: 'Gezien, invullen' }).click();
    await expect(page).toHaveURL(/\/series\/\d+$/);
  });

  test('Eén voor één with the keyboard', async ({ page, api }) => {
    const total = outstandingOf(api.films, 1).todo.length;
    await page.goto('/openstaand?focus=1');
    const focus = page.getByTestId('focus-mode');
    await expect(focus.getByTestId('focus-counter')).toHaveText(`1 / ${total}`);
    const firstTitle = (await focus.getByTestId('focus-title').textContent())?.trim();

    await page.keyboard.press('n');
    await expect(focus.getByTestId('focus-counter')).toHaveText(`2 / ${total}`);
    const firstId = api.films.rows.find((r) => r.title === firstTitle)!.id;
    expect(api.requestsTo('PUT', `/titles/${firstId}/state`).at(-1)?.body).toEqual({ a: 'no' });

    const secondTitle = (await focus.getByTestId('focus-title').textContent())?.trim();
    await page.keyboard.press('g');
    await expect(focus.getByTestId('focus-score')).toBeVisible();
    await expect(focus.getByRole('button', { name: 'Opslaan' })).toBeDisabled();
    await page.keyboard.press('8');
    await expect(focus.getByRole('button', { name: 'Opslaan' })).toBeEnabled();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(focus.getByTestId('focus-counter')).toHaveText(`3 / ${total}`);
    const secondId = api.films.rows.find((r) => r.title === secondTitle)!.id;
    const log = api.requestsTo('POST', `/titles/${secondId}/log`).at(-1)?.body as LogRequest;
    expect(log).toEqual({
      mode: 'new',
      rating: { s: 8.1, spoiler: false },
      watch: { at: null, precision: 'none' },
    });

    await page.keyboard.press('ArrowLeft');
    await expect(focus.getByTestId('focus-title')).toHaveText(secondTitle ?? '');
    await page.keyboard.press('Escape');
    await expect(focus).toHaveCount(0);
    await expect(page).toHaveURL('/openstaand');
  });
});
