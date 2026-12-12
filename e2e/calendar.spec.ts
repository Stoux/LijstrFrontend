import { expect, test } from './fixtures';

test.describe('calendar', () => {
  test('the list opens on today, goes back in time and checks in an aired episode', async ({
    page,
    api,
    consoleErrors,
  }) => {
    await page.goto('/kalender');
    const list = page.getByTestId('calendar-list');
    await expect(list.getByText(/^\s*Vandaag ·/)).toBeVisible();
    const days = await page.getByTestId('calendar-day').count();
    await page.getByRole('button', { name: /Eerder laden/ }).click();
    await expect.poll(() => page.getByTestId('calendar-day').count()).toBeGreaterThan(days);

    const checkIn = list
      .getByTestId('calendar-item')
      .getByRole('button', { name: /^S1E\d$/ })
      .last();
    await checkIn.click();
    await expect(page.getByTestId('checkin-sheet')).toBeVisible();
    expect(api.requests.some((r) => r.method === 'POST' && r.path.endsWith('/checkin'))).toBe(true);
    await page.getByTestId('checkin-done').click();
    expect(consoleErrors).toEqual([]);
  });

  test('layers filter the list', async ({ page, isMobile }) => {
    await page.goto('/kalender');
    const items = page.getByTestId('calendar-item');
    await expect(items.first()).toBeVisible();
    const before = await items.count();
    if (isMobile) {
      await page.getByRole('button', { name: 'Ik kijk' }).click();
    } else {
      await page.getByRole('checkbox', { name: 'Ik kijk' }).uncheck();
    }
    await expect.poll(() => items.count()).toBeLessThan(before);
  });

  test('month view: a day opens it in the list', async ({ page }) => {
    await page.goto('/kalender');
    await page.getByRole('button', { name: 'Maand' }).click();
    const month = page.getByTestId('calendar-month');
    await expect(month).toBeVisible();
    await month.getByRole('button', { name: /^15/ }).first().click();
    await expect(page.getByTestId('calendar-list')).toBeVisible();
  });

  test('iCal: make a link, renew it, turn it off', async ({ page, api, isMobile }) => {
    await page.goto('/kalender');
    if (isMobile) {
      await page.getByRole('button', { name: 'iCal' }).click();
    } else {
      await page.getByRole('button', { name: 'Instellen' }).click();
    }
    const panel = page.getByTestId('ical-panel');
    await panel.getByRole('button', { name: 'Link maken' }).click();
    const url = panel.getByRole('textbox', { name: 'iCal-link' });
    await expect(url).toHaveValue(/\.ics$/);
    const first = await url.inputValue();
    await panel.getByRole('button', { name: 'Nieuwe link maken' }).click();
    await expect(url).not.toHaveValue(first);
    await panel.getByRole('button', { name: 'Uitzetten' }).click();
    await expect(panel.getByRole('button', { name: 'Link maken' })).toBeVisible();
    expect(api.requestsTo('DELETE', '/me/ical')).toHaveLength(1);
  });
});
