import { expect, test } from './fixtures';
import type { MockApi } from './mock-api';

/** A show Robin (id 1) hasn't filled in, with at least three seasons. */
function openShow(api: MockApi) {
  const show = api.series.world.find(
    (s) => !s.viewers.some((v) => v.user.id === 1) && s.aired.length >= 3,
  );
  if (!show) throw new Error('fixture has no unanswered show');
  return show;
}

test.describe('whole series at once (stappen)', () => {
  test('Ja → t/m een seizoen asks "kijk je nog?" and saves the season states', async ({
    page,
    api,
  }) => {
    const show = openShow(api);
    await page.goto(`/series/${show.id}`);
    await expect(page.getByTestId('seen-question')).toBeVisible();
    await page.getByTestId('progress-card').getByRole('button', { name: 'Ja' }).click();

    const modal = page.getByTestId('entry-modal');
    await modal.getByRole('button', { name: 'T/m een seizoen' }).click();
    await modal.getByTestId('entry-upto').getByRole('button', { name: 'S2' }).click();
    await expect(modal.getByTestId('entry-summary')).toHaveText('t/m S2');
    await expect(modal.getByTestId('entry-next')).toHaveCount(0);
    await modal.getByRole('button', { name: /Gestopt/ }).click();
    await modal.getByTestId('entry-next').click();

    // 3 Cijfer, 4 Review: the same as the films log
    const score = modal.getByTestId('entry-score');
    await score.getByRole('button', { name: '+1' }).click();
    await expect(score.getByTestId('score-value')).toHaveText('8.0');
    await score.getByRole('button', { name: 'Verder' }).click();
    await modal.getByRole('textbox', { name: 'Review' }).fill('Sterk begin, daarna zakte het in.');
    await modal.getByTestId('entry-save').click();

    await expect(modal.getByTestId('entry-done')).toContainText('t/m S2 · ⏸ gestopt');
    expect(api.requestsTo('POST', `/shows/${show.id}/log`).at(-1)?.body).toEqual({
      mode: 'new',
      rating: { s: 8, review: 'Sterk begin, daarna zakte het in.', spoiler: false },
    });
    const states = (
      api.requestsTo('PUT', `/shows/${show.id}/seasons`).at(-1)?.body as {
        states: { n: number; state: string }[];
      }
    ).states;
    expect(states.slice(0, 3)).toEqual([
      { n: 1, state: 'all' },
      { n: 2, state: 'all' },
      { n: 3, state: 'none' },
    ]);
    expect(api.requestsTo('PUT', `/shows/${show.id}/settings`).at(-1)?.body).toEqual({
      status: 'stopped',
    });
    await modal.getByRole('button', { name: 'Klaar' }).click();
    await expect(page.getByTestId('entry-modal')).toHaveCount(0);
  });

  test('per season ✓ ~ ? on the strip, mixed summary', async ({ page, api }) => {
    const show = openShow(api);
    await page.goto(`/series/${show.id}`);
    await page.getByTestId('progress-card').getByRole('button', { name: 'Ja' }).click();
    const strip = page.getByTestId('entry-strip');
    await strip.getByRole('button', { name: 'S1: alles gezien' }).click();
    await strip.getByRole('button', { name: 'S2: deels, weet niet welke' }).click();
    await strip.getByRole('button', { name: 'S3: weet niet of gezien' }).click();
    await expect(page.getByTestId('entry-summary')).toHaveText('1 ✓ · 1 ~ · 1 ?');
    // S1 seen and later seasons aired: "kijk je nog?" needs an answer first
    await expect(page.getByTestId('entry-next')).toHaveCount(0);
    await page.getByRole('button', { name: /Ja, in Up next/ }).click();
    await page.getByTestId('entry-next').click();
    await page.getByRole('button', { name: 'Ja, zonder cijfer' }).click();
    await page.getByTestId('entry-save').click();
    await expect(page.getByTestId('entry-done')).toBeVisible();
    // no score, no review: no rating written
    expect(api.requestsTo('POST', `/shows/${show.id}/log`)).toHaveLength(0);
    // "still watching" is stored, or the server derives "asked" and leaves it out of Up next
    expect(api.requestsTo('PUT', `/shows/${show.id}/settings`).at(-1)?.body).toEqual({
      status: 'watching',
    });
  });

  test('Nee saves the answer right away', async ({ page, api }) => {
    const show = openShow(api);
    await page.goto(`/series/${show.id}`);
    await page.getByTestId('progress-card').getByRole('button', { name: 'Nee' }).click();
    await expect(page.getByTestId('entry-done')).toContainText('niet gezien');
    expect(api.requestsTo('PUT', `/titles/${show.id}/state`).at(-1)?.body).toEqual({ a: 'no' });
  });
});
