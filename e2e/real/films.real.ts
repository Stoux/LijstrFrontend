import type { Page } from '@playwright/test';
import type { MyTitle } from '../../src/app/core/api/models';
import type { ApiSession, World } from './backend';
import { type CatalogFilm, FILMS, film } from './catalog';
import { as, expect, logIn, test } from './fixtures';

// Smoke (lijstr-rework §3) and one real flow per films milestone (M3 lists, M6 stats).

const addToList = (s: ApiSession, w: World, id: number) =>
  s.call('POST', `/groups/${w.group.slug}/titles/${id}`);

const rate = (s: ApiSession, id: number, score: number) =>
  s.call('POST', `/titles/${id}/log`, {
    mode: 'new',
    rating: { s: score },
    // like the log flow's "now": an exact watch needs its time, or it's stored undated
    watch: { precision: 'exact', partial: false, at: new Date().toISOString() },
  });

/** The film from TMDB, or the test skips (no TMDB key: the e2e database has no catalog). */
async function needFilm(session: ApiSession, which: (typeof FILMS)[keyof typeof FILMS]) {
  const f = await film(session, which);
  test.skip(!f, 'TMDB off: no films in the e2e database');
  return f as CatalogFilm;
}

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
  const f = await needFilm(api, FILMS.pulpFiction);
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
  const f = await needFilm(apiB, FILMS.shawshank);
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

test('search: put a hit on the group list (TMDB the first time, the catalog after)', async ({
  page,
  admin,
}) => {
  const w = await admin.world('search', 1);
  const [a] = w.people;
  const api = await as(a);
  // only to know whether TMDB is on
  await needFilm(api, FILMS.americanHistoryX);

  await logIn(page, a);
  await page.goto('/zoeken');
  await page.getByRole('searchbox', { name: 'Zoeken' }).fill('Paper Moon');
  // a TMDB hit on a fresh database, a catalog hit once an earlier run pulled it in
  const row = page.getByTestId('hit-row').filter({ hasText: 'Paper Moon' }).first();
  await row.getByRole('button', { name: `Op de lijst van ${w.group.name} zetten` }).click();
  await expect(row.getByTestId('on-list')).toBeVisible();

  await expect
    .poll(
      async () => {
        const snapshot = (await api.call('GET', `/groups/${w.group.slug}/films`)) as {
          rows: { title: string }[];
        };
        return snapshot.rows.map((r) => r.title);
      },
      { timeout: 15_000 },
    )
    .toContain('Paper Moon');
  await api.dispose();
});

test('stats: your page shows the film you just saw', async ({ page, admin }) => {
  const w = await admin.world('stats', 1);
  const [a] = w.people;
  const api = await as(a);
  const f = await needFilm(api, FILMS.wolfOfWallStreet);
  await addToList(api, w, f.id);
  await rate(api, f.id, 7.5);

  await logIn(page, a);
  await page.goto('/stats');
  const kpis = page.getByTestId('stats-kpis');
  await expect(kpis).toContainText('Films1');
  await api.dispose();
});
