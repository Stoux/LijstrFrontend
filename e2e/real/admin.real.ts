import { e2eSql, newPerson } from './backend';
import { FILMS, film } from './catalog';
import { as, expect, logIn, test } from './fixtures';

// M9 admin fix list against the real backend, in the e2e database: old-site rows only come from
// the importer, so the test seeds fictional ones (SQL, e2e database only), resolves one by a
// pasted TMDB id, discards another and undoes that from the audit log.

let seq = Date.now() % 1_000_000_000;

/** A fictional old-site title nobody matched yet; earlier leftovers are thrown away first. */
function oldTitle(title: string, year: number): number {
  e2eSql(
    "update unmatched_title set discarded = true where resolved_at is null and not discarded and old_title like 'E2E %'",
  );
  seq += 1;
  const [id] = e2eSql(
    `insert into unmatched_title (old_movie_id, old_title, year) values (${seq}, '${title}', ${year}) returning id`,
  );
  return Number(id);
}

const row = (id: number) =>
  e2eSql(
    `select coalesce(resolved_title_id::text, '-'), discarded from unmatched_title where id = ${id}`,
  )[0];

test('admin fix list: resolve by TMDB id, discard, undo the discard from the audit log', async ({
  page,
  admin,
}, info) => {
  test.skip(!!info.project.use.isMobile, 'writes shared catalog state: one viewport is enough');
  const person = newPerson('admin');
  await admin.createUser(person, ['movies', 'shows', 'admin']);
  const api = await as(person);
  const pulp = await film(api, FILMS.pulpFiction);
  test.skip(!pulp, 'TMDB off: resolving needs TMDB');
  await api.dispose();

  const first = oldTitle('E2E Pulp Fiktion', 1994);
  await logIn(page, person);
  await page.goto('/admin/niet-gematcht');
  await expect(page.getByTestId('unmatched-left')).toHaveText('1 te gaan');
  await page.getByRole('button', { name: 'Eén voor één' }).click();
  const queue = page.getByTestId('unmatched-queue');
  await expect(queue).toContainText('E2E Pulp Fiktion');
  await queue
    .getByPlaceholder('Zoek in TMDB of plak een TMDB-id')
    .fill(String(FILMS.pulpFiction.tmdbId));
  await queue.getByRole('button', { name: `Koppel aan TMDB ${FILMS.pulpFiction.tmdbId}` }).click();
  await expect(page.getByText('Alles gekoppeld')).toBeVisible();
  expect(row(first)).toBe(`${pulp?.id}|f`);

  const second = oldTitle('E2E Geen film', 2001);
  await page.reload();
  await page.getByRole('button', { name: 'Eén voor één' }).click();
  await expect(queue).toContainText('E2E Geen film');
  await queue.getByRole('button', { name: 'Geen film, weggooien' }).click();
  await expect(page.getByText('Alles gekoppeld')).toBeVisible();
  expect(row(second)).toBe('-|t');

  await page.goto('/admin/audit');
  const audit = page.getByTestId('admin-audit');
  const entry = audit.getByTestId('audit-entry').first();
  await expect(entry).toContainText('gooide een oude titel weg');
  await entry.getByRole('button', { name: 'Terugdraaien' }).click();
  await expect(audit.getByTestId('audit-entry').first()).toContainText(
    'draaide terug: gooide een oude titel weg',
  );
  expect(row(second)).toBe('-|f');
  e2eSql(`update unmatched_title set discarded = true where id = ${second}`);
});
