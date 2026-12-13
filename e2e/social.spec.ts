import { expect, test } from './fixtures';
import { MockApi } from './mock-api';

test.describe('home blocks', () => {
  test('recent reviews, the feed and what is coming up', async ({ page, consoleErrors }) => {
    await page.goto('/');
    const reviews = page.getByTestId('home-reviews');
    await expect(reviews.getByTestId('home-review')).toHaveCount(1);
    await expect(reviews.getByTestId('home-review')).toContainText('Fleur');
    await expect(reviews.getByTestId('home-rating')).toHaveCount(2);
    await expect(page.getByTestId('home-feed-row').first()).toContainText('De Stille Rivier');
    await expect(page.getByTestId('agenda-row').first()).toBeVisible();
    // the inbox's unread count joins Te doen
    await expect(page.getByTestId('todo-inbox')).toHaveAttribute('href', '/inbox');

    await reviews.getByRole('link', { name: /Alle reviews en ratings/ }).click();
    await expect(page).toHaveURL('/feed?types=ratings,reviews');
    expect(consoleErrors).toEqual([]);
  });

  test('Mijn reviewers: only the people you pinned', async ({ page, api }) => {
    const fleur = api.users.find((u) => u.username === 'fleur');
    api.pins = fleur ? [fleur.id] : [];
    await page.goto('/');
    const reviews = page.getByTestId('home-reviews');
    await expect(reviews.getByTestId('home-rating')).toHaveCount(2);
    await reviews.getByTestId('reviews-pinned').click();
    await expect(reviews.getByTestId('home-rating')).toHaveCount(1);
    await expect(reviews.getByTestId('home-review')).toContainText('Fleur');
    expect(api.requestsTo('GET', '/feed').some((r) => r.query['reviewers'] === 'pins')).toBe(true);

    // nobody pinned: a way to pick them
    api.pins = [];
    await page.reload();
    await page.getByTestId('reviews-pinned').click();
    await expect(page.getByTestId('home-reviews-empty')).toContainText('Reviewers kiezen');
  });
});

test.describe('feed', () => {
  test('bundles, gates, reactions and an inline reply', async ({ page, api }) => {
    await page.goto('/feed');
    const feed = page.getByTestId('feed');
    await expect(feed.getByTestId('feed-item').first()).toContainText('schreef een review bij');
    // markdown: bold renders, the spoiler stays blurred until tapped
    await expect(feed.locator('b', { hasText: 'traag' })).toBeVisible();
    await feed.getByTestId('md-spoiler').first().click();
    await expect(feed).toContainText('de brug');

    // a bundle of two scores unfolds into both
    await feed.getByTestId('feed-bundle').filter({ hasText: '2 mensen' }).click();
    await expect(feed).toContainText('Fleur');

    // an episode comment past your progress
    await expect(feed.getByTestId('feed-gated')).toContainText('S3E5');
    await feed.getByTestId('feed-gated').click();
    await expect(feed).toContainText('Die cliffhanger');

    const review = feed.getByTestId('feed-item').first();
    await review.getByTestId('react-open').click();
    await review.getByRole('menuitem', { name: '😂' }).click();
    await expect(review.getByRole('button', { name: '😂 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      api.requestsTo('PUT', `/ratings/501/reactions/${encodeURIComponent('😂')}`),
    ).toHaveLength(1);

    await review.getByTestId('feed-reply').click();
    await review.getByTestId('composer-input').fill('Helemaal eens.');
    await review.getByRole('button', { name: 'Plaatsen' }).click();
    await expect
      .poll(() => api.requestsTo('POST', '/titles/1/comments').at(-1)?.body)
      .toMatchObject({ bodyMd: 'Helemaal eens.', onUser: 2 });
  });

  test('filters by type', async ({ page, api, isMobile }) => {
    await page.goto('/feed');
    await expect(page.getByTestId('feed-item').first()).toBeVisible();
    if (isMobile) {
      await page
        .getByRole('group', { name: 'Laat zien' })
        .getByRole('button', { name: 'Reviews' })
        .click();
    } else {
      await page.getByTestId('feed-sidebar').getByRole('button', { name: 'Alleen tekst' }).click();
    }
    await expect.poll(() => api.requestsTo('GET', '/feed').at(-1)?.query['types']).toBeTruthy();
    if (!isMobile) {
      await expect(page.getByTestId('feed-sidebar')).toContainText('Deze week');
      await expect(page.getByTestId('feed-sidebar')).toContainText('Lantern Precinct');
    }
  });
});

test.describe('inbox', () => {
  test('met jou gezien, reminders and read all', async ({ page, api }) => {
    await page.goto('/inbox');
    await expect(page.getByTestId('inbox-badge').filter({ visible: true })).toHaveText('8');

    const withYou = page.getByTestId('inbox-with');
    // when and where, from their watch
    await expect(withYou.getByTestId('inbox-watched')).toHaveText('za 14 nov · Bioscoop');
    await withYou.getByRole('button', { name: 'Klopt' }).click();
    await expect(page.getByTestId('rate-after')).toContainText('+ Cijfer');
    expect(api.requestsTo('POST', '/me/seen-suggestions/61/confirm')).toHaveLength(1);

    const reminders = page.getByTestId('inbox-reminders');
    await reminders.getByRole('button', { name: 'Later' }).click();
    expect(api.requestsTo('POST', '/me/inbox/16/done')).toHaveLength(1);

    await page.getByRole('button', { name: 'Alles gelezen' }).click();
    await expect(page.getByTestId('inbox-badge')).toHaveCount(0);
    expect(api.requestsTo('POST', '/me/inbox/read').at(-1)?.body).toEqual({});
  });

  test('a section on its own, reply inline to a mention', async ({ page, api, isMobile }) => {
    await page.goto('/inbox');
    if (isMobile) await page.getByRole('tab', { name: /Op jouw dingen/ }).click();
    else await page.getByRole('button', { name: /Op jouw dingen/ }).click();
    await expect(page.getByTestId('inbox-with')).toHaveCount(0);
    const mention = page.getByTestId('inbox-item').filter({ hasText: 'noemde je bij' });
    // what they wrote, mention linked
    await expect(mention.getByTestId('inbox-quote')).toContainText(
      'jij was er toch bij in de IMAX?',
    );
    const reply = page.getByTestId('inbox-item').filter({ hasText: 'reageerde op je review' });
    await expect(reply.getByTestId('inbox-quote').locator('b')).toHaveText('z’n');
    // and yours it answers, as plain text
    await expect(reply.getByTestId('inbox-answered')).toHaveText(
      'jij: “Te lang, maar wat een einde.”',
    );
    await expect(mention.getByTestId('inbox-answered')).toHaveCount(0);
    await mention.getByRole('button', { name: 'Reageer' }).click();
    await mention.getByTestId('composer-input').fill('Klopt, rij 7.');
    await mention.getByRole('button', { name: 'Plaatsen' }).click();
    await expect
      .poll(() => api.requestsTo('POST', '/titles/1/comments').at(-1)?.body)
      .toMatchObject({ bodyMd: 'Klopt, rij 7.', parentId: 801 });
  });

  test('a new episode checks in from the inbox with the usual sheet', async ({ page, api }) => {
    await page.goto('/inbox?sectie=episodes');
    const item = page.getByTestId('inbox-item').filter({ hasText: 'S4E1' });
    await item.getByTestId('inbox-checkin').click();
    await expect(page.getByTestId('checkin-sheet')).toBeVisible();
    // translated: the series scope sits on the inbox route too
    await expect(page.getByTestId('checkin-sheet')).toContainText('Lantern Precinct');
    await expect(page.getByTestId('checkin-sheet')).not.toContainText('checkin.');
    expect(api.requestsTo('POST', '/episodes/50010401/checkin')).toHaveLength(1);
    await expect(item).toHaveCount(0);
  });
});

test.describe('threads', () => {
  test('mentions, members only, edit and delete', async ({ page, api }) => {
    await page.goto('/film/1');
    await page.getByRole('tab', { name: 'Discussie' }).click();
    const box = page.getByTestId('composer-input');
    await box.fill('Kijk je mee, @fl');
    await expect(page.getByTestId('mention-list')).toContainText('Fleur de Wit');
    await box.press('Enter');
    await expect(box).toHaveValue('Kijk je mee, @fleur ');
    await box.pressSequentially('**vrijdag**?');
    await page.getByTestId('members-only').click();
    await page.getByRole('button', { name: 'Plaatsen' }).click();
    const comment = page.getByTestId('comment').first();
    await expect(comment.getByRole('link', { name: '@fleur' })).toHaveAttribute(
      'href',
      '/profiel/fleur',
    );
    await expect(comment.locator('b', { hasText: 'vrijdag' })).toBeVisible();
    await expect(comment).toContainText('alleen leden');
    expect(api.requestsTo('POST', '/titles/1/comments').at(-1)?.body).toMatchObject({
      visibility: 'members',
      bodyMd: 'Kijk je mee, @fleur **vrijdag**?',
    });

    await comment.getByRole('button', { name: 'Bewerken' }).click();
    await comment.getByRole('textbox', { name: 'Reactie bewerken' }).fill('Kijk je mee, @fleur?');
    await comment.getByRole('button', { name: 'Opslaan' }).click();
    await expect(comment).toContainText('bewerkt');
    const id = api.requests.filter((r) => r.method === 'PATCH').at(-1)?.path;
    expect(id).toMatch(/^\/comments\/\d+$/);

    await comment.getByRole('button', { name: 'Verwijderen' }).click();
    await expect(page.getByTestId('comment')).toHaveCount(0);
    expect(api.requests.filter((r) => r.method === 'DELETE' && r.path === id)).toHaveLength(1);
  });
});

test.describe('settings', () => {
  test('notification matrix and digest', async ({ page, api, isMobile }) => {
    await page.goto('/instellingen/meldingen');
    const section = page.getByTestId('notification-settings');
    const reaction = section
      .getByRole(isMobile ? 'button' : 'switch', { name: 'Emoji-reactie op je dingen: Push' })
      .filter({ visible: true });
    await reaction.click();
    await expect
      .poll(
        () =>
          (
            api.requestsTo('PUT', '/me/notifications').at(-1)?.body as {
              matrix: Record<string, unknown>;
            }
          )?.matrix?.['reaction'],
      )
      .toEqual({ inbox: true, digest: false, push: true });

    await section.getByRole('radio', { name: 'Maandelijks' }).click();
    await section.getByLabel('Dag van de maand').selectOption('15');
    await expect
      .poll(
        () =>
          (api.requestsTo('PUT', '/me/notifications').at(-1)?.body as { digest: unknown })?.digest,
      )
      .toEqual({ interval: 'monthly', day: 15 });
  });

  test('spoiler presets and the custom matrix', async ({ page, api }) => {
    await page.goto('/instellingen/spoilers');
    const section = page.getByTestId('spoiler-settings');
    await section.getByRole('radio', { name: /Streng/ }).click();
    await expect
      .poll(
        () => (api.requestsTo('PUT', '/me/spoilers').at(-1)?.body as { preset: string })?.preset,
      )
      .toBe('strict');
    await section.getByRole('button', { name: 'Zelf instellen' }).click();
    await section
      .getByLabel('Ratings van anderen verbergen bij Serie')
      .filter({ visible: true })
      .click();
    // a changed matrix goes up as the matrix; the server calls it custom
    await expect
      .poll(() => api.requestsTo('PUT', '/me/spoilers').at(-1)?.body)
      .toMatchObject({ matrix: { ratings: { show: true } } });
    await expect(section).toContainText('Zelf ingesteld');
  });

  test('push: permission, subscribe and turn off again', async ({ page, api }) => {
    await page.addInitScript(() => {
      const endpoint = 'https://push.voorbeeld.nl/sub/abc';
      let current: unknown = null;
      const sub = {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: 'p256', auth: 'auth' } }),
        unsubscribe: async () => ((current = null), true),
      };
      const reg = {
        pushManager: {
          getSubscription: async () => current,
          subscribe: async () => (current = sub),
        },
      };
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: { ready: Promise.resolve(reg), getRegistration: async () => reg },
      });
      let permission = 'default';
      // only its presence is checked
      Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} });
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: {
          get permission() {
            return permission;
          },
          requestPermission: async () => (permission = 'granted'),
        },
      });
    });
    await page.goto('/instellingen/meldingen');
    await page.getByTestId('push-allow').click();
    await expect(page.getByTestId('push-row')).toContainText('Aan op dit apparaat');
    expect(api.requestsTo('PUT', '/me/push-subscriptions').at(-1)?.body).toEqual({
      endpoint: 'https://push.voorbeeld.nl/sub/abc',
      keys: { p256dh: 'p256', auth: 'auth' },
    });
    await page.getByRole('button', { name: 'Uitzetten' }).click();
    await expect(page.getByTestId('push-allow')).toBeVisible();
    expect(api.requestsTo('DELETE', '/me/push-subscriptions').at(-1)?.body).toEqual({
      endpoint: 'https://push.voorbeeld.nl/sub/abc',
    });
  });

  test('spoilers "Niks verbergen": an unseen episode shows its title', async ({ page, api }) => {
    const off = { show: false, season: false, episode: false };
    api.social.spoilers = {
      preset: 'none',
      matrix: { stills: off, titles: off, plots: off, comments: off, reactions: off, ratings: off },
    };
    const other = api.series.world[1];
    const me = other.viewers.find((v) => v.user.id === 1);
    if (me) me.seen = 0;
    await page.goto(`/series/${other.id}/aflevering/${other.id * 10_000 + 101}`);
    await expect(page.getByTestId('episode-title')).toHaveText('De val');
  });

  test('no push key on the server: no push row', async ({ page, api }) => {
    api.social.pushKey = null;
    await page.goto('/instellingen/meldingen');
    await expect(page.getByTestId('notification-settings')).toContainText('Digest');
    await expect(page.getByTestId('push-row')).toHaveCount(0);
  });
});

test.describe('compare', () => {
  test('from a profile: the match card', async ({ page }) => {
    await page.goto('/profiel/fleur');
    await page.getByTestId('profile-match').click();
    await expect(page).toHaveURL('/vergelijken/fleur');
  });

  test('pick someone, story cards', async ({ page }) => {
    await page.goto('/vergelijken');
    await page.getByTestId('compare-list').getByRole('link', { name: /Fleur/ }).click();
    await expect(page).toHaveURL('/vergelijken/fleur');
    await expect(page.getByTestId('compare-tiles')).toContainText('82%');
    await expect(page.getByTestId('compare-story')).toHaveCount(5);
    await expect(page.getByTestId('compare-stories')).toContainText('Ruzie: Het Laatste Licht');
  });
});

test.describe('live', () => {
  test('two browsers: a mention shows up live and gets a reply', async ({ page, api, browser }) => {
    // Robin writes in a film's discussion, mentioning Fleur
    await page.goto('/film/1');
    await page.getByRole('tab', { name: 'Discussie' }).click();
    await page.getByTestId('composer-input').fill('@fleur zondag?');
    await page.getByRole('button', { name: 'Plaatsen' }).click();
    await expect(page.getByTestId('comment').first()).toContainText('zondag?');
    const posted = api.requestsTo('POST', '/titles/1/comments').at(-1);
    expect(posted?.body).toMatchObject({ bodyMd: '@fleur zondag?' });

    // Fleur, in her own browser, on the films list
    const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const fleurPage = await other.newPage();
    const fleur = new MockApi().loginAs('fleur');
    fleur.social.inbox = [];
    await fleur.install(fleurPage);
    await fleurPage.goto('/films');
    await expect(fleurPage.getByTestId('bottom-tabs')).toBeVisible();
    await expect(fleurPage.getByTestId('inbox-badge')).toHaveCount(0);

    // the backend turns Robin's comment into her mention; the stream brings the badge
    const robin = api.users.find((u) => u.username === 'robin');
    fleur.social.notify({
      kind: 'mention',
      section: 'yours',
      actors: [
        { id: 1, username: 'robin', displayName: robin?.displayName ?? 'Robin', initials: 'RV' },
      ],
      title: { id: 1, kind: 'movie', title: 'De Stille Rivier' },
      ref: { commentId: 1000 },
    });
    await expect(fleurPage.getByTestId('inbox-badge').filter({ visible: true })).toHaveText('1', {
      timeout: 10_000,
    });

    await fleurPage.getByTestId('bottom-tabs').getByRole('link', { name: 'Inbox' }).click();
    const mention = fleurPage.getByTestId('inbox-item').filter({ hasText: 'noemde je bij' });
    await mention.getByRole('button', { name: 'Reageer' }).click();
    await mention.getByTestId('composer-input').fill('Ja, 20:00!');
    await mention.getByRole('button', { name: 'Plaatsen' }).click();
    await expect
      .poll(() => fleur.requestsTo('POST', '/titles/1/comments').at(-1)?.body)
      .toMatchObject({ bodyMd: 'Ja, 20:00!', parentId: 1000 });
    await expect(fleurPage.getByTestId('inbox-badge')).toHaveCount(0);
    await other.close();
  });
});
