import { showWithEpisodes } from './catalog';
import { as, expect, logIn, test } from './fixtures';

// M4 series: bulk entry ("t/m een seizoen"), then a check-in from Up next. The show comes from
// TMDB (with its episodes, see `showWithEpisodes`); without a key the test skips.

test('series: bulk entry up to a season, then check in the next episode from Up next', async ({
  page,
  admin,
}) => {
  test.slow();
  const show = await showWithEpisodes(admin);
  test.skip(!show, 'TMDB off: no shows in the e2e database');
  const { id, title } = show ?? { id: 0, title: '' };
  const w = await admin.world('series', 1);
  const [a] = w.people;
  const api = await as(a);
  await api.call('POST', `/groups/${w.group.slug}/titles/${id}`);
  await api.dispose();

  await logIn(page, a);
  await page.goto(`/series/${id}`);
  await page.getByTestId('progress-card').getByRole('button', { name: 'Ja' }).click();
  const modal = page.getByTestId('entry-modal');
  await modal.getByRole('button', { name: 'T/m een seizoen' }).click();
  await modal.getByTestId('entry-upto').getByRole('button', { name: 'S1' }).click();
  await expect(modal.getByTestId('entry-summary')).toHaveText('t/m S1');
  // still watching: that's what puts it in Up next
  await modal.getByRole('button', { name: /Ja, in Up next/ }).click();
  await modal.getByTestId('entry-next').click();
  const score = modal.getByTestId('entry-score');
  await score.getByRole('button', { name: '+1' }).click();
  await score.getByRole('button', { name: 'Verder' }).click();
  await modal.getByTestId('entry-save').click();
  await expect(modal.getByTestId('entry-done')).toContainText('t/m S1');

  // Up next: the first episode of season 2, checked in from the dashboard
  await page.goto('/');
  const card = page.getByTestId('up-next-card').filter({ hasText: title }).first();
  const button = card.getByRole('button', { name: /gezien$/ });
  await expect(button).toContainText('S2');
  const before = (await button.textContent()) ?? '';
  await button.click();
  await page.getByTestId('checkin-done').click();
  await expect(card.getByRole('button', { name: /gezien$/ })).not.toHaveText(before);
});
