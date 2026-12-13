import type { UnmatchedTitle } from '../../src/app/core/api/models';
import { newPerson } from './backend';
import { as, expect, logIn, test } from './fixtures';

// M9 admin fix list against the real backend. The open rows locally come from the real import:
// resolve can't be undone and discard drops the waiting opinions, so this run only does what
// it can put back (queue, skip, un-skip). Resolve / discard need a fictional seeded row.

test('admin fix list: the queue shows an old title, skip moves it, un-skip puts it back', async ({
  page,
  admin,
}) => {
  const person = newPerson('admin');
  await admin.createUser(person, ['movies', 'shows', 'admin']);
  const api = await as(person);
  const open = (await api.call('GET', '/admin/unmatched-titles?open=true')) as UnmatchedTitle[];
  const todo = open.filter((x) => !x.skipped);
  test.skip(!todo.length, 'no open unmatched titles in the local database');
  const first = todo[0];

  await logIn(page, person);
  await page.goto('/admin/niet-gematcht');
  await expect(page.getByTestId('unmatched-left')).toHaveText(`${open.length} te gaan`);
  await page.getByRole('button', { name: 'Eén voor één' }).click();
  const queue = page.getByTestId('unmatched-queue');
  await expect(queue).toContainText(first.oldTitle);
  try {
    await page.keyboard.press('s');
    await expect
      .poll(async () => {
        const rows = (await api.call(
          'GET',
          '/admin/unmatched-titles?open=true',
        )) as UnmatchedTitle[];
        return rows.find((x) => x.id === first.id)?.skipped;
      })
      .toBe(true);
    if (todo.length > 1) await expect(queue).not.toContainText(first.oldTitle);

    // the audit log page loads (skips aren't logged; that's by design)
    await page.goto('/admin/audit');
    await expect(page.getByTestId('admin-audit')).toBeVisible();
  } finally {
    await api.call('POST', `/admin/unmatched-titles/${first.id}/skip`, { skipped: false });
    await api.dispose();
  }
});
