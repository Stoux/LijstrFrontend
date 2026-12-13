import type { SearchResult } from '../../src/app/core/api/models';
import { as, expect, logIn, test } from './fixtures';

// M4 series: bulk entry ("t/m een seizoen"), then a check-in from Up next. Needs a show in the
// catalog; locally (no TMDB key, no series import) there may be none: then it skips, saying why.

test('series: bulk entry up to a season, then check in the next episode from Up next', async ({
  page,
  admin,
}) => {
  const w = await admin.world('series', 1);
  const [a] = w.people;
  const api = await as(a);
  const found = (await api.call('GET', '/search?q=the&kind=show')) as SearchResult;
  const show = found.local.find((h) => h.id);
  test.skip(!show?.id, 'no show in the local catalog (TMDB off, no series import)');
  const id = show?.id ?? 0;
  await api.call('POST', `/groups/${w.group.slug}/titles/${id}`);

  await logIn(page, a);
  await page.goto(`/series/${id}`);
  await page.getByTestId('progress-card').getByRole('button', { name: 'Ja' }).click();
  const modal = page.getByTestId('entry-modal');
  await modal.getByRole('button', { name: 'T/m een seizoen' }).click();
  await modal.getByTestId('entry-upto').getByRole('button', { name: 'S1' }).click();
  await expect(modal.getByTestId('entry-summary')).toHaveText('t/m S1');
  await modal.getByTestId('entry-next').click();
  await modal.getByTestId('entry-save').click();
  await expect(modal.getByTestId('entry-done')).toContainText('t/m S1');

  await page.goto('/');
  const card = page
    .getByTestId('up-next-card')
    .filter({ hasText: show?.title ?? '' })
    .first();
  const button = card.getByRole('button', { name: /gezien$/ });
  const before = await button.textContent();
  await button.click();
  await page.getByTestId('checkin-done').click();
  await expect(card.getByRole('button', { name: /gezien$/ })).not.toHaveText(before ?? '');
  await api.dispose();
});
