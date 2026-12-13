import type { Page } from '@playwright/test';
import type { MyTitle, SearchResult } from '../../src/app/core/api/models';
import type { ApiSession, World } from './backend';
import { as, expect, logIn, test } from './fixtures';

// Smoke (lijstr-rework §3) and one real flow per films milestone (M3 lists, M6 stats).

/** A catalog film by title (the local import has them; TMDB may be off). */
async function film(session: ApiSession, title: string): Promise<{ id: number; title: string }> {
  const result = (await session.call(
    'GET',
    `/search?q=${encodeURIComponent(title)}&kind=movie`,
  )) as SearchResult;
  const hit = result.local.find((h) => h.title === title && h.id) ?? result.local.find((h) => h.id);
  if (!hit?.id) throw new Error(`no catalog film for "${title}"`);
  return { id: hit.id, title: hit.title };
}

const addToList = (s: ApiSession, w: World, id: number) =>
  s.call('POST', `/groups/${w.group.slug}/titles/${id}`);

const rate = (s: ApiSession, id: number, score: number) =>
  s.call('POST', `/titles/${id}/log`, {
    mode: 'new',
    rating: { s: score },
    // like the log flow's "now": an exact watch needs its time, or it's stored undated
    watch: { precision: 'exact', partial: false, at: new Date().toISOString() },
  });

async function openFromList(page: Page, title: string): Promise<void> {
  await page.goto('/films');
  await page.getByRole('searchbox', { name: 'Zoek in lijst' }).fill(title);
  const row = page.locator('app-virtual-list > [data-key]').first();
  await expect(row).toContainText(title);
  await row.locator('a').first().click();
}

test('smoke: log in, rate a film from the group list, undo it', async ({ page, admin }) => {
  const w = await admin.world('smoke', 1);
  const [a] = w.people;
  const api = await as(a);
  const f = await film(api, 'Pulp Fiction');
  await addToList(api, w, f.id);

  await logIn(page, a);
  await openFromList(page, f.title);
  const overlay = page.getByTestId('title-overlay');
  await overlay.getByRole('link', { name: 'Gezien, cijfer geven' }).click();
  await expect(page).toHaveURL(`/film/${f.id}/loggen`);
  await page.getByRole('button', { name: '+1' }).click();
  await expect(page.getByTestId('score-value')).toHaveText('8.0');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await page.getByRole('button', { name: 'Klaar' }).click();
  await expect(overlay.getByTestId('my-score')).toHaveText('8.0');
  expect(((await api.call('GET', `/titles/${f.id}/me`)) as MyTitle).rating?.s).toBe(8);

  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(page.getByText('Teruggezet')).toBeVisible();
  await expect
    .poll(async () => ((await api.call('GET', `/titles/${f.id}/me`)) as MyTitle).rating ?? null)
    .toBeNull();
  await api.dispose();
});

test('openstaand: answer a film the group saw', async ({ page, admin }) => {
  const w = await admin.world('open', 2);
  const [a, b] = w.people;
  const apiB = await as(b);
  const f = await film(apiB, 'The Shawshank Redemption');
  await addToList(apiB, w, f.id);
  await rate(apiB, f.id, 9);

  await logIn(page, a);
  await page.goto('/openstaand');
  const row = page.getByTestId('open-row').filter({ hasText: f.title });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Niet gezien' }).click();
  await expect(row).toHaveCount(0);
  const apiA = await as(a);
  // saved on the server first, then the bucket count on the page
  await expect
    .poll(async () => ((await apiA.call('GET', `/titles/${f.id}/me`)) as MyTitle).a)
    .toBe('no');
  await apiA.dispose();
  await expect(page.getByTestId('bucket-notSeen')).toContainText('1');
  await apiB.dispose();
});

test('search: put a catalog hit on the group list', async ({ page, admin }) => {
  const w = await admin.world('search', 1);
  const [a] = w.people;
  await logIn(page, a);
  await page.goto('/zoeken');
  await page.getByRole('searchbox', { name: 'Zoeken' }).fill('American History X');
  const row = page
    .getByTestId('local-hits')
    .getByTestId('hit-row')
    .filter({ hasText: 'American History X' })
    .first();
  await row.getByRole('button', { name: `Op de lijst van ${w.group.name} zetten` }).click();
  await expect(row.getByTestId('on-list')).toBeVisible();

  const api = await as(a);
  const snapshot = (await api.call('GET', `/groups/${w.group.slug}/films`)) as {
    rows: { title: string }[];
  };
  expect(snapshot.rows.map((r) => r.title)).toContain('American History X');

  // TMDB hits only when the backend has a TMDB key; locally it's often off
  const tmdb = (await api.call('GET', '/search?q=Paper&kind=movie')) as SearchResult;
  test.info().annotations.push({
    type: 'tmdb',
    description: tmdb.tmdb.length ? 'TMDB on' : 'TMDB off: TMDB hits not checked',
  });
  await api.dispose();
});

test('stats: your page shows the film you just saw', async ({ page, admin }) => {
  const w = await admin.world('stats', 1);
  const [a] = w.people;
  const api = await as(a);
  const f = await film(api, 'The Wolf of Wall Street');
  await addToList(api, w, f.id);
  await rate(api, f.id, 7.5);

  await logIn(page, a);
  await page.goto('/stats');
  const kpis = page.getByTestId('stats-kpis');
  await expect(kpis).toContainText('Films1');
  await api.dispose();
});
