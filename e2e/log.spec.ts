import type { Page } from '@playwright/test';
import type { LogRequest } from '../src/app/core/api/models';
import type { MockApi } from './mock-api';
import { expect, test } from './fixtures';

/** A title robin (the viewer, id 1) never filled in, and one he scored without a review. */
const openTitle = (api: MockApi) => api.films.rows.find((r) => !r.ops.some((o) => o.u === 1))!;
const scoredTitle = (api: MockApi) =>
  api.films.rows.find((r) => r.ops.some((o) => o.u === 1 && o.s != null && !o.r))!;
const lastLog = (api: MockApi, id: number) =>
  api.requestsTo('POST', `/titles/${id}/log`).at(-1)?.body as LogRequest;
const score = (page: Page) => page.getByTestId('score-value');

test.describe('log flow', () => {
  test('rates a film from the list, then undoes it', async ({ page, api }) => {
    const film = openTitle(api);
    await page.goto('/films');
    await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill(film.title);
    const row = page.locator('app-virtual-list > [data-key]').first();
    await expect(row).toContainText(film.title);
    await row.locator('a').first().click();

    const overlay = page.getByTestId('title-overlay');
    await overlay.getByRole('link', { name: 'Gezien, cijfer geven' }).click();
    await expect(page).toHaveURL(`/film/${film.id}/loggen`);
    await expect(score(page)).toHaveText('–');
    await page.getByRole('button', { name: '+1' }).click();
    await page.getByRole('button', { name: '+.1' }).click();
    await expect(score(page)).toHaveText('8.1');
    await page.getByRole('button', { name: 'Opslaan' }).click();
    await page.getByRole('textbox', { name: 'Review (optioneel)' }).fill('Verrassend sterk.');
    await page.getByRole('button', { name: 'Klaar' }).click();

    await expect(page).toHaveURL(`/films/${film.id}`);
    await expect(overlay.getByTestId('my-score')).toHaveText('8.1');
    const body = lastLog(api, film.id);
    expect(body.mode).toBe('new');
    expect(body.rating).toMatchObject({ s: 8.1, review: 'Verrassend sterk.' });
    expect(body.watch).toMatchObject({ precision: 'exact', partial: false });

    await page.keyboard.press('Escape');
    await expect(row).toContainText('8.1');
    await page.getByRole('button', { name: 'Ongedaan maken' }).click();
    await expect(page.getByText('Teruggezet')).toBeVisible();
    await expect(row).not.toContainText('8.1');
  });

  test('a rewatch keeps the score with "Ongewijzigd"', async ({ page, api }) => {
    const film = scoredTitle(api);
    const previous = film.ops.find((o) => o.u === 1)!.s!;
    await page.goto(`/film/${film.id}/loggen`);
    await page.getByRole('button', { name: 'Opnieuw gezien' }).click();
    await expect(page.getByTestId('still')).toContainText(`${previous.toFixed(1)}. Nog steeds?`);

    await page.getByTestId('watch-line').click();
    await page.getByRole('button', { name: 'Weet ik niet meer' }).click();
    await page.getByRole('button', { name: 'Bioscoop' }).click();
    await expect(page.getByTestId('watch-line')).toContainText(
      'Weet ik niet meer · Bioscoop · alleen',
    );

    await page.getByRole('button', { name: 'Ongewijzigd' }).click();
    await page.getByRole('button', { name: 'Klaar' }).click();
    await expect(page).toHaveURL(`/film/${film.id}`);
    expect(lastLog(api, film.id)).toEqual({
      mode: 'unchanged',
      watch: { at: null, precision: 'none', partial: false, whereKind: 'cinema', with: [] },
    });
  });

  test('"Aanpassen" overwrites the score without a viewing', async ({ page, api }) => {
    const film = scoredTitle(api);
    const previous = film.ops.find((o) => o.u === 1)!.s!;
    await page.goto(`/film/${film.id}/loggen`);
    await expect(page.getByRole('button', { name: 'Aanpassen' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('watch-line')).toHaveCount(0);
    await page.getByRole('button', { name: '−.1' }).click();
    await page.getByRole('button', { name: 'Opslaan' }).click();
    await page.getByRole('button', { name: 'Klaar' }).click();

    const body = lastLog(api, film.id);
    expect(body.mode).toBe('edit');
    expect(body.rating?.s).toBe(Math.round((previous - 0.1) * 10) / 10);
    expect(body.watch).toBeNull();
  });

  test('a new rating puts the old one under "Eerder beoordeeld"', async ({ page, api }) => {
    const film = scoredTitle(api);
    await page.goto(`/film/${film.id}/loggen?modus=nieuw`);
    await page.getByRole('button', { name: '+1' }).click();
    await page.getByRole('button', { name: 'Opslaan' }).click();
    await page.getByRole('button', { name: 'Klaar' }).click();
    await expect(page).toHaveURL(`/film/${film.id}`);

    await page.goto(`/film/${film.id}/loggen`);
    await page.getByRole('button', { name: '2. Review' }).click();
    await expect(page.getByText('Eerder beoordeeld (1)')).toBeVisible();
  });
});
