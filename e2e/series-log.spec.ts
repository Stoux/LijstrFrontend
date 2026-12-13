import { expect, test } from './fixtures';
import type { MockApi } from './mock-api';
import { LONG_SHOW } from './series-fixture';

/** Robin on the long show, without an own series score. */
function unrated(api: MockApi) {
  const show = api.series.show(LONG_SHOW);
  const me = show?.viewers.find((v) => v.user.id === 1);
  if (!show || !me) throw new Error('fixture: Robin should watch the long show');
  me.seriesExplicit = false;
  return show;
}

test.describe('series in the shared log flow', () => {
  test('?s=N rates one season', async ({ page, api }) => {
    unrated(api);
    await page.goto(`/series/${LONG_SHOW}/loggen?s=2`);
    await expect(page.getByTestId('log-kind')).toHaveText('Seizoen 2 beoordelen');
    await expect(page.getByTestId('show-ask')).toContainText('Wat vond je van seizoen 2?');
    await expect(page.getByTestId('watch-line')).toHaveCount(0);

    const shown = page.getByTestId('score-value');
    const start = (await shown.textContent()) ?? '';
    await page.getByRole('button', { name: '+1' }).click();
    await expect(shown).not.toHaveText(start);
    const value = Number(await shown.textContent());
    await page.getByRole('button', { name: 'Opslaan' }).click();
    await page.getByRole('textbox', { name: /Review/ }).fill('Beste seizoen tot nu toe.');
    await page.getByRole('button', { name: 'Klaar' }).click();

    await expect
      .poll(() => api.requestsTo('POST', `/shows/${LONG_SHOW}/log`).at(-1)?.body)
      .toMatchObject({
        rating: { s: value, review: 'Beste seizoen tot nu toe.' },
        season: 2,
        stop: false,
      });
  });

  test('a 2014 hint: "In 2014: ++" and the score starts there', async ({ page, api }) => {
    const show = unrated(api);
    const me = show.viewers.find((v) => v.user.id === 1);
    if (me) me.seriesScore = null;
    api.hints.set(LONG_SHOW, { source: 'site_2014', hint: '++', startScore: 8.2 });
    await page.goto(`/series/${LONG_SHOW}/loggen`);
    await expect(page.getByTestId('import-hint')).toHaveText('In 2014: ++');
    await expect(page.getByTestId('score-value')).toHaveText('8.2');
  });

  test('the whole series shows the calculated score', async ({ page, api }) => {
    unrated(api);
    await page.goto(`/series/${LONG_SHOW}/loggen`);
    await expect(page.getByTestId('log-kind')).toHaveText('Serie beoordelen');
    await expect(page.getByTestId('show-ask')).toContainText('de hele serie');
  });

  test('?stop=1: no score, why you stopped, and the stop goes along', async ({ page, api }) => {
    const show = unrated(api);
    const me = show.viewers.find((v) => v.user.id === 1);
    if (me) me.seriesScore = null;
    await page.goto(`/series/${LONG_SHOW}/loggen?stop=1`);
    await expect(page.getByTestId('log-kind')).toHaveText('Gestopt');
    await page.getByRole('button', { name: 'Geen cijfer' }).click();
    await page
      .getByRole('textbox', { name: 'Waarom gestopt? (optioneel)' })
      .fill('Te traag na seizoen drie.');
    await page.getByRole('button', { name: 'Klaar' }).click();
    await expect
      .poll(() => api.requestsTo('POST', `/shows/${LONG_SHOW}/log`).at(-1)?.body)
      .toEqual({
        mode: 'new',
        rating: {
          s: null,
          review: 'Te traag na seizoen drie.',
          spoiler: false,
          visibility: 'public',
        },
        season: null,
        stop: true,
      });
  });
});
