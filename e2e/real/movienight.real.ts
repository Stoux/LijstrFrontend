import type { Page } from '@playwright/test';
import type { SearchResult } from '../../src/app/core/api/models';
import { as, expect, logIn, otherBrowser, test } from './fixtures';

// M8 Filmavond against the real backend: the night's SSE stream, a guest by name, a match.

/** The deck deals the room's Wil zien, the group list, then TMDB shelves (often off locally). */
const LIST = ['Pulp Fiction', 'The Shawshank Redemption', 'American History X'];

async function answerAll(page: Page): Promise<void> {
  const q = page.getByTestId('night-questions');
  await expect(q).toBeVisible();
  for (let i = 0; i < 3; i++) await q.getByRole('button', { name: 'Volgende' }).click();
  // long films are fine (the seeded list has some), and no streaming data needed
  await q.getByRole('button', { name: /Lang mag/ }).click();
  await q.getByRole('button', { name: 'Volgende' }).click();
  await q.getByRole('button', { name: /Maakt niet uit/ }).click();
  await q.getByRole('button', { name: 'Klaar' }).click();
}

test('filmavond: two members and a guest swipe to a match', async ({
  page,
  admin,
  browser,
}, info) => {
  test.slow();
  const w = await admin.world('night', 2);
  const [a, b] = w.people;
  const api = await as(a);
  for (const title of LIST) {
    const found = (await api.call(
      'GET',
      `/search?q=${encodeURIComponent(title)}&kind=movie`,
    )) as SearchResult;
    const id = found.local.find((h) => h.title === title)?.id;
    if (id) await api.call('POST', `/groups/${w.group.slug}/titles/${id}`);
  }
  await api.dispose();

  await logIn(page, a);
  await page.goto('/filmavond');
  await page.getByRole('button', { name: 'Filmavond starten' }).click();
  await expect(page).toHaveURL(/\/filmavond\/[A-Z]+-\d+$/);
  const code = page.url().split('/').at(-1) ?? '';

  const pageB = await otherBrowser(browser, info);
  const guest = await otherBrowser(browser, info);
  try {
    await logIn(pageB, b);
    await pageB.goto(`/filmavond/${code}`);
    await expect(pageB.getByTestId('night-lobby')).toBeVisible();
    await guest.goto(`/filmavond/${code}`);
    await guest.getByLabel('Je naam').fill('Gast Kim');
    await guest.getByRole('button', { name: 'Meedoen als gast' }).click();
    await expect(guest.getByTestId('night-lobby')).toBeVisible();

    // the host sees both arrive over the stream
    await expect(page.getByTestId('night-member')).toHaveCount(3, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Start met 3 mensen' }).click();
    for (const p of [pageB, guest, page]) await answerAll(p);
    await page.getByRole('button', { name: 'Swipen maar' }).click();

    // the same first card for everyone; all yes = a match, shown to all three
    const first = page.getByTestId('night-card-title');
    await expect(first).toBeVisible({ timeout: 20_000 });
    const title = ((await first.textContent()) ?? '').trim();
    for (const p of [page, pageB, guest]) {
      await expect(p.getByTestId('night-card-title')).toHaveText(title, { timeout: 15_000 });
      await p.getByRole('button', { name: 'Ja', exact: true }).click();
    }
    for (const p of [page, pageB, guest]) {
      await expect(p.getByTestId('night-match')).toContainText(title, { timeout: 15_000 });
    }

    await page.getByTestId('night-match').getByRole('button', { name: "Dit wordt 'm" }).click();
    for (const p of [page, pageB, guest]) {
      await expect(p.getByTestId('night-chosen')).toContainText(title, { timeout: 15_000 });
    }
  } finally {
    await pageB.context().close();
    await guest.context().close();
  }
});
