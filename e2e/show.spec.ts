import { expect, test } from './fixtures';
import { LONG_SHOW, totalAired } from './series-fixture';
import type { MockApi } from './mock-api';

/** A show where the viewer (Robin, id 1) is somewhere in the middle and still watching. */
function watchingShow(api: MockApi) {
  const show = api.series.world.find((s) => {
    const me = s.viewers.find((v) => v.user.id === 1);
    return me && !me.stopped && me.seen > 2 && me.seen < totalAired(s) - 2;
  });
  if (!show) throw new Error('fixture has no show in progress');
  return show;
}

function finishedShow(api: MockApi) {
  const show = api.series.world.find((s) => {
    const me = s.viewers.find((v) => v.user.id === 1);
    return me && me.seen >= totalAired(s) && s.id > LONG_SHOW + 2;
  });
  if (!show) throw new Error('fixture has no finished show');
  return show;
}

test.describe('show page', () => {
  test('opens on Meningen with the heatmap at 16 seasons and the IMDb row', async ({
    page,
    consoleErrors,
  }) => {
    await page.goto(`/series/${LONG_SHOW}`);
    await expect(page.getByTestId('show-title')).toHaveText('Lantern Precinct');
    const heat = page.getByTestId('heatmap');
    await expect(heat.getByRole('button', { name: 'S16', exact: true })).toBeAttached();
    await expect(heat.getByText('IMDb')).toBeVisible();
    await expect(page.getByTestId('person-card').first()).toContainText('Jij');
    await expect(page.getByTestId('show-summary').filter({ visible: true })).toContainText(
      'kijken nu',
    );
    expect(consoleErrors).toEqual([]);
  });

  test('puts the show on the group list and your own lists from the hero', async ({
    page,
    api,
  }) => {
    await page.goto(`/series/${LONG_SHOW}`);
    await page.getByTestId('show-lists').click();
    const toggle = page.getByTestId('group-list-toggle');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(api.requestsTo('POST', `/groups/de-lijstr-og/titles/${LONG_SHOW}`)).toHaveLength(1);

    const top = page.getByTestId('my-list-toggle').filter({ hasText: 'Mijn top 3' });
    await expect(top).toHaveAttribute('aria-checked', 'false');
    await top.click();
    await expect(top).toHaveAttribute('aria-checked', 'true');
    expect(api.requestsTo('POST', '/lists/2/items').at(-1)?.body).toEqual({ titleId: LONG_SHOW });
  });

  test('a 2014 line is one card above the quick answers, not your progress', async ({
    page,
    api,
  }) => {
    const show = api.series.world.find((s) => !s.viewers.some((v) => v.user.id === 1));
    if (!show) throw new Error('fixture has no show the viewer never touched');
    const hint = { source: 'site_2014', hint: '++', startScore: 8.2, seen: 'yes' };
    api.series.hints.set(show.id, {
      ...hint,
      progress: 'upto',
      upto: 2,
      seasons: 3,
      comment: 'Mooi',
    });
    await page.goto(`/series/${show.id}`);

    const card = page.getByTestId('hint-card');
    await expect(card.getByTestId('import-hint')).toHaveText('In 2014: t/m S2 · ++');
    await expect(card).toContainText('“Mooi”');
    await expect(page.getByTestId('seen-question')).toBeVisible();
  });

  test('an admin makes a series review members-only from the show page', async ({ page }) => {
    await page.goto(`/series/${LONG_SHOW}`);
    const toggle = page.getByTestId('review-visibility').first();
    await expect(toggle).toHaveText('alleen leden');
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && /\/api\/v1\/ratings\/\d+\/visibility$/.test(r.url()),
    );
    await toggle.click();
    expect((await put).postDataJSON()).toEqual({ visibility: 'members' });
    await expect(toggle).toHaveText('openbaar maken');
  });

  test('switches tabs: seasons, discussion and timeline', async ({ page }) => {
    await page.goto(`/series/${LONG_SHOW}`);
    await page.getByRole('tab', { name: /Seizoenen/ }).click();
    await expect(page.getByTestId('seasons-tab').getByText('Seizoen 16')).toBeVisible();
    await page.getByRole('tab', { name: /Discussie/ }).click();
    await expect(page.getByTestId('discussion')).toContainText('rewatch vanaf seizoen 1');
    await page.getByRole('tab', { name: /Tijdlijn/ }).click();
    await expect(page.getByTestId('timeline')).toContainText('gaf de serie een');
    await page.getByTestId('timeline').getByRole('button', { name: 'Serie' }).click();
    await expect(page.getByTestId('timeline')).toContainText('IMDb 8.1 → 8.2');
  });

  test('checks in the next episode in place and rates it in the sheet', async ({ page, api }) => {
    const show = watchingShow(api);
    // S1E2 next: never a finale
    const me = show.viewers.find((v) => v.user.id === 1);
    if (me) me.seen = 1;
    const before = 1;
    await page.goto(`/series/${show.id}`);
    const button = page.getByTestId('checkin-next');
    const code = (await button.textContent())?.trim() ?? '';
    await button.click();
    const sheet = page.getByTestId('checkin-sheet');
    await expect(sheet).toContainText(`${code} gezien`);
    await expect(page.getByTestId('progress-card')).toContainText(`Jij: ${code}`);
    expect(show.viewers.find((v) => v.user.id === 1)?.seen).toBe(before + 1);

    await sheet.getByRole('button', { name: /Goed/ }).click();
    await sheet.getByRole('button', { name: '😂' }).click();
    await sheet.getByRole('button', { name: /Opmerking/ }).click();
    await sheet.getByRole('textbox', { name: 'Opmerking' }).fill('Wat een plot twist.');
    await sheet.getByRole('button', { name: /Cijfer/ }).click();
    await sheet
      .getByRole('group', { name: `Cijfer voor ${code}` })
      .getByRole('button', { name: '8', exact: true })
      .click();
    await expect(sheet.getByTestId('score-value')).toHaveText('8.0');
    await expect(page.getByTestId('checkin-done')).toContainText('8.0 · 👍 · 😂 · 💬');
    await page.getByTestId('checkin-done').click();
    await expect(sheet).toHaveCount(0);
    const epId = Number(
      api.requests
        .find((r) => r.method === 'POST' && r.path.endsWith('/checkin'))
        ?.path.split('/')[2],
    );
    expect(api.requestsTo('PUT', `/episodes/${epId}/opinion`).at(-1)?.body).toEqual({
      t: 1,
      s: 8,
    });
    expect(api.requestsTo('POST', `/titles/${show.id}/comments`).at(-1)?.body).toMatchObject({
      bodyMd: 'Wat een plot twist.',
      episodeId: epId,
    });
  });

  test('Ongedaan in the sheet takes the check-in back', async ({ page, api }) => {
    const show = watchingShow(api);
    await page.goto(`/series/${show.id}`);
    const before = (await page.getByTestId('progress-card').textContent()) ?? '';
    await page.getByTestId('checkin-next').click();
    await page.getByTestId('checkin-sheet').getByRole('button', { name: 'Ongedaan' }).click();
    await expect(page.getByTestId('checkin-sheet')).toHaveCount(0);
    await expect
      .poll(() => api.requests.some((r) => r.method === 'DELETE' && r.path.startsWith('/watches/')))
      .toBe(true);
    expect(before).toContain('Jij:');
  });

  test('the last episode of a season continues with the finale', async ({ page, api }) => {
    const show = watchingShow(api);
    const me = show.viewers.find((v) => v.user.id === 1);
    if (me) me.seen = show.aired[0] - 1;
    await page.goto(`/series/${show.id}`);
    await page.getByTestId('checkin-next').click();
    await expect(page.getByTestId('checkin-done')).toContainText('Verder');
    await page.getByTestId('checkin-done').click();
    await expect(page.getByTestId('checkin-finale')).toHaveText('Seizoen 1 uitgekeken');
    const sheet = page.getByTestId('checkin-sheet');
    await expect(sheet).toContainText('Berekend: 7.6');

    await sheet.getByRole('button', { name: '9', exact: true }).click();
    await sheet.getByTestId('checkin-finale-done').click();
    await expect(sheet).toHaveCount(0);
    expect(api.requestsTo('POST', `/shows/${show.id}/log`).at(-1)?.body).toEqual({
      mode: 'new',
      rating: { s: 9 },
      season: 1,
    });
  });

  test('stopping asks first, then shows the stop in red', async ({ page, api }) => {
    const show = watchingShow(api);
    await page.goto(`/series/${show.id}`);
    await page.getByTestId('status-menu').click();
    await page.getByRole('menuitem', { name: /Gestopt/ }).click();
    await expect(page.getByTestId('stop-confirm')).toContainText('je voortgang blijft bewaard');
    await page.getByTestId('stop-confirm').getByRole('button', { name: 'Stoppen' }).click();
    await expect(page.getByTestId('progress-card')).toContainText('Gestopt bij');
    expect(api.requestsTo('PUT', `/shows/${show.id}/settings`).at(-1)?.body).toEqual({
      status: 'stopped',
    });
  });

  test('a finished show starts a rewatch with its own line', async ({ page, api }) => {
    const show = finishedShow(api);
    await page.goto(`/series/${show.id}`);
    await page.getByRole('button', { name: 'Opnieuw kijken' }).click();
    await page.getByRole('button', { name: 'Start rewatch' }).click();
    await expect(page.getByTestId('rewatch-line')).toContainText('Rewatch: net begonnen');
    await page.getByTestId('rewatch-line').getByRole('button', { name: 'S1E1' }).click();
    await expect(page.getByTestId('rewatch-line')).toContainText('Rewatch: S1E1');
    expect(
      api.requestsTo('POST', `/episodes/${show.id * 10_000 + 101}/checkin`).at(-1)?.body,
    ).toEqual({
      run: true,
    });
  });

  test('suggests another episode order from the ⋯ menu', async ({ page, api }) => {
    await page.goto(`/series/${LONG_SHOW}`);
    await page.getByTestId('show-more').click();
    await page.getByRole('menuitem', { name: 'Afleveringsvolgorde voorstellen' }).click();
    const dialog = page.getByTestId('order-dialog');
    await dialog.getByText('DVD-volgorde').click();
    await dialog.getByRole('button', { name: 'Voorstellen' }).click();
    await expect(page.getByText('Voorgesteld, een admin kijkt ernaar')).toBeVisible();
    expect(
      api.requestsTo('POST', `/shows/${LONG_SHOW}/episode-order-suggestions`).at(-1)?.body,
    ).toEqual({
      groupId: 'g-dvd',
    });
  });

  test('a review by someone further along stays hidden until tapped', async ({ page, api }) => {
    const show = watchingShow(api);
    const me = show.viewers.find((v) => v.user.id === 1);
    const ahead = show.viewers.find((v) => v.user.id !== 1) ?? show.viewers[0];
    ahead.seen = Math.max(ahead.seen, (me?.seen ?? 0) + 1);
    ahead.review = 'Het einde verpest alles achteraf.';
    ahead.seriesScore ??= 7;
    await page.goto(`/series/${show.id}`);
    const card = page.locator(`#rv-${ahead.user.id}`);
    await expect(card).toContainText('je bent nog niet zo ver');
    await card.getByRole('button', { name: 'Toon de review' }).click();
    await expect(card.getByTestId('review-text')).toHaveText('Het einde verpest alles achteraf.');
  });
});
