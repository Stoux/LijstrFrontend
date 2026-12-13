import { expect, test } from './fixtures';

test('fix list: link, skip and discard old titles, then undo the discard from the audit log', async ({
  page,
  api,
}) => {
  await page.goto('/admin/niet-gematcht');
  const section = page.getByTestId('admin-unmatched');
  await expect(page.getByTestId('unmatched-left')).toHaveText('3 te gaan');
  await expect(section.getByTestId('unmatched-item')).toHaveCount(3);

  // one by one: 1 picks the first candidate, S skips
  await section.getByRole('button', { name: 'Eén voor één' }).click();
  const queue = page.getByTestId('unmatched-queue');
  await expect(queue).toContainText('Harbour Lights (Director’s Cut)');
  await page.keyboard.press('1');
  await expect(page.getByText('Gekoppeld: Harbour Lights (6 ratings)')).toBeVisible();
  await expect(page.getByTestId('unmatched-left')).toHaveText('2 te gaan');
  expect(api.requestsTo('POST', '/admin/unmatched-titles/1/resolve')[0].body).toEqual({
    tmdbId: 7001,
  });

  await expect(queue).toContainText('Glass Orchrad');
  await page.keyboard.press('s');
  await expect(queue).toContainText('Test test');
  // not in the candidates: a pasted TMDB id
  await queue.getByPlaceholder('Zoek in TMDB of plak een TMDB-id').fill('7099');
  await queue.getByRole('button', { name: 'Koppel aan TMDB 7099' }).click();
  await expect(page.getByTestId('unmatched-left')).toHaveText('1 te gaan');
  await queue.getByRole('button', { name: 'Geen film, weggooien' }).click();
  await expect(page.getByText('Alles gekoppeld')).toBeVisible();

  // the audit log has it, and the discard can be undone
  await page.goto('/admin/audit');
  const audit = page.getByTestId('admin-audit');
  await expect(audit.getByTestId('audit-entry').first()).toContainText('gooide een oude titel weg');
  await audit.getByRole('button', { name: 'Koppelen' }).click();
  await expect(audit.getByTestId('audit-entry')).toHaveCount(3);
  await audit
    .getByTestId('audit-entry')
    .first()
    .getByRole('button', { name: 'Terugdraaien' })
    .click();
  await expect(audit.getByTestId('audit-entry').first()).toContainText(
    'draaide terug: gooide een oude titel weg',
  );
  await expect(audit.getByTestId('audit-entry').nth(1)).toContainText('teruggedraaid');
});

test('titles: merge a duplicate, and a rematch onto a taken film becomes a merge', async ({
  page,
  api,
}) => {
  await page.goto('/admin/titels');
  const dupe = page.getByTestId('dupe');
  await expect(dupe).toContainText('Zelfde IMDb-id · Blijft: Salt Dunes');
  await dupe.getByRole('button', { name: 'Andersom' }).click();
  await expect(dupe).toContainText('Blijft: Salt Dunes (3D)');
  await dupe.getByRole('button', { name: 'Andersom' }).click();
  await dupe.getByRole('button', { name: 'Samenvoegen' }).click();
  await expect(page.getByText('Samengevoegd in Salt Dunes: 3 dingen verhuisd')).toBeVisible();
  expect(api.requestsTo('POST', '/admin/titles/merge')[0].body).toEqual({ keep: 41, drop: 42 });
  await expect(page.getByText('Geen dubbele titels gevonden.')).toBeVisible();

  // find both sides by name: the Lijstr title, then the right film on TMDB
  const fix = page.getByTestId('fix-match');
  const film = api.films.rows.find((r) => r.id === 3);
  await fix.getByPlaceholder('Zoek de titel in Lijstr').fill(film?.title ?? '');
  await page
    .getByTestId('fix-title-hits')
    .getByRole('button', { name: /· id 3$/ })
    .click();
  await expect(fix).toContainText(film?.title ?? '');
  await fix.getByPlaceholder('Zoek de juiste film op TMDB, of plak het id').fill('Paper Lan');
  await page
    .getByTestId('fix-tmdb-hits')
    .getByRole('button', { name: /tmdb 9001/ })
    .click();
  await expect(fix).toContainText('Paper Lantern (2024)');
  await fix.getByRole('button', { name: 'Match wijzigen' }).click();
  await expect(page.getByTestId('tmdb-taken')).toContainText('Copper Moon');
  await fix.getByRole('button', { name: 'Samenvoegen met Copper Moon' }).click();
  await expect
    .poll(() => api.requestsTo('POST', '/admin/titles/merge').at(-1)?.body)
    .toEqual({
      keep: 77,
      drop: 3,
    });
});

test('titles: the id fields still work without search', async ({ page, api }) => {
  await page.goto('/admin/titels');
  const fix = page.getByTestId('fix-match');
  await fix.getByPlaceholder('Lijstr-id van de titel').fill('3');
  await fix.getByRole('button', { name: 'Ophalen' }).click();
  await fix.getByPlaceholder('Zoek de juiste film op TMDB, of plak het id').fill('8123');
  await fix.getByRole('button', { name: 'Match wijzigen' }).click();
  await expect
    .poll(() => api.requestsTo('POST', '/admin/titles/3/rematch').at(-1)?.body)
    .toEqual({
      tmdbId: 8123,
    });
});

test('episode order: set a show to one of its TMDB groups', async ({ page, api }) => {
  await page.route(/\/api\/v1\/search\?.*kind=show/, (route) =>
    route.fulfill({
      json: {
        local: [{ id: 5001, kind: 'show', title: 'Night Frontier', year: 2002, onGroupLists: [] }],
        tmdb: [],
      },
    }),
  );
  await page.goto('/admin/volgorde');
  const picker = page.getByTestId('order-picker');
  await picker.getByPlaceholder('Zoek een serie in Lijstr').fill('Night');
  await picker.getByRole('button', { name: 'Night Frontier (2002)' }).click();
  await picker.getByLabel('Volgorde').selectOption('g-dvd');
  await picker.getByRole('button', { name: 'Opslaan' }).click();
  await expect
    .poll(() => api.requestsTo('PUT', '/admin/shows/5001/episode-order').at(-1)?.body)
    .toEqual({
      groupId: 'g-dvd',
    });
});

test('jobs show the failing one and run another now', async ({ page, api }) => {
  await page.goto('/admin/jobs');
  const jobs = page.getByTestId('admin-jobs');
  await expect(jobs).toContainText('MDBList: 429 Too Many Requests');
  await jobs
    .getByRole('button', { name: 'tmdb-episodes nu draaien' })
    .filter({ visible: true })
    .click();
  await expect(page.getByText('tmdb-episodes gestart')).toBeVisible();
  expect(api.requestsTo('POST', '/admin/jobs/tmdb-episodes/run')).toHaveLength(1);
});

test('feedback: new items with their screenshot, mark one done', async ({ page }) => {
  await page.goto('/admin/feedback');
  const section = page.getByTestId('admin-feedback');
  await expect(section.getByTestId('feedback-item')).toHaveCount(1);
  await expect(section.getByTestId('feedback-shot')).toHaveAttribute(
    'src',
    '/api/v1/admin/feedback/1/screenshot',
  );
  await section.getByRole('button', { name: 'Afgehandeld' }).last().click();
  await expect(section.getByTestId('feedback-item')).toHaveCount(0);
  await section.getByRole('button', { name: 'Alles' }).click();
  await expect(section.getByTestId('feedback-item')).toHaveCount(2);
});

test('quotes and memes: add, edit, delete', async ({ page }) => {
  await page.route('https://memes.voorbeeld.nl/**', (route) =>
    route.fulfill({
      contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
    }),
  );
  await page.goto('/admin/quotes');
  const section = page.getByTestId('admin-quotes');
  await section.getByPlaceholder('Nieuwe quote').fill('Nog één aflevering.');
  await section.getByRole('button', { name: 'Toevoegen' }).first().click();
  await expect(section.getByTestId('quote')).toHaveCount(2);
  await section.getByTestId('quote').first().getByRole('button', { name: 'Verwijderen' }).click();
  await expect(section.getByTestId('quote')).toHaveCount(1);

  await section.getByPlaceholder('Afbeelding (URL)').fill('https://memes.voorbeeld.nl/a.gif');
  await section.getByPlaceholder('Onderschrift (optioneel)').fill('Ik als de aftiteling begint');
  await section.getByRole('button', { name: 'Toevoegen' }).last().click();
  await expect(section.getByTestId('meme')).toContainText('Ik als de aftiteling begint');
});

test('episode order suggestions and connections', async ({ page }) => {
  await page.goto('/admin/volgorde');
  await expect(page.getByTestId('order-suggestion')).toContainText('DVD-volgorde');
  await page.getByRole('button', { name: 'Overnemen' }).click();
  await expect(page.getByText('Volgorde van Night Frontier aangepast')).toBeVisible();
  await expect(page.getByText('Geen openstaande voorstellen.')).toBeVisible();

  await page.goto('/admin/koppelingen');
  const rows = page.getByTestId('connection');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('gezond');
  await expect(rows.last()).toContainText('geen contact');
  await expect(rows.last()).toContainText('nog nooit ok');
});
