import { expect, test } from './fixtures';

test.describe('integrations', () => {
  test('a new Jellyfin connection through all steps', async ({ page, api }) => {
    await page.goto('/instellingen/integraties');
    await expect(page.getByTestId('connections-empty')).toBeVisible();
    await page.getByTestId('new-connection').click();

    // 1 Type
    await page
      .getByTestId('step-type')
      .getByRole('button', { name: /Jellyfin/ })
      .click();

    // 2 Verbinding: the test must pass first
    const step = page.getByTestId('step-connection');
    await step.getByRole('textbox', { name: 'Naam' }).fill('Mediaserver thuis');
    await step.getByRole('textbox', { name: 'Base URL' }).fill('http://kapot');
    await step.getByLabel('API-key').fill('sleutel123');
    await step.getByRole('button', { name: 'Verbinding testen' }).click();
    await expect(page.getByTestId('test-result')).toHaveText('Geen antwoord van de server.');
    await expect(page.getByTestId('step-next')).toBeDisabled();
    await step.getByRole('textbox', { name: 'Base URL' }).fill('https://media.voorbeeld.nl');
    await step.getByRole('button', { name: 'Verbinding testen' }).click();
    await expect(page.getByTestId('test-result')).toContainText('✓ Mediaserver thuis 10.11.0');
    await page.getByTestId('step-next').click();
    expect(api.requestsTo('POST', '/connections').at(-1)?.body).toEqual({
      name: 'Mediaserver thuis',
      baseUrl: 'https://media.voorbeeld.nl',
      kind: 'jellyfin',
      apiKey: 'sleutel123',
    });

    // 3 Gebruikers: confirm the suggestion, link an unmatched account by hand
    const mapping = page.getByTestId('account-mapping');
    await mapping.getByRole('button', { name: 'fleur.w bevestigen' }).click();
    await expect(mapping.getByTestId('account-row').nth(1)).toContainText('gekoppeld');
    await mapping
      .getByRole('combobox', { name: 'Wie is woonkamer?' })
      .selectOption({ label: 'Lotte Smit' });
    await expect(mapping.getByTestId('account-row').nth(2)).toContainText('Lotte Smit');
    const id = api.integrations.connections[0].id;
    expect(api.requestsTo('PUT', `/connections/${id}/accounts/srv-3`).at(-1)?.body).toEqual({
      state: 'confirmed',
      userId: 4,
    });
    await page.getByTestId('step-next').click();

    // 4 Toegang
    await page.getByTestId('access-picker').getByRole('button', { name: 'Fleur de Wit' }).click();
    await page.getByTestId('step-next').click();
    expect(api.requestsTo('PUT', `/connections/${id}/access`).at(-1)?.body).toEqual({
      userIds: [1, 2],
    });

    // 5 Webhook: waits for the first event
    await expect(page.getByTestId('webhook-url')).toHaveValue(/hooks\/jellyfin\/c_/);
    await expect(page.getByTestId('webhook-status')).toContainText('Eerste event ontvangen', {
      timeout: 10_000,
    });
    await page.getByTestId('step-next').click();

    await expect(page).toHaveURL('/instellingen/integraties');
    await expect(page.getByTestId('connection')).toContainText('Mediaserver thuis');
  });

  test('edit: auto-log, sync and delete', async ({ page, api }) => {
    await page.goto('/instellingen/integraties/nieuw');
    await page
      .getByTestId('step-type')
      .getByRole('button', { name: /Jellyfin/ })
      .click();
    await page.getByRole('textbox', { name: 'Base URL' }).fill('https://media.voorbeeld.nl');
    await page.getByLabel('API-key').fill('sleutel123');
    await page.getByRole('button', { name: 'Verbinding testen' }).click();
    await page.getByTestId('step-next').click();
    const id = api.integrations.connections[0].id;

    await page.goto(`/instellingen/integraties/${id}`);
    await page.getByTestId('auto-log').check();
    await page.getByTestId('library-sync').getByRole('button', { name: 'Nu syncen' }).click();
    await expect(page.getByTestId('library-sync')).toContainText('3.412');
    await page.getByTestId('save-connection').click();
    expect(api.requestsTo('PATCH', `/connections/${id}`).at(-1)?.body).toMatchObject({
      autoLog: true,
    });
    await expect(page).toHaveURL('/instellingen/integraties');

    await page.getByRole('link', { name: 'Bewerken' }).click();
    await page.getByRole('button', { name: 'Verwijderen' }).click();
    await page.getByRole('button', { name: 'Verwijderen' }).click();
    await expect(page.getByTestId('connections-empty')).toBeVisible();
  });

  test('without the permission: no access', async ({ page, api }) => {
    api.loginAs('fleur');
    await page.goto('/instellingen/integraties');
    await expect(page.getByTestId('new-connection')).toHaveCount(0);
  });

  test('a Seerr connection: Type → Verbinding → Aanvragen → Toegang', async ({ page, api }) => {
    await page.goto('/instellingen/integraties/nieuw');
    await page.getByTestId('step-type').getByRole('button', { name: /Seerr/ }).click();
    await page.getByRole('textbox', { name: 'Base URL' }).fill('https://aanvragen.voorbeeld.nl');
    await page.getByLabel('API-key').fill('sleutel123');
    await page.getByRole('button', { name: 'Verbinding testen' }).click();
    await page.getByTestId('step-next').click();

    await expect(page.getByTestId('seerr-server-show')).toHaveValue('2');
    await page.getByTestId('step-next').click();
    const id = api.integrations.connections[0].id;
    expect(api.requestsTo('PATCH', `/connections/${id}`).at(-1)?.body).toEqual({
      settings: {
        movieDefaults: { serverId: 1, is4k: false, profileId: 4, rootFolder: '/media/films' },
        showDefaults: { serverId: 2, is4k: false, profileId: 4, rootFolder: '/media/series' },
      },
    });
    await expect(page.getByTestId('step-access')).toBeVisible();
    await page.getByTestId('step-next').click();
    await expect(page).toHaveURL('/instellingen/integraties');
  });
});

test.describe('playback suggestions and requests', () => {
  test('the inbox confirms a batch of suggestions (Home points there)', async ({ page, api }) => {
    await page.goto('/');
    await page.getByTestId('suggestions-teaser').click();
    await expect(page).toHaveURL('/inbox?sectie=playback');
    const card = page.getByTestId('suggestions');
    await expect(card.getByTestId('suggestion')).toHaveCount(3);
    await expect(card).toContainText('S1E1, S1E2');
    await card.getByRole('checkbox', { name: 'Het Laatste Licht loggen' }).uncheck();
    await expect(page.getByTestId('suggestions-confirm')).toHaveText(/2 bevestigen/i);
    await page.getByTestId('suggestions-confirm').click();
    await expect(card.getByTestId('suggestion')).toHaveCount(1);
    expect(api.requestsTo('POST', '/me/suggestions/confirm').at(-1)?.body).toEqual({
      ids: [1, 3],
    });

    await card.getByRole('button', { name: 'Het Laatste Licht: niet loggen' }).click();
    await expect(page.getByTestId('suggestions')).toHaveCount(0);
    expect(api.requestsTo('POST', '/me/suggestions/2/dismiss')).toHaveLength(1);
  });

  test('request a film through Seerr from its page', async ({ page, api }) => {
    await page.goto('/film/3');
    // the summary is in the desktop sidebar and above the tabs on mobile: the visible one
    const badge = page.getByTestId('server-badge').filter({ visible: true });
    await expect(badge).toContainText('Niet op een server');
    await badge.getByTestId('request-open').click();
    await page.getByTestId('request-send').click();
    await expect(badge).toContainText('Aangevraagd');
    expect(api.requestsTo('POST', '/requests').at(-1)?.body).toEqual({
      titleId: 3,
      connectionId: 90,
      seasons: [],
    });
  });

  test('request series seasons', async ({ page, api }) => {
    await page.goto('/series/5001');
    const badge = page.getByTestId('server-badge').filter({ visible: true });
    await badge.getByTestId('request-open').click();
    const dialog = page.getByTestId('request-dialog');
    await dialog.getByText('S1', { exact: true }).click();
    await expect(page.getByTestId('request-send')).toContainText('15 seizoenen aanvragen');
    await page.getByTestId('request-send').click();
    expect(
      (api.requestsTo('POST', '/requests').at(-1)?.body as { seasons: number[] }).seasons,
    ).toHaveLength(15);
  });

  test('a title on a server says where, with a link', async ({ page }) => {
    await page.goto('/film/1');
    const badge = page.getByTestId('server-badge').filter({ visible: true });
    await expect(badge).toHaveAttribute('data-state', 'available');
    await expect(badge).toContainText('Op Jellyfin van Joris');
    await expect(badge.getByTestId('server-open')).toHaveAttribute(
      'href',
      'https://media.voorbeeld.nl/web/#/details?id=1',
    );
    await expect(badge.getByTestId('request-open')).toHaveCount(0);
  });

  test('without server access: no badge', async ({ page, api }) => {
    api.integrations.targets.length = 0;
    for (const key of Object.keys(api.integrations.servers)) delete api.integrations.servers[key];
    await page.goto('/film/3');
    await expect(page.getByTestId('title-summary').filter({ visible: true })).toBeVisible();
    await expect(page.getByTestId('server-badge')).toHaveCount(0);
  });

  for (const [list, titles] of [
    ['/films', 2],
    ['/series', 1],
  ] as const) {
    test(`the "Op server" filter on ${list}`, async ({ page, api }) => {
      const names = new Set([
        ...api.films.rows.filter((r) => api.integrations.servers[r.id]).map((r) => r.title),
        ...api.series.snapshot.rows
          .filter((r) => api.integrations.servers[r.id])
          .map((r) => r.title),
      ]);
      await page.goto(list);
      await page.getByRole('button', { name: 'Filters' }).click();
      await page.getByTestId('filters-panel').getByLabel('Op server').check();
      await page.getByTestId('filters-panel').getByRole('button', { name: 'Klaar' }).click();
      const rows = page.getByTestId('row-title').filter({ visible: true });
      await expect(rows).toHaveCount(titles);
      for (const t of await rows.allTextContents()) expect(names.has(t.trim())).toBe(true);
    });
  }
});
