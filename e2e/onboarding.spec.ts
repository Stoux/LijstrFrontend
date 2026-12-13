import { expect, test } from './fixtures';

test('a new invitee picks reviewers, rates, sets a series and lands on the dashboard', async ({
  page,
  api,
}) => {
  test.slow();
  api.onboarding('new');
  await page.goto('/welkom');
  const onb = page.getByTestId('onboarding');

  // reviewers: pin Fleur, saved when moving on
  await expect(page.getByTestId('onb-reviewers')).toBeVisible();
  await onb.getByRole('button', { name: /Fleur de Wit/ }).click();
  await expect(onb.getByRole('button', { name: /Fleur de Wit/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await onb.getByRole('button', { name: 'Verder' }).click();
  await expect.poll(() => api.requestsTo('PUT', '/me/reviewer-pins').length).toBe(1);
  expect(api.requestsTo('PUT', '/me/reviewer-pins')[0].body).toEqual({ userIds: [2] });

  // rate: one with a score, one seen without, one not seen
  const rate = page.getByTestId('onb-rate');
  const first = (await rate.getByTestId('onb-rate-title').textContent())?.trim() ?? '';
  await rate.getByRole('button', { name: '+1' }).click();
  await rate.getByRole('button', { name: 'Opslaan' }).click();
  await expect(rate.getByTestId('onb-rate-saved')).toContainText(`${first}: jij`);
  await expect(rate).toContainText('1 van 10');
  await rate.getByRole('button', { name: 'Gezien, geen cijfer' }).click();
  await rate.getByRole('button', { name: 'Niet gezien' }).click();
  await expect
    .poll(() => api.requests.filter((r) => /\/titles\/\d+\/log$/.test(r.path)).length)
    .toBe(1);
  await expect
    .poll(() => api.requests.filter((r) => /\/titles\/\d+\/state$/.test(r.path)).length)
    .toBe(1);
  await onb.getByRole('button', { name: 'Klaar met raten' }).click();

  // series: a tap opens the "hoe ver ben je" flow
  await expect(page.getByTestId('onb-series')).toBeVisible();
  await page.getByTestId('onb-show').first().click();
  await expect(page.getByTestId('entry-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('entry-modal')).toBeHidden();
  await onb.getByRole('button', { name: 'Later' }).click();

  await expect(page.getByTestId('onb-done')).toBeVisible();
  await expect.poll(() => api.requestsTo('POST', '/me/onboarding/done').length).toBe(1);
  await page.getByTestId('onb-home').click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('welcome-nudge')).toHaveCount(0);
});

test('without the account field, the invite link picks the new flow', async ({ page, api }) => {
  api.me = { ...api.me!, onboarding: undefined } as typeof api.me;
  await page.goto('/welkom?wie=nieuw');
  await expect(page.getByTestId('onb-reviewers')).toBeVisible();
});

test('someone from the old Lijstr gets the welcome back flow', async ({ page, api }) => {
  await page.goto('/welkom');
  const welcome = page.getByTestId('onb-welcome');
  await expect(welcome).toContainText('Dit is de nieuwe Lijstr');
  await expect(welcome).toContainText('films met cijfer');
  // all-time films with a score from /me/stats, years from memberSince
  await expect.poll(() => api.requestsTo('GET', '/me/stats').at(-1)?.query['period']).toBe('all');
  await expect(page.getByTestId('onb-years')).toHaveText(/^1[2-9]$/);
  await page.getByRole('button', { name: 'Verder' }).click();
  await expect(page.getByTestId('onb-series')).toBeVisible();
  await page.getByRole('button', { name: 'Terug' }).click();
  await expect(welcome).toBeVisible();
});

test('skipping ends the steps; the dashboard stops nudging', async ({ page, api }) => {
  await page.goto('/');
  await expect(page.getByTestId('welcome-nudge')).toBeVisible();
  await page.getByTestId('welcome-nudge').getByRole('link', { name: 'Beginnen' }).click();
  await expect(page).toHaveURL('/welkom');
  // the existing flow: Welkom first (not a half-loaded guess)
  await expect(page.getByTestId('onb-welcome')).toBeVisible();
  await page.getByRole('button', { name: 'Overslaan' }).click();
  await expect(page.getByTestId('onb-done')).toBeVisible();
  await expect.poll(() => api.requestsTo('POST', '/me/onboarding/done').length).toBe(1);
  await page.getByTestId('onb-home').click();
  // on the dashboard for real, not "no nudge" because we never left
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  await expect(page.getByTestId('welcome-nudge')).toHaveCount(0);
});

test('an account that finished elsewhere gets no nudge', async ({ page, api }) => {
  api.onboarding('done');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  await expect(page.getByTestId('welcome-nudge')).toHaveCount(0);
});

test('"Niet nu" hides the nudge', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('welcome-nudge').getByRole('button', { name: 'Niet nu' }).click();
  await expect(page.getByTestId('welcome-nudge')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  await expect(page.getByTestId('welcome-nudge')).toHaveCount(0);
});
