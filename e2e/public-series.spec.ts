import { expect, test } from './fixtures';
import { LONG_SHOW } from './series-fixture';

const base = '/groep/de-lijstr-og/series';

test('a public show page stays read-only and links stay under the group', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto(`${base}/${LONG_SHOW}`);
  const overlay = page.getByTestId('show-overlay');
  await expect(overlay.getByTestId('show-page')).toBeVisible();
  // no "you": progress, check-in, log, entry, order menu, server badge
  await expect(overlay.getByTestId('progress-card')).toHaveCount(0);
  await expect(overlay.getByTestId('show-more')).toHaveCount(0);
  await expect(overlay.locator('a[href$="/loggen"]')).toHaveCount(0);
  await expect(overlay.getByTestId('server-badge')).toHaveCount(0);
  // people's reviews: readable, no reacting or replying
  await expect(overlay.getByTestId('react-open')).toHaveCount(0);

  await overlay.getByRole('tab', { name: /Seizoenen/ }).click();
  const season = overlay.locator(`a[href^="${base}/${LONG_SHOW}/seizoen/"]`).first();
  await expect(season).toBeVisible();
  await expect(overlay.locator(`a[href^="/series/"]`)).toHaveCount(0);
  await season.click();
  await expect(page).toHaveURL(new RegExp(`${base}/${LONG_SHOW}/seizoen/\\d+$`));

  // the season page: no "your season", episodes open under the group too
  await expect(page.getByTestId('season-page')).toBeVisible();
  await expect(page.getByTestId('my-season')).toHaveCount(0);
  await expect(page.locator(`a[href^="/series/"]`)).toHaveCount(0);
  await page.locator(`a[href^="${base}/${LONG_SHOW}/aflevering/"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${base}/${LONG_SHOW}/aflevering/\\d+$`));
  // the comments load too (a 401 there bounced visitors to the login), nothing to write in
  // (gated: a visitor has no progress)
  await expect(page.getByTestId('comment').first()).toContainText('Fleur de Wit');
  await expect(page.getByTestId('composer-input')).toHaveCount(0);
  await expect(page.getByTestId('my-episode')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${base}/${LONG_SHOW}/aflevering/\\d+$`));
});
