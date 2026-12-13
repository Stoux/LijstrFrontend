import type { Comment, SearchResult } from '../../src/app/core/api/models';
import { as, expect, logIn, otherBrowser, test } from './fixtures';

// M5 social: a mention reaches the other person live, through the real /me/stream SSE.

test('a comment with a mention lights up the other person’s inbox live', async ({
  page,
  admin,
  browser,
}, info) => {
  const w = await admin.world('social', 2);
  const [a, b] = w.people;
  const apiA = await as(a);
  const result = (await apiA.call('GET', '/search?q=Pulp%20Fiction&kind=movie')) as SearchResult;
  const id = result.local.find((h) => h.id)?.id;
  if (!id) throw new Error('no catalog film');
  await apiA.call('POST', `/groups/${w.group.slug}/titles/${id}`);

  // B sits on the dashboard with the stream open
  const pageB = await otherBrowser(browser, info);
  await logIn(pageB, b);
  const badge = pageB.getByTestId('inbox-badge').filter({ visible: true });
  // let the stream settle, then take the starting count (a new account may already have items)
  await pageB.waitForTimeout(1500);
  const before = (await badge.count()) ? Number(await badge.textContent()) : 0;

  await logIn(page, a);
  await page.goto(`/film/${id}`);
  await page.getByRole('tab', { name: /^Discussie/ }).click();
  const input = page.getByTestId('composer-input');
  await input.click();
  await input.pressSequentially(`Kijken? @${b.username.slice(0, 6)}`);
  await page
    .getByTestId('mention-list')
    .getByRole('option', { name: new RegExp(b.displayName) })
    .click();
  await input.pressSequentially('vanavond');
  await page.getByTestId('composer-send').click();
  await expect(page.getByText('vanavond')).toBeVisible();

  try {
    // live: no reload on B's side
    await expect(badge).toHaveText(String(before + 1), { timeout: 15_000 });
    await pageB.goto('/inbox');
    // the inbox names people by first name ("E2E noemde je bij …")
    await expect(pageB.getByTestId('inbox-item').first()).toContainText('noemde je bij');
  } finally {
    // only the test group sees it, but take it away again anyway
    const comments = (await apiA.call(
      'GET',
      `/titles/${id}/comments?group=${w.group.slug}`,
    )) as Comment[];
    for (const c of comments.filter((x) => x.author.id === a.id && !x.deleted)) {
      await apiA.call('DELETE', `/comments/${c.id}`);
    }
    await apiA.dispose();
    await pageB.context().close();
  }
});
