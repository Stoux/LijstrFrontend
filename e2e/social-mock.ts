import type { Route } from '@playwright/test';
import type { UserRef } from '../src/app/core/api/models';
import type {
  CompareRow,
  CompareView,
  FeedItem,
  FeedSummary,
  InboxItem,
  InboxSection,
  NotificationSettings,
  Reaction,
  SocialCard,
  SpoilerSettings,
  Trigger,
} from '../src/app/social/data/social-models';

export const NOT_SOCIAL = Symbol('not-social');

type Result = unknown | ((route: Route) => Promise<void>) | typeof NOT_SOCIAL;

// Fictional titles only (the films / series mocks use the same ids).
const FILM_A: SocialCard = { id: 1, kind: 'movie', title: 'De Stille Rivier', poster: null };
const FILM_B: SocialCard = { id: 2, kind: 'movie', title: 'Het Laatste Licht', poster: null };
const FILM_C: SocialCard = { id: 3, kind: 'movie', title: 'Paper Lantern', poster: null };
const SHOW: SocialCard = { id: 5001, kind: 'show', title: 'Lantern Precinct', poster: null };

const NORMAL: SpoilerSettings['matrix'] = {
  stills: { show: false, season: true, episode: true },
  titles: { show: false, season: true, episode: true },
  plots: { show: false, season: true, episode: true },
  comments: { show: true, season: true, episode: true },
  reactions: { show: false, season: false, episode: false },
  ratings: { show: false, season: false, episode: false },
};
const all = (v: boolean) => ({ show: v, season: v, episode: v });
const PRESETS: Record<string, SpoilerSettings['matrix']> = {
  normal: NORMAL,
  strict: {
    stills: all(true),
    titles: all(true),
    plots: all(true),
    comments: all(true),
    reactions: { show: false, season: true, episode: true },
    ratings: { show: false, season: true, episode: true },
  },
  none: {
    stills: all(false),
    titles: all(false),
    plots: all(false),
    comments: all(false),
    reactions: all(false),
    ratings: all(false),
  },
};

const row = (inbox: boolean, digest: boolean, push: boolean) => ({ inbox, digest, push });
const DEFAULT_MATRIX: Record<Trigger, { inbox: boolean; digest: boolean; push: boolean }> = {
  reply: row(true, true, true),
  reaction: row(true, false, false),
  mention: row(true, true, true),
  watched_with: row(true, false, true),
  new_episode: row(true, false, true),
  new_season: row(true, true, false),
  reminder: row(true, true, false),
  behind: row(true, true, true),
  playback: row(true, false, true),
  group_activity: row(true, true, false),
  yir: row(true, true, true),
};

const iso = (daysAgo: number, hour = 20) =>
  new Date(Date.UTC(2026, 11, 12 - daysAgo, hour, 0, 0)).toISOString();

/** The M5 endpoints: feed, inbox, reactions, settings, compare, push and the live stream. */
export class SocialMock {
  feed: FeedItem[];
  inbox: InboxItem[];
  notifications: NotificationSettings = {
    matrix: structuredClone(DEFAULT_MATRIX),
    digest: { interval: 'fortnightly', day: 1 },
  };
  spoilers: SpoilerSettings = { preset: 'normal', matrix: structuredClone(NORMAL) };
  /** `GET /push/key` (65 bytes, base64url, like a real P-256 key); null = push off. */
  pushKey: string | null = 'B' + 'A'.repeat(86);
  pushSubscriptions: string[] = [];
  reactions = new Map<string, Reaction[]>();
  hidden = new Set<number>();
  /** Extra events on the next stream connect (`feed`). */
  feedEvents: { group: string; id: number }[] = [];
  streamConnects = 0;
  private nextId = 900;

  constructor(private readonly people: UserRef[]) {
    const [, fleur, joris, lotte] = people;
    this.feed = [
      this.item(1, 'review', 0, fleur, FILM_A, {
        rating: {
          id: 501,
          s: 8.4,
          review: 'Mooi, **traag** en ||de brug|| blijft je bij.',
          spoiler: false,
        },
        reactions: [{ emoji: '🔥', count: 2, mine: false }],
        replies: 1,
      }),
      this.item(2, 'episodes', 0, joris, SHOW, {
        episode: { id: 50010103, s: 1, e: 3 },
        bundle: {
          count: 3,
          actors: [joris],
          from: { id: 50010101, s: 1, e: 1 },
          to: { id: 50010103, s: 1, e: 3 },
          children: [],
        },
      }),
      this.item(3, 'rating', 1, lotte, FILM_B, {
        rating: { id: 502, s: 7.1, spoiler: false },
        bundle: {
          count: 2,
          actors: [lotte, fleur],
          children: [
            this.item(31, 'rating', 1, lotte, FILM_B, {
              rating: { id: 502, s: 7.1, spoiler: false },
            }),
            this.item(32, 'rating', 2, fleur, FILM_B, {
              rating: { id: 503, s: 8.0, spoiler: false },
            }),
          ],
        },
      }),
      this.item(4, 'episode_comment', 1, fleur, SHOW, {
        episode: { id: 50010305, s: 3, e: 5 },
        comment: { id: 701, bodyMd: 'Die cliffhanger, zeg.', spoiler: false },
        gated: true,
      }),
      this.item(5, 'wish', 2, joris, FILM_C, {}),
      this.item(6, 'show_stopped', 3, lotte, SHOW, {}),
      this.item(7, 'member_joined', 4, lotte, null, {}),
    ];
    // `ref` per kind as built (m5-social.md)
    this.inbox = [
      this.inboxItem(11, 'mention', 'yours', 0, [joris], FILM_A, {
        commentId: 801,
        bodyMd: '@robin jij was er toch bij in de IMAX?',
      }),
      this.inboxItem(12, 'reply', 'yours', 1, [fleur], FILM_B, {
        commentId: 802,
        bodyMd: 'Echt niet, dit is **z’n** beste.',
        answeredMd: 'Te lang, maar wat een *einde*.',
        onUserId: 1,
      }),
      this.inboxItem(13, 'reaction', 'yours', 2, [lotte, joris], FILM_B, {
        target: 'rating',
        targetId: 504,
        emoji: '😂',
      }),
      this.inboxItem(14, 'watched_with', 'with', 1, [fleur], FILM_C, {
        suggestionId: 61,
        // Saturday 14 Nov in Amsterdam
        at: '2026-11-14T19:30:00Z',
        precision: 'day',
        whereKind: 'cinema',
        reason: 'watched_with',
      }),
      this.inboxItem(15, 'reminder_quiet', 'reminders', 3, [], SHOW, { episodeId: 50010221 }),
      this.inboxItem(16, 'reminder_season', 'reminders', 3, [], SHOW, { season: 2 }),
      this.inboxItem(
        17,
        'new_episode',
        'episodes',
        0,
        [],
        SHOW,
        { episodeId: 50010401 },
        {
          id: 50010401,
          s: 4,
          e: 1,
        },
      ),
      this.inboxItem(18, 'group_member', 'group', 5, [lotte], null, { groupId: 1 }),
    ];
  }

  private item(
    id: number,
    kind: FeedItem['kind'],
    daysAgo: number,
    actor: UserRef,
    title: SocialCard | null,
    extra: Partial<FeedItem>,
  ): FeedItem {
    return {
      id,
      kind,
      at: iso(daysAgo),
      actor,
      title,
      gated: false,
      reactions: [],
      replies: 0,
      ...extra,
    };
  }

  private inboxItem(
    id: number,
    kind: InboxItem['kind'],
    section: InboxItem['section'],
    daysAgo: number,
    actors: UserRef[],
    title: SocialCard | null,
    ref: InboxItem['ref'],
    episode: InboxItem['episode'] = null,
  ): InboxItem {
    return {
      id,
      kind,
      section,
      at: iso(daysAgo, 9),
      read: false,
      done: false,
      actors,
      more: 0,
      title,
      episode,
      ref,
    };
  }

  /** Something lands in your inbox (a mention from the other browser). */
  notify(item: Partial<InboxItem> & Pick<InboxItem, 'kind' | 'section' | 'actors'>): InboxItem {
    const full: InboxItem = {
      id: this.nextId++,
      at: new Date().toISOString(),
      read: false,
      done: false,
      more: 0,
      title: null,
      episode: null,
      ref: {},
      ...item,
    };
    this.inbox.unshift(full);
    return full;
  }

  private open(): InboxItem[] {
    return this.inbox.filter((i) => !i.read && !i.done);
  }

  badge(): { inbox: number; sections: Partial<Record<InboxSection, number>> } {
    const sections: Partial<Record<InboxSection, number>> = {};
    for (const i of this.open()) sections[i.section] = (sections[i.section] ?? 0) + 1;
    return { inbox: this.open().length, sections };
  }

  private summary(): FeedSummary {
    const [, fleur, joris, lotte] = this.people;
    return {
      counts: { ratings: 3, reviews: 1, watching: 2, episodes: 1, wish: 1, members: 1 },
      week: { ratings: 3, episodes: 7, comments: 2, busiest: joris },
      watching: [{ show: SHOW, people: [joris, lotte] }],
      mostReactions: [this.feed[0]].filter(Boolean).map((f) => ({ ...f, actor: f.actor ?? fleur })),
    };
  }

  private compareRows(meId: number): CompareRow[] {
    return this.people
      .filter((u) => u.id !== meId)
      .map((user, i) => ({
        user,
        match: [82, 74, 61][i] ?? null,
        n: [312, 140, 12][i] ?? 0,
        filled: 96,
      }));
  }

  private compareView(username: string): CompareView | null {
    const user = this.people.find((u) => u.username === username);
    if (!user) return null;
    return {
      user,
      match: { pct: 82, n: 312 },
      behind: false,
      milder: { delta: -0.4, n: 312 },
      fights: [{ title: FILM_B, you: 8.9, them: 5.2 }],
      bothFans: [{ title: FILM_A, you: 9.1, them: 8.8 }],
      tips: [{ title: FILM_C, them: 8.7 }],
    };
  }

  private stream(): (route: Route) => Promise<void> {
    this.streamConnects++;
    const events = [`event: badge\ndata: ${JSON.stringify(this.badge())}\n`];
    for (const e of this.feedEvents.splice(0))
      events.push(`event: feed\ndata: ${JSON.stringify(e)}\n`);
    // the response ends, so the browser reconnects after `retry`: each connect is a fresh state
    const body = `retry: 1000\n\n${events.join('\n')}\n`;
    return (route) =>
      route.fulfill({ status: 200, headers: { 'Content-Type': 'text/event-stream' }, body });
  }

  dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    query: URLSearchParams,
    meId: number | null,
    pins: readonly number[] = [],
  ): Result {
    let m: RegExpMatchArray | null;
    if (path === '/me/stream') return this.stream();
    if (path === '/feed' && method === 'GET') {
      // the client repeats `types=` per value; a comma list works too
      const all = query.getAll('types').flatMap((t) => t.split(','));
      const types = all.length ? all : undefined;
      const cat: Record<string, string> = {
        rating: 'ratings',
        season_rating: 'ratings',
        review: 'reviews',
        episodes: 'watching',
        show_started: 'watching',
        show_finished: 'watching',
        show_stopped: 'watching',
        episode_comment: 'episodes',
        comment: 'comments',
        reply: 'comments',
        wish: 'wish',
        group_title_added: 'added',
        list_item_added: 'lists',
        member_joined: 'members',
      };
      const typed = types ? this.feed.filter((f) => types.includes(cat[f.kind])) : this.feed;
      // `reviewers=pins`: only people you pinned, like the backend
      const pinnedOnly = query.get('reviewers') === 'pins';
      // (the backend filters before bundling, so a bundle keeps only the pinned people)
      const items = !pinnedOnly
        ? typed
        : typed.flatMap((f) => {
            if (!f.bundle) return pins.includes(f.actor.id) ? [f] : [];
            const children = f.bundle.children.filter((c) => pins.includes(c.actor.id));
            if (!children.length) return [];
            return children.length === 1
              ? children
              : [{ ...f, bundle: { ...f.bundle, children, count: children.length } }];
          });
      return query.get('before') ? { items: [] } : { items, next: null };
    }
    if (path === '/feed/summary') return this.summary();
    if (path === '/me/inbox' && method === 'GET') {
      const section = (query.get('section') ?? 'all') as InboxSection;
      const items = this.inbox.filter(
        (i) => !i.done && (section === 'all' || i.section === section),
      );
      return { counts: this.badge().sections, items, next: null };
    }
    if (path === '/me/inbox/read' && method === 'POST') {
      const ids = body['ids'] as number[] | undefined;
      for (const i of this.inbox) if (!ids || ids.includes(i.id)) i.read = true;
      return (route: Route) => route.fulfill({ status: 204 });
    }
    if ((m = path.match(/^\/me\/inbox\/(\d+)\/done$/)) && method === 'POST') {
      const item = this.inbox.find((i) => i.id === Number(m?.[1]));
      if (item) item.done = true;
      return (route: Route) => route.fulfill({ status: 204 });
    }
    if (
      (m = path.match(/^\/me\/seen-suggestions\/(\d+)\/(confirm|dismiss)$/)) &&
      method === 'POST'
    ) {
      const item = this.inbox.find((i) => i.ref.suggestionId === Number(m?.[1]));
      if (item) item.done = true;
      return (route: Route) => route.fulfill({ status: 204 });
    }
    if ((m = path.match(/^\/(ratings|comments)\/(\d+)\/reactions\/(.+)$/))) {
      const key = `${m[1]}:${m[2]}`;
      const emoji = decodeURIComponent(m[3]);
      const seed =
        this.reactions.get(key) ??
        (m[1] === 'ratings'
          ? (this.feed.find((f) => f.rating?.id === Number(m?.[2]))?.reactions ?? [])
          : []);
      const others = seed.filter((r) => r.emoji !== emoji);
      const current = seed.find((r) => r.emoji === emoji);
      const base = current ? current.count - (current.mine ? 1 : 0) : 0;
      const next =
        method === 'PUT'
          ? [...others, { emoji, count: base + 1, mine: true }]
          : base
            ? [...others, { emoji, count: base, mine: false }]
            : others;
      this.reactions.set(key, next);
      return next;
    }
    if ((m = path.match(/^\/comments\/(\d+)$/))) {
      if (method === 'PATCH') {
        return { id: Number(m[1]), bodyMd: body['bodyMd'], editedAt: new Date().toISOString() };
      }
      if (method === 'DELETE') return (route: Route) => route.fulfill({ status: 204 });
    }
    if ((m = path.match(/^\/admin\/comments\/(\d+)\/hide$/))) {
      if (method === 'POST') this.hidden.add(Number(m[1]));
      else this.hidden.delete(Number(m[1]));
      return (route: Route) => route.fulfill({ status: 204 });
    }
    if (path === '/me/notifications') {
      if (method === 'PUT') this.notifications = body as unknown as NotificationSettings;
      return this.notifications;
    }
    if (path === '/me/spoilers') {
      // like the backend: a preset by name, or a matrix that makes it custom
      if (method === 'PUT' && typeof body['preset'] === 'string') {
        const preset = body['preset'] as SpoilerSettings['preset'];
        this.spoilers = { preset, matrix: structuredClone(PRESETS[preset]) };
      } else if (method === 'PUT' && body['matrix']) {
        this.spoilers = { preset: 'custom', matrix: body['matrix'] as SpoilerSettings['matrix'] };
      }
      return this.spoilers;
    }
    if (path === '/me/digest/preview') {
      return { subject: 'Je Lijstr-digest', html: '<p>Op jouw dingen</p>', text: 'Op jouw dingen' };
    }
    if (path === '/push/key') return { publicKey: this.pushKey };
    if (path === '/me/push-subscriptions') {
      const endpoint = String(body['endpoint'] ?? '');
      if (method === 'PUT') this.pushSubscriptions.push(endpoint);
      if (method === 'DELETE')
        this.pushSubscriptions = this.pushSubscriptions.filter((e) => e !== endpoint);
      return (route: Route) => route.fulfill({ status: 204 });
    }
    if (path === '/compare') return this.compareRows(meId ?? 1);
    if ((m = path.match(/^\/compare\/([^/]+)$/))) {
      return this.compareView(decodeURIComponent(m[1])) ?? NOT_SOCIAL;
    }
    return NOT_SOCIAL;
  }
}
